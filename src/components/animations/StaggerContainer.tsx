import React, { useRef, useEffect } from "react";
import { gsap, prefersReducedMotion, ANIMATION_CONFIG } from "@/lib/animations/gsap-config";

export interface StaggerContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  stagger?: number;
  duration?: number;
  distance?: number;
  threshold?: string;
  once?: boolean;
  itemSelector?: string;
  as?: React.ElementType;
}

export function StaggerContainer({
  children,
  stagger = ANIMATION_CONFIG.stagger.normal,
  duration = ANIMATION_CONFIG.duration.normal,
  distance = ANIMATION_CONFIG.distance.md,
  threshold = "top 85%",
  once = true,
  itemSelector = ".stagger-item",
  className = "",
  as: Component = "div",
  ...rest
}: StaggerContainerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (prefersReducedMotion()) {
      const items = container.querySelectorAll(itemSelector);
      gsap.set(items, { opacity: 1, y: 0, scale: 1, clearProps: "all" });
      return;
    }

    const ctx = gsap.context(() => {
      const items = container.querySelectorAll(itemSelector);
      if (items.length === 0) return;

      gsap.fromTo(
        items,
        {
          opacity: 0,
          y: distance,
        },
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
  }, [stagger, duration, distance, threshold, once, itemSelector]);

  return (
    <Component ref={containerRef} className={className} {...rest}>
      {children}
    </Component>
  );
}

export interface StaggerItemProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  as?: React.ElementType;
}

export function StaggerItem({
  children,
  className = "",
  as: Component = "div",
  ...rest
}: StaggerItemProps) {
  return (
    <Component className={`stagger-item ${className}`.trim()} {...rest}>
      {children}
    </Component>
  );
}
