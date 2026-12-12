import React, { useRef, useEffect } from "react";
import { gsap, prefersReducedMotion, ANIMATION_CONFIG } from "@/lib/animations/gsap-config";

export interface TextRevealProps extends React.HTMLAttributes<HTMLHeadingElement> {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  threshold?: string;
  className?: string;
  as?: "h1" | "h2" | "h3" | "h4" | "p" | "span" | "div";
}

/**
 * TextReveal provides a smooth, readable headline entrance with subtle upward
 * translation and opacity fade, avoiding jarring letter-by-letter effects.
 */
export function TextReveal({
  children,
  delay = 0,
  duration = 0.75,
  threshold = "top 85%",
  className = "",
  as: Component = "h2",
  ...rest
}: TextRevealProps) {
  const textRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;

    if (prefersReducedMotion()) {
      gsap.set(el, { opacity: 1, y: 0, clearProps: "all" });
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        {
          opacity: 0,
          y: 24,
        },
        {
          opacity: 1,
          y: 0,
          duration,
          delay,
          ease: ANIMATION_CONFIG.ease.out,
          scrollTrigger: {
            trigger: el,
            start: threshold,
            once: true,
          },
          onComplete: () => {
            gsap.set(el, { clearProps: "willChange" });
          },
        }
      );
    }, textRef);

    return () => ctx.revert();
  }, [delay, duration, threshold]);

  // @ts-expect-error dynamic component ref
  return (
    <Component ref={textRef} className={className} {...rest}>
      {children}
    </Component>
  );
}

