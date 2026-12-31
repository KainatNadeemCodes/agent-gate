import type { Transition, Variants } from 'motion/react';

export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const DURATIONS = {
  fast: 0.15,
  state: 0.25,
  enter: 0.4,
  scan: 1.2,
} as const;

export const SPRING_BADGE: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 28,
};

export const TRANSITION_ENTER: Transition = {
  duration: DURATIONS.enter,
  ease: EASE_OUT,
};

export const TRANSITION_STATE: Transition = {
  duration: DURATIONS.state,
  ease: EASE_OUT,
};

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: TRANSITION_ENTER,
  },
};

export const staggerContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.07,
    },
  },
};

export const verdictSpringVariants: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: SPRING_BADGE,
  },
};

export const blockShakeKeyframes = {
  x: [0, -3, 3, -2, 2, 0],
  transition: { duration: 0.25, ease: 'easeInOut' as const },
};

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
