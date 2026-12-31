import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BrowserTofuStore,
  DEFAULT_HOST_POLICY,
  clearAuditReceipts,
  loadAuditReceipts,
  type AuditReceipt,
  type HostPolicy,
  type TofuPinRecord,
} from '@agentgate/runtime';
import { Header, type ActiveTab } from './components/Header';
import { LiveShieldStage } from './components/LiveShieldStage';
import { ManifestLinter } from './components/ManifestLinter';
import { AuditReceiptLedger } from './components/AuditReceiptLedger';
import { ExtensionAndSdk } from './components/ExtensionAndSdk';
import { PolicyDrawer } from './components/PolicyDrawer';
import { loadByokConfig, saveByokConfig, type ByokConfig } from './lib/byok';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('shield');
  const [policy, setPolicy] = useState<HostPolicy>(DEFAULT_HOST_POLICY);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [receipts, setReceipts] = useState<AuditReceipt[]>(() => loadAuditReceipts());
  const [tofuPins, setTofuPins] = useState<TofuPinRecord[]>([]);
  const [byokConfig, setByokConfig] = useState<ByokConfig>(() => loadByokConfig());

  const tofuStore = useMemo(() => new BrowserTofuStore(), []);

  const refreshPins = useCallback(async () => {
    setTofuPins(await tofuStore.list());
  }, [tofuStore]);

  useEffect(() => {
    void refreshPins();
  }, [refreshPins]);

  const handleClearPins = async () => {
    await tofuStore.clear();
    await refreshPins();
  };

  const handleReceiptIssued = useCallback((receipt: AuditReceipt) => {
    setReceipts((prev) => [receipt, ...prev].slice(0, 100));
  }, []);

  const handleClearReceipts = () => {
    clearAuditReceipts();
    setReceipts([]);
  };

  const handleSaveByok = (next: ByokConfig) => {
    setByokConfig(next);
    saveByokConfig(next);
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        receiptCount={receipts.length}
        pinCount={tofuPins.length}
        onOpenPolicy={() => setPolicyOpen(true)}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 sm:py-9">
        {activeTab === 'shield' && (
          <div className="space-y-6">
            {/* Editorial Minimal Hero */}
            <section className="mx-auto max-w-4xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E0] bg-white px-3.5 py-1 text-[11px] font-semibold text-[#5A6270] shadow-2xs">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Open Agentic Web • WWAW MVP 0.3 • Browser Extension &amp; SDK
              </div>
              <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-[#0C0F14] sm:text-5xl">
                Trust every AI agent{' '}
                <span className="font-serif-editorial font-normal italic text-emerald-700">
                  before
                </span>{' '}
                it acts.
              </h1>
              <p className="mt-2.5 text-sm text-[#5A6270] sm:text-[15px]">
                A browser-native shield that verifies manifests, blocks prompt injection, and stops
                rug-pulls — with zero servers or API keys.
              </p>
            </section>

            {/* Interactive Browser + Extension Stage */}
            <LiveShieldStage
              policy={policy}
              tofuStore={tofuStore}
              byokConfig={byokConfig}
              onReceiptIssued={handleReceiptIssued}
              onPinsUpdated={() => void refreshPins()}
            />
          </div>
        )}

        {activeTab === 'auditor' && <ManifestLinter />}
        {activeTab === 'receipts' && (
          <AuditReceiptLedger receipts={receipts} onClearReceipts={handleClearReceipts} />
        )}
        {activeTab === 'install' && <ExtensionAndSdk />}
      </main>

      <footer className="border-t border-[#E6E6E1] py-4 text-center text-xs text-[#8A92A0]">
        AgentGate • MIT Open Source •{' '}
        <a
          href="/agent-manifest.json"
          target="_blank"
          rel="noreferrer"
          className="font-mono underline-offset-2 hover:text-[#0C0F14] hover:underline"
        >
          /agent-manifest.json
        </a>
      </footer>

      <PolicyDrawer
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
        policy={policy}
        onChangePolicy={setPolicy}
        tofuPins={tofuPins}
        onClearPins={() => void handleClearPins()}
        byokConfig={byokConfig}
        onSaveByok={handleSaveByok}
      />
    </div>
  );
}
