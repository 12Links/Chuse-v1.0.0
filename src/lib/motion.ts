/**
 * Samsung UK UX26 Motion Presets
 * Extracted directly from Samsung's UX26 cubic-bezier curves:
 *  - Primary deceleration: cubic-bezier(0.35, 0, 0.36, 1)
 *  - Micro UI interactions: cubic-bezier(0.4, 0, 0.2, 1)
 *  - Reveal & showcase:     cubic-bezier(0.33, 0, 0.3, 1)
 */
export const SAMSUNG_EASE = [0.35, 0, 0.36, 1] as const;
export const SAMSUNG_FAST_EASE = [0.4, 0, 0.2, 1] as const;
export const SAMSUNG_REVEAL_EASE = [0.33, 0, 0.3, 1] as const;

export const uxPageTransition = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.26, ease: SAMSUNG_EASE },
};

export const uxCardEntrance = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.32, ease: SAMSUNG_REVEAL_EASE },
};

export const uxPillTransition = {
  duration: 0.24,
  ease: SAMSUNG_EASE,
};

export const uxFloatingSpring = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};
