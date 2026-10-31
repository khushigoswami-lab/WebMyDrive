import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, Eye, EyeOff, Lock, Mail, Loader2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useTheme } from "@/contexts/ThemeContext";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { api } from "@/lib/api";
import { WmdLogo } from "@/components/WmdLogo";
import { APP_DOMAIN } from "@/lib/api-config";

export default function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { isDark, toggleTheme } = useTheme();
  const handleThemeChange = (next: boolean) => {
    if (next !== isDark) toggleTheme();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email || !password) {
      setError("Please fill in all fields.");
      return;
    }
    setLoading(true);
    try {
      const loginEmail = email.trim().toLowerCase();
      const data = await api.post("/auth/login", { email: loginEmail.includes("@") ? loginEmail : `${loginEmail}@${APP_DOMAIN}`, password });

      if (!data.success && !data.token) {
        throw new Error(data.message || "Invalid credentials");
      }

      const role = data.user?.role;
      if (role !== "ADMIN" && role !== "SUPERADMIN") {
        throw new Error("Access denied. Admin role required.");
      }

      sessionStorage.setItem("token", data.token);
      sessionStorage.setItem("wmd_admin_auth", "true");
      localStorage.setItem("token", data.token);
      localStorage.removeItem("wmd_dist_token");
      localStorage.removeItem("wmd_dist_info");
      localStorage.removeItem("wmd_user_token");
      localStorage.removeItem("wmd_user_info");

      const base = import.meta.env.BASE_URL.replace(/\/$/, "");
      window.location.href = `${base}/admin/dashboard`;
    } catch (err: any) {
      const msg = (err.message || "").toLowerCase();
      setError(
        msg.includes("internal server") || msg.includes("500")
          ? "Something went wrong on our end. Please try again in a moment."
          : err.message || "Invalid credentials"
      );
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans">
      {/* Tech grid pattern & subtle ambient glow */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f00d_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f00d_1px,transparent_1px)] bg-[size:4rem_4rem] pointer-events-none" />
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#c0246a]/10 dark:bg-[#c0246a]/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-[#0b8fb8]/10 dark:bg-[#0b8fb8]/15 rounded-full blur-3xl pointer-events-none" />

      <div className="absolute top-1/3 left-1/2 w-72 h-72 bg-[#fda02f]/10 rounded-full blur-3xl pointer-events-none" />

      {/* Theme toggle */}
      <div className="absolute top-5 right-5 sm:top-6 sm:right-6 z-50 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-2xs">
        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Theme</span>
        <ThemeSwitch checked={isDark} onCheckedChange={handleThemeChange} size={12} ariaLabel="Toggle theme" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="relative overflow-hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-3xl p-7 sm:p-9 shadow-2xl shadow-slate-200/50 dark:shadow-black/60 border border-slate-200/90 dark:border-slate-800">
                    <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#1eb2e3] via-[#c0246a] to-[#fda02f]" />
          {/* Header */}
          <div className="text-center mb-7">
            <div className="flex justify-center mb-3.5">
              <div className="cursor-pointer transition-transform hover:scale-105" onClick={() => navigate("/")}>
                <WmdLogo size="md" />
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#c0246a]/10 dark:bg-[#c0246a]/20 border border-[#c0246a]/30 dark:border-[#c0246a]/40 text-[#c0246a] dark:text-[#f472b6] text-[11px] font-bold uppercase tracking-wider mb-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#c0246a] dark:text-[#f472b6]" />
              <span>Super Admin Portal</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight font-display">
              Administrator Access
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
              Enterprise control panel & operational governance
            </p>
          </div>

          {/* Error */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-semibold flex items-center gap-2"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-email" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Administrator ID
              </Label>
              <div className="relative flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60 focus-within:bg-white dark:focus-within:bg-slate-950 focus-within:border-[#0b8fb8] dark:focus-within:border-[#0b8fb8] focus-within:ring-4 focus-within:ring-[#0b8fb8]/10 transition-all shadow-2xs h-12 overflow-hidden">
                <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id="admin-email"
                  type="text"
                  placeholder="admin"
                  value={email}
                  onChange={e => setEmail(e.target.value.toLowerCase().replace(/\s+/g, "").replace(/@.*/g, ""))}
                  autoComplete="username"
                  autoFocus
                  className="flex-1 min-w-0 h-full pl-3 pr-3 bg-transparent text-slate-900 dark:text-white text-sm sm:text-base font-semibold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal font-sans"
                />
                <span className="px-3.5 h-full flex items-center text-sm font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 border-l border-slate-200 dark:border-slate-700 whitespace-nowrap select-none shrink-0">
                  @{APP_DOMAIN}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-password" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Security Password
              </Label>
              <div className="relative flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60 focus-within:bg-white dark:focus-within:bg-slate-950 focus-within:border-[#0b8fb8] dark:focus-within:border-[#0b8fb8] focus-within:ring-4 focus-within:ring-[#0b8fb8]/10 transition-all shadow-2xs h-12">
                <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter administrator password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="flex-1 min-w-0 h-full pl-3 pr-11 bg-transparent text-slate-900 dark:text-white text-sm sm:text-base font-semibold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal font-sans"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer p-1"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-12 rounded-xl bg-gradient-to-r from-[#0b8fb8] via-[#8a3a8e] to-[#c0246a] hover:from-[#1eb2e3] hover:to-[#e0488a] text-white font-extrabold text-base shadow-lg shadow-[#0b8fb8]/25 hover:shadow-xl hover:scale-[1.01] active:scale-[0.99] transition-all disabled:opacity-50 disabled:scale-100 flex items-center justify-center gap-2 cursor-pointer mt-2"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying Credentials…</span>
                </>
              ) : (
                <>
                  <span>Sign In as Admin</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </Button>
          </form>

          {/* Switch to Customer Portal */}
          <div className="mt-7 pt-5 border-t border-slate-100 dark:border-slate-800/80 flex flex-col items-center gap-2 text-center">
            <a
              href="/login"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
            >
              <div className="w-2 h-2 rounded-full bg-[#0b8fb8] animate-pulse" />
              <span>Switch to Customer / User Portal</span>
            </a>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
