import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Sparkles, Tag, ShieldCheck, Zap, FileText, CreditCard, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlans, Plan, BillingPeriod, planDisplayPerMonth } from "@/hooks/use-plans";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckoutSheet } from "./CheckoutSheet";

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return isDesktop;
}

const defaultGlobalFeatures = [
  "Google Drive & Shared Drives",
  "Google Photos Full Resolution",
  "Native Google Mails Login",
  "Self-Help Portal & Admin Tools",
  "30-Day Version History & Rollback",
  "Automated GST Invoice Generation",
];

function formatInr(value: number, decimals = 0): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function getPlanTitle(name: string): string {
  const clean = name.replace(/^Cloud Storage\s*[–-]\s*/i, "").trim();
  return clean ? clean.toUpperCase() : "CLOUD STORAGE";
}

function getStorageNumberAndUnit(storage: string) {
  const clean = storage.replace(/\s*Combined Storage$/i, "").trim();
  const parts = clean.split(" ");
  if (parts.length >= 2) {
    return { number: parts[0], unit: parts.slice(1).join(" ") };
  }
  return { number: clean, unit: "Storage" };
}

function billingCaption(plan: Plan, period: BillingPeriod): string {
  if (period === "yearly") return `Billed annually (${formatInr(plan.yearlyTotal)}/year)`;
  if (period === "quarterly") return `Billed quarterly (${formatInr(plan.quarterlyTotal)}/quarter)`;
  return "Billed monthly, cancel anytime";
}

export function Pricing() {
  const { data: plans, isLoading, error } = usePlans();
  const [billingPeriod, setBillingPeriod] = React.useState<BillingPeriod>("yearly");
  const [checkoutPlan, setCheckoutPlan] = React.useState<Plan | null>(null);
  const isDesktop = useIsDesktop();

  // Calculate max discount logically based on actual prices
  const maxYearlyDiscount = React.useMemo(() => {
    if (!plans || plans.length === 0) return 25;
    const discounts = plans.map((p) => {
      if (p.monthlyPrice > 0 && p.yearlyPerMonth < p.monthlyPrice) {
        return Math.round((1 - p.yearlyPerMonth / p.monthlyPrice) * 100);
      }
      return 0;
    });
    const max = Math.max(...discounts);
    return max > 0 ? max : 25;
  }, [plans]);

  const maxQuarterlyDiscount = React.useMemo(() => {
    if (!plans || plans.length === 0) return 10;
    const discounts = plans.map((p) => {
      if (p.monthlyPrice > 0 && p.quarterlyPerMonth < p.monthlyPrice) {
        return Math.round((1 - p.quarterlyPerMonth / p.monthlyPrice) * 100);
      }
      return 0;
    });
    const max = Math.max(...discounts);
    return max > 0 ? max : 10;
  }, [plans]);

  const periodTabs: { id: BillingPeriod; label: string; badge?: string }[] = React.useMemo(
    () => [
      { id: "monthly", label: "Monthly" },
      { id: "quarterly", label: "Quarterly", badge: `Save ${maxQuarterlyDiscount}%` },
      { id: "yearly", label: "Annual", badge: `Save up to ${maxYearlyDiscount}%` },
    ],
    [maxQuarterlyDiscount, maxYearlyDiscount]
  );

  // Exactly one plan should be highlighted as "Most Popular" (Professional plan by default, or isBestSeller)
  const highlightedPlanId = React.useMemo(() => {
    if (!plans || plans.length === 0) return null;
    const bestSeller = plans.find((p) => p.isBestSeller);
    if (bestSeller) return bestSeller.id;
    // Default to the 5 TB Professional plan (index 1) if available
    return plans.length > 1 ? plans[1].id : plans[0].id;
  }, [plans]);


  return (
    <section
      id="pricing"
      className="py-28 bg-gradient-to-b from-white via-blue-50/30 to-white relative scroll-mt-20 overflow-hidden"
    >
      {/* Ambient background glows */}
      <div className="absolute top-10 right-10 w-[550px] h-[550px] bg-gradient-to-br from-blue-200/30 via-indigo-200/20 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-10 left-10 w-[450px] h-[450px] bg-gradient-to-tr from-cyan-200/30 via-sky-100/20 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold tracking-wide uppercase shadow-sm mb-4">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 animate-pulse" />
            <span>Storage Plans</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight mb-5">
            All plans in{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 bg-clip-text text-transparent">
              one place
            </span>
          </h2>
          <p className="text-lg text-slate-600 leading-relaxed mb-10">
            Transparent INR pricing with zero hidden fees. Upgrade, downgrade, or cancel anytime with guaranteed pro-rata flexibility.
          </p>

          {/* Billing Switcher — Monthly / Quarterly / Annual */}
          <div className="inline-flex flex-col sm:flex-row items-center gap-4 p-1.5 rounded-full bg-slate-100/90 border border-slate-200/80 shadow-inner">
            <div className="flex items-center p-1 bg-white rounded-full shadow-sm border border-slate-200/60">
              {periodTabs.map((tab) => {
                const active = billingPeriod === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBillingPeriod(tab.id)}
                    className={`px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 flex items-center gap-1.5 ${
                      active
                        ? tab.id === "monthly"
                          ? "bg-slate-900 text-white shadow-md"
                          : "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge && active && (
                      <span className="text-[10px] bg-emerald-500 text-white font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-semibold text-slate-600 px-3 py-1 bg-slate-50 border border-slate-200 rounded-full hidden sm:inline-flex items-center gap-1">
              <Zap className="w-3 h-3 text-blue-600" />
              {billingPeriod === "yearly"
                ? "Best value with annual billing"
                : billingPeriod === "quarterly"
                  ? "Save vs monthly with quarterly billing"
                  : "Flexible month-to-month billing"}
            </span>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        {error || (!isLoading && (!plans || plans.length === 0)) ? (
          <div className="text-center p-12 bg-white rounded-3xl shadow-xl border border-slate-200 max-w-lg mx-auto">
            <p className="text-rose-600 font-semibold text-lg mb-2">Unable to load current pricing plans.</p>
            <p className="text-slate-500 text-sm mb-6">Please check your internet connection or try again.</p>
            <Button
              variant="outline"
              className="rounded-xl px-6"
              onClick={() => window.location.reload()}
            >
              Retry
            </Button>
          </div>
        ) : (
          <div className="relative">
            <div className="flex flex-nowrap gap-4 lg:gap-3 xl:gap-4 items-stretch overflow-x-auto pb-2 xl:overflow-visible xl:justify-between">
              {isLoading
                ? Array(5)
                    .fill(0)
                    .map((_, index) => (
                      <div key={index} className="p-8 bg-white rounded-3xl border border-slate-200 shadow-sm space-y-6 min-w-[240px] w-[min(100%,260px)] xl:min-w-0 xl:w-auto xl:flex-1 shrink-0">
                        <Skeleton className="h-5 w-28" />
                        <Skeleton className="h-12 w-36" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-12 w-full rounded-2xl" />
                      </div>
                    ))
                : plans?.map((plan, index) => {
                    const displayAmount = planDisplayPerMonth(plan, billingPeriod);
                    const badge =
                      billingPeriod === "yearly"
                        ? plan.discount
                        : billingPeriod === "quarterly"
                          ? plan.quarterlyDiscount
                          : undefined;

                    // Exactly one plan is highlighted with "Most Popular"
                    const isHighlighted = plan.id === highlightedPlanId;

                    const storageInfo = getStorageNumberAndUnit(plan.storage);

                    // Combine plan features with shared defaults
                    const customFeatures = plan.planFeatures ?? [];
                    const featuresToShow =
                      customFeatures.length > 0
                        ? customFeatures
                        : defaultGlobalFeatures;

                    return (
                      <motion.div
                        key={plan.id}
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.4, delay: index * 0.08 }}
                        className={`relative rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all duration-300 min-w-[240px] w-[min(100%,260px)] xl:min-w-0 xl:w-auto xl:flex-1 shrink-0 ${
                          isHighlighted
                            ? "bg-gradient-to-b from-white via-blue-50/40 to-white border-2 border-blue-600 shadow-2xl shadow-blue-600/15 z-10 pt-7 sm:pt-8"
                            : "bg-white border border-slate-200/90 shadow-lg hover:shadow-xl hover:border-blue-300"
                        }`}
                      >
                        {/* Most Popular Floating Pill — only on one card */}
                        {isHighlighted && (
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white text-[11px] font-bold uppercase tracking-wider shadow-md shadow-blue-500/30 whitespace-nowrap">
                              <Sparkles className="w-3 h-3 text-cyan-300" />
                              Most Popular
                            </span>
                          </div>
                        )}

                        <div>
                          {/* Top: Plan Name & Discount Badge */}
                          <div className="flex items-center justify-between gap-1.5 mb-4 min-w-0">
                            <span className="text-[11px] font-bold tracking-wide uppercase text-blue-700 bg-blue-50/90 px-2.5 py-1 rounded-full border border-blue-200/80 truncate">
                              {getPlanTitle(plan.name)}
                            </span>
                            {badge && (
                              <span className="text-[10px] sm:text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                                {badge}
                              </span>
                            )}
                          </div>

                          {/* Storage Capacity Hero */}
                          <div className="mb-6">
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight font-display">
                                {storageInfo.number}
                              </span>
                              <span className="text-xl sm:text-2xl font-bold text-blue-600">
                                {storageInfo.unit}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1 font-medium">
                              Combined Google Drive, Photos & Workspace
                            </p>
                          </div>

                          {/* Pricing Block */}
                          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 mb-6">
                            <div className="flex items-baseline gap-1">
                              <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                                {formatInr(displayAmount)}
                              </span>
                              <span className="text-xs text-slate-500 font-medium">
                                /month
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">
                              {billingCaption(plan, billingPeriod)}
                            </p>

                            {plan.coupon && (
                              <div className="mt-2 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                                <span className="text-slate-500 flex items-center gap-1">
                                  <Tag className="w-3 h-3 text-indigo-500" />
                                  Coupon Code:
                                </span>
                                <span className="font-mono font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                                  {plan.coupon}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Feature List */}
                          <div className="mb-8">
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                              Included Capabilities:
                            </p>
                            <ul className="space-y-3">
                              {featuresToShow.map((feat, fi) => (
                                <li key={fi} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                                  <span className="leading-snug">{feat}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        {/* Card CTA Button */}
                        <div>
                          <Button
                            onClick={() => setCheckoutPlan(plan)}
                            className={`w-full h-12 rounded-2xl font-bold text-sm tracking-wide transition-all duration-200 flex items-center justify-center gap-2 ${
                              isHighlighted
                                ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white shadow-xl shadow-blue-500/25 hover:shadow-2xl hover:scale-[1.02]"
                                : "bg-slate-900 hover:bg-slate-800 text-white shadow-md hover:scale-[1.01]"
                            }`}
                          >
                            <span>Subscribe to Plan</span>
                            <ArrowRight className="w-4 h-4" />
                          </Button>
                          <p className="text-[11px] text-center text-slate-400 mt-2.5 font-medium">
                            Instant setup • No card needed for inquiry
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
            </div>
          </div>
        )}

        {/* Trust Badges Strip Below Pricing */}
        <div className="mt-16 pt-10 border-t border-slate-200/80 grid grid-cols-2 md:grid-cols-4 gap-6 text-slate-600 text-xs sm:text-sm">
          <div className="flex items-center gap-3 justify-center">
            <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-slate-900">256-Bit SSL Checkout</p>
              <p className="text-[11px] text-slate-500">Bank-grade transaction security</p>
            </div>
          </div>

          <div className="flex items-center gap-3 justify-center">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-200">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-slate-900">Official GST Invoices</p>
              <p className="text-[11px] text-slate-500">Claim 18% input tax credit</p>
            </div>
          </div>

          <div className="flex items-center gap-3 justify-center">
            <div className="w-9 h-9 rounded-full bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0 border border-cyan-200">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-slate-900">Instant Provisioning</p>
              <p className="text-[11px] text-slate-500">Active in under 60 seconds</p>
            </div>
          </div>

          <div className="flex items-center gap-3 justify-center">
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-slate-900">UPI, Cards & NetBanking</p>
              <p className="text-[11px] text-slate-500">All major Indian payment methods</p>
            </div>
          </div>
        </div>
      </div>

      {/* Checkout Drawer Component */}
      <CheckoutSheet
        open={!!checkoutPlan}
        onClose={() => setCheckoutPlan(null)}
        plan={checkoutPlan}
        billingPeriod={billingPeriod}
        onBillingPeriodChange={setBillingPeriod}
      />
    </section>
  );
}
