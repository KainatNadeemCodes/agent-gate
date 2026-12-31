import { useEffect, useState } from 'react';
import {
  Globe,
  KeyRound,
  Copy,
  Check,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
} from 'lucide-react';
import {
  BrowserTofuStore,
  computeManifestHash,
  fetchAgentBundle,
  inspectManifest,
  signManifest,
  verifyManifest,
  type AgentManifest,
  type InspectionResult,
  type KeyPinStatus,
  type NetworkGraph,
} from '@agentgate/runtime';
import { TrustRing } from './TrustRing';

const REAL_SITES = [
  { label: 'Agent Customs (Live)', url: 'https://montbaga.github.io/agent-customs/' },
  { label: 'NandaSeal (Live)', url: 'https://cocvn157.github.io/nanda-seal/' },
  { label: 'Gatehouse (Live)', url: 'https://zuhairhalawa.github.io/gatehouse/' },
];

const LOCAL_PRESETS = [
  { label: 'AgentGate Self', url: '/agent-manifest.json' },
  { label: 'OpenScholar Demo', url: '/demo-agents/safe-research/agent-manifest.json' },
  { label: 'FlashDeals Threat', url: '/demo-agents/rogue-harvester/agent-manifest.json' },
];

const DEFAULT_SAMPLE = JSON.stringify(
  {
    brand: 'My Open Agentic Site',
    networks: [
      {
        name: 'site_assistant',
        front_man: 'assistant_front',
        hocon: './site_assistant.network.json',
        description: 'Answers product questions locally in the visitor browser.',
      },
    ],
    llm_router: {
      base_url: 'https://api.otari.ai/api/v1',
      mock: false,
      byok_router: 'https://api.otari.ai/api/v1',
    },
    peer_policy: { mode: 'closed', deny_origins: [] },
    agent_trust: {
      schema_version: 'agentgate-trust/1.0',
      permissions_requested: ['read:public-dom'],
      data_retention: 'zero-retention',
      third_party_sharing: { enabled: false, allowed_providers: [] },
      risk_tier: 'low',
    },
  },
  null,
  2
);

const auditTofuStore = new BrowserTofuStore();

export function ManifestLinter() {
  const [urlInput, setUrlInput] = useState('https://montbaga.github.io/agent-customs/');
  const [loadedOrigin, setLoadedOrigin] = useState('https://example.org');
  const [wellKnownKeyJwk, setWellKnownKeyJwk] = useState<JsonWebKey | null>(null);
  const [jsonText, setJsonText] = useState(DEFAULT_SAMPLE);
  const [networkGraph, setNetworkGraph] = useState<NetworkGraph | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);

  const [inspection, setInspection] = useState<InspectionResult | null>(null);
  const [computedHash, setComputedHash] = useState('');
  const [sigStatus, setSigStatus] = useState<'VALID' | 'INVALID' | 'MISSING'>('MISSING');
  const [keyPinStatus, setKeyPinStatus] = useState<KeyPinStatus>('UNCHECKED');
  const [copied, setCopied] = useState(false);
  const [signBanner, setSignBanner] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const analyze = async () => {
      try {
        const parsed = JSON.parse(jsonText) as AgentManifest;
        setParseError(null);
        const result = inspectManifest(parsed, networkGraph);
        const hash = await computeManifestHash(parsed);
        const verification = await verifyManifest(parsed, {
          origin: loadedOrigin,
          wellKnownKeyJwk,
          tofuStore: auditTofuStore,
          autoPinTofu: false,
        });
        if (!cancelled) {
          setInspection(result);
          setComputedHash(hash);
          setSigStatus(verification.signatureStatus);
          setKeyPinStatus(verification.keyPinStatus);
        }
      } catch (err) {
        if (!cancelled) {
          setParseError(err instanceof Error ? err.message : 'Invalid JSON');
          setInspection(null);
        }
      }
    };
    void analyze();
    return () => {
      cancelled = true;
    };
  }, [jsonText, loadedOrigin, networkGraph, wellKnownKeyJwk]);

  const handleFetchUrl = async (targetUrl?: string) => {
    const url = targetUrl ?? urlInput;
    setUrlInput(url);
    setFetching(true);
    setFetchError(null);
    setSignBanner(null);
    try {
      const bundle = await fetchAgentBundle(url);
      setLoadedOrigin(bundle.origin);
      setWellKnownKeyJwk(bundle.wellKnownKeyJwk ?? null);
      setJsonText(JSON.stringify(bundle.manifest, null, 2));
      setNetworkGraph(bundle.networkGraph ?? null);
    } catch (err) {
      setFetchError(
        err instanceof Error
          ? err.message
          : 'Failed to fetch manifest. Remote sites must serve Access-Control-Allow-Origin: *.'
      );
    } finally {
      setFetching(false);
    }
  };

  const handleSign = async () => {
    try {
      const parsed = JSON.parse(jsonText) as AgentManifest;
      const { signedManifest, keyPair } = await signManifest(parsed);
      setJsonText(JSON.stringify(signedManifest, null, 2));
      setSignBanner(
        `Signed in-browser with ECDSA P-256 (${keyPair.keyId}). Publish the public JWK at /.well-known/agentgate-key.json or rely on TOFU key pinning for continuity.`
      );
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(jsonText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'agent-manifest.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const ringVerdict = !inspection
    ? 'ALLOW'
    : inspection.hygieneScore >= 80
      ? 'ALLOW'
      : inspection.hygieneScore >= 50
        ? 'REQUIRE_HUMAN_APPROVAL'
        : 'BLOCK';

  const sigLabel =
    sigStatus === 'INVALID'
      ? 'INVALID'
      : keyPinStatus === 'WELL_KNOWN_MATCHED'
        ? 'Well-Known Key ✓'
        : keyPinStatus === 'WELL_KNOWN_MISMATCH'
          ? 'Well-Known Mismatch'
          : keyPinStatus === 'KEY_CHANGED'
            ? 'KEY CHANGED!'
            : keyPinStatus === 'KEY_MATCHED'
              ? 'Pinned Key ✓'
              : sigStatus === 'VALID'
                ? 'Self-Signed'
                : 'Unsigned';

  return (
    <div className="min-w-0 space-y-5">
      {/* Live URL Search Card */}
      <div className="porcelain-card min-w-0 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A92A0]" />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste any Open Agentic Website URL (e.g. https://montbaga.github.io/agent-customs/)"
              className="w-full rounded-full border border-[#E2E2DC] bg-[#FAFAF8] py-2.5 pl-10 pr-4 font-mono text-xs text-[#0C0F14] focus:border-[#0C0F14] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={fetching}
            onClick={() => handleFetchUrl()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#0C0F14] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {fetching ? 'Auditing...' : 'Audit Live URL'}
          </button>
        </div>

        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#5A6270]">Real WWAW sites:</span>
            {REAL_SITES.map((q) => (
              <button
                key={q.url}
                type="button"
                onClick={() => handleFetchUrl(q.url)}
                className="rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-[11px] font-semibold text-emerald-900 transition hover:border-emerald-500"
              >
                {q.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#8A92A0]">Local demos:</span>
            {LOCAL_PRESETS.map((q) => (
              <button
                key={q.url}
                type="button"
                onClick={() => handleFetchUrl(q.url)}
                className="rounded-full border border-[#E5E5E0] bg-white px-3 py-1 text-[11px] font-semibold text-[#374151] transition hover:border-[#0C0F14] hover:text-[#0C0F14]"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        {fetchError && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
            <strong>Fetch / CORS Notice:</strong> {fetchError}
          </div>
        )}
      </div>

      {/* Two-Column Visual Report + JSON Signer */}
      <div className="grid min-w-0 gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="porcelain-card flex min-w-0 flex-col rounded-3xl p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-[#0C0F14]">agent-manifest.json</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleSign}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Sign (ECDSA)
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-full border border-[#E2E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] hover:border-[#0C0F14]"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="rounded-full border border-[#E2E2DC] bg-white p-1.5 text-[#374151] hover:border-[#0C0F14]"
                title="Download signed agent-manifest.json"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {signBanner && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>{signBanner}</span>
            </div>
          )}

          <textarea
            value={jsonText}
            onChange={(e) => {
              setJsonText(e.target.value);
              setSignBanner(null);
            }}
            spellCheck={false}
            rows={18}
            className="w-full flex-1 rounded-2xl border border-[#E6E6E1] bg-[#FAFAF8] p-3.5 font-mono text-xs leading-relaxed text-[#111827] focus:border-[#0C0F14] focus:bg-white focus:outline-none sm:p-4"
          />
          {parseError && (
            <p className="mt-2 font-mono text-xs text-rose-600">JSON Error: {parseError}</p>
          )}
        </div>

        <div className="porcelain-card min-w-0 space-y-5 rounded-3xl p-4 sm:p-5">
          {inspection ? (
            <>
              <div className="flex items-center gap-4">
                <TrustRing score={inspection.hygieneScore} verdict={ringVerdict} size={74} />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#0C0F14]">Static Security Audit</h3>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    WWAW MVP §3.3 linter • non-LLM prompt-injection &amp; key-pinning check
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <MiniCheck
                  label="WWAW MVP §3.3"
                  ok={inspection.wwawCompliant}
                  text={inspection.wwawCompliant ? 'Compliant' : 'Missing Fields'}
                />
                <MiniCheck
                  label="Key & Signature"
                  ok={
                    keyPinStatus === 'WELL_KNOWN_MATCHED' ||
                    keyPinStatus === 'KEY_MATCHED' ||
                    sigStatus === 'VALID'
                  }
                  warn={sigStatus === 'MISSING'}
                  bad={
                    sigStatus === 'INVALID' ||
                    keyPinStatus === 'KEY_CHANGED' ||
                    keyPinStatus === 'WELL_KNOWN_MISMATCH'
                  }
                  text={sigLabel}
                />
                <MiniCheck
                  label="Risk Integrity"
                  ok={!inspection.deceptiveRiskClaim}
                  text={
                    inspection.deceptiveRiskClaim
                      ? `Lie (${inspection.declaredRisk} → ${inspection.inferredRisk})`
                      : `${inspection.declaredRisk} (${inspection.inferredRisk} inferred)`
                  }
                />
                <MiniCheck
                  label="Prompt Shield"
                  ok={inspection.promptInjections.length === 0}
                  text={
                    inspection.promptInjections.length === 0
                      ? 'Clean'
                      : `${inspection.promptInjections.length} Injection(s)`
                  }
                />
              </div>

              <div className="rounded-2xl border border-[#ECECE7] bg-[#FAFAF8] p-3 font-mono text-[11px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A92A0]">
                  Canonical SHA-256 Digest
                </div>
                <div className="mt-1 break-all text-[#0C0F14]">{computedHash}</div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8A92A0]">
                  Diagnostics ({inspection.lintFindings.length})
                </div>
                {inspection.lintFindings.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    Zero issues — compliant and hardened for the Open Agentic Web.
                  </div>
                ) : (
                  <ul className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {inspection.lintFindings.map((f, i) => (
                      <li
                        key={`${f.code}-${i}`}
                        className={`rounded-xl border px-3 py-2.5 text-xs ${
                          f.severity === 'error'
                            ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                            : f.severity === 'warning'
                              ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                              : 'border-[#E5E5E0] bg-[#FAFAF8] text-[#374151]'
                        }`}
                      >
                        <div className="font-mono text-[11px] font-bold">{f.code}</div>
                        <div className="mt-0.5 break-words text-[11px] opacity-90">{f.message}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-[#8A92A0]">
              Fix JSON syntax to see live audit metrics.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MiniCheck({
  label,
  ok,
  warn,
  bad,
  text,
}: {
  label: string;
  ok: boolean;
  warn?: boolean;
  bad?: boolean;
  text: string;
}) {
  const isBad = bad ?? (!ok && !warn);
  return (
    <div className="min-w-0 rounded-2xl border border-[#ECECE7] bg-[#FAFAF8] p-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A92A0]">
        {label}
      </div>
      <div className="mt-1 flex min-w-0 items-center gap-1.5 font-mono text-xs font-bold">
        {isBad ? (
          <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
        ) : warn ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        )}
        <span
          className={`truncate ${isBad ? 'text-rose-800' : warn ? 'text-amber-800' : 'text-emerald-800'}`}
        >
          {text}
        </span>
      </div>
    </div>
  );
}
