import { X, RotateCcw, Pin, Trash2, KeyRound } from 'lucide-react';
import {
  DEFAULT_HOST_POLICY,
  type DataRetentionTier,
  type HostPolicy,
  type RiskTier,
  type TofuPinRecord,
} from '@agentgate/runtime';
import { PROVIDER_PRESETS, type ByokConfig, type ByokProvider } from '../lib/byok';

interface PolicyDrawerProps {
  open: boolean;
  onClose: () => void;
  policy: HostPolicy;
  onChangePolicy: (next: HostPolicy) => void;
  tofuPins: TofuPinRecord[];
  onClearPins: () => void;
  byokConfig: ByokConfig;
  onSaveByok: (next: ByokConfig) => void;
}

export function PolicyDrawer({
  open,
  onClose,
  policy,
  onChangePolicy,
  tofuPins,
  onClearPins,
  byokConfig,
  onSaveByok,
}: PolicyDrawerProps) {
  if (!open) return null;

  const update = <K extends keyof HostPolicy>(key: K, value: HostPolicy[K]) => {
    onChangePolicy({ ...policy, [key]: value });
  };

  const selectProvider = (provider: ByokProvider) => {
    if (provider === 'deterministic') {
      onSaveByok({ ...byokConfig, provider });
      return;
    }
    const preset = PROVIDER_PRESETS[provider];
    onSaveByok({
      ...byokConfig,
      provider,
      baseUrl: preset.baseUrl,
      model: preset.model,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0C0F14]/35 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#E5E5E0] bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#EFEFEB] px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-[#0C0F14]">Firewall Policy &amp; Router</h2>
            <p className="text-xs text-[#6B7280]">Deterministic rules applied before delegation</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangePolicy(DEFAULT_HOST_POLICY)}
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

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5 text-xs">
          {/* Retention & Risk Thresholds */}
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

          {/* Guards */}
          <div className="space-y-2 border-t border-[#EFEFEB] pt-4">
            <div className="mb-2 font-semibold text-[#0C0F14]">Active Shields</div>
            {(
              [
                ['blockOnRugPull', 'TOFU Rug-Pull Blocker'],
                ['blockOnPromptInjection', 'Prompt-Injection Shield'],
                ['blockOnDeceptiveRisk', 'Capability-vs-Claim Guard'],
                ['requireSignature', 'Require ECDSA P-256 Signature'],
                ['allowThirdPartySharing', 'Allow 3rd-Party LLM Forwarding'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-[#ECECE7] bg-[#FAFAF8] px-3.5 py-2.5 transition hover:border-[#D5D5CE]"
              >
                <span className="font-medium text-[#1F2937]">{label}</span>
                <input
                  type="checkbox"
                  checked={policy[key]}
                  onChange={(e) => update(key, e.target.checked)}
                  className="h-4 w-4 accent-[#0C0F14]"
                />
              </label>
            ))}
          </div>

          {/* TOFU Origin Pins */}
          <div className="border-t border-[#EFEFEB] pt-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0C0F14]">
                <Pin className="h-3.5 w-3.5 text-emerald-600" />
                TOFU Origin Pins ({tofuPins.length})
              </span>
              {tofuPins.length > 0 && (
                <button
                  type="button"
                  onClick={onClearPins}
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
                      sha256: {pin.manifestHash.slice(0, 22)}...
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional BYOK LLM Router */}
          <div className="border-t border-[#EFEFEB] pt-4">
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#0C0F14]">
              <KeyRound className="h-3.5 w-3.5 text-[#5A6270]" />
              BYOK Inference Router (Optional)
            </div>
            <p className="mb-3 text-[11px] text-[#6B7280]">
              Security checks never need an API key. Add a BYOK key only for live post-approval LLM
              responses.
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['deterministic', 'Zero-Key Mode'],
                  ['otari', 'Mozilla Otari'],
                  ['openai', 'OpenAI'],
                  ['gemini', 'Google Gemini'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectProvider(id)}
                  className={`rounded-xl border px-3 py-2 text-left font-semibold transition ${
                    byokConfig.provider === id
                      ? 'border-[#0C0F14] bg-[#0C0F14] text-white'
                      : 'border-[#E5E5E0] bg-[#FAFAF8] text-[#5A6270]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {byokConfig.provider !== 'deterministic' && (
              <div className="mt-3 space-y-2">
                <input
                  type="text"
                  value={byokConfig.model}
                  onChange={(e) => onSaveByok({ ...byokConfig, model: e.target.value })}
                  placeholder="Model"
                  className="w-full rounded-xl border border-[#E2E2DC] bg-white px-3 py-2 font-mono text-xs text-[#0C0F14] focus:border-[#0C0F14] focus:outline-none"
                />
                <input
                  type="password"
                  value={byokConfig.apiKey}
                  onChange={(e) => onSaveByok({ ...byokConfig, apiKey: e.target.value })}
                  placeholder="API Key (stored in sessionStorage only)"
                  className="w-full rounded-xl border border-[#E2E2DC] bg-white px-3 py-2 font-mono text-xs text-[#0C0F14] focus:border-[#0C0F14] focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
