import { useEffect, useRef, useCallback } from "react";
import { gsap, ScrollTrigger, prefersReducedMotion, ANIMATION_CONFIG } from "@/lib/animations/gsap-config";
import { smoothScrollTo, getLenis } from "@/lib/animations/lenis";

export type RevealVariant =
  | "fade-up"
  | "fade-in"
  | "slide-left"
  | "slide-right"
  | "scale-reveal"
  | "mask-reveal";

export interface ScrollRevealOptions {
  variant?: RevealVariant;
  duration?: number;
  delay?: number;
  distance?: number;
  threshold?: string; // e.g. "top 85%"
  once?: boolean;
  ease?: string;
}

/**
 * Hook to animate an element on scroll using GSAP ScrollTrigger
 * with full memory safety and cleanup via gsap.context().
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>(
  options: ScrollRevealOptions = {}
) {
  const elementRef = useRef<T | null>(null);

  const {
    variant = "fade-up",
    duration = ANIMATION_CONFIG.duration.normal,
    delay = 0,
    distance = ANIMATION_CONFIG.distance.md,
    threshold = "top 85%",
    once = true,
    ease = ANIMATION_CONFIG.ease.out,
  } = options;

  useEffect(() => {
    const el = elementRef.current;
    if (!el) return;

    if (prefersReducedMotion()) {
      gsap.set(el, { opacity: 1, x: 0, y: 0, scale: 1, clearProps: "all" });
      return;
    }

    const ctx = gsap.context(() => {
      let fromVars: gsap.TweenVars = { opacity: 0 };

      switch (variant) {
        case "fade-up":
          fromVars = { opacity: 0, y: distance };
          break;
        case "fade-in":
          fromVars = { opacity: 0 };
          break;
        case "slide-left":
          fromVars = { opacity: 0, x: -distance };
          break;
        case "slide-right":
          fromVars = { opacity: 0, x: distance };
          break;
        case "scale-reveal":
          fromVars = { opacity: 0, scale: 0.95, y: distance * 0.4 };
          break;
        case "mask-reveal":
          fromVars = { opacity: 0, clipPath: "inset(20% 0% 0% 0%)", y: distance * 0.5 };
          break;
      }

      gsap.fromTo(
        el,
        fromVars,
        {
          opacity: 1,
          x: 0,
          y: 0,
          scale: 1,
          clipPath: "inset(0% 0% 0% 0%)",
          duration,
          delay,
          ease,
          scrollTrigger: {
            trigger: el,
            start: threshold,
            toggleActions: once ? "play none none none" : "play reverse play reverse",
            once,
          },
          onComplete: () => {
            // Clean up willChange / transforms to preserve natural CSS hover transitions
            gsap.set(el, { clearProps: "willChange,transformOrigin" });
          },
        }
      );
    }, elementRef);

    return () => ctx.revert();
  }, [variant, duration, delay, distance, threshold, once, ease]);

  return elementRef;
}

export interface StaggerRevealOptions {
  childSelector: string;
  stagger?: number;
  duration?: number;
  distance?: number;
  threshold?: string;
  once?: boolean;
}

/**
 * Hook to animate child elements sequentially on scroll using GSAP.
 */
export function useStaggerReveal<T extends HTMLElement = HTMLDivElement>(
  options: StaggerRevealOptions
) {
  const containerRef = useRef<T | null>(null);
  const {
    childSelector,
    stagger = ANIMATION_CONFIG.stagger.normal,
    duration = ANIMATION_CONFIG.duration.normal,
    distance = ANIMATION_CONFIG.distance.md,
    threshold = "top 85%",
    once = true,
  } = options;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (prefersReducedMotion()) {
      const items = container.querySelectorAll(childSelector);
      gsap.set(items, { opacity: 1, y: 0, clearProps: "all" });
      return;
    }

    const ctx = gsap.context(() => {
      const items = container.querySelectorAll(childSelector);
      if (items.length === 0) return;

      gsap.fromTo(
        items,
        { opacity: 0, y: distance },
        {
          opacity: 1,
          y: 0,
          duration,
          stagger,
          ease: ANIMATION_CONFIG.ease.out,
          scrollTrigger: {
            trigger: container,
            start: threshold,
            toggleActions: once ? "play none none none" : "play reverse play reverse",
            once,
          },
          onComplete: () => {
            gsap.set(items, { clearProps: "willChange" });
          },
        }
      );
    }, containerRef);

    return () => ctx.revert();
  }, [childSelector, stagger, duration, distance, threshold, once]);

  return containerRef;
}

/**
 * Hook for subtle scroll parallax on backgrounds or decorative items.
 */
export function useParallax<T extends HTMLElement = HTMLDivElement>(
  speed: number = 0.15
) {
  const elementRef = useRef<T | null>(null);

  useEffect(() => {
    const el = elementRef.current;
    if (!el) return;

    if (prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.to(el, {
        y: () => -100 * speed,
        ease: "none",
        scrollTrigger: {
          trigger: el,
          start: "top bottom",
          end: "bottom top",
          scrub: 1,
        },
      });
    }, elementRef);

    return () => ctx.revert();
  }, [speed]);

  return elementRef;
}

/**
 * Programmatic smooth scrolling hook.
 */
export function useSmoothScroll() {
  const scrollTo = useCallback(
    (
      target: string | HTMLElement | number,
      options: { offset?: number; duration?: number; immediate?: boolean } = {}
    ) => {
      smoothScrollTo(target, options);
    },
    []
  );

  return {
    scrollTo,
    lenis: getLenis(),
  };
}
