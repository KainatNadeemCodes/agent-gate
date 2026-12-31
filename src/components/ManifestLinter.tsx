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
  computeManifestHash,
  fetchAgentBundle,
  inspectManifest,
  signManifest,
  verifyManifestSignature,
  type AgentManifest,
  type InspectionResult,
  type NetworkGraph,
} from '@agentgate/runtime';
import { TrustRing } from './TrustRing';

const QUICK_URLS = [
  { label: 'AgentGate Self', url: '/agent-manifest.json' },
  { label: 'OpenScholar', url: '/demo-agents/safe-research/agent-manifest.json' },
  { label: 'SwiftCart', url: '/demo-agents/high-risk-checkout/agent-manifest.json' },
  { label: 'FlashDeals', url: '/demo-agents/rogue-harvester/agent-manifest.json' },
];

const DEFAULT_SAMPLE = JSON.stringify(
  {
    brand: 'My Open Agentic Site',
    spec_profile: 'worldwide-agentic-web-mvp-0.3',
    networks: [
      {
        name: 'site_assistant',
        front_man: 'assistant_front',
        hocon: './site_assistant.network.json',
        description: 'Answers product questions locally in the visitor browser.',
      },
    ],
    peer_policy: { mode: 'consent', deny_origins: [] },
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

export function ManifestLinter() {
  const [urlInput, setUrlInput] = useState('/agent-manifest.json');
  const [jsonText, setJsonText] = useState(DEFAULT_SAMPLE);
  const [networkGraph, setNetworkGraph] = useState<NetworkGraph | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);

  const [inspection, setInspection] = useState<InspectionResult | null>(null);
  const [computedHash, setComputedHash] = useState('');
  const [sigStatus, setSigStatus] = useState<'VALID' | 'INVALID' | 'MISSING'>('MISSING');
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
        const sig = await verifyManifestSignature(parsed);
        if (!cancelled) {
          setInspection(result);
          setComputedHash(hash);
          setSigStatus(sig);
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
  }, [jsonText, networkGraph]);

  const handleFetchUrl = async (targetUrl?: string) => {
    const url = targetUrl ?? urlInput;
    setUrlInput(url);
    setFetching(true);
    setFetchError(null);
    setSignBanner(null);
    try {
      const bundle = await fetchAgentBundle(url);
      setJsonText(JSON.stringify(bundle.manifest, null, 2));
      setNetworkGraph(bundle.networkGraph ?? null);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Failed to fetch manifest');
    } finally {
      setFetching(false);
    }
  };

  const handleSign = async () => {
    try {
      const parsed = JSON.parse(jsonText) as AgentManifest;
      const { signedManifest, keyPair } = await signManifest(parsed);
      setJsonText(JSON.stringify(signedManifest, null, 2));
      setSignBanner(`Signed with ECDSA P-256 (${keyPair.keyId}) + canonical SHA-256.`);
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

  return (
    <div className="space-y-5">
      {/* Centered Clean URL Search Card */}
      <div className="porcelain-card rounded-3xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A92A0]" />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste any Open Agentic Website URL (e.g. https://site.com)"
              className="w-full rounded-full border border-[#E2E2DC] bg-[#FAFAF8] py-2.5 pl-10 pr-4 font-mono text-xs text-[#0C0F14] focus:border-[#0C0F14] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={fetching}
            onClick={() => handleFetchUrl()}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0C0F14] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {fetching ? 'Auditing...' : 'Audit Live URL'}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#8A92A0]">Try live:</span>
          {QUICK_URLS.map((q) => (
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

        {fetchError && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
            {fetchError}
          </div>
        )}
      </div>

      {/* Two-Column Visual Report + JSON Signer */}
      <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Left: Manifest Editor & Signer */}
        <div className="porcelain-card flex flex-col rounded-3xl p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-[#0C0F14]">agent-manifest.json</span>
            <div className="flex items-center gap-1.5">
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
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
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
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              {signBanner}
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
            className="w-full flex-1 rounded-2xl border border-[#E6E6E1] bg-[#FAFAF8] p-4 font-mono text-xs leading-relaxed text-[#111827] focus:border-[#0C0F14] focus:bg-white focus:outline-none"
          />
          {parseError && (
            <p className="mt-2 font-mono text-xs text-rose-600">JSON Error: {parseError}</p>
          )}
        </div>

        {/* Right: Clean Visual Audit Report */}
        <div className="porcelain-card space-y-5 rounded-3xl p-5">
          {inspection ? (
            <>
              <div className="flex items-center gap-4">
                <TrustRing score={inspection.hygieneScore} verdict={ringVerdict} size={74} />
                <div>
                  <h3 className="text-base font-bold text-[#0C0F14]">Static Security Audit</h3>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    100% deterministic • immune to prompt injection
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <MiniCheck
                  label="WWAW MVP 0.3"
                  ok={inspection.wwawCompliant}
                  text={inspection.wwawCompliant ? 'Compliant' : 'Missing Fields'}
                />
                <MiniCheck
                  label="Signature"
                  ok={sigStatus === 'VALID'}
                  warn={sigStatus === 'MISSING'}
                  text={sigStatus}
                />
                <MiniCheck
                  label="Risk Integrity"
                  ok={!inspection.deceptiveRiskClaim}
                  text={
                    inspection.deceptiveRiskClaim
                      ? `Lie (${inspection.declaredRisk} → ${inspection.inferredRisk})`
                      : `${inspection.declaredRisk} verified`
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
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Zero issues — ready for production on the Open Agentic Web.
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
                        <div className="mt-0.5 text-[11px] opacity-90">{f.message}</div>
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
  text,
}: {
  label: string;
  ok: boolean;
  warn?: boolean;
  text: string;
}) {
  return (
    <div className="rounded-2xl border border-[#ECECE7] bg-[#FAFAF8] p-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A92A0]">
        {label}
      </div>
      <div className="mt-1 flex items-center gap-1.5 font-mono text-xs font-bold">
        {ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        ) : warn ? (
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
        ) : (
          <XCircle className="h-3.5 w-3.5 text-rose-600" />
        )}
        <span className={ok ? 'text-emerald-800' : warn ? 'text-amber-800' : 'text-rose-800'}>
          {text}
        </span>
      </div>
    </div>
  );
}
