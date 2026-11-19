import React, { createContext, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import Lenis from "lenis";
import { initLenis, destroyLenis, smoothScrollTo, getLenis } from "@/lib/animations/lenis";
import { ScrollTrigger } from "@/lib/animations/gsap-config";

interface SmoothScrollContextType {
  lenis: Lenis | null;
  scrollTo: (
    target: string | HTMLElement | number,
    options?: { offset?: number; duration?: number; immediate?: boolean }
  ) => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextType>({
  lenis: null,
  scrollTo: () => {},
});

export const useLenis = () => useContext(SmoothScrollContext);

export interface SmoothScrollProviderProps {
  children: React.ReactNode;
}

export function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  const [lenis, setLenis] = useState<Lenis | null>(null);
  const location = useLocation();

  useEffect(() => {
    const instance = initLenis({
      duration: 1.1,
      smoothWheel: true,
      wheelMultiplier: 1.0,
      touchMultiplier: 1.2,
      prevent: (node) => {
        // Prevent Lenis smooth scrolling inside modal dialogs, sheets, or code editors
        return (
          node.hasAttribute("data-lenis-prevent") ||
          !!node.closest("[role='dialog']") ||
          !!node.closest("[role='menu']") ||
          !!node.closest(".no-lenis")
        );
      },
    });

    setLenis(instance);

    return () => {
      destroyLenis();
      setLenis(null);
    };
  }, []);

  // Whenever route changes, scroll to top smoothly (unless deep link handled) and refresh ScrollTrigger
  useEffect(() => {
    const timer = setTimeout(() => {
      ScrollTrigger.refresh();
    }, 100);

    return () => clearTimeout(timer);
  }, [location.pathname]);

  return (
    <SmoothScrollContext.Provider
      value={{
        lenis,
        scrollTo: smoothScrollTo,
      }}
    >
      {children}
    </SmoothScrollContext.Provider>
  );
}
