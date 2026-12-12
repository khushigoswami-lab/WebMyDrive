import Lenis from "lenis";
import { gsap, ScrollTrigger, prefersReducedMotion } from "./gsap-config";

let lenisInstance: Lenis | null = null;
let tickerCallback: ((time: number) => void) | null = null;

export interface LenisOptions {
  duration?: number;
  smoothWheel?: boolean;
  wheelMultiplier?: number;
  touchMultiplier?: number;
  prevent?: (node: HTMLElement) => boolean;
}

/**
 * Initializes the singleton Lenis smooth scrolling instance
 * synchronized with GSAP ScrollTrigger ticker.
 */
export function initLenis(options: LenisOptions = {}): Lenis | null {
  if (typeof window === "undefined") return null;

  // If user prefers reduced motion, do not force smooth inertia scrolling
  if (prefersReducedMotion()) {
    return null;
  }

  if (lenisInstance) {
    return lenisInstance;
  }

  lenisInstance = new Lenis({
    duration: options.duration ?? 1.1,
    easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    orientation: "vertical",
    gestureOrientation: "vertical",
    smoothWheel: options.smoothWheel ?? true,
    wheelMultiplier: options.wheelMultiplier ?? 1.0,
    touchMultiplier: options.touchMultiplier ?? 1.2,
    prevent: options.prevent,
  });

  // Synchronize Lenis scroll updates with GSAP ScrollTrigger
  lenisInstance.on("scroll", () => {
    ScrollTrigger.update();
  });

  // Pipe GSAP ticker to Lenis requestAnimationFrame
  tickerCallback = (time: number) => {
    if (lenisInstance) {
      lenisInstance.raf(time * 1000);
    }
  };

  gsap.ticker.add(tickerCallback);
  gsap.ticker.lagSmoothing(0);

  return lenisInstance;
}

/**
 * Returns the active Lenis instance if initialized.
 */
export function getLenis(): Lenis | null {
  return lenisInstance;
}

/**
 * Smoothly scrolls to a target selector, element, or scroll position.
 */
export function smoothScrollTo(
  target: string | HTMLElement | number,
  options: { offset?: number; duration?: number; immediate?: boolean } = {}
) {
  if (typeof window === "undefined") return;

  if (lenisInstance) {
    lenisInstance.scrollTo(target, {
      offset: options.offset ?? 0,
      duration: options.duration ?? 1.2,
      immediate: options.immediate ?? false,
    });
  } else {
    // Native fallback when Lenis is inactive or in reduced-motion mode
    if (typeof target === "number") {
      window.scrollTo({
        top: target + (options.offset ?? 0),
        behavior: options.immediate ? "instant" : "smooth",
      });
    } else {
      const el = typeof target === "string" ? document.querySelector(target) : target;
      if (el) {
        el.scrollIntoView({ behavior: options.immediate ? "instant" : "smooth" });
      }
    }
  }
}

/**
 * Destroys the Lenis instance and detaches from GSAP ticker.
 */
export function destroyLenis() {
  if (tickerCallback) {
    gsap.ticker.remove(tickerCallback);
    tickerCallback = null;
  }
  if (lenisInstance) {
    lenisInstance.destroy();
    lenisInstance = null;
  }
}
