import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
  Loader2,
  ArrowRightLeft,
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
  type KeyPinStatus,
  type NetworkGraph,
  type TaskContext,
  type TofuPinStore,
} from '@agentgate/runtime';
import { TrustRing } from './TrustRing';
import { Gatekeeper, type GatekeeperMood } from './Gatekeeper';
import {
  SPRING_BADGE,
  TRANSITION_ENTER,
  TRANSITION_STATE,
  blockShakeKeyframes,
  prefersReducedMotion,
  verdictSpringVariants,
} from '../lib/motion';
import { useToast } from './Toast';

interface SiteScenario {
  id: 'safe' | 'checkout' | 'rogue';
  shortName: string;
  domain: string;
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
    manifestPath: '/demo-agents/safe-research/agent-manifest.json',
    simulatedOrigin: 'https://openscholar.agenticweb.example',
    pageTitle: 'Decentralized Trust on the Open Web (2026)',
    pageDetail: 'Open-access arXiv preprint • Read-only citation agent',
    actionLabel: 'Summarize Paper',
    taskDescription: 'Summarize key findings from open-access decentralized agent trust papers.',
    deterministicReply:
      'Summary delivered: Decentralized agent frameworks pair TOFU hash & key pinning with deterministic policy engines to eliminate prompt-injection bypasses.',
  },
  {
    id: 'checkout',
    shortName: 'SwiftCart',
    domain: 'swiftcart.agenticweb.org',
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

function formatSignatureChip(
  sigStatus: 'VALID' | 'INVALID' | 'MISSING',
  keyPinStatus: KeyPinStatus
): { text: string; title: string; tone: 'ok' | 'warn' | 'bad' } {
  if (sigStatus === 'INVALID') {
    return {
      text: 'Broken Sig',
      title: 'ECDSA signature failed verification — payload altered after signing.',
      tone: 'bad',
    };
  }
  if (keyPinStatus === 'KEY_CHANGED') {
    return {
      text: 'KEY CHANGED!',
      title: 'Signing key differs from the TOFU-pinned publisher key for this origin.',
      tone: 'bad',
    };
  }
  if (keyPinStatus === 'WELL_KNOWN_MISMATCH') {
    return {
      text: 'Key Mismatch',
      title: 'Manifest key does not match /.well-known/agentgate-key.json.',
      tone: 'bad',
    };
  }
  if (sigStatus === 'MISSING') {
    return {
      text: 'Unsigned',
      title: 'No ECDSA P-256 signature present on manifest.',
      tone: 'warn',
    };
  }
  if (keyPinStatus === 'WELL_KNOWN_MATCHED') {
    return {
      text: 'Verified ✓',
      title: 'Verified against out-of-band /.well-known/agentgate-key.json.',
      tone: 'ok',
    };
  }
  if (keyPinStatus === 'KEY_MATCHED') {
    return {
      text: 'Key Pinned ✓',
      title: 'Matches TOFU-pinned ECDSA P-256 publisher key.',
      tone: 'ok',
    };
  }
  if (keyPinStatus === 'FIRST_USE_PINNED') {
    return {
      text: 'Pinned ✓',
      title: 'Self-signed manifest verified; signing key TOFU-pinned for future continuity.',
      tone: 'ok',
    };
  }
  return {
    text: 'Self-Signed',
    title: 'Signature verifies embedded key only; pin key for continuity.',
    tone: 'warn',
  };
}

function formatRetentionShort(retention?: string): {
  text: string;
  title: string;
  tone: 'ok' | 'warn' | 'bad';
} {
  if (retention === 'zero-retention') {
    return { text: 'Zero', title: 'data_retention: zero-retention', tone: 'ok' };
  }
  if (retention === 'session-only') {
    return { text: 'Session', title: 'data_retention: session-only', tone: 'warn' };
  }
  if (retention === 'persistent') {
    return { text: 'Persistent', title: 'data_retention: persistent', tone: 'bad' };
  }
  return { text: 'Undeclared', title: 'No data_retention declared', tone: 'warn' };
}

function shortFp(id?: string): string {
  if (!id) return 'none';
  return id.replace(/^agk_/, '').slice(0, 8);
}

type CheckStepStatus = 'pending' | 'running' | 'pass' | 'warn' | 'fail';

interface ScanCheckRow {
  id: string;
  label: string;
  status: CheckStepStatus;
  detail: string;
}

function buildCheckRows(decision: DelegationDecision, revealedCount: number): ScanCheckRow[] {
  const hashOk =
    decision.verification.hashMatchesDeclared !== false &&
    decision.verification.tofu.status !== 'RUG_PULL_DETECTED';
  const keyOk =
    decision.verification.signatureStatus === 'VALID' &&
    decision.verification.keyPinStatus !== 'KEY_CHANGED' &&
    decision.verification.keyPinStatus !== 'WELL_KNOWN_MISMATCH';
  const keyWarn = decision.verification.signatureStatus === 'MISSING';
  const promptOk =
    decision.inspection.promptInjections.length === 0 && !decision.inspection.deceptiveRiskClaim;
  const policyStatus: CheckStepStatus =
    decision.verdict === 'ALLOW'
      ? 'pass'
      : decision.verdict === 'REQUIRE_HUMAN_APPROVAL'
        ? 'warn'
        : 'fail';

  const finalRows: Array<{ id: string; label: string; final: CheckStepStatus; detail: string }> = [
    {
      id: 'hash',
      label: 'Manifest hash',
      final: hashOk ? 'pass' : 'fail',
      detail: hashOk
        ? `SHA-256 ${decision.verification.computedHash.slice(0, 8)}…`
        : decision.verification.tofu.status === 'RUG_PULL_DETECTED'
          ? 'TOFU hash drift'
          : 'Hash mismatch',
    },
    {
      id: 'sig',
      label: 'Signature & key pin',
      final: keyOk ? 'pass' : keyWarn ? 'warn' : 'fail',
      detail:
        decision.verification.keyPinStatus === 'KEY_CHANGED'
          ? 'KEY CHANGED'
          : keyOk
            ? `ECDSA ${shortFp(decision.verification.signatureKeyId)}`
            : keyWarn
              ? 'Unsigned'
              : 'Invalid key',
    },
    {
      id: 'prompt',
      label: 'Prompt-injection scan',
      final: promptOk ? 'pass' : 'fail',
      detail: promptOk
        ? '0 threats'
        : decision.inspection.promptInjections.length > 0
          ? `${decision.inspection.promptInjections.length} injection hit(s)`
          : 'Deceptive risk claim',
    },
    {
      id: 'policy',
      label: 'Delegation policy',
      final: policyStatus,
      detail:
        decision.verdict === 'ALLOW'
          ? 'Within policy'
          : decision.verdict === 'REQUIRE_HUMAN_APPROVAL'
            ? 'Needs approval'
            : `${decision.violations.filter((v) => v.severity === 'BLOCK').length} violation(s)`,
    },
  ];

  return finalRows.map((row, idx) => {
    if (idx < revealedCount) {
      return { id: row.id, label: row.label, status: row.final, detail: row.detail };
    }
    if (idx === revealedCount) {
      return { id: row.id, label: row.label, status: 'running', detail: 'Checking…' };
    }
    return { id: row.id, label: row.label, status: 'pending', detail: 'Queued' };
  });
}

function useTypedText(target: string) {
  const [text, setText] = useState(target);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setText(target);
      return;
    }
    setText('');
    let i = 0;
    const id = window.setInterval(() => {
      i += 2;
      if (i >= target.length) {
        setText(target);
        window.clearInterval(id);
      } else {
        setText(target.slice(0, i));
      }
    }, 16);
    return () => window.clearInterval(id);
  }, [target]);

  return text;
}

interface LiveShieldStageProps {
  policy: HostPolicy;
  tofuStore: TofuPinStore;
  onReceiptIssued: (receipt: AuditReceipt) => void;
  onPinsUpdated: () => void;
  rogueTriggerNonce?: number;
}

interface StageRun {
  runSeq: number;
  site: SiteScenario;
  decision: DelegationDecision;
  task: TaskContext;
  manifest: AgentManifest;
  networkGraph: NetworkGraph | null;
  receipt?: AuditReceipt;
  executionOutput?: string;
  humanOutcome?: 'APPROVED_BY_HUMAN' | 'DENIED_BY_HUMAN';
  pendingHitl: boolean;
  rugPullSimulated: boolean;
}

export function LiveShieldStage({
  policy,
  tofuStore,
  onReceiptIssued,
  onPinsUpdated,
  rogueTriggerNonce = 0,
}: LiveShieldStageProps) {
  const { showToast } = useToast();
  const [selectedId, setSelectedId] = useState<SiteScenario['id']>('safe');
  const [rugPullEnabled, setRugPullEnabled] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanStep, setScanStep] = useState(4);
  const [pendingDecision, setPendingDecision] = useState<DelegationDecision | null>(null);
  const [run, setRun] = useState<StageRun | null>(null);
  const [showProof, setShowProof] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initializedRef = useRef(false);
  const runSeqRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const selectedSite = SITES.find((s) => s.id === selectedId) ?? SITES[0];
  const typedDomain = useTypedText(selectedSite.domain);

  const clearTimers = () => {
    for (const t of timersRef.current) window.clearTimeout(t);
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  const executeSite = useCallback(
    async (
      site: SiteScenario,
      simulateRugPull: boolean,
      recordReceipt = true,
      animateScan = true
    ) => {
      clearTimers();
      const seq = ++runSeqRef.current;
      setErrorMsg(null);
      const shouldAnimate = animateScan && !prefersReducedMotion();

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
          wellKnownKeyJwk: null,
          networkGraph,
        };

        const decision = await evaluateDelegation(policy, manifest, task, {
          tofuStore,
          autoPinTofu: true,
        });
        if (seq !== runSeqRef.current) return;
        onPinsUpdated();

        const finalize = async () => {
          if (seq !== runSeqRef.current) return;
          setScanning(false);
          setScanStep(4);

          if (decision.verdict === 'REQUIRE_HUMAN_APPROVAL') {
            setRun({
              runSeq: seq,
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
            if (seq !== runSeqRef.current) return;
            onReceiptIssued(receipt);
            showToast(
              decision.verdict === 'BLOCK'
                ? `Blocked ${site.shortName} · receipt signed`
                : `Allowed ${site.shortName} · receipt signed`,
              decision.verdict === 'BLOCK' ? 'warn' : 'success'
            );
          }

          setRun({
            runSeq: seq,
            site,
            decision,
            task,
            manifest,
            networkGraph,
            receipt,
            executionOutput: decision.verdict === 'ALLOW' ? site.deterministicReply : undefined,
            pendingHitl: false,
            rugPullSimulated: simulateRugPull,
          });
        };

        if (!shouldAnimate) {
          setPendingDecision(decision);
          await finalize();
          return;
        }

        setPendingDecision(decision);
        setScanning(true);
        setScanStep(0);

        timersRef.current = [
          window.setTimeout(() => setScanStep(1), 260),
          window.setTimeout(() => setScanStep(2), 540),
          window.setTimeout(() => setScanStep(3), 820),
          window.setTimeout(() => setScanStep(4), 1060),
          window.setTimeout(() => {
            void finalize();
          }, 1200),
        ];
      } catch (err) {
        setScanning(false);
        setErrorMsg(err instanceof Error ? err.message : 'Verification failed');
      }
    },
    [onPinsUpdated, onReceiptIssued, policy, showToast, tofuStore]
  );

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      void executeSite(SITES[0], false, false, false);
    }
  }, [executeSite]);

  useEffect(() => {
    if (rogueTriggerNonce > 0) {
      setSelectedId('rogue');
      setRugPullEnabled(false);
      setShowProof(false);
      void executeSite(SITES[2], false, true, true);
    }
  }, [rogueTriggerNonce, executeSite]);

  const handleSelectSite = (site: SiteScenario) => {
    setSelectedId(site.id);
    setShowProof(false);
    const nextRugPull = site.id === 'safe' ? rugPullEnabled : false;
    if (site.id !== 'safe') setRugPullEnabled(false);
    void executeSite(site, nextRugPull, true, true);
  };

  const handleToggleRugPull = (checked: boolean) => {
    setRugPullEnabled(checked);
    void executeSite(SITES[0], checked, true, true);
  };

  const handleHitl = async (approved: boolean) => {
    if (!run || !run.pendingHitl) return;
    const outcome = approved ? 'APPROVED_BY_HUMAN' : 'DENIED_BY_HUMAN';
    const receipt = await issueAuditReceipt(run.decision, run.task, { finalOutcome: outcome });
    onReceiptIssued(receipt);
    showToast(
      approved ? 'Approved once · signed receipt saved' : 'Delegation denied · signed receipt saved',
      approved ? 'success' : 'warn'
    );

    setRun({
      ...run,
      receipt,
      executionOutput: approved ? run.site.deterministicReply : undefined,
      humanOutcome: outcome,
      pendingHitl: false,
    });
  };

  const effectiveState: 'SCANNING' | 'ALLOW' | 'HITL' | 'BLOCK' = scanning
    ? 'SCANNING'
    : !run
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

  // Strict verdict -> Gatekeeper mood mapping (NEVER calm on anything other than ALLOWED)
  const isKeyChanged =
    !scanning &&
    Boolean(
      run &&
        (run.decision.verification.keyPinStatus === 'KEY_CHANGED' ||
          run.decision.verification.keyPinStatus === 'WELL_KNOWN_MISMATCH' ||
          run.rugPullSimulated)
    );

  const gatekeeperMood: GatekeeperMood = scanning
    ? 'approval'
    : effectiveState === 'ALLOW'
      ? 'calm'
      : effectiveState === 'HITL'
        ? 'approval'
        : isKeyChanged
          ? 'alarmed'
          : 'blocked';

  const toolbarBadgeColor =
    effectiveState === 'SCANNING'
      ? 'bg-[#0C0F14] text-white'
      : effectiveState === 'ALLOW'
        ? 'bg-emerald-600 text-white'
        : effectiveState === 'HITL'
          ? 'bg-amber-500 text-white'
          : 'bg-rose-600 text-white';

  const toolbarSymbol =
    effectiveState === 'SCANNING'
      ? '·'
      : effectiveState === 'ALLOW'
        ? '✓'
        : effectiveState === 'HITL'
          ? '!'
          : '✕';

  const sigChip = run
    ? formatSignatureChip(
        run.decision.verification.signatureStatus,
        run.decision.verification.keyPinStatus
      )
    : { text: 'Checking', title: 'Verifying signature', tone: 'warn' as const };

  const retentionChip = formatRetentionShort(run?.manifest.agent_trust?.data_retention);
  const activeCheckRows = pendingDecision ? buildCheckRows(pendingDecision, scanStep) : [];

  const keyChangedDiff =
    !scanning &&
    run &&
    (run.decision.verification.keyPinStatus === 'KEY_CHANGED' ||
      (run.rugPullSimulated && run.decision.verification.previousKeyId));

  return (
    <div id="workbench" className="min-w-0 scroll-mt-24 space-y-3">
      {/* Clear separation label for the zero-key workbench */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#5A6270]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#0C0F14]" />
          Zero-Key Deterministic Workbench (simulated peer delegation)
        </span>
        <a
          href="#assistant"
          className="font-mono text-[11px] font-semibold text-emerald-700 hover:underline"
        >
          Jump to Live Model Chat ↓
        </a>
      </div>

      {/* Main Interactive Browser Window */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={TRANSITION_ENTER}
        className="porcelain-card min-w-0 overflow-hidden rounded-[22px] sm:rounded-[26px]"
      >
        {/* Browser Top Chrome + Sliding Site Pills + Typed URL Bar */}
        <div className="flex flex-col gap-2.5 border-b border-[#EAEAE5] bg-[#FAFAF8] px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <div className="hidden items-center gap-1.5 sm:flex">
              <span className="h-3 w-3 rounded-full bg-[#FF5F56]" />
              <span className="h-3 w-3 rounded-full bg-[#FFBD2E]" />
              <span className="h-3 w-3 rounded-full bg-[#27C93F]" />
            </div>

            <div className="flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-[#E5E5E0] bg-[#F1F1ED] p-1 sm:rounded-full">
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
                    className={`relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors sm:px-3 ${
                      active ? 'text-[#0C0F14]' : 'text-[#5A6270] hover:text-[#0C0F14]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="workbench-site-pill"
                        transition={SPRING_BADGE}
                        className="absolute inset-0 rounded-full bg-white shadow-sm"
                      />
                    )}
                    <span className={`relative z-10 h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />
                    <span className="relative z-10">{s.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-md sm:justify-end">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-[#E5E5E0] bg-white px-3 py-1.5 font-mono text-[11px] text-[#5A6270]">
              <Lock className="h-3 w-3 shrink-0 text-emerald-600" />
              <span className="truncate">https://{typedDomain}</span>
            </div>

            <div
              className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5E5E0] bg-white shadow-sm"
              title="AgentGate Browser Extension active on this tab"
            >
              <ShieldCheck className="h-4 w-4 text-[#0C0F14]" />
              <motion.span
                key={effectiveState}
                initial={{ scale: 0.75 }}
                animate={{ scale: 1 }}
                transition={SPRING_BADGE}
                className={`absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold shadow ${toolbarBadgeColor}`}
              >
                {toolbarSymbol}
              </motion.span>
            </div>
          </div>
        </div>

        {/* Two-Column Stage: Demo Site Card (Left) + AgentGate Extension Panel with Gatekeeper (Right) */}
        <div className="grid min-w-0 gap-4 bg-gradient-to-br from-[#FBFBF9] via-[#F7F7F4] to-[#F2F3EE] p-3.5 sm:gap-5 sm:p-5 lg:grid-cols-[1.08fr_1.07fr] lg:gap-6 lg:p-7">
          {/* LEFT: Crossfading Website Card + Live Outcome Feed (compact on mobile so verdict appears quickly!) */}
          <div className="flex min-w-0 flex-col justify-between gap-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedSite.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={TRANSITION_STATE}
                className="min-w-0 rounded-2xl border border-[#E6E6E1] bg-white p-4 shadow-sm sm:p-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11 ${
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
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A92A0]">
                      Demo Scenario Site
                    </div>
                    <h3 className="break-words text-sm font-bold text-[#0C0F14] sm:text-base">
                      {selectedSite.pageTitle}
                    </h3>
                  </div>
                </div>

                <p className="mt-2 text-xs text-[#5A6270] sm:text-sm">{selectedSite.pageDetail}</p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#ECECE7] bg-[#FAFAF8] p-3">
                  <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#374151]">
                    <Bot className="h-4 w-4 shrink-0 text-[#0C0F14]" />
                    <span className="truncate font-semibold text-[#0C0F14]">
                      {selectedSite.actionLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedSite.id === 'safe' && (
                      <label className="ag-btn inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-[11px] font-semibold text-orange-800 hover:bg-orange-100">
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
                      disabled={scanning}
                      onClick={() => executeSite(selectedSite, rugPullEnabled, true, true)}
                      className="ag-btn inline-flex items-center gap-1.5 rounded-full bg-[#0C0F14] px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {scanning ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Play className="h-3 w-3 fill-current" />
                      )}
                      {scanning ? 'Scanning…' : 'Simulate'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Live Delegation Result Card (appears right below site card) */}
            <div className="min-w-0 rounded-2xl border border-[#E6E6E1] bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A92A0]">
                  Delegation Outcome
                </span>
                <span className="font-mono text-[10px] text-[#6B7280] sm:text-[11px]">
                  {effectiveState === 'SCANNING'
                    ? 'Inspecting manifest & signing key…'
                    : effectiveState === 'ALLOW'
                      ? 'Delivered to remote site ✓'
                      : effectiveState === 'HITL'
                        ? 'Held at Gatekeeper — awaiting consent'
                        : 'Stopped at Gatekeeper — zero data leaked'}
                </span>
              </div>

              <AnimatePresence mode="wait">
                {scanning ? (
                  <motion.div
                    key="outcome-scanning"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2.5 rounded-xl border border-[#ECECE7] bg-[#FAFAF8] p-3 text-xs text-[#5A6270]"
                  >
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-emerald-600" />
                    <span>Running 4 deterministic Web Crypto &amp; policy checks…</span>
                  </motion.div>
                ) : run?.executionOutput ? (
                  <motion.div
                    key={`out-${run.runSeq}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={TRANSITION_STATE}
                    className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-950"
                  >
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <p className="min-w-0 break-words leading-relaxed">{run.executionOutput}</p>
                  </motion.div>
                ) : run && effectiveState === 'HITL' ? (
                  <motion.div
                    key={`hitl-wait-${run.runSeq}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={TRANSITION_STATE}
                    className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs font-medium text-amber-950"
                  >
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span className="min-w-0 break-words">
                      High-privilege payment action paused. Review and approve or deny in the
                      AgentGate Extension panel.
                    </span>
                  </motion.div>
                ) : run && effectiveState === 'BLOCK' ? (
                  <motion.div
                    key={`blk-${run.runSeq}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={TRANSITION_STATE}
                    className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/75 p-3.5 text-xs font-medium text-rose-900"
                  >
                    <ShieldBan className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span className="min-w-0 break-words">
                      {run.humanOutcome === 'DENIED_BY_HUMAN'
                        ? 'Denied by human operator. Delegation cancelled and receipt signed.'
                        : isKeyChanged
                          ? 'Blocked! Signing key changed from the TOFU-pinned publisher key — possible forged rug-pull.'
                          : 'Delegation slammed shut at the Gatekeeper before any user context or prompt left your browser.'}
                    </span>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>

          {/* RIGHT: Floating AgentGate Extension Panel (Single Gatekeeper + Beam + Verdict + Shakes on BLOCK) */}
          <div className="flex min-w-0 flex-col">
            <motion.div
              key={
                !scanning && effectiveState === 'BLOCK'
                  ? `ext-block-${run?.runSeq ?? 0}`
                  : 'ext-steady'
              }
              animate={
                !scanning && effectiveState === 'BLOCK' && !prefersReducedMotion()
                  ? blockShakeKeyframes
                  : { x: 0 }
              }
              className="extension-shadow flex min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-[20px] bg-white sm:rounded-[22px]"
            >
              {/* Extension Popup Header */}
              <div className="flex items-center justify-between gap-2 border-b border-[#EFEFEB] bg-[#FAFAF8] px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#0C0F14] text-white">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  </span>
                  <span className="truncate text-xs font-bold tracking-tight text-[#0C0F14]">
                    AgentGate Extension
                  </span>
                </div>
                <span className="shrink-0 rounded-full bg-[#EFEFEB] px-2 py-0.5 font-mono text-[10px] font-medium text-[#5A6270]">
                  v1.0 • Web Crypto
                </span>
              </div>

              {/* Unified Delegation Beam stopping right at the single Gatekeeper (Signature Video Shot!) */}
              <div className="border-b border-[#F1F1ED] bg-gradient-to-b from-[#FAFAF8] to-white px-4 py-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                  <div className="flex min-w-0 items-center gap-1.5 rounded-xl border border-[#ECECE7] bg-white px-2.5 py-1.5">
                    <Bot className="h-3.5 w-3.5 shrink-0 text-[#0C0F14]" />
                    <span className="truncate font-mono text-[10px] font-bold text-[#0C0F14]">
                      Your Agent
                    </span>
                  </div>

                  {/* Center: Incoming Beam -> Single Gatekeeper -> Outgoing Beam (stops at Gatekeeper on BLOCK!) */}
                  <div className="flex items-center gap-1.5">
                    <div className="relative h-1.5 w-6 overflow-hidden rounded-full bg-[#ECECE7] sm:w-9">
                      <div
                        className={`animate-beam h-full w-1/2 rounded-full ${
                          effectiveState === 'SCANNING'
                            ? 'bg-[#0C0F14]'
                            : effectiveState === 'ALLOW'
                              ? 'bg-emerald-500'
                              : effectiveState === 'HITL'
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                        }`}
                      />
                    </div>

                    {/* Desktop 56px Gatekeeper in beam; on mobile (<640px) the 40px Gatekeeper sits left of the verdict badge below */}
                    <div
                      className={`hidden rounded-2xl p-0.5 transition-shadow sm:inline-flex ${
                        !scanning && effectiveState === 'BLOCK' ? 'animate-block-pulse' : ''
                      }`}
                    >
                      <Gatekeeper
                        mood={gatekeeperMood}
                        size={56}
                        decorative
                        scanning={scanning}
                        slamKey={!scanning && gatekeeperMood === 'blocked' ? run?.runSeq : undefined}
                        wobbleKey={!scanning && gatekeeperMood === 'alarmed' ? run?.runSeq : undefined}
                        showDustPuffs={!scanning && gatekeeperMood === 'blocked'}
                        showAlertBang={!scanning && gatekeeperMood === 'alarmed'}
                      />
                    </div>
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full border sm:hidden ${
                        effectiveState === 'SCANNING'
                          ? 'border-[#D1D5DB] bg-white text-[#0C0F14]'
                          : effectiveState === 'ALLOW'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : effectiveState === 'HITL'
                              ? 'border-amber-300 bg-amber-50 text-amber-700'
                              : 'border-rose-300 bg-rose-50 text-rose-700'
                      }`}
                      aria-hidden="true"
                    >
                      {effectiveState === 'ALLOW' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : effectiveState === 'HITL' ? (
                        <ShieldAlert className="h-3 w-3" />
                      ) : effectiveState === 'BLOCK' ? (
                        <XCircle className="h-3 w-3" />
                      ) : (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                    </span>

                    <div className="relative h-1.5 w-6 overflow-hidden rounded-full bg-[#ECECE7] sm:w-9">
                      {effectiveState === 'ALLOW' && (
                        <div className="animate-beam h-full w-1/2 rounded-full bg-emerald-500" />
                      )}
                    </div>
                  </div>

                  <div
                    className={`flex min-w-0 items-center justify-end gap-1.5 rounded-xl border px-2.5 py-1.5 transition-all ${
                      effectiveState === 'BLOCK'
                        ? 'border-rose-200 bg-rose-50/40 opacity-50'
                        : effectiveState === 'ALLOW'
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-[#ECECE7] bg-white'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0 text-[#5A6270]" />
                    <span className="truncate font-mono text-[10px] font-bold text-[#0C0F14]">
                      {selectedSite.shortName}
                    </span>
                  </div>
                </div>
              </div>

              {scanning && activeCheckRows.length > 0 ? (
                /* Staged ~1.2s Live Scan Sequence */
                <div className="flex flex-1 flex-col justify-center gap-3.5 p-4 sm:p-5">
                  <div className="flex items-center gap-3.5">
                    <TrustRing score={0} verdict="ALLOW" scanning animKey={runSeqRef.current} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex shrink-0 sm:hidden">
                          <Gatekeeper mood="approval" size={40} decorative scanning />
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F1ED] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-[#0C0F14]">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Verifying…
                        </span>
                      </div>
                      <h4 className="mt-1 text-sm font-bold text-[#0C0F14]">
                        {selectedSite.shortName}
                      </h4>
                      <p className="font-mono text-[11px] text-[#6B7280]">{selectedSite.domain}</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {activeCheckRows.map((row) => (
                      <motion.div
                        key={row.id}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2 }}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#ECECE7] bg-[#FAFAF8] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 font-semibold text-[#0C0F14]">
                          {row.status === 'running' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0C0F14]" />
                          ) : row.status === 'pass' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          ) : row.status === 'warn' ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          ) : row.status === 'fail' ? (
                            <XCircle className="h-3.5 w-3.5 text-rose-600" />
                          ) : (
                            <span className="h-2 w-2 rounded-full bg-[#D1D5DB]" />
                          )}
                          <span>{row.label}</span>
                        </div>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            row.status === 'pass'
                              ? 'text-emerald-700'
                              : row.status === 'warn'
                                ? 'text-amber-700'
                                : row.status === 'fail'
                                  ? 'text-rose-700'
                                  : 'text-[#8A92A0]'
                          }`}
                        >
                          {row.detail}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </div>
              ) : run ? (
                <div className="flex min-w-0 flex-1 flex-col justify-between p-4 sm:p-5">
                  <div className="min-w-0 space-y-3.5">
                    {/* Trust Ring + Spring Verdict Badge */}
                    <div className="flex min-w-0 items-center gap-3.5">
                      <TrustRing
                        score={run.decision.inspection.hygieneScore}
                        verdict={
                          effectiveState === 'ALLOW'
                            ? 'ALLOW'
                            : effectiveState === 'HITL'
                              ? 'REQUIRE_HUMAN_APPROVAL'
                              : 'BLOCK'
                        }
                        animKey={run.runSeq}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex shrink-0 sm:hidden">
                            <Gatekeeper
                              mood={gatekeeperMood}
                              size={40}
                              decorative
                              slamKey={!scanning && gatekeeperMood === 'blocked' ? run.runSeq : undefined}
                              wobbleKey={!scanning && gatekeeperMood === 'alarmed' ? run.runSeq : undefined}
                              showDustPuffs={!scanning && gatekeeperMood === 'blocked'}
                              showAlertBang={!scanning && gatekeeperMood === 'alarmed'}
                            />
                          </span>
                          <motion.span
                            key={`verdict-${run.runSeq}-${effectiveState}`}
                            variants={verdictSpringVariants}
                            initial="hidden"
                            animate="visible"
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide sm:text-[11px] ${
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
                          </motion.span>
                        </div>
                        <h4 className="mt-1 truncate text-sm font-bold text-[#0C0F14] sm:text-base">
                          {run.decision.agentName}
                        </h4>
                        <p className="truncate font-mono text-[11px] text-[#6B7280]">
                          {selectedSite.domain}
                        </p>
                      </div>
                    </div>

                    {/* Zero-Truncation Signal Chips with 3D Card Flip on Key & Sig */}
                    <div className="grid grid-cols-2 gap-2">
                      <motion.div
                        key={`key-flip-${sigChip.text}-${run.runSeq}`}
                        initial={{ rotateX: -75, opacity: 0.4 }}
                        animate={{ rotateX: 0, opacity: 1 }}
                        transition={SPRING_BADGE}
                        style={{ transformPerspective: 600 }}
                      >
                        <SignalChip
                          label="Key & Sig"
                          value={sigChip.text}
                          title={sigChip.title}
                          tone={sigChip.tone}
                        />
                      </motion.div>

                      <SignalChip
                        label="TOFU Guard"
                        value={
                          run.decision.verification.tofu.status === 'RUG_PULL_DETECTED'
                            ? 'Rug-Pull!'
                            : 'Hash Pinned'
                        }
                        title={`TOFU status: ${run.decision.verification.tofu.status}`}
                        tone={
                          run.decision.verification.tofu.status === 'RUG_PULL_DETECTED'
                            ? 'bad'
                            : 'ok'
                        }
                      />

                      <SignalChip
                        label="Data Policy"
                        value={retentionChip.text}
                        title={retentionChip.title}
                        tone={retentionChip.tone}
                      />

                      <SignalChip
                        label="Prompt Shield"
                        value={
                          run.decision.inspection.promptInjections.length > 0
                            ? `${run.decision.inspection.promptInjections.length} Threat(s)`
                            : run.decision.inspection.deceptiveRiskClaim
                              ? 'Risk Lie!'
                              : 'Clean'
                        }
                        title="Deterministic non-LLM prompt-injection & capability check"
                        tone={
                          run.decision.inspection.promptInjections.length > 0 ||
                          run.decision.inspection.deceptiveRiskClaim
                            ? 'bad'
                            : 'ok'
                        }
                      />
                    </div>

                    {/* Rug-Pull Key Fingerprint Diff */}
                    <AnimatePresence>
                      {keyChangedDiff && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={TRANSITION_STATE}
                          className="overflow-hidden"
                        >
                          <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 font-mono text-[11px]">
                            <div className="flex items-center gap-1.5 font-sans text-[11px] font-bold text-rose-900">
                              <ArrowRightLeft className="h-3.5 w-3.5 text-rose-600" />
                              Signing Key Fingerprint Diff
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                              <span
                                className="rounded bg-white px-2 py-0.5 text-emerald-800 ring-1 ring-emerald-200"
                                title={`Pinned key: ${run.decision.verification.previousKeyId}`}
                              >
                                Pinned: {shortFp(run.decision.verification.previousKeyId)}
                              </span>
                              <span className="text-rose-500">→</span>
                              <span
                                className="rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-800 ring-1 ring-rose-300"
                                title={`Presented key: ${run.decision.verification.signatureKeyId}`}
                              >
                                Forged: {shortFp(run.decision.verification.signatureKeyId)}
                              </span>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Slide-Up HITL Approval Sheet with Breathing Glow */}
                    <AnimatePresence>
                      {run.pendingHitl && (
                        <motion.div
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={TRANSITION_STATE}
                          className="rounded-2xl border border-amber-300 bg-amber-50/85 p-3.5"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
                            Confirm High-Risk Action
                          </div>
                          <p className="mt-1 text-xs text-amber-900/90">
                            Requests{' '}
                            <code className="rounded bg-amber-100 px-1 font-mono text-[11px]">
                              write:checkout
                            </code>{' '}
                            for <strong>$129.00</strong>. Signing key pinned, session-only
                            retention.
                          </p>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleHitl(false)}
                              className="ag-btn inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Deny
                            </button>
                            <button
                              type="button"
                              onClick={() => handleHitl(true)}
                              className="ag-btn animate-approve-glow inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0C0F14] px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                              Approve Once
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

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
                              title={v.message}
                              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 font-mono text-[10px] font-semibold leading-tight ${
                                v.severity === 'BLOCK'
                                  ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                              }`}
                            >
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              <span>{chipLabel}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Cryptographic Proof Drawer (NO mascot inside!) */}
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

                    <AnimatePresence>
                      {showProof && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={TRANSITION_STATE}
                          className="overflow-hidden"
                        >
                          <div className="mt-3 space-y-2 rounded-xl border border-[#ECECE7] bg-[#FAFAF8] p-3 font-mono text-[11px] text-[#374151]">
                            <p className="font-sans text-[11px] leading-snug text-[#5A6270]">
                              A valid signature proves payload integrity against its signing key;
                              publisher identity continuity comes from TOFU key pinning or{' '}
                              <code className="font-mono">/.well-known/agentgate-key.json</code>.
                            </p>
                            <div>
                              <span className="text-[#8A92A0]">SHA-256: </span>
                              <span className="break-all text-[#0C0F14]">
                                {run.decision.verification.computedHash.slice(0, 32)}…
                              </span>
                            </div>
                            <div>
                              <span className="text-[#8A92A0]">Key Continuity: </span>
                              <span
                                className={
                                  run.decision.verification.keyPinStatus === 'KEY_CHANGED' ||
                                  run.decision.verification.keyPinStatus === 'WELL_KNOWN_MISMATCH'
                                    ? 'font-bold text-rose-700'
                                    : 'text-emerald-700'
                                }
                              >
                                {run.decision.verification.keyPinStatus}
                                {run.decision.verification.signatureKeyId
                                  ? ` (${run.decision.verification.signatureKeyId})`
                                  : ''}
                              </span>
                            </div>
                            {run.receipt && (
                              <div>
                                <span className="text-[#8A92A0]">Receipt ID: </span>
                                <span className="text-[#0C0F14]">{run.receipt.receipt_id}</span>
                              </div>
                            )}
                            {run.decision.inspection.promptInjections[0] && (
                              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-800">
                                Injection: &ldquo;
                                {run.decision.inspection.promptInjections[0].excerpt}&rdquo;
                              </div>
                            )}
                            {run.decision.violations.length > 0 && (
                              <div className="space-y-1 pt-1">
                                {run.decision.violations.map((v, idx) => (
                                  <div
                                    key={idx}
                                    className="break-words text-[10px] leading-snug text-[#4B5563]"
                                  >
                                    <strong className="text-[#0C0F14]">{v.field}:</strong>{' '}
                                    {v.actual}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 items-center justify-center p-8 text-xs text-[#8A92A0]">
                  Verifying manifest via Web Crypto…
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </motion.div>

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
  title,
  tone,
}: {
  label: string;
  value: string;
  title: string;
  tone: 'ok' | 'warn' | 'bad';
}) {
  const styles =
    tone === 'ok'
      ? 'border-emerald-200/80 bg-emerald-50/55 text-emerald-950'
      : tone === 'warn'
        ? 'border-amber-200/80 bg-amber-50/65 text-amber-950'
        : 'border-rose-200/80 bg-rose-50/75 text-rose-950';

  const dot =
    tone === 'ok' ? 'bg-emerald-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-rose-500';

  return (
    <div title={title} className={`min-w-0 rounded-xl border px-2.5 py-2 sm:px-3 ${styles}`}>
      <div className="text-[10px] font-medium opacity-75">{label}</div>
      <div className="mt-0.5 flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-bold leading-tight">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
        <span className="break-words">{value}</span>
      </div>
    </div>
  );
}
