import { useSearchParams } from "react-router-dom";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Mail, HardDrive, Image, ExternalLink, Lock, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/contexts/ThemeContext";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { cn, getGoogleAppAuthUrl } from "@/lib/utils";
import { api } from "@/lib/api";

export default function PaymentSuccess() {
  const [params] = useSearchParams();
  const { isDark, toggleTheme } = useTheme();
  const [paymentStatus, setPaymentStatus] = useState<"PENDING" | "COMPLETED" | "FAILED" | "TIMEOUT">("PENDING");
  const [retryCount, setRetryCount] = useState(0);

  // Zoho appends reference_number to the redirect URL
  const ref = params.get("reference_number") || params.get("ref") || "";

  // Customer info: passed via query params (from success_url) or fallback to sessionStorage
  const stored = (() => { try { return JSON.parse(sessionStorage.getItem("wmd_pending_payment") || "{}"); } catch { return {}; } })();
  const email   = params.get("email")  || stored.email   || "";
  const name    = params.get("name")   || stored.firstName || "there";
  const wsEmail = params.get("ws")     || stored.wsEmail  || "";

  useEffect(() => {
    if (!ref) return;
    let active = true;
    let attempts = 0;
    const poll = async (): Promise<boolean> => {
      attempts++;
      try {
        const data = await api.get(`/payment/status?ref=${encodeURIComponent(ref)}`);
        if (!active) return true;
        if (data.status === "COMPLETED") {
          sessionStorage.removeItem("wmd_pending_payment");
          localStorage.removeItem("wmd_pending_ref");
          setPaymentStatus("COMPLETED");
          return true;
        }
        if (data.status === "FAILED") {
          sessionStorage.removeItem("wmd_pending_payment");
          setPaymentStatus("FAILED");
          return true;
        }
      } catch { /* keep polling */ }
      if (attempts >= 30) {
        if (active) setPaymentStatus("TIMEOUT");
        return true;
      }
      return false;
    };

    const interval = setInterval(async () => {
      const done = await poll();
      if (done) clearInterval(interval);
    }, 2000);
    return () => { active = false; clearInterval(interval); };
  }, [ref, retryCount]);

  const services = [
    { label: "Gmail",         href: "https://mail.google.com",    icon: Mail,      color: "text-red-500" },
    { label: "Google Drive",  href: "https://drive.google.com",   icon: HardDrive, color: "text-blue-500" },
    { label: "Google Photos", href: "https://photos.google.com",  icon: Image,     color: "text-green-500" },
  ];

  if (!ref) return (
    <div className={cn("min-h-screen bg-[#f8fbff] dark:bg-slate-950 flex flex-col items-center justify-center gap-4 px-4", isDark && "dark")}>
      <AlertCircle className="w-12 h-12 text-amber-500" />
      <p className="text-slate-800 dark:text-white font-semibold text-lg">Payment reference not found</p>
      <p className="text-slate-600 dark:text-slate-300 text-sm text-center max-w-sm">If you completed a payment, please check your email for confirmation. Contact support if you need help.</p>
      <a href={`${import.meta.env.BASE_URL}`} className="mt-2 px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors">Back to Home</a>
    </div>
  );

  if (paymentStatus === "PENDING") return (
    <div className={cn("min-h-screen bg-[#f8fbff] dark:bg-slate-950 flex flex-col items-center justify-center gap-4", isDark && "dark")}>
      <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
      <p className="text-slate-700 dark:text-slate-200 text-sm font-medium">Setting up your account…</p>
      <p className="text-slate-500 dark:text-slate-400 text-xs">This usually takes just a few seconds</p>
    </div>
  );

  if (paymentStatus === "FAILED") return (
    <div className={cn("min-h-screen bg-[#f8fbff] dark:bg-slate-950 flex flex-col items-center justify-center gap-4 px-4", isDark && "dark")}>
      <AlertCircle className="w-12 h-12 text-rose-500" />
      <p className="text-slate-800 dark:text-white font-semibold text-lg">Payment could not be completed</p>
      <p className="text-slate-600 dark:text-slate-300 text-sm text-center max-w-sm">
        Your payment for reference <span className="font-mono font-semibold">{ref}</span> did not succeed, so no account was activated.
      </p>
      <div className="flex items-center gap-3 mt-2">
        <a href={`${import.meta.env.BASE_URL}pricing`} className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors">Try Again</a>
        <a href={`${import.meta.env.BASE_URL}`} className="px-5 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">Back to Home</a>
      </div>
    </div>
  );

  if (paymentStatus === "TIMEOUT") return (
    <div className={cn("min-h-screen bg-[#f8fbff] dark:bg-slate-950 flex flex-col items-center justify-center gap-4 px-4", isDark && "dark")}>
      <AlertCircle className="w-12 h-12 text-amber-500" />
      <p className="text-slate-800 dark:text-white font-semibold text-lg">Payment confirmation is taking longer than usual</p>
      <p className="text-slate-600 dark:text-slate-300 text-sm text-center max-w-md">
        We are still awaiting final confirmation from the payment gateway for reference <span className="font-mono font-semibold">{ref}</span>. Once confirmed, your login details will be emailed to {email || "your registered email"}.
      </p>
      <div className="flex items-center gap-3 mt-2">
        <Button onClick={() => { setPaymentStatus("PENDING"); setRetryCount(c => c + 1); }} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
          Check Status Again
        </Button>
        <a href={`${import.meta.env.BASE_URL}login`} className="px-5 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">Go to Login</a>
      </div>
    </div>
  );

  return (
    <div className={cn("relative min-h-screen bg-slate-50/50 flex flex-col items-center justify-center px-4 py-12 overflow-hidden font-sans selection:bg-[#F20B78]/20 selection:text-[#F20B78]", isDark && "dark bg-slate-950")}>
      {/* ── Brand Hero Background Image Layer ── */}
      <div className="fixed inset-0 pointer-events-none select-none z-0 overflow-hidden">
        <img
          src="/hero_background.png"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-bottom opacity-85 dark:opacity-15"
          loading="eager"
        />
        {/* Ambient Lighting Meshes */}
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-tr from-blue-500/15 via-sky-400/20 to-indigo-500/15 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-10 w-96 h-96 bg-rose-400/15 rounded-full blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f020_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f020_1px,transparent_1px)] bg-[size:4rem_4rem]" />
      </div>

      <div className="fixed top-4 right-4 z-50">
        <ThemeSwitch checked={isDark} onCheckedChange={toggleTheme} size={12} />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-lg w-full relative z-10"
      >
        {/* Success header */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border-2 border-slate-200 dark:border-slate-800 p-8 text-center mb-6">
          <div className="w-20 h-20 bg-emerald-50 dark:bg-emerald-950/50 rounded-full flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mb-2">
            Congratulations, {name}! 🎉
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed font-medium">
            Your WebMyDrive account has been successfully created.
            {wsEmail && (
              <> Your login email is <span className="font-bold text-slate-900 dark:text-white">{wsEmail}</span>.</>
            )}
          </p>
        </div>

        {/* Access links */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border-2 border-slate-200 dark:border-slate-800 p-6 mb-6">
          <h2 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-4">
            Access your services
          </h2>
          <div className="space-y-3">
            {services.map(({ label, href, icon: Icon, color }) => {
              const targetUrl = getGoogleAppAuthUrl(href, wsEmail || email);
              return (
                <a
                  key={label}
                  href={targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <Icon className={cn("w-5 h-5", color)} />
                    <span className="text-slate-900 dark:text-white font-semibold text-sm">{label}</span>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
                </a>
              );
            })}
          </div>
        </div>

        {/* Same password confirmation card */}
        <div className="bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-200 dark:border-emerald-800 rounded-2xl p-5 mb-6 shadow-sm">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200 mb-1">Your login credentials are ready</p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed font-medium">
                Sign in with the password you set during signup (or the temporary password sent to your email) for <span className="font-bold">Google Drive, Gmail, Google Photos</span>, and your <span className="font-bold">WebMyDrive Portal</span>.
              </p>
              {email && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-2">
                  Confirmation details have also been queued for <span className="font-semibold">{email}</span>.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* CTA */}
        <Button
          onClick={() => window.location.href = `${import.meta.env.BASE_URL}user/dashboard`}
          className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl shadow-lg shadow-blue-600/20"
        >
          Go to Dashboard
        </Button>

        <p className="text-center text-[11px] text-slate-600 dark:text-slate-400 mt-4 font-medium">Powered by WebMyDrive Platform</p>
      </motion.div>
    </div>
  );
}
