import React, { useState } from "react";
import { Calculator, Sparkles, TrendingDown, FileText, CheckCircle2, ArrowRight, HardDrive, Video, Camera, FileCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FadeUp, ScaleReveal, ParallaxElement } from "@/components/animations";

interface Tier {
  storageTB: number;
  label: string;
  wmdMonthly: number;
  competitorMonthly: number;
  photosK: number;
  videoHrs: number;
  docsK: number;
  badge?: string;
}

const tiers: Tier[] = [
  {
    storageTB: 1,
    label: "1 TB",
    wmdMonthly: 499,
    competitorMonthly: 1100,
    photosK: 350,
    videoHrs: 250,
    docsK: 500,
  },
  {
    storageTB: 2,
    label: "2 TB",
    wmdMonthly: 799,
    competitorMonthly: 1950,
    photosK: 700,
    videoHrs: 500,
    docsK: 1000,
    badge: "Popular for Freelancers",
  },
  {
    storageTB: 5,
    label: "5 TB",
    wmdMonthly: 1499,
    competitorMonthly: 4200,
    photosK: 1800,
    videoHrs: 1250,
    docsK: 2500,
    badge: "Most Popular for Studios",
  },
  {
    storageTB: 10,
    label: "10 TB",
    wmdMonthly: 2699,
    competitorMonthly: 7800,
    photosK: 3600,
    videoHrs: 2500,
    docsK: 5000,
    badge: "Enterprise Recommended",
  },
  {
    storageTB: 20,
    label: "20 TB",
    wmdMonthly: 4999,
    competitorMonthly: 14500,
    photosK: 7200,
    videoHrs: 5000,
    docsK: 10000,
  },
  {
    storageTB: 50,
    label: "50 TB",
    wmdMonthly: 11999,
    competitorMonthly: 34000,
    photosK: 18000,
    videoHrs: 12500,
    docsK: 25000,
    badge: "Custom Agency Capacity",
  },
];

function formatInr(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

export function StorageCalculator() {
  const [selectedIndex, setSelectedIndex] = useState(2); // 5 TB default
  const active = tiers[selectedIndex];

  // Annual calculation
  const wmdAnnual = active.wmdMonthly * 12;
  const competitorAnnual = active.competitorMonthly * 12;
  const annualSavings = competitorAnnual - wmdAnnual;
  const percentSaved = Math.round((annualSavings / competitorAnnual) * 100);

  // 18% GST Input Credit savings
  const gstCredit = Math.round(wmdAnnual * 0.18);

  const scrollToPricing = () => {
    const el = document.getElementById("pricing");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section className="py-24 bg-gradient-to-b from-slate-50/70 via-white to-slate-50/50 relative overflow-hidden">
      {/* Ambient background decoration with subtle parallax */}
      <ParallaxElement speed={0.15} className="absolute top-1/2 left-1/4 -translate-y-1/2 w-[600px] h-[600px] bg-blue-100/30 rounded-full blur-3xl pointer-events-none -z-10" />
      <ParallaxElement speed={-0.15} className="absolute bottom-10 right-1/4 w-[500px] h-[500px] bg-indigo-100/20 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <FadeUp threshold="top 85%" className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold tracking-wide uppercase shadow-sm mb-4">
            <Calculator className="w-3.5 h-3.5 text-blue-600" />
            <span>Interactive ROI Estimator</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight mb-5 font-display">
            Calculate your{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 bg-clip-text text-transparent">
              annual cloud savings
            </span>
          </h2>
          <p className="text-lg text-slate-600 leading-relaxed">
            See how much your business saves with WebMyDrive compared to international cloud storage providers, plus direct GST tax offsets.
          </p>
        </FadeUp>

        {/* Calculator Main Container */}
        <ScaleReveal threshold="top 85%">
          <div className="max-w-5xl mx-auto bg-white rounded-3xl border border-slate-200/90 shadow-2xl shadow-slate-200/60 overflow-hidden">
            {/* Top Control Bar: Storage selector pills */}
            <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Select Required Storage Tier:
                  </label>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 font-display">
                      {active.label}
                    </span>
                    <span className="text-sm font-semibold text-blue-600">
                      Combined Cloud Capacity
                    </span>
                  </div>
                </div>

                {active.badge && (
                  <span className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold">
                    <Sparkles className="w-3 h-3 text-blue-600" />
                    {active.badge}
                  </span>
                )}
              </div>

              {/* Storage Tier Selectors */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3">
                {tiers.map((t, idx) => (
                  <button
                    key={t.storageTB}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`py-3 px-2 rounded-2xl text-center font-bold text-sm transition-all duration-200 ${selectedIndex === idx
                        ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/25 scale-[1.03]"
                        : "bg-white text-slate-700 border border-slate-200 hover:border-blue-300 hover:bg-slate-50"
                      }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Slider */}
              <div className="mt-6">
                <input
                  type="range"
                  min={0}
                  max={tiers.length - 1}
                  step={1}
                  value={selectedIndex}
                  onChange={(e) => setSelectedIndex(Number(e.target.value))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
                <div className="flex justify-between text-[11px] font-semibold text-slate-400 mt-2">
                  <span>1 TB</span>
                  <span>50 TB+</span>
                </div>
              </div>
            </div>

            {/* Calculator Output Grid */}
            <div className="p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              {/* Left: What Fits in this tier */}
              <div className="lg:col-span-5 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
                  What fits inside {active.label} storage:
                </h4>

                <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-blue-100/60 text-blue-600 flex items-center justify-center shrink-0">
                    <Video className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 text-sm">~{active.videoHrs.toLocaleString()} Hours</p>
                    <p className="text-xs text-slate-500 font-medium">4K / 8K Raw Video Footage</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100/60 text-emerald-600 flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 text-sm">~{active.photosK.toLocaleString()}K High-Res Photos</p>
                    <p className="text-xs text-slate-500 font-medium">RAW, Lightroom & Design Files</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-purple-100/60 text-purple-600 flex items-center justify-center shrink-0">
                    <FileCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 text-sm">~{active.docsK.toLocaleString()}K Documents</p>
                    <p className="text-xs text-slate-500 font-medium">PDFs, Code Archives & Spreadsheets</p>
                  </div>
                </div>
              </div>

              {/* Right: Calculated Savings Card */}
              <div className="lg:col-span-7 rounded-3xl bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-7 sm:p-8 shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />

                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 mb-6">
                    <span className="text-xs font-bold uppercase tracking-wider text-cyan-300 bg-cyan-500/10 border border-cyan-400/30 px-3 py-1 rounded-full">
                      Annual Financial Summary
                    </span>
                    <span className="text-xs font-extrabold text-emerald-400 bg-emerald-500/10 border border-emerald-400/30 px-3 py-1 rounded-full flex items-center gap-1">
                      <TrendingDown className="w-3.5 h-3.5" />
                      Save {percentSaved}%
                    </span>
                  </div>

                  {/* Price Comparison */}
                  <div className="grid grid-cols-2 gap-4 pb-6 border-b border-slate-800">
                    <div>
                      <p className="text-xs text-slate-400">WebMyDrive Rate</p>
                      <p className="text-2xl sm:text-3xl font-black text-white mt-1">
                        {formatInr(active.wmdMonthly)}
                        <span className="text-xs font-normal text-slate-400">/mo</span>
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {formatInr(wmdAnnual)} / year
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-400">Other Cloud Providers</p>
                      <p className="text-2xl sm:text-3xl font-black text-slate-400 line-through mt-1">
                        {formatInr(active.competitorMonthly)}
                        <span className="text-xs font-normal">/mo</span>
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {formatInr(competitorAnnual)} / year
                      </p>
                    </div>
                  </div>

                  {/* Savings Highlights */}
                  <div className="py-5 space-y-2.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-300 font-medium">Direct Annual Cash Savings:</span>
                      <span className="font-bold text-emerald-400 text-base">
                        {formatInr(annualSavings)}/yr
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-300 font-medium flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-cyan-400" />
                        18% GST Input Tax Credit (ITC):
                      </span>
                      <span className="font-bold text-cyan-300 text-sm">
                        +{formatInr(gstCredit)} claimable
                      </span>
                    </div>
                  </div>

                  {/* Action */}
                  <div className="pt-5 border-t border-slate-800">
                    <Button
                      onClick={scrollToPricing}
                      className="w-full h-12 rounded-2xl bg-gradient-to-r from-blue-500 via-indigo-600 to-cyan-500 hover:from-blue-400 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                    >
                      <span>View {active.label} Plan in Pricing</span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
        </ScaleReveal>
      </div>
    </section>
  );
}
}
}
