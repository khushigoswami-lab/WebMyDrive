import { useState, useEffect, useMemo } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Lock,
  Check,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  XCircle,
  RefreshCw,
  CalendarClock,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  User,
  KeyRound,
  FileText,
  Building2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useTheme } from "@/contexts/ThemeContext";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { APP_DOMAIN } from "@/lib/api-config";
import { WmdLogo } from "@/components/WmdLogo";

const DOMAIN = "@" + APP_DOMAIN;

type CheckoutState = {
  planId: number | string;
  planName: string;
  billingPeriod?: "monthly" | "yearly";
  amount: number;
  couponInput?: string;
  firstName: string;
  lastName: string;
  recoveryEmail?: string;
  whatsapp?: string;
  email: string;
  companyName?: string;
  mobile: string;
  gstNumber?: string;
  billing: {
    country: string;
    state: string;
    city: string;
    address: string;
    zipCode: string;
  };
};

type Availability =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; email: string }
  | { status: "taken"; suggestions: string[] }
  | { status: "error"; message: string };

function validatePassword(pw: string): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (pw.length < 8) errors.push("at least 8 characters");
  if (!/[A-Za-z]/.test(pw)) errors.push("one letter");
  if (!/[0-9]/.test(pw)) errors.push("one number");
  if (!/[^A-Za-z0-9]/.test(pw)) errors.push("one special character");
  return { ok: errors.length === 0, errors };
}

export default function SubscribeUsernamePage() {
  const { planSlug } = useParams<{ planSlug: string }>();
  const navigate = useNavigate();
  const { state: navState } = useLocation() as { state: CheckoutState | null };
  const { isDark, toggleTheme } = useTheme();

  // Prefer navigation state; fall back to sessionStorage on page refresh
  const state: CheckoutState | null = navState ?? (() => {
    try {
      const saved = sessionStorage.getItem("wmd_subscribe_form");
      return saved ? (JSON.parse(saved) as CheckoutState) : null;
    } catch {
      return null;
    }
  })();

  useEffect(() => {
    // If Zoho redirected back here after payment, go to success page immediately
    const pending = sessionStorage.getItem("wmd_pending_payment");
    if (pending) {
      try {
        const { ref, email, firstName, wsEmail } = JSON.parse(pending);
        window.location.href = `${import.meta.env.BASE_URL}payment/success?ref=${encodeURIComponent(ref)}&email=${encodeURIComponent(email)}&name=${encodeURIComponent(firstName)}&ws=${encodeURIComponent(wsEmail)}`;
      } catch {
        sessionStorage.removeItem("wmd_pending_payment");
      }
      return;
    }
    // If no navigation state, try sessionStorage fallback (page refresh mid-checkout)
    if (!state) {
      const saved = sessionStorage.getItem("wmd_subscribe_form");
      if (!saved) {
        navigate(`/subscribe/${planSlug}`, { replace: true });
      }
    }
  }, [state, planSlug, navigate]);

  const [username, setUsername] = useState("");
  const [availability, setAvailability] = useState<Availability>({ status: "idle" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [autoRenew, setAutoRenew] = useState(true);

  const normalizedUsername = useMemo(
    () => username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, ""),
    [username]
  );

  useEffect(() => {
    if (!normalizedUsername || normalizedUsername.length < 3) {
      setAvailability({ status: "idle" });
      return;
    }
    setAvailability({ status: "checking" });
    const t = setTimeout(async () => {
      try {
        const data = await api.get(`/user/check-username?u=${encodeURIComponent(normalizedUsername)}`);
        if (data.available) {
          setAvailability({ status: "available", email: data.email });
        } else {
          setAvailability({ status: "taken", suggestions: data.suggestions ?? [] });
        }
      } catch (err: any) {
        setAvailability({ status: "error", message: err.message ?? "Check failed" });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [normalizedUsername]);

  const pwCheck = validatePassword(password);
  const pwMatch = password !== "" && password === confirm;
  const canProceed =
    availability.status === "available" && pwCheck.ok && pwMatch && !isProcessing && state !== null;

  const handleEdit = () => {
    navigate(`/#pricing`);
  };

  const handleConfirm = async () => {
    if (!canProceed || !state || availability.status !== "available") return;
    setIsProcessing(true);
    try {
      const sessionData = await api.post("/payment/create-session", {
        planId: state.planId,
        planName: state.planName,
        amount: state.amount,
        billingPeriod: state.billingPeriod ?? "yearly",
        username: availability.email,
        password,
        firstName: state.firstName,
        lastName: state.lastName,
        customerEmail: state.email,
        customerPhone: state.mobile,
        recoveryEmail: state.recoveryEmail || undefined,
        whatsapp: state.whatsapp || undefined,
        companyName: state.companyName || undefined,
        gstNumber: state.gstNumber || undefined,
        autoRenew,
        billingAddress: {
          country: state.billing.country,
          state: state.billing.state,
          city: state.billing.city,
          address: state.billing.address,
          zipCode: state.billing.zipCode,
        },
        promoCode: state.couponInput || undefined,
      });

      if (!sessionData.success) {
        toast.error(sessionData.error || "Failed to create checkout session");
        setIsProcessing(false);
        return;
      }

      // Load Zoho Payments widget SDK
      const existingScript = document.getElementById("zpay-sdk");
      const loadWidget = async () => {
        try {
          const wsEmail = availability.status === "available" ? availability.email : "";
          const ref = sessionData.referenceNumber;
          const successUrl = `${import.meta.env.BASE_URL}payment/success?ref=${encodeURIComponent(ref)}&email=${encodeURIComponent(state?.email || "")}&name=${encodeURIComponent(state?.firstName || "")}&ws=${encodeURIComponent(wsEmail)}`;

          if (sessionData.payments_session_id === "mock_session") {
            window.location.href = successUrl;
            return;
          }

          const zpay = new (window as any).ZPayments({
            account_id: sessionData.account_id,
            domain: "IN",
            otherOptions: { api_key: sessionData.api_key },
          });

          // Poll backend every 2s while widget is open — redirect as soon as COMPLETED
          let pollStopped = false;
          const poll = setInterval(async () => {
            if (pollStopped) return;
            try {
              const data = await api.get(`/payment/status?ref=${encodeURIComponent(ref)}`);
              if (data.status === "COMPLETED") {
                pollStopped = true;
                clearInterval(poll);
                window.location.href = successUrl;
              }
            } catch {}
          }, 2000);

          const result = await zpay.requestPaymentMethod({
            payments_session_id: sessionData.payments_session_id,
            transaction_type: "payment",
            amount: parseFloat(sessionData.amount).toFixed(2),
            currency_code: "INR",
            reference_number: ref,
            business: "WebMyDrive",
            description: sessionData.description || state.planName,
            address: {
              name: `${state.firstName} ${state.lastName}`.trim() || state.email,
              email: state.email,
              phone: state.mobile,
            },
          });

          // Widget promise resolved — handle result
          pollStopped = true;
          clearInterval(poll);

          if (result?.status === "success" || result?.status === "succeeded") {
            window.location.href = successUrl;
          } else if (result?.status === "widget_closed" || result?.status === "cancelled") {
            setIsProcessing(false);
          } else {
            // Unknown — check one final time if payment actually went through
            try {
              const data = await api.get(`/payment/status?ref=${encodeURIComponent(ref)}`);
              if (data.status === "COMPLETED") {
                window.location.href = successUrl;
                return;
              }
            } catch {}
            setIsProcessing(false);
          }
        } catch (err: any) {
          toast.error(err.message || "Payment failed");
          setIsProcessing(false);
        }
      };

      if (existingScript || (window as any).ZPayments) {
        loadWidget();
      } else {
        const script = document.createElement("script");
        script.id = "zpay-sdk";
        script.src = "https://static.zohocdn.com/zpay/zpay-js/v1/zpayments.js";
        script.async = true;
        script.onload = loadWidget;
        script.onerror = () => {
          toast.error("Failed to load payment widget. Please try again.");
          setIsProcessing(false);
        };
        document.body.appendChild(script);
      }
    } catch (err: any) {
      toast.error(err.message || "Payment failed");
      setIsProcessing(false);
    }
  };

  if (!state) return null;

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
    }).format(n);

  return (
    <div className={cn("min-h-screen bg-slate-50/70 pb-20 font-sans selection:bg-blue-500/20", isDark && "bg-slate-950")}>
      {/* Top Header & Checkout Stepper */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-30 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate("/")}>
            <WmdLogo size="sm" />
          </div>

          {/* Stepper */}
          <div className="hidden sm:flex items-center gap-3 text-xs font-semibold">
            <div className="flex items-center gap-1.5 text-emerald-600">
              <span className="w-5 h-5 rounded-full bg-emerald-100 flex items-center justify-center font-bold text-[10px]">
                ✓
              </span>
              <span>1. Plan & Billing</span>
            </div>
            <span className="text-slate-300">──</span>
            <div className="flex items-center gap-1.5 text-blue-600 font-bold">
              <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                2
              </span>
              <span>2. Choose Username</span>
            </div>
            <span className="text-slate-300">──</span>
            <div className="flex items-center gap-1.5 text-slate-400">
              <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-[10px]">
                3
              </span>
              <span>3. Payment</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>256-Bit SSL Secured</span>
            </div>
            <ThemeSwitch checked={isDark} onCheckedChange={toggleTheme} size={12} />
          </div>
        </div>
      </header>

      {/* Main Content Layout */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Username & Password Configuration */}
          <div className="lg:col-span-7 space-y-6">
            {/* Step 1: Username Card */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/50 p-7 sm:p-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
                    Create your Google Workspace ID
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    This will be your permanent login and Google Drive email address.
                  </p>
                </div>
              </div>

              {/* Username Input Group */}
              <div className="mt-6">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2 block">
                  Desired Username
                </label>
                <div className="flex rounded-2xl border border-slate-200 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 overflow-hidden transition-all">
                  <Input
                    placeholder="yourname"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-12 border-0 rounded-none lowercase text-sm font-medium pl-4 focus-visible:ring-0 focus-visible:ring-offset-0"
                    autoFocus
                  />
                  <div className="h-12 flex items-center px-4 bg-slate-100/80 border-l border-slate-200 text-slate-600 font-bold text-xs sm:text-sm select-none">
                    {DOMAIN}
                  </div>
                </div>

                {/* Real-time availability indicator */}
                <div className="mt-3 min-h-[26px] text-xs font-semibold">
                  {availability.status === "checking" && (
                    <div className="flex items-center gap-2 text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                      <span>Checking availability on Google Cloud directory…</span>
                    </div>
                  )}
                  {availability.status === "available" && (
                    <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span><strong>{availability.email}</strong> is available and reserved!</span>
                    </div>
                  )}
                  {availability.status === "taken" && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>This username is already registered.</span>
                      </div>
                      {availability.suggestions.length > 0 && (
                        <div className="text-xs text-slate-600 pt-1">
                          <span>Recommended available options: </span>
                          {availability.suggestions.map((s, i) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setUsername(s.replace(DOMAIN, ""))}
                              className="font-bold text-blue-600 hover:underline mx-1"
                            >
                              {s}
                              {i < availability.suggestions.length - 1 ? "," : ""}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {availability.status === "error" && (
                    <div className="text-rose-600 text-xs">{availability.message}</div>
                  )}
                </div>
              </div>
            </div>

            {/* Step 2: Password Card */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/50 p-7 sm:p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
                    Set your secure password
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Used to sign in directly to Google Drive, Photos, and your WebMyDrive portal.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1.5 block">Password</label>
                  <div className="relative">
                    <Input
                      type={showPw ? "text" : "password"}
                      placeholder="Enter strong password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-11 rounded-xl border-slate-200 pr-10 text-sm focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1.5 block">Confirm Password</label>
                  <Input
                    type={showPw ? "text" : "password"}
                    placeholder="Repeat password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className="h-11 rounded-xl border-slate-200 text-sm focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Password Requirement Checklist */}
              <div className="mt-5 p-3.5 rounded-2xl bg-slate-50 border border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {[
                  ["8+ characters", password.length >= 8],
                  ["One letter", /[A-Za-z]/.test(password)],
                  ["One number", /[0-9]/.test(password)],
                  ["Special char", /[^A-Za-z0-9]/.test(password)],
                  ["Passwords match", pwMatch],
                ].map(([label, ok]) => (
                  <div key={label as string} className="flex items-center gap-1.5 font-medium">
                    {ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0" />
                    )}
                    <span className={ok ? "text-emerald-700 font-bold" : "text-slate-500"}>
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Step 3: Renewal Preference */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/50 p-7 sm:p-8">
              <h3 className="text-base font-bold text-slate-900 mb-1">
                Subscription Renewal Setting
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Automated continuous storage vs manual renewal reminders.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAutoRenew(true)}
                  className={`p-4 rounded-2xl border-2 text-left transition-all ${
                    autoRenew
                      ? "border-blue-600 bg-blue-50/50 shadow-sm"
                      : "border-slate-200 hover:border-blue-200"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-xs uppercase tracking-wider text-blue-700 bg-blue-100/60 px-2 py-0.5 rounded-full">
                      Recommended
                    </span>
                    <div
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        autoRenew ? "border-blue-600 bg-blue-600" : "border-slate-300"
                      }`}
                    >
                      {autoRenew && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                  </div>
                  <p className="font-bold text-slate-900 text-sm">Automated Renewal</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Zero disruption to your Google Workspace team storage files.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setAutoRenew(false)}
                  className={`p-4 rounded-2xl border-2 text-left transition-all ${
                    !autoRenew
                      ? "border-slate-800 bg-slate-50 shadow-sm"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-xs uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                      Manual
                    </span>
                    <div
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        !autoRenew ? "border-slate-800 bg-slate-800" : "border-slate-300"
                      }`}
                    >
                      {!autoRenew && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                  </div>
                  <p className="font-bold text-slate-900 text-sm">Manual Renewal</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Email reminders sent 14 days before subscription expiry.
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Sticky Order Summary & Payment CTA */}
          <div className="lg:col-span-5 sticky top-24 space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xl shadow-slate-200/60 p-6 sm:p-7">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Order Summary
                </span>
                <button
                  type="button"
                  onClick={handleEdit}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  Edit Plan
                </button>
              </div>

              {/* Plan Item */}
              <div className="py-4 border-b border-slate-100">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base font-display">
                      {state.planName}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {state.billingPeriod === "yearly" ? "Annual Billing (12 Months)" : "Monthly Billing"}
                    </p>
                  </div>
                  <p className="font-bold text-slate-900 text-lg">
                    {fmt(state.amount)}
                  </p>
                </div>
              </div>

              {/* Buyer Snapshot */}
              <div className="py-4 border-b border-slate-100 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Customer Name:</span>
                  <span className="font-semibold text-slate-800">
                    {state.firstName} {state.lastName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Receipt Email:</span>
                  <span className="font-semibold text-slate-800 truncate max-w-[180px]">
                    {state.email}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Mobile:</span>
                  <span className="font-semibold text-slate-800">+91 {state.mobile}</span>
                </div>
                {state.companyName && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Company:</span>
                    <span className="font-semibold text-slate-800 truncate max-w-[180px]">
                      {state.companyName}
                    </span>
                  </div>
                )}
                {state.gstNumber && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">GSTIN:</span>
                    <span className="font-mono font-bold text-blue-600">{state.gstNumber}</span>
                  </div>
                )}
              </div>

              {/* Total Row */}
              <div className="py-5 flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Total Payable
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium">
                    18% GST Included • Instant Tax Invoice
                  </p>
                </div>
                <p className="text-3xl font-black text-blue-600 font-display">
                  {fmt(state.amount)}
                </p>
              </div>

              {/* Payment CTA Button */}
              <div className="pt-2">
                <Button
                  type="button"
                  onClick={handleConfirm}
                  disabled={!canProceed}
                  className="w-full h-14 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-base shadow-xl shadow-blue-500/25 hover:shadow-2xl hover:scale-[1.02] transition-all flex items-center justify-center gap-2.5 disabled:opacity-50 disabled:scale-100 disabled:shadow-none"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Opening Secure Gateway…</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Confirm & Proceed to Pay</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </Button>

                {!canProceed && (
                  <p className="text-[11px] text-center text-slate-400 mt-2">
                    Enter an available username and matching password to proceed.
                  </p>
                )}
              </div>

              {/* Security Strip */}
              <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col items-center gap-1.5 text-center text-xs text-slate-400">
                <div className="flex items-center gap-2 font-medium text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Zoho Payments • Official Bank Gateway</span>
                </div>
                <p className="text-[11px]">
                  UPI • NetBanking • Credit/Debit Cards • Corporate Invoices
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Success Modal */}
      <AnimatePresence>
        {showSuccess && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 px-6"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl"
            >
              <div className="w-16 h-16 bg-emerald-500/10 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Check className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-bold text-slate-900 mb-2 font-display">Payment Successful!</h3>
              <p className="text-slate-600 text-sm mb-8 leading-relaxed">
                Your Google Workspace storage account is being provisioned. Credentials will be sent to {state?.email}.
              </p>
              <Button
                onClick={() => (window.location.href = "/user/dashboard")}
                className="w-full h-12 bg-blue-600 hover:bg-blue-700 rounded-xl font-bold"
              >
                Go to Dashboard
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
