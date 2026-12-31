import { ShieldCheck, SlidersHorizontal, Chrome } from 'lucide-react';

export type ActiveTab = 'shield' | 'auditor' | 'receipts' | 'install';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  receiptCount: number;
  pinCount: number;
  onOpenPolicy: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  receiptCount,
  pinCount,
  onOpenPolicy,
}: HeaderProps) {
  const tabs: Array<{ id: ActiveTab; label: string; count?: number }> = [
    { id: 'shield', label: 'Live Shield' },
    { id: 'auditor', label: 'Audit URL' },
    { id: 'receipts', label: 'Receipts', count: receiptCount },
    { id: 'install', label: 'Extension & SDK' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E6E6E1]/90 bg-[#F7F7F4]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('shield')}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0C0F14] text-white shadow-sm">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-extrabold tracking-tight text-[#0C0F14]">
                AgentGate
              </span>
              <span className="hidden rounded-full border border-[#E2E2DC] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5A6270] md:inline">
                9.3 KB
              </span>
            </div>
          </div>
        </button>

        {/* Centered Pill Navigation */}
        <nav
          aria-label="Primary"
          className="flex flex-wrap items-center gap-1 rounded-full border border-[#E5E5E0] bg-white/90 p-1 shadow-xs"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0C0F14] text-white shadow-xs'
                    : 'text-[#5A6270] hover:text-[#0C0F14]'
                }`}
              >
                {tab.label}
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-[#F1F1ED] text-[#0C0F14]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Utilities */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenPolicy}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E2DC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0C0F14] transition hover:border-[#C8C8C0]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#5A6270]" />
            <span>Policy</span>
            {pinCount > 0 && (
              <span className="rounded-full bg-emerald-100 px-1.5 font-mono text-[10px] text-emerald-800">
                {pinCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('install')}
            className="hidden items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 sm:inline-flex"
          >
            <Chrome className="h-3.5 w-3.5" />
            <span>Add to Browser</span>
          </button>
        </div>
      </div>
    </header>
  );
}
