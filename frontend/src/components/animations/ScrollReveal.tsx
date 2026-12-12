import React, { useRef, useEffect } from "react";
import { gsap, prefersReducedMotion, ANIMATION_CONFIG } from "@/lib/animations/gsap-config";
import { RevealVariant } from "@/hooks/use-scroll-animation";

export interface ScrollRevealProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: RevealVariant;
  duration?: number;
  delay?: number;
  distance?: number;
  threshold?: string;
  once?: boolean;
  ease?: string;
  className?: string;
  as?: React.ElementType;
}

export function ScrollReveal({
  children,
  variant = "fade-up",
  duration = ANIMATION_CONFIG.duration.normal,
  delay = 0,
  distance = ANIMATION_CONFIG.distance.md,
  threshold = "top 85%",
  once = true,
  ease = ANIMATION_CONFIG.ease.out,
  className = "",
  as: Component = "div",
  ...rest
}: ScrollRevealProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (prefersReducedMotion()) {
      gsap.set(el, { opacity: 1, x: 0, y: 0, scale: 1, clearProps: "all" });
      return;
    }

    const ctx = gsap.context(() => {
      let fromProps: gsap.TweenVars = { opacity: 0 };

      switch (variant) {
        case "fade-up":
          fromProps = { opacity: 0, y: distance };
          break;
        case "fade-in":
          fromProps = { opacity: 0 };
          break;
        case "slide-left":
          fromProps = { opacity: 0, x: -distance };
          break;
        case "slide-right":
          fromProps = { opacity: 0, x: distance };
          break;
        case "scale-reveal":
          fromProps = { opacity: 0, scale: 0.94, y: distance * 0.3 };
          break;
        case "mask-reveal":
          fromProps = { opacity: 0, clipPath: "inset(20% 0% 0% 0%)", y: distance * 0.4 };
          break;
      }

      gsap.fromTo(
        el,
        fromProps,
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
            // Restore native CSS transitions so hover states work seamlessly
            gsap.set(el, { clearProps: "willChange,transformOrigin" });
          },
        }
      );
    }, containerRef);

    return () => ctx.revert();
  }, [variant, duration, delay, distance, threshold, once, ease]);

  return (
    <Component ref={containerRef} className={className} {...rest}>
      {children}
    </Component>
  );
}

/**
 * Convenient shorthand components
 */
export const FadeUp = (props: Omit<ScrollRevealProps, "variant">) => (
  <ScrollReveal variant="fade-up" {...props} />
);

export const FadeIn = (props: Omit<ScrollRevealProps, "variant">) => (
  <ScrollReveal variant="fade-in" {...props} />
);

export const SlideFromLeft = (props: Omit<ScrollRevealProps, "variant">) => (
  <ScrollReveal variant="slide-left" {...props} />
);

export const SlideFromRight = (props: Omit<ScrollRevealProps, "variant">) => (
  <ScrollReveal variant="slide-right" {...props} />
);

export const ScaleReveal = (props: Omit<ScrollRevealProps, "variant">) => (
  <ScrollReveal variant="scale-reveal" {...props} />
);
