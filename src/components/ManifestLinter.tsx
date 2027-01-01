import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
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
  ClipboardPaste,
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
import { Gatekeeper } from './Gatekeeper';
import { TRANSITION_ENTER, fadeUpVariants, staggerContainerVariants } from '../lib/motion';
import { useToast } from './Toast';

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

function formatAuditedTarget(manifestUrl: string, fallbackUrl: string): string {
  try {
    const parsed = new URL(manifestUrl);
    const cleanedPath = parsed.pathname
      .replace(/\/\.well-known\/agent-manifest\.json$/i, '')
      .replace(/\/agent-manifest\.json$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.host}${cleanedPath}`;
  } catch {
    return fallbackUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  }
}

export function ManifestLinter() {
  const { showToast } = useToast();
  const fetchSeqRef = useRef(0);
  const [urlInput, setUrlInput] = useState('https://montbaga.github.io/agent-customs/');
  const [loadedOrigin, setLoadedOrigin] = useState('https://example.org');
  const [auditedLabel, setAuditedLabel] = useState<string | null>('Sample manifest (local)');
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
  const [auditNonce, setAuditNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!jsonText.trim()) {
      setParseError(null);
      setInspection(null);
      setComputedHash('');
      setSigStatus('MISSING');
      setKeyPinStatus('UNCHECKED');
      return () => {
        cancelled = true;
      };
    }

    const analyze = async () => {
      try {
        const parsed = JSON.parse(jsonText) as AgentManifest;
        setParseError(null);
        const result = inspectManifest(parsed, networkGraph);
        const hash = await computeManifestHash(parsed);
        const verification = await verifyManifest(parsed, {
          origin: loadedOrigin || 'https://custom.local',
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
          setComputedHash('');
          setSigStatus('MISSING');
          setKeyPinStatus('UNCHECKED');
        }
      }
    };
    void analyze();
    return () => {
      cancelled = true;
    };
  }, [jsonText, loadedOrigin, networkGraph, wellKnownKeyJwk]);

  const handleFetchUrl = async (targetUrl?: string) => {
    const url = (targetUrl ?? urlInput).trim();
    if (!url) return;
    const reqId = ++fetchSeqRef.current;
    setUrlInput(url);
    setFetching(true);
    setFetchError(null);
    setSignBanner(null);
    setParseError(null);
    try {
      const bundle = await fetchAgentBundle(url);
      if (reqId !== fetchSeqRef.current) return;
      const targetLabel = formatAuditedTarget(bundle.manifestUrl, url);
      setLoadedOrigin(bundle.pinScope);
      setAuditedLabel(targetLabel);
      setWellKnownKeyJwk(bundle.wellKnownKeyJwk ?? null);
      setJsonText(JSON.stringify(bundle.manifest, null, 2));
      setNetworkGraph(bundle.networkGraph ?? null);
      setAuditNonce((n) => n + 1);
      showToast(`Audited ${targetLabel}`, 'success');
    } catch (err) {
      if (reqId !== fetchSeqRef.current) return;
      setJsonText('');
      setInspection(null);
      setComputedHash('');
      setSigStatus('MISSING');
      setKeyPinStatus('UNCHECKED');
      setNetworkGraph(null);
      setLoadedOrigin('');
      setWellKnownKeyJwk(null);
      setAuditedLabel(null);
      setParseError(null);
      setFetchError(
        err instanceof Error
          ? err.message
          : 'Failed to fetch manifest. Remote sites must serve Access-Control-Allow-Origin: *.'
      );
    } finally {
      if (reqId === fetchSeqRef.current) {
        setFetching(false);
      }
    }
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        setUrlInput(clip.trim());
        showToast('Pasted URL from clipboard', 'info');
      }
    } catch {
      showToast('Clipboard access blocked — paste with Ctrl+V', 'warn');
    }
  };

  const handleSign = async () => {
    try {
      const parsed = JSON.parse(jsonText) as AgentManifest;
      const { signedManifest, keyPair } = await signManifest(parsed);
      setJsonText(JSON.stringify(signedManifest, null, 2));
      setSignBanner(
        `Signed in-browser with ECDSA P-256 (${keyPair.keyId}). Publish the public JWK at /.well-known/agentgate-key.json or rely on TOFU key pinning.`
      );
      showToast(`Signed manifest (${keyPair.keyId})`, 'success');
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(jsonText);
    setCopied(true);
    showToast('Manifest JSON copied', 'success');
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
    showToast('Downloaded agent-manifest.json', 'info');
  };

  const ringVerdict = !inspection
    ? 'ALLOW'
    : inspection.hygieneScore >= 80
      ? 'ALLOW'
      : inspection.hygieneScore >= 50
        ? 'REQUIRE_HUMAN_APPROVAL'
        : 'BLOCK';

  const sigRowTone: 'ok' | 'warn' | 'bad' =
    sigStatus === 'INVALID' ||
    keyPinStatus === 'KEY_CHANGED' ||
    keyPinStatus === 'WELL_KNOWN_MISMATCH'
      ? 'bad'
      : sigStatus === 'MISSING'
        ? 'warn'
        : 'ok';

  const sigLabel =
    sigStatus === 'INVALID'
      ? 'Invalid signature'
      : keyPinStatus === 'WELL_KNOWN_MATCHED'
        ? 'Verified (.well-known)'
        : keyPinStatus === 'WELL_KNOWN_MISMATCH'
          ? 'Well-known mismatch'
          : keyPinStatus === 'KEY_CHANGED'
            ? 'KEY CHANGED!'
            : keyPinStatus === 'KEY_MATCHED'
              ? 'Key Pinned ✓'
              : sigStatus === 'VALID'
                ? 'Self-Signed'
                : 'Unsigned';

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="min-w-0 space-y-5"
    >
      {/* Big URL Field with Paste Button + Example Chips */}
      <motion.div variants={fadeUpVariants} className="porcelain-card min-w-0 rounded-3xl p-4 sm:p-6">
        <div className="mb-3">
          <h2 className="text-lg font-extrabold tracking-tight text-[#0C0F14]">
            Audit Any Open Agentic Website
          </h2>
          <p className="text-xs text-[#5A6270]">
            Fetch a live site&apos;s manifest and network graph directly from your browser, lint
            against WWAW MVP §3.3, and sign with Web Crypto ECDSA P-256.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex min-w-0 flex-1 items-center rounded-full border border-[#DCDCD5] bg-[#FAFAF8] transition focus-within:border-emerald-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-600/15">
            <Globe className="ml-4 h-4 w-4 shrink-0 text-[#8A92A0]" />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleFetchUrl();
              }}
              placeholder="https://montbaga.github.io/agent-customs/"
              className="w-full min-w-0 bg-transparent px-3 py-3 font-mono text-xs text-[#0C0F14] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handlePaste()}
              className="mr-1.5 inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E5E5E0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5A6270] transition hover:border-[#0C0F14] hover:text-[#0C0F14]"
              title="Paste URL from clipboard"
            >
              <ClipboardPaste className="h-3 w-3" />
              <span>Paste</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => void handleFetchUrl()}
            className="ag-btn inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#0C0F14] px-6 py-3 text-xs font-bold text-white hover:bg-emerald-700"
          >
            {fetching ? 'Auditing…' : 'Audit Live URL'}
          </button>
        </div>

        <div className="mt-3.5 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#5A6270]">Real WWAW sites:</span>
            {REAL_SITES.map((q) => (
              <button
                key={q.url}
                type="button"
                onClick={() => void handleFetchUrl(q.url)}
                className="ag-btn rounded-full border border-emerald-200 bg-emerald-50/75 px-3 py-1 text-[11px] font-semibold text-emerald-900 hover:border-emerald-500"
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
                onClick={() => void handleFetchUrl(q.url)}
                className="ag-btn rounded-full border border-[#E5E5E0] bg-white px-3 py-1 text-[11px] font-semibold text-[#374151] hover:border-[#0C0F14] hover:text-[#0C0F14]"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        {fetchError && (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50/75 p-4 text-center sm:flex-row sm:text-left">
            <Gatekeeper
              mood="alarmed"
              size={96}
              decorative={false}
              verdictLabel="Fetch or CORS Error"
              wobbleKey={fetchError}
              showAlertBang
            />
            <div className="min-w-0 text-xs text-rose-900">
              <div className="text-sm font-bold text-rose-950">Could not read remote manifest</div>
              <p className="mt-1 break-words leading-relaxed">{fetchError}</p>
            </div>
          </div>
        )}
      </motion.div>

      {/* Two-Column Visual Report + JSON Signer */}
      <motion.div
        variants={fadeUpVariants}
        className="grid min-w-0 gap-5 lg:grid-cols-[1.05fr_0.95fr]"
      >
        <div
          className={`porcelain-card flex min-w-0 flex-col rounded-3xl p-4 transition-opacity sm:p-5 ${
            fetching ? 'opacity-50' : 'opacity-100'
          }`}
          aria-busy={fetching}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-[#0C0F14]">agent-manifest.json</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={!jsonText.trim() || fetching}
                onClick={handleSign}
                className="ag-btn inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Sign (ECDSA)
              </button>
              <button
                type="button"
                disabled={!jsonText.trim() || fetching}
                onClick={() => void handleCopy()}
                className="ag-btn inline-flex items-center gap-1 rounded-full border border-[#E2E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] hover:border-[#0C0F14] disabled:opacity-40"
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
                disabled={!jsonText.trim() || fetching}
                onClick={handleDownload}
                className="ag-btn rounded-full border border-[#E2E2DC] bg-white p-1.5 text-[#374151] hover:border-[#0C0F14] disabled:opacity-40"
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
              const next = e.target.value;
              setJsonText(next);
              setSignBanner(null);
              if (next.trim()) {
                setFetchError(null);
                setAuditedLabel((prev) => prev ?? 'Custom pasted JSON');
              } else {
                setAuditedLabel(null);
              }
            }}
            placeholder="Nothing audited yet: enter a URL or pick a site above, or paste agent-manifest.json here."
            spellCheck={false}
            rows={18}
            className="w-full flex-1 rounded-2xl border border-[#E6E6E1] bg-[#FAFAF8] p-3.5 font-mono text-xs leading-relaxed text-[#111827] placeholder:font-sans placeholder:text-[#8A92A0] focus:border-[#0C0F14] focus:bg-white focus:outline-none sm:p-4"
          />
          {parseError && (
            <p className="mt-2 font-mono text-xs text-rose-600">JSON Error: {parseError}</p>
          )}
        </div>

        {/* Right: Skeleton while fetching, else Animated Check Rows + Findings */}
        <div className="porcelain-card min-w-0 space-y-4 rounded-3xl p-4 sm:p-5">
          {fetching ? (
            <div className="space-y-4 py-2" aria-busy="true">
              <div className="flex items-center gap-4">
                <div className="h-[74px] w-[74px] animate-pulse rounded-full bg-[#EFEFEB]" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-40 animate-pulse rounded bg-[#EFEFEB]" />
                  <div className="h-3 w-56 animate-pulse rounded bg-[#F4F4F0]" />
                </div>
              </div>
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-10 animate-pulse rounded-xl border border-[#EFEFEB] bg-[#FAFAF8]"
                />
              ))}
              <div className="h-16 animate-pulse rounded-2xl bg-[#F4F4F0]" />
            </div>
          ) : inspection ? (
            <>
              <div className="flex items-center gap-4">
                <TrustRing
                  score={inspection.hygieneScore}
                  verdict={ringVerdict}
                  size={74}
                  animKey={auditNonce}
                />
                <div className="min-w-0">
                  <h3 className="break-words text-base font-bold text-[#0C0F14]">
                    {auditedLabel ? `Audit of ${auditedLabel}` : 'Static Security Audit'}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    WWAW MVP §3.3 linter • non-LLM prompt-injection &amp; key-pinning check
                  </p>
                </div>
              </div>

              {/* 4 Animated Check Rows matching Live Shield */}
              <motion.div
                key={auditNonce}
                variants={staggerContainerVariants}
                initial="hidden"
                animate="visible"
                className="space-y-2"
              >
                <AuditCheckRow
                  label="WWAW MVP §3.3 schema"
                  detail={inspection.wwawCompliant ? 'Compliant' : 'Missing required fields'}
                  tone={inspection.wwawCompliant ? 'ok' : 'bad'}
                />
                <AuditCheckRow
                  label="Signature & key pin"
                  detail={sigLabel}
                  tone={sigRowTone}
                />
                <AuditCheckRow
                  label="Prompt-injection scan"
                  detail={
                    inspection.promptInjections.length === 0
                      ? 'Clean (0 hits)'
                      : `${inspection.promptInjections.length} threat(s)`
                  }
                  tone={inspection.promptInjections.length === 0 ? 'ok' : 'bad'}
                />
                <AuditCheckRow
                  label="Risk claim vs. tools"
                  detail={
                    inspection.deceptiveRiskClaim
                      ? `Mismatch (${inspection.declaredRisk} → ${inspection.inferredRisk})`
                      : `${inspection.declaredRisk} (${inspection.inferredRisk} inferred)`
                  }
                  tone={inspection.deceptiveRiskClaim ? 'bad' : 'ok'}
                />
              </motion.div>

              <div className="rounded-2xl border border-[#ECECE7] bg-[#FAFAF8] p-3 font-mono text-[11px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A92A0]">
                  Canonical SHA-256 Digest
                </div>
                <div className="mt-1 break-all text-[#0C0F14]">{computedHash}</div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8A92A0]">
                  Findings ({inspection.lintFindings.length})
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
                            ? 'border-rose-200 bg-rose-50/75 text-rose-900'
                            : f.severity === 'warning'
                              ? 'border-amber-200 bg-amber-50/75 text-amber-900'
                              : 'border-[#E5E5E0] bg-[#FAFAF8] text-[#374151]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                          <span className="font-bold">{f.code}</span>
                          <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] uppercase">
                            {f.severity}
                          </span>
                        </div>
                        <div className="mt-0.5 break-words text-[11px] opacity-90">{f.message}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E2E2DC] bg-[#FAFAF8] px-6 py-14 text-center">
              <Globe className="mb-3 h-7 w-7 text-[#9CA3AF]" />
              <p className="text-sm font-bold text-[#0C0F14]">
                {parseError ? 'Fix JSON syntax to see live audit metrics' : 'Nothing audited yet'}
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#6B7280]">
                {parseError
                  ? 'Correct the JSON syntax in the editor to re-run the WWAW §3.3 security audit.'
                  : 'Enter a URL or pick a site above, or paste any agent-manifest.json on the left.'}
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function AuditCheckRow({
  label,
  detail,
  tone,
}: {
  label: string;
  detail: string;
  tone: 'ok' | 'warn' | 'bad';
}) {
  return (
    <motion.div
      variants={fadeUpVariants}
      transition={TRANSITION_ENTER}
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECECE7] bg-[#FAFAF8] px-3 py-2 text-xs"
    >
      <div className="flex items-center gap-2 font-semibold text-[#0C0F14]">
        {tone === 'ok' ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        ) : tone === 'warn' ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
        ) : (
          <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
        )}
        <span>{label}</span>
      </div>
      <span
        className={`font-mono text-[11px] font-semibold ${
          tone === 'ok' ? 'text-emerald-800' : tone === 'warn' ? 'text-amber-800' : 'text-rose-800'
        }`}
      >
        {detail}
      </span>
    </motion.div>
  );
}
