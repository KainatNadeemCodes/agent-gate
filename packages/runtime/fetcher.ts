import { normalizePinScope } from './tofu';
import type { AgentManifest, NetworkGraph } from './types';

export interface FetchedAgentBundle {
  manifestUrl: string;
  origin: string;
  /** Folder-scoped TOFU pin key (`origin + folder/` of `manifestUrl`). */
  pinScope: string;
  manifest: AgentManifest;
  networkUrl?: string;
  networkGraph?: NetworkGraph | null;
  wellKnownKeyJwk?: JsonWebKey | null;
}

const MAX_WALKUP_LEVELS = 5;

function buildCandidateManifestUrls(base: URL): string[] {
  if (base.pathname.toLowerCase().endsWith('.json')) {
    return [base.toString()];
  }

  // Determine the starting folder: if the last segment looks like a file
  // (contains a dot and has no trailing slash), start from its parent folder.
  const rawPath = base.pathname || '/';
  let segments = rawPath.split('/').filter(Boolean);
  if (!rawPath.endsWith('/') && segments.length > 0) {
    const last = segments[segments.length - 1];
    if (last.includes('.')) {
      segments = segments.slice(0, -1);
    }
  }

  const candidates: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (url: string) => {
    if (!seen.has(url)) {
      seen.add(url);
      candidates.push(url);
    }
  };

  let levelsTried = 0;
  let current = [...segments];
  while (levelsTried < MAX_WALKUP_LEVELS) {
    const folderPath = current.length > 0 ? `/${current.join('/')}` : '';
    pushUnique(`${base.origin}${folderPath}/agent-manifest.json`);
    levelsTried++;
    if (current.length === 0) break;
    current = current.slice(0, -1);
  }

  // Finally fall back to root /.well-known/agent-manifest.json
  pushUnique(`${base.origin}/.well-known/agent-manifest.json`);
  return candidates;
}

/**
 * Fetches a live Open Agentic Website's `agent-manifest.json` by walking up from the
 * page's folder to the site root (capped at 5 levels) and finally checking
 * `/.well-known/agent-manifest.json`, then loads its primary `*.network.json` graph
 * and optional out-of-band signing key at `/.well-known/agentgate-key.json`.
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

  const candidateUrls = buildCandidateManifestUrls(base);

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
      let parsed: unknown;
      try {
        parsed = await res.json();
      } catch {
        lastError = `Non-JSON response from ${url}`;
        continue;
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        lastError = `Expected JSON object from ${url}`;
        continue;
      }
      manifest = parsed as AgentManifest;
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
  const pinScope = normalizePinScope(manifestUrl);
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
    pinScope,
    manifest,
    networkUrl,
    networkGraph,
    wellKnownKeyJwk,
  };
}
