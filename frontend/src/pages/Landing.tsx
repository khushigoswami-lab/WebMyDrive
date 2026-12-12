import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Hero } from "@/components/sections/Hero";
import { Stats } from "@/components/sections/Stats";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { Pricing } from "@/components/sections/Pricing";
import { FAQ } from "@/components/sections/FAQ";
import { Contact } from "@/components/sections/Contact";
import { smoothScrollTo } from "@/lib/animations/lenis";

export default function Landing() {
  const location = useLocation();

  // Support state.scrollTo and legacy /#pricing deep-links (stripping # from URL bar)
  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    const targetId = (location.state as { scrollTo?: string } | null)?.scrollTo || hash;
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    if (!targetId) return;
    const t = window.setTimeout(() => {
      const el = document.getElementById(targetId);
      if (el) {
        smoothScrollTo(el, { offset: -72, duration: 1.1 });
      }
    }, 100);
    return () => window.clearTimeout(t);
  }, [location]);

  return (
    <div className="min-h-screen flex flex-col font-sans text-[#101B49] selection:bg-[#F20B78]/20 selection:text-[#F20B78] bg-white">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <Stats />
        <HowItWorks />
        <Pricing />
        <FAQ />
        <Contact />
      </main>
      <Footer />
    </div>
  );
}
