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
import { AgentChatSection } from './components/AgentChatSection';
import { ManifestLinter } from './components/ManifestLinter';
import { AuditReceiptLedger } from './components/AuditReceiptLedger';
import { ExtensionAndSdk } from './components/ExtensionAndSdk';
import { PolicyDrawer } from './components/PolicyDrawer';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('shield');
  const [policy, setPolicy] = useState<HostPolicy>(DEFAULT_HOST_POLICY);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [receipts, setReceipts] = useState<AuditReceipt[]>(() => loadAuditReceipts());
  const [tofuPins, setTofuPins] = useState<TofuPinRecord[]>([]);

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

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        receiptCount={receipts.length}
        pinCount={tofuPins.length}
        onOpenPolicy={() => setPolicyOpen(true)}
      />

      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-3 py-6 sm:px-6 sm:py-8">
        {/* Keep landing view mounted so the booted Open Agentic Web runtime stays alive across tab switches */}
        <div className={activeTab === 'shield' ? 'space-y-7' : 'hidden'}>
          <section className="mx-auto max-w-4xl text-center">
            <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-[#E5E5E0] bg-white px-3 py-1 text-[11px] font-semibold text-[#5A6270] shadow-2xs">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
              Open Agentic Web • WWAW MVP 0.3 • Browser Extension &amp; SDK
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0C0F14] sm:text-5xl">
              Trust every AI agent{' '}
              <span className="font-serif-editorial font-normal italic text-emerald-700">
                before
              </span>{' '}
              it acts.
            </h1>
            <p className="mx-auto mt-2.5 max-w-2xl text-xs text-[#5A6270] sm:text-[15px]">
              A browser-native shield that verifies manifests, blocks prompt injection, and stops
              key-swap rug-pulls — with a zero-key workbench and live BYOK auditor agent.
            </p>
          </section>

          <LiveShieldStage
            policy={policy}
            tofuStore={tofuStore}
            onReceiptIssued={handleReceiptIssued}
            onPinsUpdated={() => void refreshPins()}
          />

          <AgentChatSection />
        </div>

        {activeTab === 'auditor' && <ManifestLinter />}
        {activeTab === 'receipts' && (
          <AuditReceiptLedger receipts={receipts} onClearReceipts={handleClearReceipts} />
        )}
        {activeTab === 'install' && <ExtensionAndSdk />}
      </main>

      <footer className="border-t border-[#E6E6E1] px-4 py-4 text-center text-xs text-[#8A92A0]">
        AgentGate • MIT Open Source •{' '}
        <a
          href="/agent-manifest.json"
          target="_blank"
          rel="noreferrer"
          className="font-mono underline-offset-2 hover:text-[#0C0F14] hover:underline"
        >
          /agent-manifest.json
        </a>{' '}
        •{' '}
        <a
          href="/.well-known/agentgate-key.json"
          target="_blank"
          rel="noreferrer"
          className="font-mono underline-offset-2 hover:text-[#0C0F14] hover:underline"
        >
          /.well-known/agentgate-key.json
        </a>
      </footer>

      <PolicyDrawer
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
        policy={policy}
        onChangePolicy={setPolicy}
        tofuPins={tofuPins}
        onClearPins={() => void handleClearPins()}
      />
    </div>
  );
}
