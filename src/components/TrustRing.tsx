import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { EASE_OUT, prefersReducedMotion } from '../lib/motion';

interface TrustRingProps {
  score: number;
  verdict: 'ALLOW' | 'REQUIRE_HUMAN_APPROVAL' | 'BLOCK';
  size?: number;
  scanning?: boolean;
  animKey?: string | number;
}

export function TrustRing({
  score,
  verdict,
  size = 68,
  scanning = false,
  animKey,
}: TrustRingProps) {
  const strokeWidth = 5.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const targetOffset = scanning ? circumference * 0.72 : circumference - (clamped / 100) * circumference;

  const [displayScore, setDisplayScore] = useState(() =>
    prefersReducedMotion() || scanning ? clamped : 0
  );

  useEffect(() => {
    if (scanning) {
      setDisplayScore(0);
      return;
    }
    if (prefersReducedMotion()) {
      setDisplayScore(clamped);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 620;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(clamped * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [clamped, scanning, animKey]);

  const strokeColor = scanning
    ? '#6B7280'
    : verdict === 'ALLOW'
      ? '#059669'
      : verdict === 'REQUIRE_HUMAN_APPROVAL'
        ? '#D97706'
        : '#E11D48';

  const trackColor = scanning
    ? '#E5E7EB'
    : verdict === 'ALLOW'
      ? '#D1FAE5'
      : verdict === 'REQUIRE_HUMAN_APPROVAL'
        ? '#FEF3C7'
        : '#FFE4E6';

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
          className="transition-colors duration-400"
        />
        <motion.circle
          key={String(animKey ?? '') + String(scanning)}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference, stroke: '#9CA3AF' }}
          animate={{ strokeDashoffset: targetOffset, stroke: strokeColor }}
          transition={{ duration: scanning ? 0.5 : 0.65, ease: EASE_OUT }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-base font-bold leading-none text-[#0C0F14]">
          {scanning ? '…' : displayScore}
        </span>
        <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#6B7280]">
          trust
        </span>
      </div>
    </div>
  );
}
