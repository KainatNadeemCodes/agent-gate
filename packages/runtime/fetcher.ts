import type { AgentManifest, NetworkGraph } from './types';

export interface FetchedAgentBundle {
  manifestUrl: string;
  origin: string;
  manifest: AgentManifest;
  networkUrl?: string;
  networkGraph?: NetworkGraph | null;
  wellKnownKeyJwk?: JsonWebKey | null;
}

/**
 * Fetches a live Open Agentic Website's `agent-manifest.json` (trying both the folder
 * root and `/.well-known/agent-manifest.json`), its primary `*.network.json` graph, and
 * optionally its out-of-band signing key at `/.well-known/agentgate-key.json`.
 */
export async function fetchAgentBundle(
  inputUrl: string,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<FetchedAgentBundle> {
  const trimmed = inputUrl.trim();
  const normalized =
    /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/') ? trimmed : `https://${trimmed}`;

  const base =
    normalized.startsWith('/') && typeof globalThis.location !== 'undefined'
      ? new URL(normalized, globalThis.location.origin)
      : new URL(normalized);

  const candidateUrls: string[] = [];
  if (base.pathname.endsWith('.json')) {
    candidateUrls.push(base.toString());
  } else {
    const cleanPath = base.pathname.replace(/\/+$/, '');
    candidateUrls.push(`${base.origin}${cleanPath}/agent-manifest.json`);
    candidateUrls.push(`${base.origin}${cleanPath}/.well-known/agent-manifest.json`);
  }

  let manifest: AgentManifest | null = null;
  let manifestUrl = candidateUrls[0];
  let lastError = 'Unable to fetch manifest.';

  for (const url of candidateUrls) {
    try {
      const res = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
      });
      if (!res.ok) {
        lastError = `HTTP ${res.status} fetching ${url}`;
        continue;
      }
      manifest = (await res.json()) as AgentManifest;
      manifestUrl = url;
      break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastError =
        msg.toLowerCase().includes('fetch') || msg.toLowerCase().includes('network')
          ? `Blocked by browser CORS or unreachable (${url}). The target host must send "Access-Control-Allow-Origin: *" on agent-manifest.json (§3.3).`
          : msg;
    }
  }

  if (!manifest) {
    throw new Error(`Could not load agent-manifest.json: ${lastError}`);
  }

  let networkGraph: NetworkGraph | null = null;
  let networkUrl: string | undefined;
  const hoconPath = manifest.networks?.[0]?.hocon;
  if (hoconPath) {
    try {
      networkUrl = new URL(hoconPath, manifestUrl).toString();
      const netRes = await fetchImpl(networkUrl, {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
      });
      if (netRes.ok) {
        networkGraph = (await netRes.json()) as NetworkGraph;
      }
    } catch {
      networkGraph = null;
    }
  }

  // Optional out-of-band publisher signing key at /.well-known/agentgate-key.json
  // Applies to root site manifests (/agent-manifest.json or /.well-known/agent-manifest.json).
  let wellKnownKeyJwk: JsonWebKey | null = null;
  const parsedManifestUrl = new URL(manifestUrl);
  const origin = parsedManifestUrl.origin;
  const isRootManifest =
    parsedManifestUrl.pathname === '/agent-manifest.json' ||
    parsedManifestUrl.pathname === '/.well-known/agent-manifest.json';

  if (isRootManifest) {
    try {
      const keyRes = await fetchImpl(`${origin}/.well-known/agentgate-key.json`, {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
      });
      if (keyRes.ok) {
        const keyDoc = (await keyRes.json()) as {
          public_key_jwk?: JsonWebKey;
          kty?: string;
        };
        if (keyDoc.public_key_jwk && keyDoc.public_key_jwk.kty === 'EC') {
          wellKnownKeyJwk = keyDoc.public_key_jwk;
        } else if (keyDoc.kty === 'EC') {
          wellKnownKeyJwk = keyDoc as JsonWebKey;
        }
      }
    } catch {
      wellKnownKeyJwk = null;
    }
  }

  return {
    manifestUrl,
    origin,
    manifest,
    networkUrl,
    networkGraph,
    wellKnownKeyJwk,
  };
}
