import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ShieldCheck,
  ShieldAlert,
  Download,
  Trash2,
  FlaskConical,
  ChevronDown,
  ChevronUp,
  ReceiptText,
  Play,
} from 'lucide-react';
import { verifyAuditReceipt, type AuditReceipt } from '@agentgate/runtime';
import { TRANSITION_ENTER, TRANSITION_STATE } from '../lib/motion';
import { useToast } from './Toast';

interface AuditReceiptLedgerProps {
  receipts: AuditReceipt[];
  onClearReceipts: () => void;
  onRunDemo: () => void;
}

export function AuditReceiptLedger({
  receipts,
  onClearReceipts,
  onRunDemo,
}: AuditReceiptLedgerProps) {
  const { showToast } = useToast();
  const [verifyStates, setVerifyStates] = useState<
    Record<string, { status: 'valid' | 'tampered'; message: string }>
  >({});
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const handleVerify = async (receipt: AuditReceipt, simulateTamper = false) => {
    const target: AuditReceipt = simulateTamper
      ? { ...receipt, verdict: receipt.verdict === 'ALLOW' ? 'BLOCK' : 'ALLOW' }
      : receipt;

    const ok = await verifyAuditReceipt(target);
    setVerifyStates((prev) => ({
      ...prev,
      [receipt.receipt_id]: ok
        ? { status: 'valid', message: `Valid ECDSA signature (${receipt.signature.key_id})` }
        : {
            status: 'tampered',
            message: simulateTamper
              ? 'Tamper detected: altering verdict broke ECDSA signature!'
              : 'Signature invalid!',
          },
    }));
    showToast(
      ok ? 'Receipt ECDSA signature verified' : 'Tamper detected — signature rejected',
      ok ? 'success' : 'warn'
    );
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(receipts, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentgate-receipts-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported signed receipt ledger', 'info');
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className="porcelain-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-[#0C0F14]">
            Signed Audit Timeline ({receipts.length})
          </h2>
          <p className="text-xs text-[#6B7280]">
            Every delegation decision is cryptographically signed in your browser with ECDSA P-256.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={receipts.length === 0}
            onClick={handleExport}
            className="ag-btn inline-flex items-center gap-1.5 rounded-full border border-[#E2E2DC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0C0F14] hover:border-[#0C0F14] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            disabled={receipts.length === 0}
            onClick={() => {
              onClearReceipts();
              showToast('Cleared local audit receipts', 'info');
            }}
            className="ag-btn inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {receipts.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={TRANSITION_ENTER}
          className="porcelain-card rounded-3xl p-10 text-center"
        >
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#E6E6E1] bg-[#FAFAF8]">
            <ReceiptText className="h-7 w-7 text-[#0C0F14]" />
            <span className="absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
          </div>
          <h3 className="mt-4 text-base font-bold text-[#0C0F14]">
            No signed audit receipts yet
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-[#5A6270]">
            Run any delegation check in Live Shield to generate a tamper-evident ECDSA P-256
            receipt stored locally in your browser.
          </p>
          <button
            type="button"
            onClick={onRunDemo}
            className="ag-btn mt-5 inline-flex items-center gap-2 rounded-full bg-[#0C0F14] px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run a demo to create your first receipt
          </button>
        </motion.div>
      ) : (
        /* Vertical Timeline Layout with per-verdict colored dots */
        <div className="relative pl-6 sm:pl-7">
          <div
            aria-hidden="true"
            className="absolute bottom-4 left-2.5 top-4 w-px bg-gradient-to-b from-[#DCDCD5] via-[#E5E5E0] to-transparent"
          />

          <div className="space-y-3.5">
            <AnimatePresence initial={false}>
              {receipts.map((r) => {
                const vState = verifyStates[r.receipt_id];
                const isExpanded = expandedId === r.receipt_id;
                const approved =
                  r.final_outcome === 'ALLOWED' || r.final_outcome === 'APPROVED_BY_HUMAN';
                const dotColor =
                  r.final_outcome === 'ALLOWED'
                    ? 'bg-emerald-500 ring-emerald-100'
                    : r.final_outcome === 'APPROVED_BY_HUMAN'
                      ? 'bg-amber-500 ring-amber-100'
                      : 'bg-rose-500 ring-rose-100';

                return (
                  <motion.div
                    key={r.receipt_id}
                    layout
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={TRANSITION_STATE}
                    className="relative"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[22px] top-5 h-3 w-3 rounded-full ring-4 sm:-left-[26px] ${dotColor}`}
                    />

                    <div className="porcelain-card rounded-2xl p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                                approved
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {r.final_outcome}
                            </span>
                            <span className="text-sm font-bold text-[#0C0F14]">{r.agent_name}</span>
                            <span className="font-mono text-[11px] text-[#8A92A0]">
                              {r.receipt_id}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#6B7280]">
                            <span className="break-all">{r.origin}</span>
                            <span>sha256: {r.manifest_sha256.slice(0, 12)}…</span>
                            <span>{new Date(r.timestamp).toLocaleTimeString()}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleVerify(r, false)}
                            className="ag-btn inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Verify Sig
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleVerify(r, true)}
                            className="ag-btn inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <FlaskConical className="h-3.5 w-3.5" />
                            Tamper Test
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : r.receipt_id)}
                            className="ag-btn inline-flex items-center gap-1 rounded-full border border-[#E2E2DC] bg-white px-3 py-1 text-xs font-semibold text-[#374151] hover:border-[#0C0F14]"
                          >
                            JSON
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {vState && (
                        <div
                          className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 font-mono text-[11px] font-medium ${
                            vState.status === 'valid'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                              : 'border-rose-200 bg-rose-50 text-rose-900'
                          }`}
                        >
                          {vState.status === 'valid' ? (
                            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
                          )}
                          <span>{vState.message}</span>
                        </div>
                      )}

                      {isExpanded && (
                        <pre className="mt-3 overflow-x-auto rounded-2xl border border-[#ECECE7] bg-[#FAFAF8] p-3.5 font-mono text-[11px] text-[#111827]">
                          {JSON.stringify(r, null, 2)}
                        </pre>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}
    </div>
  );
}
