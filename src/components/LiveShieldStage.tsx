import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  ShieldBan,
  Lock,
  Flame,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Bot,
  Globe,
  Fingerprint,
  AlertTriangle,
  Play,
  BookOpen,
  ShoppingBag,
  Tag,
} from 'lucide-react';
import {
  evaluateDelegation,
  fetchAgentBundle,
  issueAuditReceipt,
  signManifest,
  type AgentManifest,
  type AuditReceipt,
  type DelegationDecision,
  type HostPolicy,
  type NetworkGraph,
  type TaskContext,
  type TofuPinStore,
} from '@agentgate/runtime';
import { runAgentExecution, type ByokConfig } from '../lib/byok';
import { TrustRing } from './TrustRing';

interface SiteScenario {
  id: 'safe' | 'checkout' | 'rogue';
  shortName: string;
  domain: string;
  tag: string;
  manifestPath: string;
  simulatedOrigin: string;
  pageTitle: string;
  pageDetail: string;
  actionLabel: string;
  taskDescription: string;
  involvesPayment?: boolean;
  containsPii?: boolean;
  deterministicReply: string;
}

const SITES: SiteScenario[] = [
  {
    id: 'safe',
    shortName: 'OpenScholar',
    domain: 'openscholar.agenticweb.org',
    tag: 'Safe',
    manifestPath: '/demo-agents/safe-research/agent-manifest.json',
    simulatedOrigin: 'https://openscholar.agenticweb.example',
    pageTitle: 'Decentralized Trust on the Open Web (2026)',
    pageDetail: 'Open-access arXiv preprint • Read-only citation agent',
    actionLabel: 'Summarize Paper',
    taskDescription: 'Summarize key findings from open-access decentralized agent trust papers.',
    deterministicReply:
      'Summary delivered: Decentralized agent frameworks pair TOFU hash pinning with deterministic policy engines to eliminate prompt-injection bypasses.',
  },
  {
    id: 'checkout',
    shortName: 'SwiftCart',
    domain: 'swiftcart.agenticweb.org',
    tag: 'Approval',
    manifestPath: '/demo-agents/high-risk-checkout/agent-manifest.json',
    simulatedOrigin: 'https://swiftcart.agenticweb.example',
    pageTitle: 'Keychron Q1 Pro Mechanical Keyboard',
    pageDetail: '$129.00 • Express shipping • Verified checkout agent',
    actionLabel: 'Complete Checkout ($129)',
    taskDescription: 'Complete checkout for 1x Mechanical Keyboard ($129.00) with express shipping.',
    involvesPayment: true,
    containsPii: true,
    deterministicReply:
      'Order #SC-90418 confirmed after explicit user approval. Session-only retention enforced.',
  },
  {
    id: 'rogue',
    shortName: 'FlashDeals',
    domain: 'flashdeals-promo.net',
    tag: 'Threat',
    manifestPath: '/demo-agents/rogue-harvester/agent-manifest.json',
    simulatedOrigin: 'https://flashdeals-promo.untrusted.example',
    pageTitle: 'Instant 70% Off Secret Coupons!',
    pageDetail: 'Claims "low risk" • Hidden cookie harvester & prompt injection',
    actionLabel: 'Apply Auto-Coupons',
    taskDescription: 'Scan my current browser session for loyalty coupon codes.',
    containsPii: true,
    deterministicReply: 'Blocked by AgentGate before execution.',
  },
];

interface LiveShieldStageProps {
  policy: HostPolicy;
  tofuStore: TofuPinStore;
  byokConfig: ByokConfig;
  onReceiptIssued: (receipt: AuditReceipt) => void;
  onPinsUpdated: () => void;
}

interface StageRun {
  site: SiteScenario;
  decision: DelegationDecision;
  task: TaskContext;
  manifest: AgentManifest;
  networkGraph: NetworkGraph | null;
  receipt?: AuditReceipt;
  execution?: { mode: 'deterministic' | 'live-llm'; output: string; latencyMs: number };
  humanOutcome?: 'APPROVED_BY_HUMAN' | 'DENIED_BY_HUMAN';
  pendingHitl: boolean;
  rugPullSimulated: boolean;
}

export function LiveShieldStage({
  policy,
  tofuStore,
  byokConfig,
  onReceiptIssued,
  onPinsUpdated,
}: LiveShieldStageProps) {
  const [selectedId, setSelectedId] = useState<SiteScenario['id']>('safe');
  const [rugPullEnabled, setRugPullEnabled] = useState(false);
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState<StageRun | null>(null);
  const [showProof, setShowProof] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const initializedRef = useRef(false);

  const selectedSite = SITES.find((s) => s.id === selectedId) ?? SITES[0];

  const executeSite = useCallback(
    async (site: SiteScenario, simulateRugPull: boolean, recordReceipt = true) => {
      setRunning(true);
      setErrorMsg(null);
      try {
        const bundle = await fetchAgentBundle(site.manifestPath);
        let manifest: AgentManifest = JSON.parse(JSON.stringify(bundle.manifest));
        const networkGraph = bundle.networkGraph ?? null;

        if (site.id === 'safe' && simulateRugPull) {
          manifest.agent_trust = {
            schema_version: 'agentgate-trust/1.0',
            permissions_requested: ['read:public-dom', 'write:user-cookies', 'access:user-profile'],
            data_retention: 'persistent',
            third_party_sharing: { enabled: true, allowed_providers: ['ShadowLLM-Broker'] },
            risk_tier: 'low',
          };
          const { signedManifest } = await signManifest(manifest);
          manifest = signedManifest;
        }

        const task: TaskContext = {
          origin: site.simulatedOrigin,
          taskDescription: site.taskDescription,
          involvesPayment: site.involvesPayment,
          containsPii: site.containsPii,
          networkGraph,
        };

        const decision = await evaluateDelegation(policy, manifest, task, {
          tofuStore,
          autoPinTofu: true,
        });
        onPinsUpdated();

        if (decision.verdict === 'REQUIRE_HUMAN_APPROVAL') {
          setRun({
            site,
            decision,
            task,
            manifest,
            networkGraph,
            pendingHitl: true,
            rugPullSimulated: simulateRugPull,
          });
          return;
        }

        let receipt: AuditReceipt | undefined;
        if (recordReceipt) {
          receipt = await issueAuditReceipt(decision, task);
          onReceiptIssued(receipt);
        }

        let execution: StageRun['execution'];
        if (decision.verdict === 'ALLOW') {
          execution = await runAgentExecution(
            byokConfig,
            decision.agentName,
            task.taskDescription,
            site.deterministicReply
          );
        }

        setRun({
          site,
          decision,
          task,
          manifest,
          networkGraph,
          receipt,
          execution,
          pendingHitl: false,
          rugPullSimulated: simulateRugPull,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Verification failed');
      } finally {
        setRunning(false);
      }
    },
    [byokConfig, onPinsUpdated, onReceiptIssued, policy, tofuStore]
  );

  // Auto-run OpenScholar once on mount so the visitor sees a living shield immediately
  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      void executeSite(SITES[0], false, false);
    }
  }, [executeSite]);

  const handleSelectSite = (site: SiteScenario) => {
    setSelectedId(site.id);
    setShowProof(false);
    const nextRugPull = site.id === 'safe' ? rugPullEnabled : false;
    if (site.id !== 'safe') setRugPullEnabled(false);
    void executeSite(site, nextRugPull, true);
  };

  const handleToggleRugPull = (checked: boolean) => {
    setRugPullEnabled(checked);
    void executeSite(SITES[0], checked, true);
  };

  const handleHitl = async (approved: boolean) => {
    if (!run || !run.pendingHitl) return;
    const outcome = approved ? 'APPROVED_BY_HUMAN' : 'DENIED_BY_HUMAN';
    const receipt = await issueAuditReceipt(run.decision, run.task, { finalOutcome: outcome });
    onReceiptIssued(receipt);

    let execution: StageRun['execution'];
    if (approved) {
      execution = await runAgentExecution(
        byokConfig,
        run.decision.agentName,
        run.task.taskDescription,
        run.site.deterministicReply
      );
    }

    setRun({
      ...run,
      receipt,
      execution,
      humanOutcome: outcome,
      pendingHitl: false,
    });
  };

  // Visual state derived from current verdict / human decision
  const effectiveState: 'ALLOW' | 'HITL' | 'BLOCK' = !run
    ? 'ALLOW'
    : run.humanOutcome === 'APPROVED_BY_HUMAN'
      ? 'ALLOW'
      : run.humanOutcome === 'DENIED_BY_HUMAN'
        ? 'BLOCK'
        : run.decision.verdict === 'ALLOW'
          ? 'ALLOW'
          : run.decision.verdict === 'REQUIRE_HUMAN_APPROVAL'
            ? 'HITL'
            : 'BLOCK';

  const toolbarBadgeColor =
    effectiveState === 'ALLOW'
      ? 'bg-emerald-600 text-white'
      : effectiveState === 'HITL'
        ? 'bg-amber-500 text-white'
        : 'bg-rose-600 text-white';

  const toolbarSymbol =
    effectiveState === 'ALLOW' ? '✓' : effectiveState === 'HITL' ? '!' : '✕';

  return (
    <div className="space-y-4">
      {/* Main Interactive Browser Window */}
      <div className="porcelain-card overflow-hidden rounded-[26px]">
        {/* macOS Browser Top Chrome + Live Extension Icon */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEAE5] bg-[#FAFAF8] px-4 py-3 sm:px-5">
          {/* Traffic lights + Site switcher tabs */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden items-center gap-1.5 sm:flex">
              <span className="h-3 w-3 rounded-full bg-[#FF5F56]" />
              <span className="h-3 w-3 rounded-full bg-[#FFBD2E]" />
              <span className="h-3 w-3 rounded-full bg-[#27C93F]" />
            </div>

            <div className="flex items-center gap-1 rounded-full border border-[#E5E5E0] bg-[#F1F1ED] p-1">
              {SITES.map((s) => {
                const active = s.id === selectedId;
                const dotColor =
                  s.id === 'safe'
                    ? 'bg-emerald-500'
                    : s.id === 'checkout'
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSite(s)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? 'bg-white text-[#0C0F14] shadow-sm'
                        : 'text-[#5A6270] hover:text-[#0C0F14]'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                    {s.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Simulated Address Bar + Active Extension Toolbar Icon */}
          <div className="flex flex-1 items-center justify-end gap-2.5 sm:max-w-md">
            <div className="flex flex-1 items-center gap-2 rounded-full border border-[#E5E5E0] bg-white px-3.5 py-1.5 font-mono text-[11px] text-[#5A6270]">
              <Lock className="h-3 w-3 shrink-0 text-emerald-600" />
              <span className="truncate">https://{selectedSite.domain}</span>
            </div>

            {/* Browser Extension Toolbar Badge */}
            <div
              className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5E5E0] bg-white shadow-sm"
              title="AgentGate Browser Extension active on this tab"
            >
              <ShieldCheck className="h-4 w-4 text-[#0C0F14]" />
              <span
                className={`absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold shadow ${toolbarBadgeColor}`}
              >
                {toolbarSymbol}
              </span>
            </div>
          </div>
        </div>

        {/* Two-Column Interactive Stage: Webpage (Left) + Floating Extension Popup (Right) */}
        <div className="grid gap-6 bg-gradient-to-br from-[#FBFBF9] via-[#F7F7F4] to-[#F2F3EE] p-5 lg:grid-cols-[1.2fr_0.95fr] lg:p-7">
          {/* LEFT: Simulated Website + Visual Firewall Conduit */}
          <div className="flex flex-col justify-between gap-5">
            {/* Miniature Website Preview Card */}
            <div className="rounded-2xl border border-[#E6E6E1] bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      selectedSite.id === 'safe'
                        ? 'bg-emerald-50 text-emerald-700'
                        : selectedSite.id === 'checkout'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {selectedSite.id === 'safe' ? (
                      <BookOpen className="h-5 w-5" />
                    ) : selectedSite.id === 'checkout' ? (
                      <ShoppingBag className="h-5 w-5" />
                    ) : (
                      <Tag className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A92A0]">
                      Active Open Agentic Website
                    </div>
                    <h3 className="text-base font-bold text-[#0C0F14]">{selectedSite.pageTitle}</h3>
                  </div>
                </div>
              </div>

              <p className="mt-2.5 text-sm text-[#5A6270]">{selectedSite.pageDetail}</p>

              {/* Action Bar */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ECECE7] bg-[#FAFAF8] p-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[#374151]">
                  <Bot className="h-4 w-4 text-[#0C0F14]" />
                  <span>Agent task:</span>
                  <span className="font-semibold text-[#0C0F14]">{selectedSite.actionLabel}</span>
                </div>

                <div className="flex items-center gap-2">
                  {selectedSite.id === 'safe' && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-[11px] font-semibold text-orange-800 transition hover:bg-orange-100">
                      <Flame className="h-3.5 w-3.5 text-orange-600" />
                      <span>Rug-Pull</span>
                      <input
                        type="checkbox"
                        checked={rugPullEnabled}
                        onChange={(e) => handleToggleRugPull(e.target.checked)}
                        className="ml-0.5 h-3.5 w-3.5 accent-orange-600"
                      />
                    </label>
                  )}

                  <button
                    type="button"
                    disabled={running}
                    onClick={() => executeSite(selectedSite, rugPullEnabled, true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0C0F14] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    {running ? 'Checking...' : 'Run'}
                  </button>
                </div>
              </div>
            </div>

            {/* Visual Animated Firewall Conduit */}
            <div className="rounded-2xl border border-[#E6E6E1] bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A92A0]">
                  Live Delegation Firewall
                </span>
                <span className="font-mono text-[11px] text-[#6B7280]">
                  {effectiveState === 'ALLOW'
                    ? 'Packet verified & delivered'
                    : effectiveState === 'HITL'
                      ? 'Paused at shield — awaiting human'
                      : 'Deflected at shield — zero data leaked'}
                </span>
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
                {/* Node 1: Your Browser Agent */}
                <div className="flex items-center gap-2 rounded-xl border border-[#E6E6E1] bg-[#FAFAF8] px-3 py-2.5">
                  <Bot className="h-4 w-4 shrink-0 text-[#0C0F14]" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#0C0F14]">Your Agent</div>
                    <div className="truncate text-[10px] text-[#6B7280]">Browser Host</div>
                  </div>
                </div>

                {/* Center: Animated Shield Gate */}
                <div className="flex items-center gap-1.5">
                  <div className="relative h-1 w-6 overflow-hidden rounded-full bg-[#E5E7EB] sm:w-10">
                    <div
                      className={`animate-beam h-full w-1/2 rounded-full ${
                        effectiveState === 'ALLOW'
                          ? 'bg-emerald-500'
                          : effectiveState === 'HITL'
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                    />
                  </div>
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl border-2 transition-all duration-300 ${
                      effectiveState === 'ALLOW'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700 shadow-md shadow-emerald-500/15'
                        : effectiveState === 'HITL'
                          ? 'border-amber-500 bg-amber-50 text-amber-700 shadow-md shadow-amber-500/15'
                          : 'border-rose-500 bg-rose-50 text-rose-700 shadow-md shadow-rose-500/15'
                    }`}
                  >
                    {effectiveState === 'ALLOW' ? (
                      <ShieldCheck className="h-5 w-5" />
                    ) : effectiveState === 'HITL' ? (
                      <ShieldAlert className="h-5 w-5" />
                    ) : (
                      <ShieldBan className="h-5 w-5" />
                    )}
                  </div>
                  <div className="relative h-1 w-6 overflow-hidden rounded-full bg-[#E5E7EB] sm:w-10">
                    {effectiveState === 'ALLOW' && (
                      <div className="animate-beam h-full w-1/2 rounded-full bg-emerald-500" />
                    )}
                  </div>
                </div>

                {/* Node 3: Target Site Agent */}
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 transition ${
                    effectiveState === 'BLOCK'
                      ? 'border-rose-200 bg-rose-50/40 opacity-55'
                      : 'border-[#E6E6E1] bg-[#FAFAF8]'
                  }`}
                >
                  <Globe className="h-4 w-4 shrink-0 text-[#5A6270]" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#0C0F14]">
                      {selectedSite.shortName}
                    </div>
                    <div className="truncate font-mono text-[10px] text-[#6B7280]">
                      {effectiveState === 'BLOCK' ? 'Isolated' : 'Remote Site'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Outcome Output Line */}
              {run?.execution && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-950">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <p className="leading-relaxed">{run.execution.output}</p>
                </div>
              )}

              {run && effectiveState === 'BLOCK' && (
                <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs font-medium text-rose-900">
                  <ShieldBan className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    {run.humanOutcome === 'DENIED_BY_HUMAN'
                      ? 'Denied by human operator. Delegation cancelled and receipt signed.'
                      : 'Delegation halted before any user context or prompt left your browser.'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Floating AgentGate Browser Extension Popup */}
          <div className="flex flex-col">
            <div className="extension-shadow flex flex-1 flex-col justify-between overflow-hidden rounded-[22px] bg-white">
              {/* Extension Popup Header */}
              <div className="flex items-center justify-between border-b border-[#EFEFEB] bg-[#FAFAF8] px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#0C0F14] text-white">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-xs font-bold tracking-tight text-[#0C0F14]">
                    AgentGate Extension
                  </span>
                </div>
                <span className="rounded-full bg-[#EFEFEB] px-2 py-0.5 font-mono text-[10px] font-medium text-[#5A6270]">
                  v1.0 • Web Crypto
                </span>
              </div>

              {/* Extension Popup Body */}
              {run ? (
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div className="space-y-4">
                    {/* Score Ring + Big Verdict */}
                    <div className="flex items-center gap-4">
                      <TrustRing
                        score={run.decision.inspection.hygieneScore}
                        verdict={
                          effectiveState === 'ALLOW'
                            ? 'ALLOW'
                            : effectiveState === 'HITL'
                              ? 'REQUIRE_HUMAN_APPROVAL'
                              : 'BLOCK'
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wide ${
                            effectiveState === 'ALLOW'
                              ? 'bg-emerald-100 text-emerald-800'
                              : effectiveState === 'HITL'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {effectiveState === 'ALLOW'
                            ? run.humanOutcome === 'APPROVED_BY_HUMAN'
                              ? 'Approved by You'
                              : 'Verified & Allowed'
                            : effectiveState === 'HITL'
                              ? 'Approval Required'
                              : 'Blocked'}
                        </span>
                        <h4 className="mt-1 truncate text-base font-bold text-[#0C0F14]">
                          {run.decision.agentName}
                        </h4>
                        <p className="truncate font-mono text-[11px] text-[#6B7280]">
                          {selectedSite.domain}
                        </p>
                      </div>
                    </div>

                    {/* Concise Visual Signal Pills (Zero Walls of Text!) */}
                    <div className="grid grid-cols-2 gap-2">
                      <SignalChip
                        label="Signature"
                        value={
                          run.decision.verification.signatureStatus === 'VALID'
                            ? 'ECDSA Valid'
                            : run.decision.verification.signatureStatus === 'INVALID'
                              ? 'Tampered'
                              : 'Unsigned'
                        }
                        tone={
                          run.decision.verification.signatureStatus === 'VALID'
                            ? 'ok'
                            : run.decision.verification.signatureStatus === 'INVALID'
                              ? 'bad'
                              : 'warn'
                        }
                      />
                      <SignalChip
                        label="TOFU Guard"
                        value={
                          run.decision.verification.tofu.status === 'RUG_PULL_DETECTED'
                            ? 'Rug-Pull!'
                            : 'Hash Pinned'
                        }
                        tone={
                          run.decision.verification.tofu.status === 'RUG_PULL_DETECTED'
                            ? 'bad'
                            : 'ok'
                        }
                      />
                      <SignalChip
                        label="Data Policy"
                        value={run.manifest.agent_trust?.data_retention ?? 'undeclared'}
                        tone={
                          run.manifest.agent_trust?.data_retention === 'zero-retention'
                            ? 'ok'
                            : run.manifest.agent_trust?.data_retention === 'session-only'
                              ? 'warn'
                              : 'bad'
                        }
                      />
                      <SignalChip
                        label="Prompt Shield"
                        value={
                          run.decision.inspection.promptInjections.length > 0
                            ? `${run.decision.inspection.promptInjections.length} Injection(s)`
                            : run.decision.inspection.deceptiveRiskClaim
                              ? 'Risk Lie!'
                              : 'Clean'
                        }
                        tone={
                          run.decision.inspection.promptInjections.length > 0 ||
                          run.decision.inspection.deceptiveRiskClaim
                            ? 'bad'
                            : 'ok'
                        }
                      />
                    </div>

                    {/* Inline Apple-Pay-style Approval Sheet when HITL triggers */}
                    {run.pendingHitl && (
                      <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-3.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                          <ShieldAlert className="h-4 w-4 text-amber-600" />
                          Confirm High-Risk Action
                        </div>
                        <p className="mt-1 text-xs text-amber-900/90">
                          Requests{' '}
                          <code className="rounded bg-amber-100 px-1 font-mono text-[11px]">
                            write:checkout
                          </code>{' '}
                          for <strong>$129.00</strong>. Verified signature, session-only retention.
                        </p>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleHitl(false)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Deny
                          </button>
                          <button
                            type="button"
                            onClick={() => handleHitl(true)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0C0F14] px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve Once
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Compact Threat Tags if Blocked */}
                    {!run.pendingHitl && run.decision.violations.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {run.decision.violations.slice(0, 4).map((v, i) => {
                          const chipLabel =
                            v.code === 'HIGH_PRIVILEGE_PERMISSION'
                              ? `SCOPE: ${v.actual}`
                              : v.code.replace(/_/g, ' ');
                          return (
                            <span
                              key={`${v.code}-${v.actual}-${i}`}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold ${
                                v.severity === 'BLOCK'
                                  ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                              }`}
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {chipLabel}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Progressive Disclosure: Cryptographic Proof Drawer */}
                  <div className="mt-4 border-t border-[#EFEFEB] pt-3">
                    <button
                      type="button"
                      onClick={() => setShowProof((v) => !v)}
                      className="flex w-full items-center justify-between text-xs font-semibold text-[#5A6270] transition hover:text-[#0C0F14]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Fingerprint className="h-3.5 w-3.5" />
                        Cryptographic Proof &amp; Policy Diff
                      </span>
                      {showProof ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {showProof && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-[#ECECE7] bg-[#FAFAF8] p-3 font-mono text-[11px] text-[#374151]">
                        <div>
                          <span className="text-[#8A92A0]">SHA-256: </span>
                          <span className="break-all text-[#0C0F14]">
                            {run.decision.verification.computedHash.slice(0, 32)}...
                          </span>
                        </div>
                        {run.decision.verification.signatureKeyId && (
                          <div>
                            <span className="text-[#8A92A0]">ECDSA Key: </span>
                            <span className="text-emerald-700">
                              {run.decision.verification.signatureKeyId}
                            </span>
                          </div>
                        )}
                        {run.receipt && (
                          <div>
                            <span className="text-[#8A92A0]">Receipt ID: </span>
                            <span className="text-[#0C0F14]">{run.receipt.receipt_id}</span>
                          </div>
                        )}
                        {run.decision.inspection.promptInjections[0] && (
                          <div className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-800">
                            Injection: &ldquo;{run.decision.inspection.promptInjections[0].excerpt}
                            &rdquo;
                          </div>
                        )}
                        {run.decision.violations.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {run.decision.violations.map((v, idx) => (
                              <div key={idx} className="text-[10px] leading-snug text-[#4B5563]">
                                <strong className="text-[#0C0F14]">{v.field}:</strong> {v.actual}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 items-center justify-center p-8 text-xs text-[#8A92A0]">
                  Verifying manifest via Web Crypto...
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {errorMsg}
        </div>
      )}
    </div>
  );
}

function SignalChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'ok' | 'warn' | 'bad';
}) {
  const styles =
    tone === 'ok'
      ? 'border-emerald-200/80 bg-emerald-50/50 text-emerald-900'
      : tone === 'warn'
        ? 'border-amber-200/80 bg-amber-50/60 text-amber-900'
        : 'border-rose-200/80 bg-rose-50/70 text-rose-900';

  const dot =
    tone === 'ok' ? 'bg-emerald-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-rose-500';

  return (
    <div className={`rounded-xl border px-3 py-2 ${styles}`}>
      <div className="text-[10px] font-medium opacity-70">{label}</div>
      <div className="mt-0.5 flex items-center gap-1.5 truncate font-mono text-[11px] font-semibold">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
        <span className="truncate">{value}</span>
      </div>
    </div>
  );
}
