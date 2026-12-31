import { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Download,
  Trash2,
  FlaskConical,
  ChevronDown,
  ChevronUp,
  ReceiptText,
} from 'lucide-react';
import { verifyAuditReceipt, type AuditReceipt } from '@agentgate/runtime';

interface AuditReceiptLedgerProps {
  receipts: AuditReceipt[];
  onClearReceipts: () => void;
}

export function AuditReceiptLedger({ receipts, onClearReceipts }: AuditReceiptLedgerProps) {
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
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(receipts, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentgate-receipts-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="porcelain-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
        <div>
          <h2 className="text-base font-bold text-[#0C0F14]">
            Signed Audit Receipts ({receipts.length})
          </h2>
          <p className="text-xs text-[#6B7280]">
            Tamper-evident Web Crypto ECDSA receipts stored locally in your browser.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={receipts.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E2DC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0C0F14] transition hover:border-[#0C0F14] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            disabled={receipts.length === 0}
            onClick={onClearReceipts}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {receipts.length === 0 ? (
        <div className="porcelain-card rounded-3xl p-10 text-center">
          <ReceiptText className="mx-auto h-8 w-8 text-[#9CA3AF]" />
          <p className="mt-2 text-sm font-semibold text-[#0C0F14]">No receipts recorded yet</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Switch sites in Live Shield to generate signed delegation receipts.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {receipts.map((r) => {
            const vState = verifyStates[r.receipt_id];
            const isExpanded = expandedId === r.receipt_id;
            const approved =
              r.final_outcome === 'ALLOWED' || r.final_outcome === 'APPROVED_BY_HUMAN';

            return (
              <div key={r.receipt_id} className="porcelain-card rounded-2xl p-4">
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
                      <span className="font-mono text-[11px] text-[#8A92A0]">{r.receipt_id}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#6B7280]">
                      <span className="break-all">{r.origin}</span>
                      <span>sha256: {r.manifest_sha256.slice(0, 12)}...</span>
                      <span>{new Date(r.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleVerify(r, false)}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verify Sig
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerify(r, true)}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <FlaskConical className="h-3.5 w-3.5" />
                      Tamper Test
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : r.receipt_id)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E2E2DC] bg-white px-3 py-1 text-xs font-semibold text-[#374151] hover:border-[#0C0F14]"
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
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-rose-600" />
                    )}
                    {vState.message}
                  </div>
                )}

                {isExpanded && (
                  <pre className="mt-3 overflow-x-auto rounded-2xl border border-[#ECECE7] bg-[#FAFAF8] p-3.5 font-mono text-[11px] text-[#111827]">
                    {JSON.stringify(r, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
