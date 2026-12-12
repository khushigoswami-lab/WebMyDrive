import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Ensure ScrollTrigger is registered only once
if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * Checks if the user prefers reduced motion.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Global animation design tokens and easing curves
 */
export const ANIMATION_CONFIG = {
  duration: {
    fast: 0.25,
    normal: 0.7,
    slow: 1.0,
  },
  ease: {
    out: "power3.out",
    inOut: "power3.inOut",
    smooth: "cubic-bezier(0.16, 1, 0.3, 1)",
    expoOut: "expo.out",
  },
  distance: {
    sm: 16,
    md: 28,
    lg: 44,
  },
  stagger: {
    fast: 0.06,
    normal: 0.1,
    slow: 0.15,
  },
} as const;

export { gsap, ScrollTrigger };
