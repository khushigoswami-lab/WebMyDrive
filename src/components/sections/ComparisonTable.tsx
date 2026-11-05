import React from "react";
import { Check, X, Sparkles, CheckCircle2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FadeUp, ScaleReveal, ParallaxElement } from "@/components/animations";

interface ComparisonRow {
  feature: string;
  wmd: boolean | string;
  googleOne: boolean | string;
  dropbox: boolean | string;
  awsS3: boolean | string;
}

const comparisonData: ComparisonRow[] = [
  {
    feature: "Pricing in Indian Rupees (Zero Forex Fees)",
    wmd: true,
    googleOne: "Limited",
    dropbox: false,
    awsS3: false,
  },
  {
    feature: "Automated 18% GST Invoicing with Claimable ITC",
    wmd: true,
    googleOne: false,
    dropbox: false,
    awsS3: "Complex",
  },
  {
    feature: "Native WebMyDrive Workspace Ecosystem Integration",
    wmd: true,
    googleOne: "Consumer Only",
    dropbox: false,
    awsS3: false,
  },
  {
    feature: "Zero Technical Setup / No Developer Required",
    wmd: true,
    googleOne: true,
    dropbox: true,
    awsS3: false,
  },
  {
    feature: "30-Day Version Rollback & File Recovery",
    wmd: true,
    googleOne: "Limited",
    dropbox: true,
    awsS3: "Extra Cost",
  },
  {
    feature: "Free Assisted Migration from Other Clouds",
    wmd: true,
    googleOne: false,
    dropbox: false,
    awsS3: false,
  },
  {
    feature: "Local Phone & WhatsApp Support in India",
    wmd: true,
    googleOne: false,
    dropbox: false,
    awsS3: "Paid Tier",
  },
  {
    feature: "Distributor & Affiliate Revenue Share Program",
    wmd: true,
    googleOne: false,
    dropbox: false,
    awsS3: false,
  },
];

export function ComparisonTable() {
  const scrollToPricing = () => {
    const el = document.getElementById("pricing");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const renderCell = (val: boolean | string) => {
    if (val === true) {
      return (
        <div className="flex items-center justify-center">
          <div className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
            <Check className="w-4 h-4 stroke-[2.5]" />
          </div>
        </div>
      );
    }
    if (val === false) {
      return (
        <div className="flex items-center justify-center">
          <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
            <X className="w-3.5 h-3.5" />
          </div>
        </div>
      );
    }
    return (
      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
        {val}
      </span>
    );
  };

  return (
    <section className="py-24 bg-white relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <FadeUp threshold="top 85%" className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold tracking-wide uppercase shadow-sm mb-4">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>Honest Evaluation</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight mb-5 font-display">
            How WebMyDrive compares to{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 bg-clip-text text-transparent">
              alternatives
            </span>
          </h2>
          <p className="text-lg text-slate-600 leading-relaxed">
            Built specifically for Indian creators, media businesses, and agile engineering teams.
          </p>
        </FadeUp>

        {/* Matrix Container */}
        <ScaleReveal threshold="top 85%" className="overflow-x-auto">
          <div className="min-w-[760px] rounded-3xl border border-slate-200/90 bg-white shadow-xl overflow-hidden">
            {/* Table Header */}
            <div className="grid grid-cols-12 bg-slate-50/80 border-b border-slate-200 text-sm font-bold text-slate-700 items-center">
              <div className="col-span-5 p-5 pl-8 text-xs uppercase tracking-wider text-slate-400">
                Feature / Capability
              </div>
              <div className="col-span-3 p-5 text-center bg-blue-50/70 border-x border-blue-200/80">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-600 text-white text-xs font-bold uppercase tracking-wider shadow-sm mb-1">
                  WebMyDrive
                </div>
                <p className="text-[11px] text-blue-700 font-semibold">Recommended for India</p>
              </div>
              <div className="col-span-2 p-5 text-center text-slate-600 font-semibold text-xs uppercase tracking-wider">
                Consumer Plans
              </div>
              <div className="col-span-2 p-5 text-center text-slate-600 font-semibold text-xs uppercase tracking-wider">
                Dropbox / AWS
              </div>
            </div>

            {/* Table Rows */}
            <div className="divide-y divide-slate-100 text-sm">
              {comparisonData.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center hover:bg-slate-50/50 transition-colors"
                >
                  <div className="col-span-5 p-4 sm:p-5 pl-8 font-medium text-slate-800 text-xs sm:text-sm">
                    {row.feature}
                  </div>

                  {/* WebMyDrive Column Highlight */}
                  <div className="col-span-3 p-4 sm:p-5 text-center bg-blue-50/40 border-x border-blue-200/60 font-semibold">
                    {renderCell(row.wmd)}
                  </div>

                  <div className="col-span-2 p-4 sm:p-5 text-center">
                    {renderCell(row.googleOne)}
                  </div>

                  <div className="col-span-2 p-4 sm:p-5 text-center">
                    {renderCell(row.dropbox)}
                  </div>
                </div>
              ))}
            </div>

            {/* Table Bottom Footer CTA */}
            <div className="grid grid-cols-12 bg-slate-50/90 border-t border-slate-200 p-5 items-center">
              <div className="col-span-5 pl-3">
                <p className="font-bold text-slate-900 text-sm">Ready to switch to WebMyDrive?</p>
                <p className="text-xs text-slate-500">Free migration assistance included with all plans.</p>
              </div>
              <div className="col-span-3 px-3">
                <Button
                  onClick={scrollToPricing}
                  className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs shadow-md"
                >
                  <span>Select Storage Plan</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
              <div className="col-span-4 text-right pr-4 text-xs text-slate-400">
                Cancel or upgrade at any time
              </div>
            </div>
          </div>
        </ScaleReveal>
      </div>
    </section>
  );
}
