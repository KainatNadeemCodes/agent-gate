import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck, SlidersHorizontal, Chrome } from 'lucide-react';
import { SPRING_BADGE } from '../lib/motion';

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
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const tabs: Array<{ id: ActiveTab; label: string; count?: number }> = [
    { id: 'shield', label: 'Live Shield' },
    { id: 'auditor', label: 'Audit URL' },
    { id: 'receipts', label: 'Receipts', count: receiptCount },
    { id: 'install', label: 'Extension & SDK' },
  ];

  return (
    <header
      className={`sticky top-0 z-30 transition-[background-color,border-color,box-shadow] duration-200 ${
        scrolled
          ? 'border-b border-[#E4E4DE] bg-[#F7F7F4]/82 shadow-[0_8px_24px_-18px_rgba(12,15,20,0.22)] backdrop-blur-xl'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('shield')}
          className="flex items-center gap-2 rounded-xl text-left"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0C0F14] text-white shadow-sm sm:h-9 sm:w-9">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-[15px] font-extrabold tracking-tight text-[#0C0F14]">
              AgentGate
            </span>
            <span className="hidden rounded-full border border-[#E2E2DC] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5A6270] md:inline">
              10.5 KB
            </span>
          </div>
        </button>

        {/* Right Utilities */}
        <div className="flex items-center gap-1.5 sm:order-3 sm:gap-2">
          <button
            type="button"
            onClick={onOpenPolicy}
            className="ag-btn inline-flex items-center gap-1.5 rounded-full border border-[#E2E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0C0F14] hover:border-[#0C0F14]"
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
            className="ag-btn hidden items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 sm:inline-flex"
          >
            <Chrome className="h-3.5 w-3.5" />
            <span>Add to Browser</span>
          </button>
        </div>

        {/* Centered Pill Navigation with sliding active-tab indicator */}
        <nav
          aria-label="Primary"
          className="order-3 flex w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-[#E5E5E0] bg-white/90 p-1 shadow-2xs sm:order-2 sm:w-auto sm:rounded-full"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-colors sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                  active ? 'text-white' : 'text-[#5A6270] hover:text-[#0C0F14]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="header-active-tab-pill"
                    transition={SPRING_BADGE}
                    className="absolute inset-0 rounded-full bg-[#0C0F14] shadow-xs"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span
                    className={`relative z-10 rounded-full px-1.5 font-mono text-[10px] ${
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
      </div>
    </header>
  );
}
