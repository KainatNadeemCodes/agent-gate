import { AnimatePresence, motion } from 'motion/react';
import { X, RotateCcw, Pin, Trash2, KeyRound } from 'lucide-react';
import {
  DEFAULT_HOST_POLICY,
  type DataRetentionTier,
  type HostPolicy,
  type RiskTier,
  type TofuPinRecord,
} from '@agentgate/runtime';
import { TRANSITION_STATE } from '../lib/motion';
import { useToast } from './Toast';

interface PolicyDrawerProps {
  open: boolean;
  onClose: () => void;
  policy: HostPolicy;
  onChangePolicy: (next: HostPolicy) => void;
  tofuPins: TofuPinRecord[];
  onClearPins: () => void;
}

export function PolicyDrawer({
  open,
  onClose,
  policy,
  onChangePolicy,
  tofuPins,
  onClearPins,
}: PolicyDrawerProps) {
  const { showToast } = useToast();

  const update = <K extends keyof HostPolicy>(key: K, value: HostPolicy[K]) => {
    onChangePolicy({ ...policy, [key]: value });
    showToast('Host policy updated', 'success');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION_STATE}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-[#0C0F14]/35 backdrop-blur-xs"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={TRANSITION_STATE}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-[#E5E5E0] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFEFEB] px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-[#0C0F14]">Host Firewall Policy</h2>
                <p className="text-xs text-[#6B7280]">
                  Deterministic rules enforced before delegation
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onChangePolicy(DEFAULT_HOST_POLICY);
                    showToast('Policy reset to defaults', 'info');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E0] px-2.5 py-1 text-[11px] font-semibold text-[#5A6270] hover:text-[#0C0F14]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full p-1.5 text-[#5A6270] hover:bg-[#F3F3EF] hover:text-[#0C0F14]"
                  aria-label="Close policy drawer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-5 text-xs">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block font-semibold text-[#0C0F14]">
                    Max Data Retention
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['zero-retention', 'Zero'],
                        ['session-only', 'Session'],
                        ['persistent', 'Persistent'],
                      ] as Array<[DataRetentionTier, string]>
                    ).map(([tier, label]) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => update('maxDataRetention', tier)}
                        className={`rounded-xl border px-2 py-2 font-semibold transition ${
                          policy.maxDataRetention === tier
                            ? 'border-[#0C0F14] bg-[#0C0F14] text-white'
                            : 'border-[#E5E5E0] bg-[#FAFAF8] text-[#5A6270] hover:border-[#C8C8C0]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block font-semibold text-[#0C0F14]">
                    Auto-Approve Risk Ceiling
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'medium', 'high'] as RiskTier[]).map((risk) => (
                      <button
                        key={risk}
                        type="button"
                        onClick={() => update('maxAutoApproveRisk', risk)}
                        className={`rounded-xl border px-2 py-2 font-semibold uppercase transition ${
                          policy.maxAutoApproveRisk === risk
                            ? 'border-[#0C0F14] bg-[#0C0F14] text-white'
                            : 'border-[#E5E5E0] bg-[#FAFAF8] text-[#5A6270] hover:border-[#C8C8C0]'
                        }`}
                      >
                        {risk}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-[#EFEFEB] pt-4">
                <div className="mb-2 font-semibold text-[#0C0F14]">Active Shields</div>
                {(
                  [
                    ['blockOnKeyChange', 'Block Signing Key Change (KEY_CHANGED)'],
                    ['blockOnRugPull', 'TOFU Hash Rug-Pull Blocker'],
                    ['blockOnPromptInjection', 'Prompt-Injection Shield'],
                    ['blockOnDeceptiveRisk', 'Capability-vs-Claim Guard'],
                    ['requireSignature', 'Require ECDSA P-256 Signature'],
                    ['allowThirdPartySharing', 'Allow 3rd-Party LLM Forwarding'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#ECECE7] bg-[#FAFAF8] px-3.5 py-2.5 transition hover:border-[#D5D5CE]"
                  >
                    <span className="font-medium text-[#1F2937]">{label}</span>
                    <input
                      type="checkbox"
                      checked={policy[key]}
                      onChange={(e) => update(key, e.target.checked)}
                      className="h-4 w-4 shrink-0 accent-[#0C0F14]"
                    />
                  </label>
                ))}
              </div>

              <div className="border-t border-[#EFEFEB] pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0C0F14]">
                    <Pin className="h-3.5 w-3.5 text-emerald-600" />
                    TOFU Origin &amp; Key Pins ({tofuPins.length})
                  </span>
                  {tofuPins.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClearPins();
                        showToast('Cleared TOFU origin & key pins', 'info');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear
                    </button>
                  )}
                </div>
                {tofuPins.length === 0 ? (
                  <p className="text-[#8A92A0]">No origins pinned yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {tofuPins.map((pin) => (
                      <div
                        key={pin.origin}
                        className="rounded-xl border border-[#ECECE7] bg-[#FAFAF8] px-3 py-2 font-mono text-[11px]"
                      >
                        <div className="truncate font-semibold text-[#0C0F14]">{pin.origin}</div>
                        <div className="truncate text-[#6B7280]">
                          sha256: {pin.manifestHash.slice(0, 20)}…
                        </div>
                        {pin.signingKeyId && (
                          <div className="truncate text-emerald-700">
                            pinned key: {pin.signingKeyId}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#ECECE7] bg-[#FAFAF8] p-3.5 text-[11px] text-[#5A6270]">
                <div className="flex items-center gap-1.5 font-semibold text-[#0C0F14]">
                  <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
                  Live Model BYOK Settings
                </div>
                <p className="mt-1 leading-relaxed">
                  Configure your Otari, OpenAI, Gemini, or OpenRouter API key inside{' '}
                  <strong>AI model settings</strong> in the live AgentGate Trust Auditor chat on the
                  main page. Keys stay strictly in your browser.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
