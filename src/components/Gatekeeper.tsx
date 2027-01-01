import { AnimatePresence, motion } from 'motion/react';
import { SPRING_BADGE, prefersReducedMotion } from '../lib/motion';

export type GatekeeperMood = 'calm' | 'approval' | 'blocked' | 'alarmed';

const VERDICT_LABELS: Record<GatekeeperMood, string> = {
  calm: 'ALLOWED',
  approval: 'APPROVAL REQUIRED',
  blocked: 'BLOCKED',
  alarmed: 'KEY CHANGED / Rug-Pull',
};

export interface GatekeeperProps {
  mood: GatekeeperMood;
  size: number;
  /** Decorative uses empty alt + aria-hidden; false sets alt="AgentGate Gatekeeper: <verdict>" */
  decorative?: boolean;
  verdictLabel?: string;
  /** Special micro-animation states */
  scanning?: boolean;
  slamKey?: string | number;
  wobbleKey?: string | number;
  showDustPuffs?: boolean;
  showAlertBang?: boolean;
  className?: string;
}

export function Gatekeeper({
  mood,
  size,
  decorative = true,
  verdictLabel,
  scanning = false,
  slamKey,
  wobbleKey,
  showDustPuffs = false,
  showAlertBang = false,
  className = '',
}: GatekeeperProps) {
  const reduced = prefersReducedMotion();
  const src = `/mascot/gatekeeper-${mood}.png`;
  const altText = decorative
    ? ''
    : `AgentGate Gatekeeper: ${verdictLabel ?? VERDICT_LABELS[mood]}`;

  // Choose subtle, purposeful animation per state (disabled cleanly under prefers-reduced-motion)
  const animateProps = reduced
    ? {}
    : scanning
      ? {
          x: [-2, 2, -2],
          transition: { duration: 0.9, repeat: Infinity, ease: 'easeInOut' as const },
        }
      : mood === 'blocked' && slamKey !== undefined
        ? {
            scaleY: [1, 0.92, 1.02, 1],
            scaleX: [1, 1.06, 0.98, 1],
            x: [0, -3, 3, -2, 2, 0],
            transition: {
              scaleY: { duration: 0.34, times: [0, 0.35, 0.72, 1], ease: [0.22, 1, 0.36, 1] as const },
              scaleX: { duration: 0.34, times: [0, 0.35, 0.72, 1], ease: [0.22, 1, 0.36, 1] as const },
              x: { duration: 0.25, delay: 0.08, ease: 'easeInOut' as const },
            },
          }
        : mood === 'alarmed' && wobbleKey !== undefined
          ? {
              rotate: [0, -6, 6, -4, 3, 0],
              transition: { duration: 0.42, ease: 'easeInOut' as const },
            }
          : { x: 0, rotate: 0, scaleX: 1, scaleY: 1 };

  const motionKey =
    mood === 'blocked' && slamKey !== undefined
      ? `gk-blocked-${slamKey}`
      : mood === 'alarmed' && wobbleKey !== undefined
        ? `gk-alarmed-${wobbleKey}`
        : `gk-${mood}-${scanning ? 'scan' : 'idle'}`;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Pop-in red "!!" accent for Rug-Pull / KEY CHANGED */}
      <AnimatePresence>
        {showAlertBang && mood === 'alarmed' && (
          <motion.span
            key={`bang-${wobbleKey ?? 0}`}
            aria-hidden="true"
            initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.5, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={SPRING_BADGE}
            className="pointer-events-none absolute -right-1 -top-1.5 z-10 rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[9px] font-black leading-none text-white shadow"
          >
            !!
          </motion.span>
        )}
      </AnimatePresence>

      <motion.img
        key={motionKey}
        src={src}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        alt={altText}
        aria-hidden={decorative ? 'true' : undefined}
        animate={animateProps}
        className="block h-full w-full object-contain origin-bottom"
      />

      {/* Tiny dust-puff pair fading in at the Gatekeeper's feet on BLOCKED slam */}
      <AnimatePresence>
        {showDustPuffs && mood === 'blocked' && !reduced && (
          <>
            <motion.span
              key={`puff-l-${slamKey ?? 0}`}
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.4, x: 4 }}
              animate={{ opacity: [0, 0.85, 0], scale: [0.4, 1.05, 1.25], x: [4, -4, -7] }}
              transition={{ duration: 0.55, delay: 0.08, ease: 'easeOut' }}
              className="pointer-events-none absolute -left-1 bottom-0.5 h-2.5 w-2.5 rounded-full bg-[#D6D6CE]"
            />
            <motion.span
              key={`puff-r-${slamKey ?? 0}`}
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.4, x: -4 }}
              animate={{ opacity: [0, 0.85, 0], scale: [0.4, 1.05, 1.25], x: [-4, 4, 7] }}
              transition={{ duration: 0.55, delay: 0.08, ease: 'easeOut' }}
              className="pointer-events-none absolute -right-1 bottom-0.5 h-2.5 w-2.5 rounded-full bg-[#D6D6CE]"
            />
          </>
        )}
      </AnimatePresence>
    </span>
  );
}
