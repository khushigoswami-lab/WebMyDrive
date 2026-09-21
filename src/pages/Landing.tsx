import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Hero } from "@/components/sections/Hero";
import { TrustedBy } from "@/components/sections/TrustedBy";
import { Stats } from "@/components/sections/Stats";
import { StorageCalculator } from "@/components/sections/StorageCalculator";
import { Features } from "@/components/sections/Features";
import { ComparisonTable } from "@/components/sections/ComparisonTable";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { Pricing } from "@/components/sections/Pricing";
import { Testimonials } from "@/components/sections/Testimonials";
import { FAQ } from "@/components/sections/FAQ";
import { Contact } from "@/components/sections/Contact";
import { useNavigate } from "react-router-dom";
import { Sparkles, ArrowRight, ShieldCheck, KeyRound, CheckCircle2 } from "lucide-react";

export default function Landing() {
  const navigate = useNavigate();

  const scrollToPricing = () => {
    const el = document.getElementById("pricing");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans selection:bg-blue-500/20 selection:text-blue-600 bg-white">
      <Navbar />
      <main className="flex-1">
        {/* 1. Hero with Interactive Live Cloud Showcase */}
        <Hero />

        {/* 2. Trusted By & Ecosystem Badges Strip */}
        <TrustedBy />

        {/* 3. High-Impact Metrics & Trust SLA Grid */}
        <Stats />

        {/* 4. Interactive ROI & Cloud Storage Savings Calculator */}
        <StorageCalculator />

        {/* 5. Bento-Grid Core Cloud Capabilities */}
        <Features />

        {/* 6. Honest Competitor Comparison Matrix (Linear / Stripe style) */}
        <ComparisonTable />

        {/* 7. Connected 4-Step Onboarding Pipeline */}
        <HowItWorks />

        {/* 8. Scalable Pricing Plans with Annual Discount Switcher */}
        <Pricing />

        {/* 9. Verified Customer Testimonials & Reviews */}
        <Testimonials />

        {/* 10. High-Converting Ambient CTA Banner */}
        <section className="py-20 bg-gradient-to-b from-white via-slate-50 to-white relative overflow-hidden">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="relative rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 border border-slate-800 p-8 sm:p-12 md:p-16 text-center text-white shadow-2xl overflow-hidden">
              {/* Mesh background glows */}
              <div className="absolute top-0 right-1/4 w-[400px] h-[300px] bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute bottom-0 left-1/4 w-[400px] h-[300px] bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

              <div className="relative z-10 max-w-3xl mx-auto">
                {/* Badge */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-400/30 text-cyan-300 text-xs font-semibold tracking-wide uppercase shadow-sm mb-6">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-300 animate-pulse" />
                  <span>Instant Cloud Deployment</span>
                </div>

                <h2 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white mb-6 leading-tight font-display">
                  Ready to Supercharge Your Storage with{" "}
                  <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-indigo-300 bg-clip-text text-transparent">
                    Google Workspace?
                  </span>
                </h2>

                <p className="text-base sm:text-lg text-slate-300 mb-10 leading-relaxed max-w-2xl mx-auto">
                  Pick your desired storage capacity above and start uploading immediately, or activate an existing subscription order key in seconds.
                </p>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-10">
                  <button
                    onClick={scrollToPricing}
                    className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-blue-500 via-indigo-600 to-cyan-500 hover:from-blue-400 hover:to-indigo-500 text-white font-bold text-base shadow-xl shadow-blue-500/30 hover:shadow-2xl hover:scale-105 transition-all duration-200 flex items-center justify-center gap-2"
                  >
                    <span>View All Plans & Subscribe</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>

                  <button
                    onClick={() => navigate("/activate")}
                    className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-base backdrop-blur-md shadow-md hover:border-white/30 hover:scale-105 transition-all duration-200 flex items-center justify-center gap-2"
                  >
                    <KeyRound className="w-4 h-4 text-cyan-300" />
                    <span>Already Purchased? Activate Here</span>
                  </button>
                </div>

                {/* Micro Assurance Checklist */}
                <div className="flex flex-wrap items-center justify-center gap-6 text-xs sm:text-sm text-slate-400 font-medium">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Instant Provisioning
                  </span>
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-cyan-400" />
                    256-Bit AES Data Security
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    100% Tax Deductible (GST)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 11. FAQ Accordion */}
        <FAQ />

        {/* 12. Support & Contact Desk */}
        <Contact />
      </main>
      <Footer />
    </div>
  );
}
