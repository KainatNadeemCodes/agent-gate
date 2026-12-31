import { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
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
import { HeroSection } from './components/HeroSection';
import { LiveShieldStage } from './components/LiveShieldStage';
import { AgentChatSection } from './components/AgentChatSection';
import { ManifestLinter } from './components/ManifestLinter';
import { AuditReceiptLedger } from './components/AuditReceiptLedger';
import { ExtensionAndSdk } from './components/ExtensionAndSdk';
import { PolicyDrawer } from './components/PolicyDrawer';
import { Footer } from './components/Footer';
import { ToastProvider } from './components/Toast';

function AppShell() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('shield');
  const [policy, setPolicy] = useState<HostPolicy>(DEFAULT_HOST_POLICY);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [receipts, setReceipts] = useState<AuditReceipt[]>(() => loadAuditReceipts());
  const [tofuPins, setTofuPins] = useState<TofuPinRecord[]>([]);
  const [rogueTriggerNonce, setRogueTriggerNonce] = useState(0);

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

  const handleWatchBlockRogue = () => {
    setActiveTab('shield');
    setRogueTriggerNonce((n) => n + 1);
    window.setTimeout(() => {
      document.getElementById('workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      {/* Subtle drifting ambient emerald radial glow + porcelain paper grain */}
      <div className="ambient-glow" aria-hidden="true" />
      <div className="grain-overlay" aria-hidden="true" />

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        receiptCount={receipts.length}
        pinCount={tofuPins.length}
        onOpenPolicy={() => setPolicyOpen(true)}
      />

      <main className="relative z-10 mx-auto w-full max-w-6xl min-w-0 flex-1 px-3 py-6 sm:px-6 sm:py-8">
        {/* Keep landing view mounted so the booted Open Agentic Web runtime stays alive across tab switches */}
        <div className={activeTab === 'shield' ? 'space-y-8' : 'hidden'}>
          <HeroSection
            onWatchBlockRogue={handleWatchBlockRogue}
            onAuditAnySite={() => setActiveTab('auditor')}
          />

          <LiveShieldStage
            policy={policy}
            tofuStore={tofuStore}
            onReceiptIssued={handleReceiptIssued}
            onPinsUpdated={() => void refreshPins()}
            rogueTriggerNonce={rogueTriggerNonce}
          />

          <AgentChatSection />
        </div>

        {activeTab === 'auditor' && <ManifestLinter />}
        {activeTab === 'receipts' && (
          <AuditReceiptLedger
            receipts={receipts}
            onClearReceipts={handleClearReceipts}
            onRunDemo={handleWatchBlockRogue}
          />
        )}
        {activeTab === 'install' && <ExtensionAndSdk />}
      </main>

      <Footer />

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

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </MotionConfig>
  );
}
