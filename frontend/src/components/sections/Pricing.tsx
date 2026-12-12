import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Sparkles, Tag, ShieldCheck, Zap, FileText, CreditCard, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlans, Plan, BillingPeriod, planDisplayPerMonth } from "@/hooks/use-plans";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckoutSheet } from "./CheckoutSheet";
import { ParallaxElement } from "@/components/animations";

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
  "WebMyDrive Drive & Shared Drives",
  "WebMyDrive Photos Full Resolution",
  "Native WebMyDrive Mails Login",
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
      className="py-28 bg-gradient-to-b from-white via-[#FFF5F9]/25 to-white relative scroll-mt-20 overflow-hidden"
    >
      {/* Ambient background glows */}
      <ParallaxElement
        speed={0.15}
        className="absolute top-10 right-10 w-[550px] h-[550px] bg-gradient-to-br from-pink-100/40 via-amber-50/20 to-transparent rounded-full blur-3xl pointer-events-none -z-10"
      />
      <ParallaxElement
        speed={-0.15}
        className="absolute bottom-10 left-10 w-[450px] h-[450px] bg-gradient-to-tr from-sky-100/40 via-purple-100/20 to-transparent rounded-full blur-3xl pointer-events-none -z-10"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full border border-[#F20B78]/20 bg-gradient-to-r from-[#FFF0F6] via-[#FFF5F9] to-[#FCE7F3] text-[#C80D62] text-[13.5px] sm:text-[15px] font-bold shadow-[0_4px_16px_rgba(242,11,120,0.08)] mb-5">
            <Sparkles className="w-4 h-4 text-[#F20B78] shrink-0" />
            <span>Storage Plans</span>
          </div>

          <h2 className="text-[clamp(1.95rem,3.1vw,3.35rem)] font-extrabold text-[#101B49] tracking-[-0.025em] leading-[1.15] mb-5">
            <span>All Plans In </span>
            <span className="relative inline-block whitespace-nowrap">
              <span
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                }}
                className="bg-clip-text text-transparent inline-block pb-2 -mb-1 font-extrabold"
              >
                One Place
              </span>
              <svg
                className="absolute -bottom-1 left-[38%] w-[60%] h-2.5 sm:h-3 pointer-events-none overflow-visible"
                viewBox="0 0 160 14"
                fill="none"
                preserveAspectRatio="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 10C48 3.5 112 3.5 156 10"
                  stroke="url(#pricingBlueUnderline)"
                  strokeWidth="4.8"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="pricingBlueUnderline" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                    <stop offset="50%" stopColor="#0EA5E9" stopOpacity="1" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                  </linearGradient>
                </defs>
              </svg>
            </span>
          </h2>
          <p className="text-[15px] sm:text-[17px] font-medium text-[#334155] leading-relaxed max-w-2xl mx-auto mb-10">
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
                    className={`px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-bold transition-all duration-200 flex items-center gap-1.5 cursor-pointer border-0 ${
                      active
                        ? "bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white shadow-md"
                        : "text-[#334155] hover:text-[#101B49] bg-transparent"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge && active && (
                      <span className="text-[10px] bg-white/20 text-white font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-bold text-[#101B49] px-3.5 py-1.5 bg-white border border-slate-200 rounded-full hidden sm:inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#F20B78]" />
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
            <div className="flex flex-nowrap gap-4 lg:gap-3 xl:gap-4 items-stretch overflow-x-auto pt-4 pb-2 xl:overflow-visible xl:justify-between">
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
                        initial={{ opacity: 0, y: 24, scale: isHighlighted ? 0.96 : 1 }}
                        whileInView={{ opacity: 1, y: 0, scale: 1 }}
                        viewport={{ once: true, margin: "-40px" }}
                        transition={{
                          duration: 0.55,
                          delay: index * 0.08,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className={`relative rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all duration-300 min-w-[240px] w-[min(100%,260px)] xl:min-w-0 xl:w-auto xl:flex-1 shrink-0 ${
                          isHighlighted
                            ? "bg-gradient-to-b from-white via-[#FFF5F9]/40 to-white border-2 border-[#F20B78] shadow-2xl shadow-[#F20B78]/15 z-10 pt-7 sm:pt-8"
                            : "bg-white border border-slate-200/90 shadow-lg hover:shadow-xl hover:border-[#F20B78]/40"
                        }`}
                      >
                        {/* Most Popular Floating Pill — only on one card */}
                        {isHighlighted && (
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
                            <span className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white text-[11px] font-bold uppercase tracking-wider shadow-md shadow-[#F20B78]/30 whitespace-nowrap">
                              <Sparkles className="w-3 h-3 text-amber-200" />
                              Most Popular
                            </span>
                          </div>
                        )}

                        <div>
                          {/* Top: Plan Name & Discount Badge */}
                          <div className="flex items-center justify-between gap-1.5 mb-4 min-w-0">
                            <span className="text-[11px] font-bold tracking-wide uppercase text-[#C80D62] bg-[#FFF0F6] px-2.5 py-1 rounded-full border border-[#F20B78]/20 truncate">
                              {getPlanTitle(plan.name)}
                            </span>
                            {badge && (
                              <span className="text-[10px] sm:text-[11px] font-bold text-[#0284C7] bg-[#F0F9FF] border border-[#159DEB]/25 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                                {badge}
                              </span>
                            )}
                          </div>

                          {/* Storage Capacity Hero */}
                          <div className="mb-6">
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-4xl sm:text-5xl font-black text-[#101B49] tracking-tight">
                                {storageInfo.number}
                              </span>
                              <span className="text-xl sm:text-2xl font-extrabold text-[#159DEB]">
                                {storageInfo.unit}
                              </span>
                            </div>
                            <p className="text-xs text-[#334155] mt-1 font-medium">
                              Combined WebMyDrive Drive, Photos & Workspace
                            </p>
                          </div>

                          {/* Pricing Block */}
                          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 mb-6">
                            <div className="flex items-baseline gap-1">
                              <span className="text-3xl sm:text-4xl font-extrabold text-[#101B49] tracking-tight">
                                {formatInr(displayAmount)}
                              </span>
                              <span className="text-xs text-[#334155] font-medium">
                                /month
                              </span>
                            </div>
                            <p className="text-xs text-[#334155] mt-1">
                              {billingCaption(plan, billingPeriod)}
                            </p>

                            {plan.coupon && (
                              <div className="mt-2 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                                <span className="text-[#334155] flex items-center gap-1">
                                  <Tag className="w-3 h-3 text-[#8B32F5]" />
                                  Coupon Code:
                                </span>
                                <span className="font-mono font-bold text-[#8B32F5] bg-[#F5F3FF] px-2 py-0.5 rounded border border-[#8B32F5]/25">
                                  {plan.coupon}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Feature List */}
                          <div className="mb-8">
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                              Included Capabilities:
                            </p>
                            <ul className="space-y-3">
                              {featuresToShow.map((feat, fi) => (
                                <li key={fi} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#101B49] font-medium">
                                  <CheckCircle2 className="w-4 h-4 text-[#F20B78] shrink-0 mt-0.5" />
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
                            className={`w-full h-12 rounded-full font-bold text-sm tracking-wide transition-all duration-200 flex items-center justify-center gap-2 border-0 cursor-pointer ${
                              isHighlighted
                                ? "bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white shadow-[0_10px_26px_-4px_rgba(242,11,120,0.45)] hover:shadow-[0_14px_32px_-4px_rgba(242,11,120,0.58)] hover:scale-[1.02]"
                                : "bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white shadow-[0_6px_18px_-4px_rgba(242,11,120,0.35)] hover:shadow-[0_10px_24px_-4px_rgba(242,11,120,0.5)] hover:scale-[1.01]"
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
        <div className="mt-16 pt-10 border-t border-slate-200/80 grid grid-cols-2 md:grid-cols-3 gap-6 text-[#334155] text-xs sm:text-sm">
          <div className="flex items-center gap-3 justify-center">
            <div className="w-10 h-10 rounded-2xl bg-[#FFF0F6] text-[#F20B78] flex items-center justify-center shrink-0 border border-[#F20B78]/20">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <p className="font-extrabold text-[#101B49]">Official GST Invoices</p>
              <p className="text-[11px] text-[#334155]">Claim 18% input tax credit</p>
            </div>
          </div>

          <div className="flex items-center gap-3 justify-center">
            <div className="w-10 h-10 rounded-2xl bg-[#F0F9FF] text-[#159DEB] flex items-center justify-center shrink-0 border border-[#159DEB]/25">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <p className="font-extrabold text-[#101B49]">Instant Provisioning</p>
              <p className="text-[11px] text-[#334155]">Active in under 60 seconds</p>
            </div>
          </div>

          <div className="flex items-center gap-3 justify-center">
            <div className="w-10 h-10 rounded-2xl bg-[#F5F3FF] text-[#8B32F5] flex items-center justify-center shrink-0 border border-[#8B32F5]/25">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <p className="font-extrabold text-[#101B49]">UPI, Cards & NetBanking</p>
              <p className="text-[11px] text-[#334155]">All major Indian payment methods</p>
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
