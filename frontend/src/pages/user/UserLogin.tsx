import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, Lock, Loader2, Tag, ArrowLeft, KeyRound, Phone, Mail, X, ShieldCheck, ArrowRight } from "lucide-react";
import confetti from "canvas-confetti";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUser } from "@/contexts/UserContext";
import { useTheme } from "@/contexts/ThemeContext";
import { api, getApiUrl } from "@/lib/api";
import { toast } from "sonner";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { APP_DOMAIN } from "@/lib/api-config";
import { WmdLogo } from "@/components/WmdLogo";


export default function Login() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { loginAs } = useUser();
    const { isDark, toggleTheme } = useTheme();

    // ── Login state ────────────────────────────────────────────────────────────
    const [username, setUsername] = useState(""); // local part only, @{APP_DOMAIN} appended on submit
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [shake, setShake] = useState(false);
    const [error, setError] = useState("");
    const [pendingRef, setPendingRef] = useState<string | null>(null);

    // ── Force-change / OTP state ───────────────────────────────────────────────
    const [mode, setMode] = useState<"login" | "forgot" | "force_change">("login");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [pendingLoginData, setPendingLoginData] = useState<any>(null);
    const [isFirstLogin, setIsFirstLogin] = useState(false);

    // Forgot password OTP sub-states
    const [forgotStep, setForgotStep] = useState<1 | 2>(1);
    const [forgotMaskedEmail, setForgotMaskedEmail] = useState("");
    const [forgotNoRecovery, setForgotNoRecovery] = useState(false);
    const [forgotOtp, setForgotOtp] = useState("");

    useEffect(() => {
        const refFromUrl = searchParams.get("ref");
        if (refFromUrl) {
            navigate(`/ref/${refFromUrl.toUpperCase()}`, { replace: true });
            return;
        }

        const token = localStorage.getItem("token") || sessionStorage.getItem("token");
        const isAuth = sessionStorage.getItem("wmd_user_auth") === "true";
        const isAdminAuth = sessionStorage.getItem("wmd_admin_auth") === "true";
        const role = (sessionStorage.getItem("wmd_user_role") || "").toLowerCase();
        if (token && (isAuth || isAdminAuth)) {
            localStorage.removeItem("wmd_pending_ref");
            setPendingRef(null);
            if (role === "admin" || role === "superadmin" || isAdminAuth) {
                navigate("/admin/dashboard", { replace: true });
            } else if (role === "distributor") {
                navigate("/distributor/dashboard", { replace: true });
            } else {
                navigate("/user/dashboard", { replace: true });
            }
            return;
        }

        const saved = localStorage.getItem("wmd_pending_ref");
        if (saved) setPendingRef(saved);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleThemeChange = (next: boolean) => { if (next !== isDark) toggleTheme(); };

    const triggerShake = () => {
        setShake(true);
        setTimeout(() => setShake(false), 600);
    };

    const getLoginEmail = () => {
        const val = username.trim().toLowerCase();
        if (!val) return "";
        return val.includes("@") ? val : `${val}@${APP_DOMAIN}`;
    };

    const finishLoginProcessing = (token: string, user: any, role: string, userToken?: string | null) => {
        // Universal tokens & session
        localStorage.setItem("token", token);
        sessionStorage.setItem("token", token);
        sessionStorage.setItem("wmd_user_auth", "true");
        sessionStorage.setItem("wmd_user_email", user?.email);
        sessionStorage.setItem("wmd_user_role", role.toLowerCase());

        // Clear pending referral once sign-in is done
        const ref = pendingRef || localStorage.getItem("wmd_pending_ref");
        localStorage.removeItem("wmd_pending_ref");
        setPendingRef(null);

        if (role === "ADMIN" || role === "SUPERADMIN") {
            sessionStorage.setItem("wmd_admin_auth", "true");
            loginAs({
                id: user?.id,
                name: user?.name,
                email: user?.email,
                role: role.toLowerCase() as any,
                referralCode: user?.referralCode,
                walletBalance: user?.walletBalance,
            });
            const base = import.meta.env.BASE_URL.replace(/\/$/, "");
            window.location.href = `${base}/admin/dashboard`;
            return;
        }
        localStorage.setItem("token", token);
        sessionStorage.setItem("wmd_user_auth", "true");
        sessionStorage.setItem("wmd_user_email", user?.email);
        sessionStorage.setItem("wmd_user_role", role.toLowerCase());
        if (role === "DISTRIBUTOR") {
            // Store distributor token explicitly so PanelSwitcher can swap between panels
            localStorage.setItem("wmd_dist_token", token);
            if (userToken) {
                localStorage.setItem("wmd_user_token", userToken);
            }
        }
        loginAs({
            id: user?.id,
            name: user?.name,
            email: user?.email,
            role: role.toLowerCase() as "user" | "distributor",
            referralCode: user?.referralCode,
            walletBalance: user?.walletBalance,
        });
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        if (role === "DISTRIBUTOR") {
            navigate("/distributor/dashboard");
        } else if (role === "ADMIN" || role === "SUPERADMIN") {
            navigate("/admin/dashboard");
        } else {
            if (ref) navigate(`/plans?ref=${encodeURIComponent(ref)}`);
            else navigate("/user/dashboard");
        }
    };

    // ── Handlers ──────────────────────────────────────────────────────────────

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        if (!username || !password) { setError("Please fill in all fields."); triggerShake(); return; }
        setLoading(true);
        try {
            const data = await api.post("/auth/login", { email: getLoginEmail(), password });
            if (!data || !data.user) { setError(data?.message || "Login failed"); return; }
            if (data.requiresPasswordChange) {
                setPendingLoginData(data);
                setIsFirstLogin(!!data.first_login);
                setMode("force_change");
                setNewPassword("");
                setConfirmPassword("");
                return;
            }
            finishLoginProcessing(data.token, data.user, data.user.role || "", data.userToken);
        } catch (err: any) {
            const msg = err.message || "";
            setError(
                msg.toLowerCase().includes("internal server") || msg.toLowerCase().includes("500")
                    ? "Something went wrong on our end. Please try again in a moment."
                    : msg || "Invalid credentials"
            );
            triggerShake();
        } finally {
            setLoading(false);
        }
    };

    const handleRequestOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setForgotNoRecovery(false);
        if (!username.trim()) { setError("Please enter your WebMyDrive ID."); triggerShake(); return; }
        setLoading(true);
        try {
            const res = await api.post("/auth/forgot-otp-request", { wmdId: getLoginEmail() });
            if (res.noRecovery) { setForgotNoRecovery(true); return; }
            setForgotMaskedEmail(res.maskedEmail || "");
            toast.success("Verification code sent to your recovery email.");
            setForgotStep(2);
        } catch (err: any) {
            setError(err.message || "Account not found. Check your WebMyDrive ID.");
            triggerShake();
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        if (!forgotOtp || forgotOtp.replace(/\D/g, "").length !== 6) {
            setError("Enter the 6-digit OTP sent to your recovery email.");
            triggerShake();
            return;
        }
        if (newPassword.length < 8) { setError("Password must be at least 8 characters."); triggerShake(); return; }
        if (newPassword !== confirmPassword) { setError("Passwords do not match."); triggerShake(); return; }
        setLoading(true);
        try {
            await api.post("/auth/forgot-otp-verify", {
                wmdId: getLoginEmail(),
                otp: forgotOtp.trim(),
                newPassword,
            });
            toast.success("Password reset successfully! Please sign in.");
            setMode("login");
            setForgotStep(1);
            setForgotOtp("");
            setNewPassword("");
            setConfirmPassword("");
        } catch (err: any) {
            setError(err.message || "Invalid or expired OTP.");
            triggerShake();
        } finally {
            setLoading(false);
        }
    };

    const handleForceChange = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        if (newPassword.length < 8) { setError("Password must be at least 8 characters."); triggerShake(); return; }
        if (newPassword !== confirmPassword) { setError("Passwords do not match."); triggerShake(); return; }
        setLoading(true);
        try {
            const authToken = pendingLoginData?.token;
            if (!authToken) {
                throw new Error("Session expired. Please sign in again.");
            }
            const resp = await fetch(getApiUrl("/auth/complete-password-reset"), {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${authToken}`,
                },
                body: JSON.stringify({ newPassword }),
            });
            const errData = resp.ok ? null : await resp.json().catch(() => ({}));
            if (!resp.ok) {
                throw new Error(errData?.error || `Request failed with status ${resp.status}`);
            }
            toast.success(isFirstLogin ? "Welcome! Password set. Logging you in…" : "Password updated successfully!");
            const { token, user, userToken: pendingUserToken } = pendingLoginData;
            finishLoginProcessing(token, user, user.role, pendingUserToken);
        } catch (err: any) {
            setError(err.message || "Failed to update password.");
            triggerShake();
        } finally {
            setLoading(false);
        }
    };

    const enterForgot = () => {
        setMode("forgot");
        setForgotStep(1);
        setForgotNoRecovery(false);
        setForgotMaskedEmail("");
        setForgotOtp("");
        setNewPassword("");
        setConfirmPassword("");
        setError("");
    };

    // ── Render ─────────────────────────────────────────────────────────────────
    return (
        <div className="relative min-h-screen flex items-center justify-center p-3 sm:p-6 overflow-hidden bg-slate-50/50 dark:bg-slate-950 font-sans selection:bg-[#F20B78]/20 selection:text-[#F20B78]">
            {/* ── Brand Hero Background Image Layer ── */}
            <div className="absolute inset-0 pointer-events-none select-none z-0 overflow-hidden">
                <img
                    src="/hero_background.png"
                    alt=""
                    aria-hidden="true"
                    className="w-full h-full object-cover object-bottom opacity-90 dark:opacity-20"
                    loading="eager"
                />
                {/* Background Lighting Meshes */}
                <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-tr from-blue-500/20 via-sky-400/25 to-indigo-500/20 rounded-full blur-3xl" />
                <div className="absolute top-1/4 -left-48 w-96 h-96 bg-pink-400/20 rounded-full blur-3xl" />
                <div className="absolute top-1/3 -right-48 w-96 h-96 bg-cyan-400/20 rounded-full blur-3xl" />
                <div className="absolute bottom-0 left-10 w-96 h-96 bg-rose-400/20 rounded-full blur-3xl" />
                {/* Tech grid pattern overlay */}
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f025_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f025_1px,transparent_1px)] bg-[size:4rem_4rem]" />
            </div>

            {/* Top theme switch */}
            <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-50 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-2xs">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Theme</span>
                <ThemeSwitch checked={isDark} onCheckedChange={handleThemeChange} size={12} ariaLabel="Toggle theme" />
            </div>

            <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className={`relative z-10 w-full max-w-md ${shake ? "animate-shake" : ""}`}
            >
                <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-2xl shadow-blue-950/10 border border-slate-200/80 dark:border-slate-800">

                    {/* Referral banner */}
                    {mode === "login" && pendingRef && (
                        <div className="mb-6 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 shadow-2xs">
                            <div className="flex items-center gap-3">
                                <Tag className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <div>
                                    <p className="text-xs sm:text-sm font-bold">Referral activated!</p>
                                    <p className="text-[11px] opacity-85">Code <span className="font-mono font-bold">{pendingRef}</span> is queued — sign in to activate it.</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    localStorage.removeItem("wmd_pending_ref");
                                    setPendingRef(null);
                                }}
                                className="p-1.5 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 transition-colors ml-auto cursor-pointer"
                                title="Dismiss referral"
                                aria-label="Dismiss referral"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    )}

                    {/* Header */}
                    <div className="text-center mb-7">
                        <div className="flex justify-center mb-3.5">
                            {mode === "login" ? (
                                <div className="cursor-pointer transition-transform hover:scale-105" onClick={() => navigate("/")}>
                                    <WmdLogo size="md" />
                                </div>
                            ) : (
                                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/25 flex items-center justify-center">
                                    <KeyRound className="w-7 h-7" />
                                </div>
                            )}
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight font-display">
                            {mode === "login"
                                ? "Sign In to Portal"
                                : mode === "force_change"
                                    ? (isFirstLogin ? "Welcome aboard! 🎉" : "Password Reset Required")
                                    : "Reset Password"}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
                            {mode === "login"
                                ? "Access your Google Workspace & WebMyDrive storage"
                                : mode === "force_change"
                                    ? (isFirstLogin ? `Set a secure password for your @${APP_DOMAIN} account.` : "Please set a new secure password to continue.")
                                    : forgotStep === 1
                                        ? "We'll send a one-time verification code to your recovery email."
                                        : `Enter the 6-digit OTP sent to ${forgotMaskedEmail}`}
                        </p>
                    </div>

                    {/* Error message */}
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

                    {/* ── Login form ── */}
                    {mode === "login" && (
                        <form onSubmit={handleLogin} className="space-y-4">
                            {/* Email or User ID */}
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Username or Email</Label>
                                <div className="relative flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-2xs h-12 overflow-hidden">
                                    <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                                        <Mail className="w-4 h-4" />
                                    </span>
                                    <input
                                        type="text"
                                        placeholder="Enter your username"
                                        value={username}
                                        onChange={e => setUsername(e.target.value.trim())}
                                        autoComplete="username"
                                        autoFocus
                                        className="flex-1 min-w-0 h-full pl-3 pr-2 bg-transparent text-slate-900 dark:text-white text-base font-semibold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal font-sans"
                                    />
                                    {!username.includes("@") && (
                                        <span className="h-full px-3.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium text-xs sm:text-sm border-l border-slate-200 dark:border-slate-700 flex items-center select-none shrink-0 pointer-events-none font-sans">
                                            @{APP_DOMAIN}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Password */}
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Password</Label>
                                    <button type="button" onClick={enterForgot} className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer">
                                        Forgot Password?
                                    </button>
                                </div>
                                <div className="relative flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60 focus-within:bg-white dark:focus-within:bg-slate-950 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-2xs h-12">
                                    <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                                        <Lock className="w-4 h-4" />
                                    </span>
                                    <input
                                        type={showPassword ? "text" : "password"}
                                        placeholder="Enter your password"
                                        value={password}
                                        onChange={e => setPassword(e.target.value)}
                                        autoComplete="current-password"
                                        className="flex-1 min-w-0 h-full pl-3 pr-11 bg-transparent text-slate-900 dark:text-white text-base font-semibold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal font-sans"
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
                                className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-base shadow-lg shadow-blue-500/25 hover:shadow-xl hover:scale-[1.01] active:scale-[0.99] transition-all disabled:opacity-50 disabled:scale-100 flex items-center justify-center gap-2 cursor-pointer mt-2"
                                disabled={loading}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Authenticating…</span>
                                    </>
                                ) : (
                                    <>
                                        <span>Sign In</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </>
                                )}
                            </Button>
                        </form>
                    )}

                    {/* ── Forgot password — Step 1: Enter WMD ID ── */}
                    {mode === "forgot" && forgotStep === 1 && (
                        <form onSubmit={handleRequestOtp} className="space-y-4">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Your Email or WebMyDrive ID</Label>
                                <div className="relative flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-2xs h-12 overflow-hidden">
                                    <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                                        <Mail className="w-4 h-4" />
                                    </span>
                                    <input
                                        type="text"
                                        placeholder="Enter your username"
                                        value={username}
                                        onChange={e => setUsername(e.target.value.trim())}
                                        autoFocus
                                        className="flex-1 min-w-0 h-full pl-3 pr-2 bg-transparent text-slate-900 dark:text-white text-base font-semibold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal font-sans"
                                    />
                                    {!username.includes("@") && (
                                        <span className="h-full px-3.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium text-xs sm:text-sm border-l border-slate-200 dark:border-slate-700 flex items-center select-none shrink-0 pointer-events-none font-sans">
                                            @{APP_DOMAIN}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* No recovery email message */}
                            {forgotNoRecovery && (
                                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700">
                                    <p className="text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-300 mb-1">No recovery email on file</p>
                                    <p className="text-xs text-amber-700 dark:text-amber-400">
                                        We couldn't find a recovery email for this account. Please contact our helpdesk for assistance.
                                    </p>
                                    <a
                                        href="tel:+919825027360"
                                        className="inline-flex items-center gap-2 mt-3 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200 hover:underline"
                                    >
                                        <Phone className="w-4 h-4" />
                                        +91-9825027360
                                    </a>
                                </div>
                            )}

                            <div className="pt-1 flex flex-col gap-2.5">
                                <Button
                                    type="submit"
                                    className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-base shadow-lg shadow-blue-500/25 transition-all cursor-pointer"
                                    disabled={loading || !username.trim()}
                                >
                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send OTP"}
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => { setMode("login"); setError(""); }}
                                    className="w-full h-10 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                    disabled={loading}
                                >
                                    <ArrowLeft className="w-4 h-4" /> Back to Sign In
                                </Button>
                            </div>
                        </form>
                    )}

                    {/* ── Forgot password — Step 2: OTP + New password ── */}
                    {mode === "forgot" && forgotStep === 2 && (
                        <form onSubmit={handleVerifyOtp} className="space-y-4">
                            <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800 text-xs sm:text-sm text-center text-slate-700 dark:text-slate-300">
                                OTP sent to <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{forgotMaskedEmail}</span>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">6-Digit Verification Code</Label>
                                <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60 focus-within:bg-white dark:focus-within:bg-slate-950 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-2xs h-13 flex items-center">
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={6}
                                        placeholder="000000"
                                        value={forgotOtp}
                                        onChange={e => setForgotOtp(e.target.value.replace(/\D/g, ""))}
                                        autoFocus
                                        className="w-full h-full bg-transparent text-center text-2xl font-mono font-bold tracking-[0.5em] text-slate-900 dark:text-white outline-none placeholder:text-slate-300 dark:placeholder:text-slate-700"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">New Password</Label>
                                <div className="relative flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60 focus-within:bg-white dark:focus-within:bg-slate-950 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-2xs h-12">
                                    <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                                        <Lock className="w-4 h-4" />
                                    </span>
                                    <input
                                        type={showNewPassword ? "text" : "password"}
                                        placeholder="Enter new password"
                                        value={newPassword}
                                        onChange={e => setNewPassword(e.target.value)}
                                        autoComplete="new-password"
                                        className="flex-1 min-w-0 h-full pl-3 pr-11 bg-transparent text-slate-900 dark:text-white text-base font-semibold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal font-sans"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowNewPassword(!showNewPassword)}
                                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer p-1"
                                    >
                                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Confirm Password</Label>
                                <div className="relative flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60 focus-within:bg-white dark:focus-within:bg-slate-950 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-2xs h-12">
                                    <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                                        <Lock className="w-4 h-4" />
                                    </span>
                                    <input
                                        type={showNewPassword ? "text" : "password"}
                                        placeholder="Confirm new password"
                                        value={confirmPassword}
                                        onChange={e => setConfirmPassword(e.target.value)}
                                        autoComplete="new-password"
                                        className="flex-1 min-w-0 h-full pl-3 pr-4 bg-transparent text-slate-900 dark:text-white text-base font-semibold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal font-sans"
                                    />
                                </div>
                            </div>

                            <div className="pt-1 flex flex-col gap-2.5">
                                <Button
                                    type="submit"
                                    className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-base shadow-lg shadow-blue-500/25 transition-all cursor-pointer"
                                    disabled={loading}
                                >
                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Reset Password"}
                                </Button>
                                <button
                                    type="button"
                                    onClick={() => { setForgotStep(1); setError(""); setForgotNoRecovery(false); }}
                                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 text-center hover:underline cursor-pointer"
                                    disabled={loading}
                                >
                                    Didn't receive it? Send again
                                </button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => { setMode("login"); setError(""); }}
                                    className="w-full h-10 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                    disabled={loading}
                                >
                                    <ArrowLeft className="w-4 h-4" /> Back to Sign In
                                </Button>
                            </div>
                        </form>
                    )}

                    {/* ── Force change password (first login / admin reset) ── */}
                    {mode === "force_change" && (
                        <form onSubmit={handleForceChange} className="space-y-4">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">New Password</Label>
                                <div className="relative flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60 focus-within:bg-white dark:focus-within:bg-slate-950 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-2xs h-12">
                                    <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                                        <Lock className="w-4 h-4" />
                                    </span>
                                    <input
                                        type={showNewPassword ? "text" : "password"}
                                        placeholder="Enter new password"
                                        value={newPassword}
                                        onChange={e => setNewPassword(e.target.value)}
                                        autoComplete="new-password"
                                        className="flex-1 min-w-0 h-full pl-3 pr-11 bg-transparent text-slate-900 dark:text-white text-base font-semibold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal font-sans"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowNewPassword(!showNewPassword)}
                                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer p-1"
                                    >
                                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Confirm Password</Label>
                                <div className="relative flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60 focus-within:bg-white dark:focus-within:bg-slate-950 focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all shadow-2xs h-12">
                                    <span className="pl-4 text-slate-400 dark:text-slate-500 pointer-events-none shrink-0">
                                        <Lock className="w-4 h-4" />
                                    </span>
                                    <input
                                        type={showNewPassword ? "text" : "password"}
                                        placeholder="Confirm new password"
                                        value={confirmPassword}
                                        onChange={e => setConfirmPassword(e.target.value)}
                                        autoComplete="new-password"
                                        className="flex-1 min-w-0 h-full pl-3 pr-4 bg-transparent text-slate-900 dark:text-white text-base font-semibold outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal font-sans"
                                    />
                                </div>
                            </div>

                            <div className="pt-2 flex flex-col gap-2.5">
                                <Button
                                    type="submit"
                                    className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-base shadow-lg shadow-blue-500/25 transition-all cursor-pointer"
                                    disabled={loading}
                                >
                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save & Continue"}
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => setMode("login")}
                                    className="w-full h-10 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                    disabled={loading}
                                >
                                    <ArrowLeft className="w-4 h-4" /> Back to Sign In
                                </Button>
                            </div>
                        </form>
                    )}

                    {/* Trust footer & admin switcher */}
                    <div className="mt-7 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center gap-2 text-center">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                            <span>256-Bit SSL Encrypted • WebMyDrive Portal</span>
                        </div>
                        <div className="flex items-center justify-center gap-3 text-xs text-slate-400 pt-1">
                            <button
                                type="button"
                                onClick={() => navigate("/")}
                                className="hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                            >
                                Back to Home
                            </button>
                            <span>•</span>
                            <a
                                href="/admin/login"
                                className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                            >
                                Admin Login
                            </a>
                        </div>
                    </div>
                </div>

                <p className="text-center mt-6 text-xs text-slate-400 dark:text-slate-500">© 2026 WebMyDrive. All rights reserved.</p>
            </motion.div>
        </div>
    );
}
