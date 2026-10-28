import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Hero } from "@/components/sections/Hero";
import { TrustedBy } from "@/components/sections/TrustedBy";
import { Stats } from "@/components/sections/Stats";
import { StorageCalculator } from "@/components/sections/StorageCalculator";
import { Features } from "@/components/sections/Features";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { Pricing } from "@/components/sections/Pricing";
import { FAQ } from "@/components/sections/FAQ";
import { Contact } from "@/components/sections/Contact";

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
      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
    }, 80);
    return () => window.clearTimeout(t);
  }, [location]);

  return (
    <div className="min-h-screen flex flex-col font-sans selection:bg-blue-500/20 selection:text-blue-600 bg-white">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <TrustedBy />
        <Stats />
        <Pricing />
        <StorageCalculator />
        <Features />
        <HowItWorks />
        <FAQ />
        <Contact />
      </main>
      <Footer />
    </div>
  );
}
