import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Lock,
  X,
  Tag,
  CheckCircle2,
  ShieldCheck,
  Building2,
  User,
  MapPin,
  Sparkles,
  ArrowRight,
  HelpCircle,
  FileCheck,
  Check,
  Percent,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Plan } from "@/hooks/use-plans";
import { api } from "@/lib/api";

interface CheckoutSheetProps {
  open: boolean;
  onClose: () => void;
  plan: Plan | null;
  billingPeriod: "monthly" | "yearly";
  onBillingPeriodChange: (p: "monthly" | "yearly") => void;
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

export function CheckoutSheet({
  open,
  onClose,
  plan,
  billingPeriod,
  onBillingPeriodChange,
}: CheckoutSheetProps) {
  const navigate = useNavigate();

  const [billToCompany, setBillToCompany] = useState(false);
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
  useMemo(() => {
    if (planKey) {
      setBillToCompany(false);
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
    return billingPeriod === "yearly" ? plan.yearlyTotal : plan.monthlyPrice;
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
    if (!formData.firstName || !formData.lastName || !formData.email || !formData.mobile) {
      toast.error("Please fill in all required contact details.");
      return;
    }
    onClose();
    navigate(`/subscribe/${planToSlug(plan.name)}/username`, {
      state: {
        ...formData,
        billToCompany,
        couponInput,
        planId: plan.id,
        planName: plan.name,
        billingPeriod,
        amount: total,
      },
    });
  };

  if (!plan) return null;

  const cleanPlanName = plan.name.replace(/^Cloud Storage\s*[–-]\s*/i, "").trim();

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:w-[90vw] md:max-w-[720px] lg:max-w-[800px] overflow-y-auto p-0 bg-slate-50 border-l border-slate-200 shadow-2xl flex flex-col font-sans"
      >
        {/* Modern Top Header */}
        <SheetHeader className="bg-slate-950 text-white px-6 py-5 sticky top-0 z-30 border-b border-slate-800 shadow-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-400/30 flex items-center justify-center text-cyan-300">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <SheetTitle className="text-white text-lg font-bold font-display tracking-tight">
                    Order Summary
                  </SheetTitle>
                  <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                    {cleanPlanName}
                  </span>
                </div>
                <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>256-Bit SSL Encrypted Checkout</span>
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:border-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </SheetHeader>

        {/* Scrollable Form Body */}
        <div className="flex-1 px-5 sm:px-8 py-6 space-y-6">
          {/* 1. Billing Frequency Segmented Control */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
              <button
                type="button"
                onClick={() => onBillingPeriodChange("monthly")}
                className={`flex-1 sm:flex-initial px-5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all duration-200 ${
                  billingPeriod === "monthly"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => onBillingPeriodChange("yearly")}
                className={`flex-1 sm:flex-initial px-5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all duration-200 flex items-center justify-center gap-1.5 ${
                  billingPeriod === "yearly"
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>Annual Billing</span>
                {plan.discount && (
                  <span className="text-[10px] bg-emerald-400 text-emerald-950 font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                    {plan.discount}
                  </span>
                )}
              </button>
            </div>

            <span className="text-xs font-semibold text-slate-500 px-3 hidden sm:inline">
              Cancel or upgrade anytime
            </span>
          </div>

          {/* 2. Order Summary Card */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
            {/* Card Header */}
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Selected Cloud Tier</p>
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

            {/* Line Items Table */}
            <div className="p-5 space-y-3 text-sm">
              <div className="flex items-center justify-between text-slate-700">
                <span className="font-medium">
                  {plan.name}{" "}
                  <span className="text-xs text-slate-400">
                    ({billingPeriod === "yearly" ? "12 Months Subscription" : "1 Month Subscription"})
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
                    <Input
                      placeholder="Enter Referral or Promo Code"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value);
                        setCouponApplied(false);
                        setDiscountPercent(0);
                      }}
                      className={`h-10 pl-9 pr-3 rounded-xl text-xs sm:text-sm font-mono uppercase tracking-wide border transition-all ${
                        couponApplied
                          ? "border-emerald-500 bg-emerald-50/30 text-emerald-800"
                          : "border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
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

                {couponApplied && (
                  <p className="text-xs text-emerald-600 font-semibold mt-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Promo code verified and applied to your order.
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

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* 3. Account Information Card */}
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6">
              <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs">
                  1
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Account & Contact Details</h4>
                  <p className="text-xs text-slate-500">Your Google Workspace credentials and invoices will be sent here.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">
                    First Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="e.g. Rahul"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    className="h-11 rounded-xl border-slate-200 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">
                    Last Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="e.g. Sharma"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    className="h-11 rounded-xl border-slate-200 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">
                    Work or Personal Email <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="email"
                    placeholder="name@company.com"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="h-11 rounded-xl border-slate-200 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">
                    Mobile Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <div className="h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center text-xs font-bold text-slate-600 shrink-0 select-none">
                      🇮🇳 +91
                    </div>
                    <Input
                      placeholder="98250 12345"
                      required
                      value={formData.mobile}
                      onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                      className="h-11 rounded-xl border-slate-200 focus:border-blue-500 text-sm w-full"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Recovery Email</span>
                    <span className="text-[10px] text-slate-400 font-normal">Optional</span>
                  </label>
                  <Input
                    type="email"
                    placeholder="backup@gmail.com"
                    value={formData.recoveryEmail}
                    onChange={(e) => setFormData({ ...formData, recoveryEmail: e.target.value })}
                    className="h-11 rounded-xl border-slate-200 focus:border-blue-500 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>WhatsApp Number</span>
                    <span className="text-[10px] text-slate-400 font-normal">Optional for status alerts</span>
                  </label>
                  <div className="flex gap-2">
                    <div className="h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center text-xs font-bold text-slate-600 shrink-0 select-none">
                      🇮🇳 +91
                    </div>
                    <Input
                      placeholder="WhatsApp alerts"
                      value={formData.whatsapp}
                      onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
                      className="h-11 rounded-xl border-slate-200 focus:border-blue-500 text-sm w-full"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Billing Address & Corporate GST Card */}
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6">
              <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">
                    2
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Billing Address & GSTIN</h4>
                    <p className="text-xs text-slate-500">Address printed on your official tax invoice.</p>
                  </div>
                </div>

                {/* Bill to Company Switch */}
                <label className="flex items-center gap-2.5 cursor-pointer select-none bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-100 transition-colors">
                  <span className="text-xs font-bold text-slate-700">Add Business GSTIN</span>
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
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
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
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        Registered Company Name <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        placeholder="e.g. Acme Technologies Pvt Ltd"
                        value={formData.companyName}
                        onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                        className="h-11 rounded-xl border-slate-200 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        GSTIN Number <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        placeholder="e.g. 24AAAAA0000A1Z5"
                        value={formData.gstNumber}
                        onChange={(e) => setFormData({ ...formData, gstNumber: e.target.value.toUpperCase() })}
                        className="h-11 rounded-xl border-slate-200 bg-white font-mono uppercase text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        Finance / Accounts Phone
                      </label>
                      <div className="flex gap-2">
                        <div className="h-11 px-3 rounded-xl border border-slate-200 bg-white flex items-center text-xs font-bold text-slate-600 shrink-0">
                          +91
                        </div>
                        <Input
                          placeholder="Accountant Phone"
                          value={formData.accountantPhone}
                          onChange={(e) => setFormData({ ...formData, accountantPhone: e.target.value })}
                          className="h-11 rounded-xl border-slate-200 bg-white text-sm w-full"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 mb-1 block">
                        Finance / Accounts Email
                      </label>
                      <Input
                        type="email"
                        placeholder="accounts@company.com"
                        value={formData.accountantEmail}
                        onChange={(e) => setFormData({ ...formData, accountantEmail: e.target.value })}
                        className="h-11 rounded-xl border-slate-200 bg-white text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Standard Address Inputs */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">Country</label>
                    <select
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus:border-blue-500 focus:outline-none"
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
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">State</label>
                    <select
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium focus:border-blue-500 focus:outline-none"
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
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">Billing Street Address</label>
                  <Input
                    placeholder="Office / Flat / Street address"
                    value={formData.billing.address}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        billing: { ...formData.billing, address: e.target.value },
                      })
                    }
                    className="h-11 rounded-xl border-slate-200 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">City</label>
                    <Input
                      placeholder="e.g. Ahmedabad"
                      value={formData.billing.city}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          billing: { ...formData.billing, city: e.target.value },
                        })
                      }
                      className="h-11 rounded-xl border-slate-200 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 mb-1 block">PIN / Postal Code</label>
                    <Input
                      placeholder="e.g. 380015"
                      value={formData.billing.zipCode}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          billing: { ...formData.billing, zipCode: e.target.value },
                        })
                      }
                      className="h-11 rounded-xl border-slate-200 text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 5. Sticky Floating Bottom Action Bar */}
            <div className="sticky bottom-0 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-5 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4 z-20">
              <div>
                <p className="text-xs font-semibold text-slate-400">Total payable today</p>
                <p className="text-2xl font-black text-slate-900 font-display">
                  {formatMoney(total)}
                </p>
                <p className="text-[11px] text-slate-500">
                  {billingPeriod === "yearly" ? "Billed annually" : "Billed monthly"} • GST included
                </p>
              </div>

              <Button
                type="submit"
                className="w-full sm:w-auto h-13 px-8 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm shadow-xl shadow-blue-500/25 hover:shadow-2xl hover:scale-[1.02] transition-all flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                <span>Continue to Choose Username</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>

            {/* Trust Footer Notice */}
            <div className="text-center pt-2 pb-6 space-y-1">
              <p className="text-xs text-slate-500 font-medium">
                🔒 Secured by 256-bit SSL • Official GST Invoices • Instant Provisioning
              </p>
              <p className="text-[11px] text-slate-400">
                WebMyDrive • TechnoDoc Services Enterprise Cloud
              </p>
            </div>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
