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
  ShieldCheck,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  User,
  KeyRound,
  Building2,
  Zap,
  Calendar,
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { usePlans, Plan } from "@/hooks/use-plans";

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

function getPasswordStrength(pw: string): { score: number; label: string; color: string; width: string } {
  if (!pw) return { score: 0, label: "Not entered", color: "bg-slate-200 dark:bg-slate-800", width: "w-0" };
  let s = 0;
  if (pw.length >= 8) s += 1;
  if (pw.length >= 12) s += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s += 1;
  if (/[0-9]/.test(pw)) s += 1;
  if (/[^A-Za-z0-9]/.test(pw)) s += 1;

  if (s <= 2) return { score: 1, label: "Weak", color: "bg-rose-500", width: "w-1/4" };
  if (s <= 3) return { score: 2, label: "Fair", color: "bg-amber-500", width: "w-2/4" };
  if (s <= 4) return { score: 3, label: "Good", color: "bg-blue-500", width: "w-3/4" };
  return { score: 4, label: "Strong & Secure", color: "bg-emerald-500", width: "w-full" };
}

function normalizeCheckoutState(raw: any): CheckoutState | null {
  if (!raw || typeof raw !== "object") return null;
  const flat = raw.formData && typeof raw.formData === "object"
    ? { ...raw.formData, ...raw }
    : raw;
  if (!flat.planId || !flat.email) return null;
  return {
    ...flat,
    amount: Number.isFinite(Number(flat.amount)) ? Number(flat.amount) : 0,
  } as CheckoutState;
}

export default function SubscribeUsernamePage() {
  const { planSlug } = useParams<{ planSlug: string }>();
  const navigate = useNavigate();
  const { state: navState } = useLocation() as { state: CheckoutState | null };
  const { isDark, toggleTheme } = useTheme();

  const { data: availablePlans } = usePlans();
  const [checkoutData, setCheckoutData] = useState<CheckoutState | null>(() => {
    const fromNav = normalizeCheckoutState(navState);
    if (fromNav) {
      try {
        sessionStorage.setItem("wmd_checkout_state", JSON.stringify({ planSlug, ...fromNav }));
      } catch {}
      return fromNav;
    }
    try {
      for (const key of ["wmd_checkout_state", "wmd_subscribe_form"]) {
        const saved = sessionStorage.getItem(key);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed?.planSlug && planSlug && parsed.planSlug !== planSlug) continue;
          const normalized = normalizeCheckoutState(parsed);
          if (normalized) return normalized;
        }
      }
      return null;
    } catch {
      return null;
    }
  });
  const state = checkoutData;

  const [isEditPlanOpen, setIsEditPlanOpen] = useState(false);
  const [editBillingPeriod, setEditBillingPeriod] = useState<"monthly" | "yearly">("yearly");

  useEffect(() => {
    if (state?.billingPeriod) {
      setEditBillingPeriod(state.billingPeriod);
    }
  }, [state?.billingPeriod]);

  // Preload Zoho Payments widget script on mount (vital for Safari user gesture)
  useEffect(() => {
    if (!document.getElementById("zpay-sdk") && !(window as any).ZPayments) {
      const script = document.createElement("script");
      script.id = "zpay-sdk";
      script.src = "https://static.zohocdn.com/zpay/zpay-js/v1/zpayments.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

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
    // If checkout state is missing required fields (e.g. page refresh without saved state), return to step 1
    if (!state || !state.planId || !state.email) {
      navigate(`/subscribe/${planSlug}`, { replace: true });
    }
  }, [state, planSlug, navigate]);

  const [username, setUsername] = useState("");
  const [availability, setAvailability] = useState<Availability>({ status: "idle" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const autoRenew = false;

  const normalizedUsername = useMemo(
    () => username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, ""),
    [username]
  );

  // Generate smart username suggestions from customer's name
  const nameSuggestions = useMemo(() => {
    if (!state?.firstName) return [];
    const f = state.firstName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const l = (state.lastName || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const suggestions: string[] = [];
    if (f && l) {
      suggestions.push(`${f}.${l}`);
      suggestions.push(`${f}${l}`);
      suggestions.push(`${f.charAt(0)}${l}`);
    } else if (f) {
      suggestions.push(f);
      suggestions.push(`${f}wmd`);
    }
    return suggestions.filter((s) => s.length >= 3).slice(0, 3);
  }, [state?.firstName, state?.lastName]);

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
  const pwStrength = getPasswordStrength(password);
  const pwMatch = password !== "" && password === confirm;
  const canProceed =
    availability.status === "available" && pwCheck.ok && pwMatch && !isProcessing && state !== null;

  const handleEdit = () => {
    setEditBillingPeriod(state?.billingPeriod ?? "yearly");
    setIsEditPlanOpen(true);
  };

  const handleSelectPlan = (newPlan: Plan, newPeriod: "monthly" | "yearly") => {
    if (!state) return;
    const base = newPeriod === "monthly" ? newPlan.monthlyPrice : newPlan.yearlyTotal;
    const discountPct = (state as any).discountPercent || 0;
    const discountAmt = (base * discountPct) / 100;
    const taxable = base - discountAmt;
    const totalAmount = taxable * 1.18;

    const updated: CheckoutState = {
      ...state,
      planId: newPlan.id,
      planName: newPlan.name,
      billingPeriod: newPeriod,
      amount: totalAmount,
    };
    setCheckoutData(updated);
    try {
      sessionStorage.setItem("wmd_checkout_state", JSON.stringify({ planSlug, ...updated }));
    } catch {}
    setIsEditPlanOpen(false);
    toast.success(`Plan updated to ${newPlan.name} (${newPeriod === "yearly" ? "Annual" : "Monthly"})`);
  };

  const handleConfirm = async () => {
    if (!canProceed || !state || availability.status !== "available") return;
    setIsProcessing(true);
    try {
      const sessionData = await api.post("/payment/create-session", {
        planId: state.planId,
        planName: state.planName,
        amount: Number(state.amount ?? 0),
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
          country: state.billing?.country || "India",
          state: state.billing?.state || "Gujarat",
          city: state.billing?.city || "",
          address: state.billing?.address || "",
          zipCode: state.billing?.zipCode || "",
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

          if (sessionData.freeOrder || sessionData.payments_session_id === "free_session" || sessionData.payments_session_id === "mock_session") {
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

          const zohoAmount = sessionData.zohoChargeAmount ?? sessionData.amount;
          const result = await zpay.requestPaymentMethod({
            payments_session_id: sessionData.payments_session_id,
            transaction_type: "payment",
            amount: parseFloat(String(zohoAmount)).toFixed(2),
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
          const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
          if (isSafari && (err.message?.toLowerCase().includes("cookie") || err.message?.toLowerCase().includes("tracking") || err.message?.toLowerCase().includes("third-party"))) {
            toast.error("Safari blocked cross-site payment cookies. Please disable 'Prevent Cross-Site Tracking' in Safari Settings > Privacy, or use Chrome/Firefox.");
          } else {
            toast.error(err.message || "Payment failed");
          }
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

  // Financial calculations
  const taxableBase = state.amount / 1.18;
  const gstAmount = state.amount - taxableBase;

  return (
    <div
      className={cn(
        "min-h-screen relative font-sans selection:bg-[#F20B78]/20 selection:text-[#F20B78] text-slate-900 bg-slate-50/50 dark:bg-slate-950 dark:text-slate-100 pb-36 lg:pb-16 overflow-x-hidden",
        isDark && "dark"
      )}
    >
      {/* ── Brand Hero Background Image Layer ── */}
      <div className="fixed inset-0 pointer-events-none select-none z-0 overflow-hidden">
        <img
          src="/hero_background.png"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-bottom opacity-85 dark:opacity-15"
          loading="eager"
        />
        {/* Ambient Lighting Meshes for Depth */}
        <div className="absolute -top-32 left-1/4 w-[600px] h-[400px] bg-gradient-to-tr from-blue-500/15 via-sky-400/15 to-indigo-500/15 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -right-32 w-[500px] h-[500px] bg-indigo-500/15 via-purple-500/10 to-cyan-400/15 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-10 w-96 h-96 bg-rose-400/15 rounded-full blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f015_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f015_1px,transparent_1px)] bg-[size:4rem_4rem]" />
      </div>

      {/* Modern Frosted Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 sm:py-4 flex items-center justify-between gap-4">
          {/* Brand & Back Button */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => navigate("/#pricing")}
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200/90 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer shadow-2xs group"
              title="Return to plans"
              aria-label="Return to plans"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
            </button>
            <div
              onClick={() => navigate("/")}
              className="cursor-pointer transition-transform hover:scale-[1.02] flex items-center shrink-0"
            >
              <WmdLogo size="sm" />
            </div>
          </div>

          {/* Right Action Group */}
          <div className="flex items-center gap-3 shrink-0">
            <ThemeSwitch checked={isDark} onCheckedChange={toggleTheme} size={14} />
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-8 lg:pt-10 relative z-10">
        {/* Mobile-Only Plan Snapshot Banner */}
        <div className="lg:hidden mb-4 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/80">
                {state.billingPeriod === "yearly" ? "Annual" : "Monthly"}
              </span>
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {state.planName}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
              Google Workspace Cloud Storage
            </p>
          </div>
          <div className="text-right shrink-0 flex flex-col items-end">
            <span className="text-base font-black text-blue-600 dark:text-blue-400 font-display leading-tight">
              {fmt(state.amount)}
            </span>
            <button
              type="button"
              onClick={handleEdit}
              className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline mt-0.5 cursor-pointer"
            >
              Change
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">

          {/* LEFT COLUMN: Configuration Cards */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-6">

            {/* Card 1: Google Workspace ID Creation */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border-2 border-slate-200/90 dark:border-slate-800 shadow-xl p-4 sm:p-7 transition-all">
              <div className="flex items-center gap-3 mb-4 sm:mb-6">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold shrink-0">
                  <User className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white font-display tracking-tight">
                    Choose your Google Workspace ID
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                    Your primary login and email address for Google Drive & Workspace.
                  </p>
                </div>
              </div>

              {/* Username Input Field */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Desired Username
                  </label>
                  <span className="text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                    Letters, numbers, dot (.) and hyphen (-)
                  </span>
                </div>

                {/* Seamless Single-Field Container */}
                <div className="relative flex items-center h-12 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-slate-400 dark:hover:border-slate-600 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-xs overflow-hidden">
                  <span className="pl-3 sm:pl-4 text-slate-500 dark:text-slate-400 pointer-events-none shrink-0">
                    <User className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. john.doe"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().trim())}
                    className="flex-1 min-w-0 h-full pl-2.5 sm:pl-3 pr-1 bg-transparent text-slate-950 dark:text-white text-base font-bold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 font-sans"
                    autoFocus
                    autoComplete="off"
                    spellCheck="false"
                  />
                  <div className="h-full px-3.5 sm:px-4 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-l-2 border-slate-200 dark:border-slate-700 font-bold text-xs sm:text-sm flex items-center select-none whitespace-nowrap shrink-0 font-sans tracking-tight pointer-events-none">
                    {DOMAIN}
                  </div>
                </div>

                {/* Name-based Quick Suggestions */}
                {!username && nameSuggestions.length > 0 && (
                  <div className="flex items-center gap-1.5 sm:gap-2 pt-1 flex-wrap text-xs">
                    <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1 font-bold text-[11px] sm:text-xs">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      Suggested for you:
                    </span>
                    {nameSuggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => setUsername(sug)}
                        className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/80 text-blue-800 dark:text-blue-200 font-bold text-xs border border-blue-300 dark:border-blue-700 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
                      >
                        <span>{sug}</span>
                        <span className="text-[10px] text-blue-600 dark:text-blue-400 font-black">+</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Real-time Status Alert */}
                <div className="min-h-[28px] pt-1 text-xs">
                  {availability.status === "checking" && (
                    <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2 rounded-xl animate-pulse">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                      <span className="font-medium text-xs">Checking availability…</span>
                    </div>
                  )}

                  {availability.status === "available" && (
                    <div className="flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 px-3.5 sm:px-4 py-2 rounded-xl shadow-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-bold text-xs sm:text-sm">
                          <span className="font-semibold">{availability.email}</span> is available!
                        </p>
                      </div>
                    </div>
                  )}

                  {availability.status === "taken" && (
                    <div className="p-3 sm:p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span className="font-bold text-xs sm:text-sm">This username is already taken.</span>
                      </div>
                      {availability.suggestions.length > 0 && (
                        <div className="text-xs pt-1 flex items-center gap-1.5 flex-wrap">
                          <span className="text-slate-600 dark:text-slate-400 text-[11px]">Available options: </span>
                          {availability.suggestions.map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setUsername(s.replace(DOMAIN, ""))}
                              className="px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-100 transition-colors cursor-pointer text-xs"
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {availability.status === "error" && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-600 text-xs font-semibold">
                      {availability.message}
                    </div>
                  )}
                </div>

                {/* Live Account Preview Chip */}
                {availability.status === "available" && (
                  <div className="mt-3 p-3 sm:p-3.5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-sky-50/60 dark:from-blue-950/30 dark:via-indigo-950/20 dark:to-slate-900 border border-blue-200/80 dark:border-blue-800/60 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 flex items-center justify-center font-bold text-blue-600 dark:text-blue-400 font-display text-base sm:text-lg shadow-xs shrink-0">
                        G
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                          Active Google Account
                        </p>
                        <p className="font-semibold text-slate-900 dark:text-white text-xs sm:text-base truncate font-sans">
                          {availability.email}
                        </p>
                      </div>
                    </div>
                    <span className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 px-3 py-1 rounded-full border border-emerald-200 dark:border-emerald-800 shadow-2xs whitespace-nowrap">
                      Ready to Link ✓
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Card 2: Password Setup */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border-2 border-slate-200/90 dark:border-slate-800 shadow-xl p-4 sm:p-7 transition-all">
              <div className="flex items-center gap-3 mb-4 sm:mb-6">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold shrink-0">
                  <KeyRound className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white font-display tracking-tight">
                    Set your account password
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                    Used to sign in directly to Google Drive, Photos, and Gmail.
                  </p>
                </div>
              </div>

              {/* Password Inputs Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-1.5 block">
                    Create Password
                  </label>
                  <div className="relative">
                    <Input
                      type={showPw ? "text" : "password"}
                      placeholder="Enter strong password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-12 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pr-10 text-base font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 p-1 cursor-pointer"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-1.5 block">
                    Confirm Password
                  </label>
                  <Input
                    type={showPw ? "text" : "password"}
                    placeholder="Repeat password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className="h-12 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Password Strength Meter */}
              {password && (
                <div className="mt-4 pt-1">
                  <div className="flex items-center justify-between text-xs mb-1.5 font-bold">
                    <span className="text-slate-700 dark:text-slate-300">Password Strength:</span>
                    <span
                      className={cn(
                        "font-extrabold",
                        pwStrength.score >= 3 ? "text-emerald-700 dark:text-emerald-400" : pwStrength.score === 2 ? "text-amber-700 dark:text-amber-400" : "text-rose-700 dark:text-rose-400"
                      )}
                    >
                      {pwStrength.label}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div className={cn("h-full transition-all duration-300", pwStrength.color, pwStrength.width)} />
                  </div>
                </div>
              )}

              {/* Password Requirement Checklist Pills */}
              <div className="mt-4 sm:mt-5 p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-100/90 dark:bg-slate-950/80 border border-slate-300/80 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {[
                  ["8+ characters", password.length >= 8],
                  ["One letter", /[A-Za-z]/.test(password)],
                  ["One number", /[0-9]/.test(password)],
                  ["Special char", /[^A-Za-z0-9]/.test(password)],
                  ["Passwords match", pwMatch],
                ].map(([label, ok]) => (
                  <div
                    key={label as string}
                    className={cn(
                      "flex items-center gap-1.5 sm:gap-2 p-1.5 sm:p-2 rounded-lg sm:rounded-xl border transition-all text-[11px] sm:text-xs font-bold",
                      ok
                        ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200"
                        : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    )}
                  >
                    {ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border-2 border-slate-400 dark:border-slate-600 shrink-0" />
                    )}
                    <span className="truncate">{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Order Summary & Pay Action */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border-2 border-slate-200/90 dark:border-slate-800 shadow-xl p-4 sm:p-7">
              <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Order Summary
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleEdit}
                  className="text-xs font-extrabold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Edit Plan</span>
                </button>
              </div>

              {/* Plan Card Spotlight */}
              <div className="py-4 sm:py-5 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 border border-blue-300 dark:border-blue-700">
                      Google Workspace Cloud
                    </span>
                    <h3 className="font-extrabold text-slate-950 dark:text-white text-base sm:text-lg font-display mt-1">
                      {state.planName}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                      {state.billingPeriod === "yearly" ? "Annual Subscription (12 Months)" : "Monthly Subscription"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-slate-950 dark:text-white text-lg sm:text-xl font-display">
                      {fmt(state.amount)}
                    </p>
                    <span className="text-[10px] sm:text-[11px] text-emerald-700 dark:text-emerald-400 font-bold">
                      GST Included
                    </span>
                  </div>
                </div>
              </div>

              {/* Customer Verification Snapshot */}
              <div className="py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
                  Billing Details
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">Account Owner:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {state.firstName} {state.lastName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">Invoice Email:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[180px] sm:max-w-[200px]" title={state.email}>
                    {state.email}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">Mobile Phone:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">+91 {state.mobile}</span>
                </div>
                {state.companyName && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Company:</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[180px] sm:max-w-[200px]" title={state.companyName}>
                      {state.companyName}
                    </span>
                  </div>
                )}
                {state.gstNumber && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">GSTIN (18% ITC):</span>
                    <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{state.gstNumber}</span>
                  </div>
                )}
              </div>

              {/* Tax & Total Breakdown */}
              <div className="py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span className="font-medium">Taxable Base Amount:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{fmt(taxableBase)}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span className="font-medium">Central + State GST (18%):</span>
                  <span className="font-bold text-slate-900 dark:text-white">{fmt(gstAmount)}</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between border-t border-dashed border-slate-300 dark:border-slate-700">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-950 dark:text-white block">
                      Total Payable Today
                    </span>
                    <span className="text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-300 font-medium">Instant GST Tax Invoice issued</span>
                  </div>
                  <span className="text-2xl sm:text-3xl font-black text-blue-600 dark:text-blue-400 font-display">
                    {fmt(state.amount)}
                  </span>
                </div>
              </div>

              {/* Confirm & Proceed Button (Desktop & In-card) */}
              <div className="pt-4">
                <Button
                  type="button"
                  onClick={handleConfirm}
                  disabled={!canProceed}
                  className="w-full h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600 hover:opacity-95 text-white font-extrabold text-sm sm:text-base shadow-xl shadow-blue-500/25 hover:shadow-2xl hover:scale-[1.02] transition-all flex items-center justify-center gap-2.5 disabled:opacity-40 disabled:scale-100 disabled:shadow-none cursor-pointer"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Opening Secure Zoho Gateway…</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>{state.amount <= 0 ? "Confirm & Activate Account" : "Confirm & Proceed to Pay"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </Button>

                {!canProceed ? (
                  <div className="mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-center">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      {!username
                        ? "Enter your desired username to continue"
                        : availability.status !== "available"
                        ? "Choose an available username to continue"
                        : !pwCheck.ok || !pwMatch
                        ? "Set a valid matching password to proceed"
                        : "Ready to proceed"}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 text-center">
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>All details validated — ready to complete order</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Payment Trust Footer */}
              <div className="mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center gap-2 text-center">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Zoho Payments • Verified Bank Gateway</span>
                </div>
                <div className="flex items-center justify-center gap-2 flex-wrap text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">UPI (GPay / PhonePe / Paytm)</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">Credit / Debit Cards</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">NetBanking</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Docked Mobile Sticky Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-slate-800 px-4 py-3 shadow-[0_-10px_30px_rgba(0,0,0,0.12)]">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
              Total Due
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black text-slate-900 dark:text-white font-display leading-tight">
                {fmt(state.amount)}
              </span>
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                GST incl.
              </span>
            </div>
          </div>

          <Button
            type="button"
            onClick={() => {
              if (!canProceed) {
                if (!username) {
                  toast.error("Please enter a username first");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else if (availability.status !== "available") {
                  toast.error("Please choose an available username");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else if (!pwCheck.ok || !pwMatch) {
                  toast.error("Please set matching passwords");
                  window.scrollTo({ top: 320, behavior: "smooth" });
                }
                return;
              }
              handleConfirm();
            }}
            disabled={isProcessing}
            className={cn(
              "h-12 px-5 rounded-xl font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer",
              canProceed
                ? "bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600 text-white shadow-blue-500/25 active:scale-95"
                : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            )}
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Opening…</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>{canProceed ? (state.amount <= 0 ? "Activate Account" : "Proceed to Pay") : "Complete Details"}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </Button>
        </div>
      </div>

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
              className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl border border-slate-200 dark:border-slate-800"
            >
              <div className="w-16 h-16 bg-emerald-500/10 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Check className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-2 font-display">Payment Successful!</h3>
              <p className="text-slate-600 dark:text-slate-300 text-sm mb-8 leading-relaxed">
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
      {/* In-place Plan Switcher Dialog — No data re-entry */}
      <Dialog open={isEditPlanOpen} onOpenChange={setIsEditPlanOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-600" />
              <span>Change Your Storage Plan</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Pick a new plan or switch billing period. All your entered details remain completely saved.
            </DialogDescription>
          </DialogHeader>

          {/* Billing Switcher */}
          <div className="flex items-center justify-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl my-3">
            <button
              type="button"
              onClick={() => setEditBillingPeriod("monthly")}
              className={cn(
                "flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer",
                editBillingPeriod === "monthly" ? "bg-white dark:bg-slate-900 text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setEditBillingPeriod("yearly")}
              className={cn(
                "flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                editBillingPeriod === "yearly" ? "bg-blue-600 text-white shadow-xs" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span>Annual Billing</span>
              <span className="text-[10px] bg-emerald-500 text-white font-extrabold px-1.5 py-0.5 rounded-full uppercase">
                Save up to 25%
              </span>
            </button>
          </div>

          {/* Plans Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
            {(availablePlans || []).map((p) => {
              const isSelected = String(state?.planId) === String(p.id) && state?.billingPeriod === editBillingPeriod;
              const price = editBillingPeriod === "monthly" ? p.monthlyPrice : p.yearlyTotal;
              return (
                <div
                  key={p.id}
                  onClick={() => handleSelectPlan(p, editBillingPeriod)}
                  className={cn(
                    "p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between hover:border-blue-500 hover:shadow-md",
                    isSelected
                      ? "border-blue-600 bg-blue-50/60 dark:bg-blue-950/40"
                      : "border-border bg-card"
                  )}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h4 className="font-bold text-sm text-foreground">{p.name}</h4>
                      <p className="text-xs text-blue-600 dark:text-blue-400 font-semibold">{p.storage}</p>
                    </div>
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="mt-3 pt-3 border-t border-border/60 flex items-center justify-between">
                    <div>
                      <p className="text-base font-extrabold text-foreground">₹{price.toLocaleString("en-IN")}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {editBillingPeriod === "yearly" ? `₹${p.yearlyPerMonth}/mo billed annually` : "Billed monthly"}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={isSelected ? "default" : "outline"}
                      className="text-xs h-8 cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectPlan(p, editBillingPeriod);
                      }}
                    >
                      {isSelected ? "Current" : "Select"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
