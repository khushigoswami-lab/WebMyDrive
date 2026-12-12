import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Home,
  Info,
  AtSign,
  CheckCircle2,
  XCircle,
  Loader2,
  Eye,
  EyeOff,
  Copy,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  KeyRound,
  Check,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { getApiUrl } from "@/lib/api";
import { useTheme } from "@/contexts/ThemeContext";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { APP_DOMAIN } from "@/lib/api-config";
import { WmdLogo } from "@/components/WmdLogo";
import { cn } from "@/lib/utils";

type Step = "find" | "setup" | "done";

export default function AccountActivatePage() {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [finding, setFinding] = useState(false);
  const [otpRequired, setOtpRequired] = useState(false);
  const [otpMaskedEmail, setOtpMaskedEmail] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [step, setStep] = useState<Step>("find");
  const [foundUser, setFoundUser] = useState<{ userId: number; token: string; email: string } | null>(null);

  // ID Setup state
  const [wmdIdInput, setWmdIdInput] = useState("");
  const [idCheckStatus, setIdCheckStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [chosenWmdEmail, setChosenWmdEmail] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [finalCreds, setFinalCreds] = useState<{ email: string; password: string } | null>(null);

  // ── Step 1: Find subscription by email (+ OTP ownership verification) ──────
  const handleFindSubscription = async () => {
    if (!email || !email.includes("@")) {
      return toast.error("Please enter a valid email address.");
    }
    if (otpRequired && otpInput.trim().length < 6) {
      return toast.error("Please enter the 6-digit verification code sent to your email.");
    }
    setFinding(true);
    try {
      const payload: Record<string, string> = { email: email.trim().toLowerCase() };
      if (otpRequired && otpInput.trim()) {
        payload.otp = otpInput.trim();
      }
      const res = await fetch(getApiUrl("/auth/activate-lookup"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Subscription not found");

      if (data.requiresOtp) {
        setOtpRequired(true);
        setOtpMaskedEmail(data.maskedEmail || email);
        toast.success(`Verification code sent to ${data.maskedEmail || "your email"}.`);
        return;
      }

      // Store token and move to setup
      if (data.token) localStorage.setItem("token", data.token);
      setFoundUser({ userId: data.userId, token: data.token, email: data.email });

      // Pre-fill ID input from email prefix
      const prefix = data.email.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "");
      setWmdIdInput(prefix);
      setTimeout(() => checkIdAvailability(prefix), 100);
      setStep("setup");
      toast.success("Subscription verified! Choose your credentials.");
    } catch (err: any) {
      toast.error(err.message || "No subscription found for this email.");
    } finally {
      setFinding(false);
    }
  };

  // ── ID Availability Check ─────────────────────────────────────────────────
  const checkIdAvailability = async (username: string) => {
    if (!username) {
      setIdCheckStatus("idle");
      setSuggestions([]);
      return;
    }
    setIdCheckStatus("checking");
    try {
      const resp = await fetch(getApiUrl(`/user/check-username?u=${encodeURIComponent(username)}`));
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      if (data.available) {
        setIdCheckStatus("available");
        setChosenWmdEmail(data.email);
        setSuggestions([]);
      } else {
        setIdCheckStatus("taken");
        setChosenWmdEmail("");
        setSuggestions(data.suggestions || []);
      }
    } catch {
      setIdCheckStatus("idle");
    }
  };

  const idCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleIdChange = (val: string) => {
    const clean = val.toLowerCase().replace(/[^a-z0-9._-]/g, "");
    setWmdIdInput(clean);
    setIdCheckStatus("idle");
    setChosenWmdEmail("");
    if (idCheckTimerRef.current) clearTimeout(idCheckTimerRef.current);
    if (!clean) return;
    idCheckTimerRef.current = setTimeout(() => checkIdAvailability(clean), 500);
  };

  // ── Step 2: Save ID + password ────────────────────────────────────────────
  const handleSaveCredentials = async () => {
    if (!chosenWmdEmail || idCheckStatus !== "available") {
      return toast.error(`Please choose an available @${APP_DOMAIN} ID.`);
    }
    if (!password || password.length < 8) {
      return toast.error("Password must be at least 8 characters.");
    }
    setSaving(true);
    try {
      const token = foundUser?.token || localStorage.getItem("token");
      const resp = await fetch(getApiUrl("/user/profile"), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ webMyDriveId: chosenWmdEmail, password }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || `Error ${resp.status}`);
      }
      setFinalCreds({ email: chosenWmdEmail, password });
      setStep("done");
      toast.success("Account successfully activated!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save credentials.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={cn("relative min-h-screen bg-slate-50/50 font-sans flex flex-col justify-between selection:bg-[#F20B78]/20 selection:text-[#F20B78] overflow-x-hidden", isDark && "dark bg-slate-950")}>
      {/* ── Brand Hero Background Image Layer ── */}
      <div className="fixed inset-0 pointer-events-none select-none z-0 overflow-hidden">
        <img
          src="/hero_background.png"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-bottom opacity-85 dark:opacity-15"
          loading="eager"
        />
        {/* Background Lighting Meshes */}
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-tr from-blue-500/15 via-sky-400/20 to-indigo-500/15 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-10 w-96 h-96 bg-rose-400/15 rounded-full blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f020_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f020_1px,transparent_1px)] bg-[size:4rem_4rem]" />
      </div>

      {/* Top Header */}
      <header className="bg-white/80 dark:bg-slate-950/80 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between">
          <div className="cursor-pointer" onClick={() => navigate("/")}>
            <WmdLogo size="sm" />
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/")}
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl"
            >
              <Home className="w-4 h-4 mr-1.5" />
              Homepage
            </Button>
            <ThemeSwitch checked={isDark} onCheckedChange={toggleTheme} size={12} />
          </div>
        </div>
      </header>

      {/* Main Activation Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 py-12 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-slate-200/60 dark:shadow-black/40 w-full max-w-lg overflow-hidden"
        >
          {/* Card Top Banner */}
          <div className="bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-8 text-center relative overflow-hidden">
            <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />

            <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-400/30 text-cyan-300 flex items-center justify-center mx-auto mb-4">
              <KeyRound className="w-7 h-7" />
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-cyan-300 border border-blue-400/30 text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3 h-3 text-cyan-300" />
              Account Activation Portal
            </div>

            <h1 className="text-2xl font-bold font-display tracking-tight text-white">
              Activate Your Cloud Workspace
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-sm mx-auto leading-relaxed">
              {step === "find" && "Enter the billing email address you used during payment to retrieve your subscription."}
              {step === "setup" && "Choose your Google Workspace username and set a secure login password."}
              {step === "done" && "Your enterprise cloud storage account is active and provisioned!"}
            </p>
          </div>

          {/* Form Content */}
          <div className="p-7 sm:p-8">
            <AnimatePresence mode="wait">
              {/* ── Step 1: Find Subscription ── */}
              {step === "find" && (
                <motion.div
                  key="find"
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 16 }}
                  className="space-y-5"
                >
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                      Payment / Billing Email Address
                    </label>
                    <Input
                      type="email"
                      value={email}
                      disabled={otpRequired}
                      onChange={(e) => setEmail(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleFindSubscription()}
                      placeholder="name@company.com"
                      className="h-12 rounded-xl border-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-white focus:border-blue-500 text-sm font-medium"
                      autoFocus
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-medium">
                      Enter the email you provided on your checkout invoice.
                    </p>
                  </div>

                  {otpRequired && (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                        6-Digit Verification Code ({otpMaskedEmail})
                      </label>
                      <Input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        onKeyDown={(e) => e.key === "Enter" && handleFindSubscription()}
                        placeholder="Enter 6-digit OTP"
                        className="h-12 rounded-xl border-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-white focus:border-blue-500 text-sm font-mono tracking-widest"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => { setOtpRequired(false); setOtpInput(""); }}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline mt-2 font-medium"
                      >
                        Change email address
                      </button>
                    </div>
                  )}

                  <Button
                    onClick={handleFindSubscription}
                    disabled={finding}
                    className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                  >
                    {finding ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{otpRequired ? "Verifying Code…" : "Searching Subscription Directory…"}</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        <span>{otpRequired ? "Verify Code & Continue" : "Find My Subscription"}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </Button>

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-center space-y-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Haven't purchased a storage plan yet?
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate("/#pricing")}
                      className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Explore Plans & Pricing</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ── Step 2: Setup ID + Password ── */}
              {step === "setup" && (
                <motion.div
                  key="setup"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  className="space-y-5"
                >
                  {/* ID Input */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                      Choose Your Workspace Username
                    </label>
                    <div className="relative flex items-center h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-slate-400 dark:hover:border-slate-600 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-xs overflow-hidden">
                      <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        autoFocus
                        value={wmdIdInput}
                        onChange={(e) => handleIdChange(e.target.value)}
                        placeholder="e.g. john.doe"
                        className="flex-1 min-w-0 h-full pl-3 pr-2 bg-transparent text-slate-900 dark:text-white text-base font-semibold outline-none placeholder:text-slate-400 placeholder:font-normal font-sans lowercase"
                      />
                      <span className="h-full px-3.5 sm:px-4 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-l border-slate-200 dark:border-slate-700 font-medium text-xs sm:text-sm flex items-center select-none whitespace-nowrap shrink-0 font-sans tracking-tight pointer-events-none">
                        @{APP_DOMAIN}
                      </span>
                    </div>

                    <div className="mt-2 min-h-[22px] text-xs font-semibold">
                      {idCheckStatus === "checking" && (
                        <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                          Checking directory…
                        </span>
                      )}
                      {idCheckStatus === "available" && (
                        <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1 rounded-xl">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span><strong>{chosenWmdEmail}</strong> is available!</span>
                        </span>
                      )}
                      {idCheckStatus === "taken" && (
                        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 space-y-1">
                          <span className="flex items-center gap-1.5">
                            <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                            Already taken.
                          </span>
                          {suggestions.length > 0 && (
                            <div className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                              <span>Try: </span>
                              {suggestions.map((s) => {
                                const localPart = s.includes("@") ? s.split("@")[0] : s;
                                const fullEmail = s.includes("@") ? s : `${localPart}@${APP_DOMAIN}`;
                                return (
                                  <button
                                    key={s}
                                    type="button"
                                    onClick={() => {
                                      if (idCheckTimerRef.current) clearTimeout(idCheckTimerRef.current);
                                      setWmdIdInput(localPart);
                                      setIdCheckStatus("available");
                                      setChosenWmdEmail(fullEmail);
                                      setSuggestions([]);
                                    }}
                                    className="font-bold text-blue-600 dark:text-blue-400 hover:underline mx-1"
                                  >
                                    {s}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Password */}
                  {idCheckStatus === "available" && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      className="space-y-1.5 overflow-hidden"
                    >
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
                        Set Password (Min 8 Characters)
                      </label>
                      <div className="relative">
                        <Input
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create strong password"
                          className="h-11 rounded-xl border-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-white pr-10 text-sm focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </motion.div>
                  )}

                  <Button
                    onClick={handleSaveCredentials}
                    disabled={!chosenWmdEmail || idCheckStatus !== "available" || password.length < 8 || saving}
                    className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all disabled:opacity-50"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        Provisioning Workspace Credentials…
                      </>
                    ) : (
                      <>
                        <span>Activate My Account</span>
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </>
                    )}
                  </Button>
                </motion.div>
              )}

              {/* ── Step 3: Done / Credentials Overview ── */}
              {step === "done" && finalCreds && (
                <motion.div
                  key="done"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex flex-col items-center gap-5 text-center"
                >
                  <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/50 rounded-2xl flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>

                  <div>
                    <h2 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
                      Account Activated Successfully!
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                      Save your credentials below to access Google Drive and your portal.
                    </p>
                  </div>

                  <div className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left space-y-3">
                    <div>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Google Workspace Login
                      </p>
                      <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 shadow-sm">
                        <span className="text-sm font-mono font-bold text-slate-900 dark:text-white break-all">
                          {finalCreds.email}
                        </span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(finalCreds.email);
                            toast.success("Login email copied to clipboard!");
                          }}
                          className="ml-2 text-xs text-blue-600 hover:text-blue-800 font-bold shrink-0 flex items-center gap-1"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Password
                      </p>
                      <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 shadow-sm">
                        <span className="text-sm font-mono font-bold text-slate-900 dark:text-white">
                          {finalCreds.password}
                        </span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(finalCreds.password);
                            toast.success("Password copied to clipboard!");
                          }}
                          className="ml-2 text-xs text-blue-600 hover:text-blue-800 font-bold shrink-0 flex items-center gap-1"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </button>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400">
                    💡 You can use these credentials to log in natively to Google Drive, Photos, and Gmail.
                  </p>

                  <Button
                    onClick={() => {
                      window.location.href = `${import.meta.env.BASE_URL}login`;
                    }}
                    className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25"
                  >
                    Go to Portal Sign In →
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </main>

      {/* Footer Strip */}
      <footer className="py-6 text-center text-xs text-slate-400 border-t border-slate-200/60 dark:border-slate-800/60 relative z-10">
        <p>&copy; {new Date().getFullYear()} WebMyDrive • TechnoDoc Services. 256-Bit SSL Encrypted.</p>
      </footer>
    </div>
  );
}
