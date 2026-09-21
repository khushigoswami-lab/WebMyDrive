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
  FileText,
  Building2,
  Zap,
  Calendar,
  HardDrive,
  Info,
  CheckCircle,
  HelpCircle,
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

  // Financial calculations
  const taxableBase = state.amount / 1.18;
  const gstAmount = state.amount - taxableBase;

  return (
    <div
      className={cn(
        "min-h-screen relative font-sans selection:bg-blue-500/20 text-slate-900 bg-slate-50/70 dark:bg-slate-950 dark:text-slate-100 pb-24",
        isDark && "dark"
      )}
    >
      {/* Ambient Lighting Meshes for Depth */}
      <div className="absolute -top-32 left-1/4 w-[600px] h-[400px] bg-gradient-to-tr from-blue-500/10 via-sky-400/10 to-indigo-500/10 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-1/3 -right-32 w-[500px] h-[500px] bg-indigo-500/10 via-purple-500/5 to-cyan-400/10 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f00d_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f00d_1px,transparent_1px)] bg-[size:4rem_4rem] pointer-events-none -z-10" />

      {/* Modern Frosted Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-4">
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

          {/* Stepper with Connecting Bar */}
          <div className="hidden md:flex items-center gap-2 lg:gap-3 text-xs font-semibold select-none">
            {/* Step 1 */}
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/90 dark:border-emerald-800/60 px-3 py-1.5 rounded-full">
              <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-[10px]">
                ✓
              </span>
              <span>1. Plan</span>
            </div>

            <div className="w-4 lg:w-6 h-0.5 bg-emerald-300 dark:bg-emerald-800 shrink-0" />

            {/* Step 2 (Active) */}
            <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-300 dark:border-blue-700 px-3.5 py-1.5 rounded-full shadow-2xs">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600" />
              </span>
              <span className="font-bold">2. Choose ID & Password</span>
            </div>

            <div className="w-4 lg:w-6 h-0.5 bg-slate-200 dark:bg-slate-800 shrink-0" />

            {/* Step 3 */}
            <div className="flex items-center gap-1.5 text-slate-400 dark:text-slate-500 px-2.5 py-1.5">
              <span className="w-4 h-4 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 flex items-center justify-center text-[10px] font-bold">
                3
              </span>
              <span>3. Payment</span>
            </div>
          </div>

          {/* Right Action Group */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="hidden xl:flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 px-3 py-1.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>256-Bit SSL Encrypted</span>
            </div>
            <div
              className="flex xl:hidden items-center justify-center w-8 h-8 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-600"
              title="256-Bit SSL Secured"
            >
              <ShieldCheck className="w-4 h-4" />
            </div>
            <ThemeSwitch checked={isDark} onCheckedChange={toggleTheme} size={14} />
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 lg:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* LEFT COLUMN: Configuration Cards */}
          <div className="lg:col-span-7 space-y-6">

            {/* Card 1: Google Workspace ID Creation */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xl shadow-slate-200/40 dark:shadow-none p-6 sm:p-8 transition-all hover:border-slate-300 dark:hover:border-slate-700">
              <div className="flex items-start justify-between gap-4 mb-6">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold shadow-md shadow-blue-500/20 shrink-0">
                    <User className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-display tracking-tight">
                        Choose your Google Workspace ID
                      </h2>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                      This will be your primary login for Google Drive, Photos, and Workspace tools.
                    </p>
                  </div>
                </div>

                <span className="hidden sm:inline-block text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800 px-3 py-1 rounded-full whitespace-nowrap">
                  Step 1 of 2
                </span>
              </div>

              {/* Username Input Field */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Desired Username / Email Prefix
                  </label>
                  <span className="text-[11px] text-slate-400 font-medium">
                    Lowercase letters, numbers, dot (.) and hyphen (-)
                  </span>
                </div>

                <div className="flex rounded-2xl border-2 border-slate-200 dark:border-slate-800 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 overflow-hidden transition-all bg-white dark:bg-slate-950">
                  <Input
                    placeholder="e.g. john.doe"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-13 border-0 rounded-none lowercase text-base font-semibold pl-4.5 text-slate-900 dark:text-white placeholder:text-slate-400 focus-visible:ring-0 focus-visible:ring-offset-0 bg-transparent"
                    autoFocus
                  />
                  <div className="h-13 flex items-center px-4.5 bg-slate-100 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold font-mono text-sm sm:text-base select-none">
                    {DOMAIN}
                  </div>
                </div>

                {/* Name-based Quick Suggestions if input is empty */}
                {!username && nameSuggestions.length > 0 && (
                  <div className="flex items-center gap-2 pt-1 flex-wrap text-xs text-slate-500">
                    <span className="text-slate-400 font-medium">Suggested for you:</span>
                    {nameSuggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => setUsername(sug)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-mono font-semibold transition-all cursor-pointer"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}

                {/* Real-time Status Alert */}
                <div className="min-h-[32px] pt-1 text-xs">
                  {availability.status === "checking" && (
                    <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2 rounded-xl animate-pulse">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      <span className="font-medium">Querying Google Cloud directory for availability…</span>
                    </div>
                  )}

                  {availability.status === "available" && (
                    <div className="flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 px-4 py-2.5 rounded-xl shadow-xs">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-bold text-sm">
                          <span className="font-mono">{availability.email}</span> is available!
                        </p>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                          Reserved for instant provisioning upon checkout completion.
                        </p>
                      </div>
                    </div>
                  )}

                  {availability.status === "taken" && (
                    <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 space-y-2">
                      <div className="flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span className="font-bold text-sm">This username is already taken.</span>
                      </div>
                      {availability.suggestions.length > 0 && (
                        <div className="text-xs pt-1">
                          <span className="text-slate-600 dark:text-slate-400">Available variations: </span>
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {availability.suggestions.map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setUsername(s.replace(DOMAIN, ""))}
                                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-mono font-bold hover:bg-rose-100 transition-colors"
                              >
                                {s}
                              </button>
                            ))}
                          </div>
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
                  <div className="mt-4 p-4 rounded-2xl bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-sky-50/60 dark:from-blue-950/30 dark:via-indigo-950/20 dark:to-slate-900 border border-blue-200/80 dark:border-blue-800/60 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 flex items-center justify-center font-bold text-blue-600 dark:text-blue-400 font-display text-lg shadow-xs">
                        G
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                          Active Google Workspace Account Identity
                        </p>
                        <p className="font-mono font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate">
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
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xl shadow-slate-200/40 dark:shadow-none p-6 sm:p-8 transition-all hover:border-slate-300 dark:hover:border-slate-700">
              <div className="flex items-start justify-between gap-4 mb-6">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center font-bold shadow-md shadow-indigo-500/20 shrink-0">
                    <KeyRound className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-display tracking-tight">
                      Set your account password
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                      You will use this password to sign in directly to Google Drive, Photos, and Gmail.
                    </p>
                  </div>
                </div>

                <span className="hidden sm:inline-block text-[11px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800 px-3 py-1 rounded-full whitespace-nowrap">
                  Step 2 of 2
                </span>
              </div>

              {/* Password Inputs Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 block">
                    Create Password
                  </label>
                  <div className="relative">
                    <Input
                      type={showPw ? "text" : "password"}
                      placeholder="Enter strong password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-12 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 pr-10 text-sm font-medium focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 block">
                    Confirm Password
                  </label>
                  <Input
                    type={showPw ? "text" : "password"}
                    placeholder="Repeat password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className="h-12 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm font-medium focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Password Strength Meter */}
              {password && (
                <div className="mt-4 pt-2">
                  <div className="flex items-center justify-between text-xs mb-1.5 font-semibold">
                    <span className="text-slate-500">Password Strength:</span>
                    <span
                      className={cn(
                        "font-bold",
                        pwStrength.score >= 3 ? "text-emerald-600" : pwStrength.score === 2 ? "text-amber-600" : "text-rose-600"
                      )}
                    >
                      {pwStrength.label}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className={cn("h-full transition-all duration-300", pwStrength.color, pwStrength.width)} />
                  </div>
                </div>
              )}

              {/* Password Requirement Checklist Pills */}
              <div className="mt-5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {[
                  ["8+ characters", password.length >= 8],
                  ["One letter", /[A-Za-z]/.test(password)],
                  ["One number", /[0-9]/.test(password)],
                  ["Special character", /[^A-Za-z0-9]/.test(password)],
                  ["Passwords match", pwMatch],
                ].map(([label, ok]) => (
                  <div
                    key={label as string}
                    className={cn(
                      "flex items-center gap-2 p-2 rounded-xl border transition-all text-xs font-semibold",
                      ok
                        ? "bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400"
                    )}
                  >
                    {ok ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
                    )}
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 3: Subscription Renewal Preference */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xl shadow-slate-200/40 dark:shadow-none p-6 sm:p-8 transition-all hover:border-slate-300 dark:hover:border-slate-700">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white font-display">
                    Subscription Renewal Preference
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Choose how you want to handle subsequent storage renewals.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Auto Renew Tile */}
                <button
                  type="button"
                  onClick={() => setAutoRenew(true)}
                  className={cn(
                    "p-5 rounded-2xl border-2 text-left transition-all relative cursor-pointer",
                    autoRenew
                      ? "border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 shadow-sm"
                      : "border-slate-200 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-900 bg-white dark:bg-slate-900"
                  )}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="font-extrabold text-[10px] uppercase tracking-wider text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/60 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <Zap className="w-3 h-3 text-blue-600" />
                      Recommended
                    </span>
                    <div
                      className={cn(
                        "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all",
                        autoRenew ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 dark:border-slate-700"
                      )}
                    >
                      {autoRenew && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                  </div>
                  <p className="font-bold text-slate-900 dark:text-white text-base">Automated Renewal</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Zero disruption to your Google Workspace files. Renews seamlessly at expiration with instant notification.
                  </p>
                </button>

                {/* Manual Renew Tile */}
                <button
                  type="button"
                  onClick={() => setAutoRenew(false)}
                  className={cn(
                    "p-5 rounded-2xl border-2 text-left transition-all relative cursor-pointer",
                    !autoRenew
                      ? "border-slate-800 dark:border-slate-400 bg-slate-50 dark:bg-slate-800/40 shadow-sm"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 bg-white dark:bg-slate-900"
                  )}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="font-extrabold text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-500" />
                      Manual Notice
                    </span>
                    <div
                      className={cn(
                        "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all",
                        !autoRenew ? "border-slate-800 dark:border-slate-400 bg-slate-800 dark:bg-slate-400 text-white dark:text-slate-900" : "border-slate-300 dark:border-slate-700"
                      )}
                    >
                      {!autoRenew && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                  </div>
                  <p className="font-bold text-slate-900 dark:text-white text-base">Manual Renewal</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    You will receive payment link reminders 14 days and 7 days prior to expiry via email and SMS.
                  </p>
                </button>
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN: Sticky Order Summary & Pay Action */}
          <div className="lg:col-span-5 sticky top-24 space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-slate-200/60 dark:shadow-none p-6 sm:p-7">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Order Summary
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleEdit}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Edit Plan</span>
                </button>
              </div>

              {/* Plan Card Spotlight */}
              <div className="py-5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      Google Workspace Cloud
                    </span>
                    <h3 className="font-bold text-slate-900 dark:text-white text-lg font-display mt-1">
                      {state.planName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                      {state.billingPeriod === "yearly" ? "Annual Subscription (12 Months)" : "Monthly Subscription"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-slate-900 dark:text-white text-xl font-display">
                      {fmt(state.amount)}
                    </p>
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      GST Included
                    </span>
                  </div>
                </div>
              </div>

              {/* Customer Verification Snapshot */}
              <div className="py-4 border-b border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
                  Billing Details
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Account Owner:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {state.firstName} {state.lastName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Invoice Email:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px]" title={state.email}>
                    {state.email}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Mobile Phone:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">+91 {state.mobile}</span>
                </div>
                {state.companyName && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Company:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px]" title={state.companyName}>
                      {state.companyName}
                    </span>
                  </div>
                )}
                {state.gstNumber && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">GSTIN (18% ITC):</span>
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{state.gstNumber}</span>
                  </div>
                )}
              </div>

              {/* Tax & Total Breakdown */}
              <div className="py-4 border-b border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Taxable Base Amount:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{fmt(taxableBase)}</span>
                </div>
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>Central + State GST (18%):</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{fmt(gstAmount)}</span>
                </div>
                <div className="pt-2 flex items-baseline justify-between border-t border-dashed border-slate-200 dark:border-slate-800">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white block">
                      Total Payable Today
                    </span>
                    <span className="text-[11px] text-slate-400">Instant GST Tax Invoice issued</span>
                  </div>
                  <span className="text-3xl font-black text-blue-600 dark:text-blue-400 font-display">
                    {fmt(state.amount)}
                  </span>
                </div>
              </div>

              {/* Confirm & Proceed Button */}
              <div className="pt-4">
                <Button
                  type="button"
                  onClick={handleConfirm}
                  disabled={!canProceed}
                  className="w-full h-14 rounded-2xl bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600 hover:opacity-95 text-white font-extrabold text-base shadow-xl shadow-blue-500/25 hover:shadow-2xl hover:scale-[1.02] transition-all flex items-center justify-center gap-2.5 disabled:opacity-40 disabled:scale-100 disabled:shadow-none cursor-pointer"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Opening Secure Zoho Gateway…</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Confirm & Proceed to Pay</span>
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
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>All details validated — ready to complete order</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Payment Trust Footer */}
              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center gap-2 text-center">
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

        {/* Bottom Trust Guarantee Strip */}
        <div className="mt-14 pt-8 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-6 text-slate-600 dark:text-slate-400 text-xs sm:text-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-200/80 dark:border-blue-800">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-slate-900 dark:text-white">256-Bit SSL Checkout</p>
              <p className="text-[11px] text-slate-500">Bank-grade end-to-end encryption</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-200/80 dark:border-indigo-800">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-slate-900 dark:text-white">Official GST Invoices</p>
              <p className="text-[11px] text-slate-500">18% input tax credit claimable</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0 border border-cyan-200/80 dark:border-cyan-800">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-slate-900 dark:text-white">Instant Provisioning</p>
              <p className="text-[11px] text-slate-500">Storage ready in under 60 seconds</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200/80 dark:border-emerald-800">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-slate-900 dark:text-white">Google Workspace Cloud</p>
              <p className="text-[11px] text-slate-500">Direct Google infrastructure</p>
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
    </div>
  );
}
