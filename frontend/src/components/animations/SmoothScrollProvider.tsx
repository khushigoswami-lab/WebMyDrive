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
        const path = window.location.pathname;
        if (
          path.startsWith("/admin") ||
          path.startsWith("/distributor") ||
          path.startsWith("/user")
        ) {
          return true;
        }
        // Prevent Lenis smooth scrolling inside portals, modals, sheets, or code editors
        return (
          node.hasAttribute("data-lenis-prevent") ||
          !!node.closest("[data-lenis-prevent]") ||
          !!node.closest("[role='dialog']") ||
          !!node.closest("[role='menu']") ||
          !!node.closest(".no-lenis") ||
          !!node.closest("main") ||
          !!node.closest("aside")
        );
      },
    });

    setLenis(instance);

    return () => {
      destroyLenis();
      setLenis(null);
    };
  }, []);

  // When inside admin, distributor, or user portals, stop Lenis from intercepting mouse wheel events
  useEffect(() => {
    const isPortal =
      location.pathname.startsWith("/admin") ||
      location.pathname.startsWith("/distributor") ||
      location.pathname.startsWith("/user");

    if (lenis) {
      if (isPortal) {
        lenis.stop();
      } else {
        lenis.start();
      }
    }
  }, [location.pathname, lenis]);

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
