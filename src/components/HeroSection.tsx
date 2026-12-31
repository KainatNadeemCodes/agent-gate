import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ShieldBan, Globe, ArrowRight, KeyRound, Package, Scale } from 'lucide-react';
import {
  EASE_OUT,
  fadeUpVariants,
  prefersReducedMotion,
  staggerContainerVariants,
} from '../lib/motion';

interface HeroSectionProps {
  onWatchBlockRogue: () => void;
  onAuditAnySite: () => void;
}

function useCountUp(target: number, decimals = 0, durationMs = 750) {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));

  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Number((target * eased).toFixed(decimals)));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, decimals, durationMs]);

  return value;
}

export function HeroSection({ onWatchBlockRogue, onAuditAnySite }: HeroSectionProps) {
  const verdictsCount = useCountUp(3, 0, 650);
  const keyBits = useCountUp(256, 0, 800);
  const sdkSize = useCountUp(10.5, 1, 800);

  return (
    <motion.section
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="mx-auto max-w-4xl pt-2 text-center sm:pt-5"
    >
      <motion.div variants={fadeUpVariants}>
        <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-[#E3E3DD] bg-white/95 px-3.5 py-1 text-[11px] font-semibold text-[#5A6270] shadow-2xs">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          Open Agentic Web • WWAW MVP 0.3 • Browser Extension &amp; SDK
        </div>
      </motion.div>

      <motion.h1
        variants={fadeUpVariants}
        className="mt-4 font-extrabold tracking-[-0.035em] text-[#0C0F14]"
        style={{ fontSize: 'clamp(2.5rem, 6vw, 4.5rem)', lineHeight: 1.05 }}
      >
        Trust every AI agent{' '}
        <span className="relative inline-block whitespace-nowrap">
          <span className="font-serif-editorial hero-shimmer font-normal italic">before</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 180 14"
            fill="none"
            className="pointer-events-none absolute -bottom-1 left-0 h-[10px] w-full"
            preserveAspectRatio="none"
          >
            <motion.path
              d="M3 10.5C45 3.5 130 2.5 177 9"
              stroke="#059669"
              strokeWidth="2.8"
              strokeLinecap="round"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 0.85 }}
              transition={{ duration: 0.75, delay: 0.25, ease: EASE_OUT }}
            />
          </svg>
        </span>{' '}
        it acts.
      </motion.h1>

      <motion.p
        variants={fadeUpVariants}
        className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-[#5A6270] sm:text-base"
      >
        A browser-native policy firewall that verifies manifests, stops key-swap rug-pulls, and
        blocks indirect prompt injection — with zero servers required.
      </motion.p>

      {/* Primary & Secondary Hero CTAs */}
      <motion.div
        variants={fadeUpVariants}
        className="mt-6 flex flex-wrap items-center justify-center gap-3"
      >
        <button
          type="button"
          onClick={onWatchBlockRogue}
          className="ag-btn inline-flex items-center gap-2 rounded-full bg-[#0C0F14] px-5 py-3 text-xs font-bold text-white shadow-md shadow-black/15 hover:bg-rose-700 sm:px-6 sm:text-sm"
        >
          <ShieldBan className="h-4 w-4 text-rose-300" />
          <span>Watch it block a rogue agent</span>
          <ArrowRight className="h-3.5 w-3.5 opacity-80" />
        </button>

        <button
          type="button"
          onClick={onAuditAnySite}
          className="ag-btn inline-flex items-center gap-2 rounded-full border border-[#DCDCD5] bg-white px-5 py-3 text-xs font-bold text-[#0C0F14] hover:border-[#0C0F14] sm:px-6 sm:text-sm"
        >
          <Globe className="h-4 w-4 text-emerald-600" />
          <span>Audit any site</span>
        </button>
      </motion.div>

      {/* 3 True Proof Stats with Count-Up */}
      <motion.div
        variants={fadeUpVariants}
        className="mx-auto mt-7 grid max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-3"
      >
        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#E6E6E1] bg-white/85 px-4 py-2.5 shadow-2xs">
          <Scale className="h-4 w-4 shrink-0 text-emerald-600" />
          <div className="text-left">
            <div className="font-mono text-xs font-bold text-[#0C0F14]">
              {verdictsCount} verdicts
            </div>
            <div className="text-[11px] text-[#5A6270]">Allow · Approve · Block</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#E6E6E1] bg-white/85 px-4 py-2.5 shadow-2xs">
          <KeyRound className="h-4 w-4 shrink-0 text-emerald-600" />
          <div className="text-left">
            <div className="font-mono text-xs font-bold text-[#0C0F14]">
              ECDSA P-{keyBits} signed
            </div>
            <div className="text-[11px] text-[#5A6270]">TOFU key-pinned receipts</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#E6E6E1] bg-white/85 px-4 py-2.5 shadow-2xs">
          <Package className="h-4 w-4 shrink-0 text-emerald-600" />
          <div className="text-left">
            <div className="font-mono text-xs font-bold text-[#0C0F14]">
              {sdkSize.toFixed(1)} KB SDK
            </div>
            <div className="text-[11px] text-[#5A6270]">Zero-dep Web Crypto</div>
          </div>
        </div>
      </motion.div>
    </motion.section>
  );
}
