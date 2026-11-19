import React, { useRef, useEffect } from "react";
import { gsap, prefersReducedMotion } from "@/lib/animations/gsap-config";

export interface ParallaxElementProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  speed?: number; // e.g. 0.15 (positive = moves upward slower, negative = moves downward)
  className?: string;
  as?: React.ElementType;
}

export function ParallaxElement({
  children,
  speed = 0.15,
  className = "",
  as: Component = "div",
  ...rest
}: ParallaxElementProps) {
  const elementRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = elementRef.current;
    if (!el || prefersReducedMotion()) return;

    // Check screen width — avoid heavy parallax on mobile screens
    if (window.innerWidth < 768) return;

    const ctx = gsap.context(() => {
      const movement = 80 * speed;
      gsap.fromTo(
        el,
        { y: -movement },
        {
          y: movement,
          ease: "none",
          scrollTrigger: {
            trigger: el,
            start: "top bottom",
            end: "bottom top",
            scrub: 1.2,
          },
        }
      );
    }, elementRef);

    return () => ctx.revert();
  }, [speed]);

  return (
    <Component ref={elementRef} className={className} {...rest}>
      {children}
    </Component>
  );
}
