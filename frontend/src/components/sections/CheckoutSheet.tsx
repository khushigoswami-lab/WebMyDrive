import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Lock,
  X,
  Tag,
  CheckCircle2,
  Building2,
  User,
  MapPin,
  Sparkles,
  ArrowRight,
  ChevronDown,
  Percent,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Plan, BillingPeriod, planAmountForPeriod } from "@/hooks/use-plans";
import { api } from "@/lib/api";

interface CheckoutSheetProps {
  open: boolean;
  onClose: () => void;
  plan: Plan | null;
  billingPeriod: BillingPeriod;
  onBillingPeriodChange: (p: BillingPeriod) => void;
}

function formatMoney(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function planToSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// Crisp Vector Indian Flag (Zero missing glyphs / no broken unicode emojis)
function IndiaFlagIcon() {
  return (
    <svg className="w-4 h-3 rounded-[2px] shadow-[0_0_1px_rgba(0,0,0,0.3)] shrink-0" viewBox="0 0 640 480">
      <path fill="#FF9933" d="M0 0h640v160H0z" />
      <path fill="#FFFFFF" d="M0 160h640v160H0z" />
      <path fill="#138808" d="M0 320h640v160H0z" />
      <circle cx="320" cy="240" r="48" fill="#000080" />
      <circle cx="320" cy="240" r="40" fill="#FFFFFF" />
      <circle cx="320" cy="240" r="16" fill="#000080" />
    </svg>
  );
}

export function CheckoutSheet({
  open,
  onClose,
  plan,
  billingPeriod,
  onBillingPeriodChange,
}: CheckoutSheetProps) {
  const navigate = useNavigate();

  const [billToCompany, setBillToCompany] = useState(false);
  const [sameEmailAsAbove, setSameEmailAsAbove] = useState(false);
  const [sameMobileAsAbove, setSameMobileAsAbove] = useState(false);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    mobile: "",
    recoveryEmail: "",
    whatsapp: "",
    companyName: "",
    gstNumber: "",
    accountantPhone: "",
    accountantEmail: "",
    billing: { country: "India", state: "Gujarat", city: "", address: "", zipCode: "" },
  });
  const [couponInput, setCouponInput] = useState("");
  const [discountPercent, setDiscountPercent] = useState(0);
  const [couponApplied, setCouponApplied] = useState(false);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  // Reset form when plan changes
  const planKey = plan?.id;
  useEffect(() => {
    if (planKey) {
      setBillToCompany(false);
      setSameEmailAsAbove(false);
      setSameMobileAsAbove(false);
      setFormData({
        firstName: "",
        lastName: "",
        email: "",
        mobile: "",
        recoveryEmail: "",
        whatsapp: "",
        companyName: "",
        gstNumber: "",
        accountantPhone: "",
        accountantEmail: "",
        billing: { country: "India", state: "Gujarat", city: "", address: "", zipCode: "" },
      });
      setCouponInput("");
      setDiscountPercent(0);
      setCouponApplied(false);
    }
  }, [planKey]);

  // Auto-fill and auto-apply referral code from localStorage when sheet opens
  useEffect(() => {
    if (open && plan) {
      const pendingRef = localStorage.getItem("wmd_pending_ref");
      if (pendingRef && !couponApplied) {
        setCouponInput(pendingRef);
        applyCode(pendingRef);
      }
    }
  }, [open, plan?.id]);

  const baseAmount = useMemo(() => {
    if (!plan) return 0;
    return planAmountForPeriod(plan, billingPeriod);
  }, [plan, billingPeriod]);

  const discountAmount = (baseAmount * discountPercent) / 100;
  const taxableAmount = baseAmount - discountAmount;
  const cgst = taxableAmount * 0.09;
  const sgst = taxableAmount * 0.09;
  const total = taxableAmount + cgst + sgst;

  const applyCode = async (code: string) => {
    if (!code.trim() || !plan || isApplyingCoupon) return;
    setIsApplyingCoupon(true);
    try {
      const data = await api.post("/referral/validate-code", {
        promoCode: code.trim(),
        planName: plan.name,
      });
      if (data.success) {
        const pct = data.discountPct ?? 0;
        setDiscountPercent(pct);
        setCouponApplied(true);
        if (pct > 0) {
          toast.success(`🎉 Code ${code.trim()} applied — ${pct}% off!`);
        } else {
          toast.success("Referral code applied! Your referrer will earn commission.");
        }
      } else {
        setDiscountPercent(0);
        setCouponApplied(false);
        toast.error(data.error || "Invalid promo code");
      }
    } catch (err: any) {
      setDiscountPercent(0);
      setCouponApplied(false);
      toast.error(err.message || "Invalid promo code");
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const applyCoupon = (e: React.MouseEvent) => {
    e.preventDefault();
    applyCode(couponInput);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan) return;
    if (!formData.firstName.trim() || !formData.lastName.trim() || !formData.email.trim() || !formData.mobile.trim()) {
      toast.error("Please fill in all required contact details.");
      return;
    }
    if (billToCompany) {
      if (!formData.companyName.trim()) {
        toast.error("Please enter your Registered Company Name.");
        return;
      }
      const cleanGst = formData.gstNumber.trim().toUpperCase();
      if (!cleanGst) {
        toast.error("Please enter your GSTIN number.");
        return;
      }
      const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
      if (!gstRegex.test(cleanGst)) {
        toast.error("Please enter a valid 15-character GSTIN number (e.g. 24AAAAA0000A1Z5).");
        return;
      }
    }
    const checkoutState = {
      ...formData,
      billToCompany,
      couponInput,
      planId: plan.id,
      planName: plan.name,
      billingPeriod,
      amount: total,
    };
    try {
      sessionStorage.setItem("wmd_subscribe_form", JSON.stringify(checkoutState));
    } catch {}
    onClose();
    navigate(`/subscribe/${planToSlug(plan.name)}/username`, {
      state: checkoutState,
    });
  };

  if (!plan) return null;

  const cleanPlanName = plan.name.replace(/^Cloud Storage\s*[–-]\s*/i, "").trim();

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        hideCloseButton
        className="fixed inset-y-0 right-0 z-[100] w-full sm:w-[90vw] md:max-w-[720px] lg:max-w-[800px] h-full p-0 bg-slate-50 border-l border-slate-200 shadow-2xl flex flex-col font-sans overflow-hidden"
      >
        {/* ── Brand Hero Background Image Layer ── */}
        <div className="absolute inset-0 pointer-events-none select-none z-0 overflow-hidden bg-gradient-to-b from-[#FAFBFD] via-[#F4F7FC] to-[#EEF3FA]">
          <img
            src="/hero_background.png"
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-[75%_bottom] opacity-85"
            loading="eager"
          />
          {/* Vibrant Theme Gradient Glows matching Brand Identity */}
          <div className="absolute -top-24 -right-16 w-80 h-80 bg-gradient-to-bl from-blue-400/30 via-sky-300/25 to-transparent rounded-full blur-3xl" />
          <div className="absolute top-1/4 -left-20 w-80 h-80 bg-gradient-to-tr from-pink-500/25 via-rose-300/20 to-transparent rounded-full blur-3xl" />
          <div className="absolute top-1/2 -right-20 w-96 h-96 bg-gradient-to-tl from-indigo-400/25 via-purple-300/20 to-transparent rounded-full blur-3xl" />
          <div className="absolute bottom-20 -left-16 w-80 h-80 bg-gradient-to-tr from-amber-400/20 via-pink-400/25 to-rose-400/20 rounded-full blur-3xl" />
          <div className="absolute bottom-10 right-0 w-96 h-96 bg-gradient-to-tl from-cyan-400/25 via-blue-500/25 to-transparent rounded-full blur-3xl" />
          {/* Subtle tech grid pattern overlay */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f030_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f030_1px,transparent_1px)] bg-[size:3.5rem_3.5rem]" />
        </div>

        {/* Modern Top Header matching site theme */}
        <SheetHeader className="bg-white/85 backdrop-blur-xl text-slate-900 px-6 sm:px-8 pt-6 pb-5 shrink-0 border-b border-slate-200/90 shadow-2xs relative z-10">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-600 shadow-2xs shrink-0">
                <Lock className="w-5 h-5 text-blue-600" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <SheetTitle className="text-slate-900 text-xl font-bold font-display tracking-tight leading-snug">
                    Order Summary
                  </SheetTitle>
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-100/70 text-blue-700 border border-blue-200 whitespace-nowrap">
                    {cleanPlanName}
                  </span>
                </div>
                <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="truncate">256-Bit SSL Encrypted Checkout</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-2xs active:scale-95"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </SheetHeader>

        {/* Scrollable Body wrapped in Form */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          {/* Scrollable Container */}
          <div className="flex-1 overflow-y-auto px-3.5 sm:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6">
            {/* 1. Billing Frequency Segmented Control */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2 rounded-2xl bg-white/90 backdrop-blur-md border border-slate-200/90 shadow-sm">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
                {([
                  { id: "monthly" as const, label: "Monthly" },
                  { id: "quarterly" as const, label: "Quarterly", badge: plan.quarterlyDiscount },
                  { id: "yearly" as const, label: "Annual", badge: plan.discount },
                ]).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onBillingPeriodChange(tab.id)}
                    className={`flex-1 sm:flex-initial px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all duration-200 flex items-center justify-center gap-1 ${
                      billingPeriod === tab.id
                        ? tab.id === "monthly"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge && billingPeriod === tab.id && (
                      <span className="text-[10px] bg-emerald-400 text-emerald-950 font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <span className="text-xs font-semibold text-slate-500 px-3 hidden sm:inline">
                Cancel or upgrade anytime
              </span>
            </div>

            {/* 2. Order Summary Card */}
            <div className="rounded-2xl bg-white/90 backdrop-blur-md border border-slate-200/90 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Selected Storage Tier</p>
                  <h3 className="text-base font-bold text-slate-900 font-display mt-0.5">
                    {plan.name}
                  </h3>
                </div>
                <div className="text-right">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700">
                    {plan.storage}
                  </span>
                </div>
              </div>

              {/* Line Items */}
              <div className="p-5 space-y-3 text-sm">
                <div className="flex items-center justify-between text-slate-700">
                  <span className="font-medium">
                    {plan.name}{" "}
                    <span className="text-xs text-slate-400">
                      ({billingPeriod === "yearly"
                        ? "12 Months Annual"
                        : billingPeriod === "quarterly"
                          ? "3 Months Quarterly"
                          : "Monthly Subscription"})
                    </span>
                  </span>
                  <span className="font-bold text-slate-900">{formatMoney(baseAmount)}</span>
                </div>

                {discountPercent > 0 && (
                  <div className="flex items-center justify-between text-emerald-600 font-semibold text-sm pt-1">
                    <span className="flex items-center gap-1.5">
                      <Percent className="w-4 h-4" />
                      Special Discount ({discountPercent}%)
                    </span>
                    <span>-{formatMoney(discountAmount)}</span>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-500">
                  <div className="flex items-center justify-between">
                    <span>Taxable Base Amount:</span>
                    <span className="font-semibold text-slate-700">{formatMoney(taxableAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Central GST (CGST 9%):</span>
                    <span className="font-semibold text-slate-700">{formatMoney(cgst)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>State GST (SGST 9%):</span>
                    <span className="font-semibold text-slate-700">{formatMoney(sgst)}</span>
                  </div>
                </div>

                {/* Promo Code Input Group */}
                <div className="pt-4 border-t border-dashed border-slate-200">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        placeholder="Enter Referral or Promo Code"
                        value={couponInput}
                        onChange={(e) => {
                          setCouponInput(e.target.value);
                          setCouponApplied(false);
                          setDiscountPercent(0);
                        }}
                        className={`w-full h-10 pl-9 pr-3 rounded-xl text-xs sm:text-sm font-mono uppercase tracking-wide border transition-all outline-none ${
                          couponApplied
                            ? "border-emerald-500 bg-emerald-50/30 text-emerald-800 font-bold"
                            : "border-slate-200 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 hover:border-slate-300"
                        }`}
                      />
                    </div>
                    <Button
                      type="button"
                      onClick={applyCoupon}
                      disabled={isApplyingCoupon || !couponInput.trim()}
                      className={`h-10 px-5 rounded-xl text-xs font-bold transition-all ${
                        couponApplied
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                          : "bg-slate-900 hover:bg-slate-800 text-white"
                      }`}
                    >
                      {isApplyingCoupon ? "Validating..." : couponApplied ? "Applied ✓" : "Apply Code"}
                    </Button>
                  </div>

                  {couponApplied ? (
                    <p className="text-xs text-emerald-600 font-semibold mt-2 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Promo code verified and applied to your order.
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                      <span className="font-medium text-slate-700">Have a gift voucher?</span> Vouchers credit your account wallet and can be redeemed in <span className="font-semibold text-blue-600">Plan & Billing</span>. Enter promotional coupons or referral codes here.
                    </p>
                  )}
                </div>

                {/* Total Row */}
                <div className="pt-4 border-t border-slate-200 flex items-baseline justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Total Amount Due
                    </p>
                    <p className="text-[11px] text-slate-500 font-medium">
                      (Includes 18% GST • Official Tax Invoice)
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl sm:text-3xl font-black text-blue-600 font-display">
                      {formatMoney(total)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Account Information Card */}
            <div className="rounded-2xl bg-white/90 backdrop-blur-md border border-slate-200/90 shadow-sm p-4 sm:p-6">
              <div className="flex items-center gap-2.5 mb-4 sm:mb-5 pb-3 border-b border-slate-100">
                <div className="w-6 h-6 rounded-full bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center shadow-xs shadow-blue-500/30 shrink-0">
                  1
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Account & Contact Details</h4>
                  <p className="text-xs text-slate-500">Your Google Workspace credentials and invoices will be sent here.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center">
                    First Name <span className="text-rose-500 ml-0.5">*</span>
                  </label>
                  <input
                    placeholder="e.g. Rahul"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center">
                    Last Name <span className="text-rose-500 ml-0.5">*</span>
                  </label>
                  <input
                    placeholder="e.g. Sharma"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center">
                    Your Current Email <span className="text-rose-500 ml-0.5">*</span>
                  </label>
                  <input
                    type="email"
                    placeholder="name@company.com"
                    required
                    value={formData.email}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        email: val,
                        ...(sameEmailAsAbove ? { recoveryEmail: val } : {}),
                      }));
                    }}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>

                {/* Unified Indian Mobile Input (No broken emoji) */}
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center">
                    Mobile Number <span className="text-rose-500 ml-0.5">*</span>
                  </label>
                  <div className="flex h-11 rounded-xl border border-slate-200 bg-white overflow-hidden transition-all focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-500/10 hover:border-slate-300">
                    <div className="px-3 bg-slate-50 border-r border-slate-200 flex items-center gap-1.5 text-xs font-bold text-slate-700 select-none shrink-0">
                      <IndiaFlagIcon />
                      <span>+91</span>
                    </div>
                    <input
                      type="tel"
                      placeholder="98250 12345"
                      required
                      value={formData.mobile}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData(prev => ({
                          ...prev,
                          mobile: val,
                          ...(sameMobileAsAbove ? { whatsapp: val } : {}),
                        }));
                      }}
                      className="w-full h-full px-3.5 text-base bg-transparent outline-none font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center">
                      <span>Recovery Email</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-semibold text-blue-600 hover:text-blue-700">
                      <input
                        type="checkbox"
                        checked={sameEmailAsAbove}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSameEmailAsAbove(checked);
                          if (checked) {
                            setFormData(prev => ({ ...prev, recoveryEmail: prev.email }));
                          }
                        }}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Same as above</span>
                    </label>
                  </div>
                  <input
                    type="email"
                    placeholder="backup@gmail.com"
                    value={formData.recoveryEmail}
                    onChange={(e) => {
                      setFormData({ ...formData, recoveryEmail: e.target.value });
                      if (sameEmailAsAbove) setSameEmailAsAbove(false);
                    }}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>

                {/* Unified WhatsApp Number Input */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center">
                      <span>WhatsApp Number</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-semibold text-blue-600 hover:text-blue-700">
                      <input
                        type="checkbox"
                        checked={sameMobileAsAbove}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSameMobileAsAbove(checked);
                          if (checked) {
                            setFormData(prev => ({ ...prev, whatsapp: prev.mobile }));
                          }
                        }}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Same as above</span>
                    </label>
                  </div>
                  <div className="flex h-11 rounded-xl border border-slate-200 bg-white overflow-hidden transition-all focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-500/10 hover:border-slate-300">
                    <div className="px-3 bg-slate-50 border-r border-slate-200 flex items-center gap-1.5 text-xs font-bold text-slate-700 select-none shrink-0">
                      <IndiaFlagIcon />
                      <span>+91</span>
                    </div>
                    <input
                      type="tel"
                      placeholder="WhatsApp alerts"
                      value={formData.whatsapp}
                      onChange={(e) => {
                        setFormData({ ...formData, whatsapp: e.target.value });
                        if (sameMobileAsAbove) setSameMobileAsAbove(false);
                      }}
                      className="w-full h-full px-3.5 text-base bg-transparent outline-none font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Billing Address & Corporate GST Card */}
            <div className="rounded-2xl bg-white/90 backdrop-blur-md border border-slate-200/90 shadow-sm p-4 sm:p-6">
              <div className="flex items-center justify-between mb-4 sm:mb-5 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-indigo-600 text-white font-extrabold text-xs flex items-center justify-center shadow-xs shadow-indigo-500/30 shrink-0">
                    2
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Billing Address & GSTIN</h4>
                    <p className="text-xs text-slate-500">Address printed on your official tax invoice.</p>
                  </div>
                </div>

                {/* Bill to Company Switch */}
                <label className="flex items-center gap-2.5 cursor-pointer select-none bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-100 transition-colors">
                  <span className="text-xs font-bold text-slate-700">Add Business Details</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={billToCompany}
                    onClick={() => setBillToCompany((v) => !v)}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none ${
                      billToCompany ? "bg-blue-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                        billToCompany ? "translate-x-4" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </label>
              </div>

              {/* Company Info (Visible if billToCompany) */}
              {billToCompany && (
                <div className="mb-5 p-4 rounded-xl bg-blue-50/50 border border-blue-100 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    <span>Business Entity & Input Tax Credit (ITC) Details</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                        Registered Company Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        placeholder="e.g. Acme Technologies Pvt Ltd"
                        value={formData.companyName}
                        onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-800 placeholder:text-slate-400 outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                        GSTIN Number <span className="text-rose-500">*</span>
                      </label>
                      <input
                        placeholder="e.g. 24AAAAA0000A1Z5"
                        value={formData.gstNumber}
                        onChange={(e) => setFormData({ ...formData, gstNumber: e.target.value.toUpperCase() })}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white font-mono uppercase text-base font-bold text-slate-800 placeholder:text-slate-400 outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                        Finance / Accounts Phone
                      </label>
                      <div className="flex h-11 rounded-xl border border-slate-200 bg-white overflow-hidden transition-all focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-500/10 hover:border-slate-300">
                        <div className="px-3 bg-slate-50 border-r border-slate-200 flex items-center gap-1.5 text-xs font-bold text-slate-700 select-none shrink-0">
                          <IndiaFlagIcon />
                          <span>+91</span>
                        </div>
                        <input
                          type="tel"
                          placeholder="Accountant Phone"
                          value={formData.accountantPhone}
                          onChange={(e) => setFormData({ ...formData, accountantPhone: e.target.value })}
                          className="w-full h-full px-3.5 text-base bg-transparent outline-none font-medium text-slate-800 placeholder:text-slate-400"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                        Finance / Accounts Email
                      </label>
                      <input
                        type="email"
                        placeholder="accounts@company.com"
                        value={formData.accountantEmail}
                        onChange={(e) => setFormData({ ...formData, accountantEmail: e.target.value })}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-800 placeholder:text-slate-400 outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Standard Address Inputs with Custom Chevron Dropdowns */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 block">Country</label>
                    <div className="relative">
                      <select
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 pr-10 text-base font-medium text-slate-800 appearance-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all hover:border-slate-300 cursor-pointer"
                        value={formData.billing.country}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            billing: { ...formData.billing, country: e.target.value },
                          })
                        }
                      >
                        <option>India</option>
                        <option>United States</option>
                        <option>United Arab Emirates</option>
                        <option>Singapore</option>
                        <option>Others</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 block">State</label>
                    <div className="relative">
                      <select
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 pr-10 text-base font-medium text-slate-800 appearance-none focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all hover:border-slate-300 cursor-pointer"
                        value={formData.billing.state}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            billing: { ...formData.billing, state: e.target.value },
                          })
                        }
                      >
                        <option>Gujarat</option>
                        <option>Maharashtra</option>
                        <option>Delhi</option>
                        <option>Karnataka</option>
                        <option>Tamil Nadu</option>
                        <option>Telangana</option>
                        <option>Uttar Pradesh</option>
                        <option>West Bengal</option>
                        <option>Rajasthan</option>
                        <option>Punjab</option>
                        <option>Haryana</option>
                        <option>Madhya Pradesh</option>
                        <option>Others</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1.5 block">Billing Street Address</label>
                  <input
                    placeholder="Office / Flat / Street address"
                    value={formData.billing.address}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        billing: { ...formData.billing, address: e.target.value },
                      })
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-800 placeholder:text-slate-400 outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 block">City</label>
                    <input
                      placeholder="e.g. Ahmedabad"
                      value={formData.billing.city}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          billing: { ...formData.billing, city: e.target.value },
                        })
                      }
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-800 placeholder:text-slate-400 outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1.5 block">PIN / Postal Code</label>
                    <input
                      placeholder="e.g. 380015"
                      value={formData.billing.zipCode}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          billing: { ...formData.billing, zipCode: e.target.value },
                        })
                      }
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-base font-medium text-slate-800 placeholder:text-slate-400 outline-none transition-all hover:border-slate-300 focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10"
                    />
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* DOCKED BOTTOM ACTION BAR (Never overlaps or covers form fields!) */}
          <div className="shrink-0 bg-white/95 backdrop-blur-xl border-t border-slate-200/90 p-4 sm:p-5 px-4 sm:px-8 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] flex flex-col sm:flex-row items-center justify-between gap-4 z-20">
            <div>
              <p className="text-xs font-semibold text-slate-400">Total payable today</p>
              <p className="text-2xl font-black text-slate-900 font-display">
                {formatMoney(total)}
              </p>
              <p className="text-[11px] text-slate-500 font-medium">
                {billingPeriod === "yearly"
                  ? "Billed annually"
                  : billingPeriod === "quarterly"
                    ? "Billed quarterly"
                    : "Billed monthly"} • GST included
              </p>
            </div>

            <Button
              type="submit"
              className="w-full sm:w-auto h-12.5 px-8 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 hover:shadow-xl hover:scale-[1.02] transition-all flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>Continue to Choose Username</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
