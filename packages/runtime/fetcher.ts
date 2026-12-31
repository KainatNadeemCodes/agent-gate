import type { AgentManifest, NetworkGraph } from './types';

export interface FetchedAgentBundle {
  manifestUrl: string;
  origin: string;
  manifest: AgentManifest;
  networkUrl?: string;
  networkGraph?: NetworkGraph | null;
}

/**
 * Fetches a live Open Agentic Website's `agent-manifest.json` (trying both root
 * and `/.well-known/agent-manifest.json`) plus its primary `*.network.json` graph.
 */
export async function fetchAgentBundle(
  inputUrl: string,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<FetchedAgentBundle> {
  const trimmed = inputUrl.trim();
  const normalized = /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')
    ? trimmed
    : `https://${trimmed}`;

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
      });
      if (!res.ok) {
        lastError = `HTTP ${res.status} fetching ${url}`;
        continue;
      }
      manifest = (await res.json()) as AgentManifest;
      manifestUrl = url;
      break;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  if (!manifest) {
    throw new Error(
      `Failed to load agent-manifest.json (${lastError}). Note: remote sites must serve CORS headers for browser-native fetching.`
    );
  }

  let networkGraph: NetworkGraph | null = null;
  let networkUrl: string | undefined;
  const hoconPath = manifest.networks?.[0]?.hocon;
  if (hoconPath) {
    try {
      networkUrl = new URL(hoconPath, manifestUrl).toString();
      const netRes = await fetchImpl(networkUrl, {
        headers: { Accept: 'application/json' },
      });
      if (netRes.ok) {
        networkGraph = (await netRes.json()) as NetworkGraph;
      }
    } catch {
      networkGraph = null;
    }
  }

  return {
    manifestUrl,
    origin: new URL(manifestUrl).origin,
    manifest,
    networkUrl,
    networkGraph,
  };
}
