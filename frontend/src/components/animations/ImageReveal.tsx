import React, { useRef, useEffect } from "react";
import { gsap, prefersReducedMotion, ANIMATION_CONFIG } from "@/lib/animations/gsap-config";

export interface ImageRevealProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  direction?: "up" | "right" | "left" | "center";
  duration?: number;
  delay?: number;
  threshold?: string;
  className?: string;
  scaleAmount?: number;
}

export function ImageReveal({
  children,
  direction = "right",
  duration = 0.85,
  delay = 0,
  threshold = "top 85%",
  className = "",
  scaleAmount = 1.05,
  ...rest
}: ImageRevealProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (prefersReducedMotion()) {
      gsap.set(el, { opacity: 1, scale: 1, clearProps: "all" });
      return;
    }

    const ctx = gsap.context(() => {
      let initialClip = "inset(0% 0% 0% 100%)"; // from right
      if (direction === "left") initialClip = "inset(0% 100% 0% 0%)";
      if (direction === "up") initialClip = "inset(100% 0% 0% 0%)";
      if (direction === "center") initialClip = "inset(15% 15% 15% 15%)";

      gsap.fromTo(
        el,
        {
          opacity: 0,
          scale: scaleAmount,
          clipPath: initialClip,
        },
        {
          opacity: 1,
          scale: 1,
          clipPath: "inset(0% 0% 0% 0%)",
          duration,
          delay,
          ease: ANIMATION_CONFIG.ease.out,
          scrollTrigger: {
            trigger: el,
            start: threshold,
            once: true,
          },
          onComplete: () => {
            gsap.set(el, { clearProps: "clipPath,willChange" });
          },
        }
      );
    }, containerRef);

    return () => ctx.revert();
  }, [direction, duration, delay, threshold, scaleAmount]);

  return (
    <div
      ref={containerRef}
      className={`overflow-hidden relative ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}
