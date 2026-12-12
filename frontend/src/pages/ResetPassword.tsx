import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { KeyRound, Eye, EyeOff, CheckCircle2, AlertTriangle, Loader2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useTheme } from "@/contexts/ThemeContext";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { APP_DOMAIN } from "@/lib/api-config";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();

  const token = params.get("token") || "";

  const [verifying, setVerifying] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userRole, setUserRole] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setVerifying(false);
      setTokenValid(false);
      setErrorMessage("No reset token provided. Please use the link provided by your administrator.");
      return;
    }

    const verify = async () => {
      try {
        const data = await api.get(`/auth/verify-reset-token?token=${encodeURIComponent(token)}`);
        if (data.valid) {
          setTokenValid(true);
          setUserEmail(data.email || data.fullEmail || "");
          setUserRole(data.role || "USER");
        } else {
          setTokenValid(false);
          setErrorMessage(data.error || "This password reset link is invalid or expired.");
        }
      } catch (err: any) {
        setTokenValid(false);
        setErrorMessage(err.message || "This password reset link is invalid or has expired.");
      } finally {
        setVerifying(false);
      }
    };

    verify();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      toast.error("Password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/auth/forgot-password", {
        token,
        newPassword,
      });
      setSuccess(true);
      toast.success("Password reset successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to reset password. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`relative min-h-screen flex flex-col items-center justify-center p-4 bg-slate-50/50 dark:bg-slate-950 font-sans selection:bg-[#F20B78]/20 selection:text-[#F20B78] overflow-hidden ${isDark ? "dark" : ""}`}>
      {/* ── Brand Hero Background Image Layer ── */}
      <div className="absolute inset-0 pointer-events-none select-none z-0 overflow-hidden">
        <img
          src="/hero_background.png"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-bottom opacity-85 dark:opacity-20"
          loading="eager"
        />
        {/* Background glowing orbs */}
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-tr from-blue-500/15 via-sky-400/20 to-indigo-500/15 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-10 w-96 h-96 bg-rose-400/15 rounded-full blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f020_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f020_1px,transparent_1px)] bg-[size:4rem_4rem]" />
      </div>

      {/* Top right theme toggle */}
      <div className="absolute top-6 right-6 z-10">
        <ThemeSwitch checked={isDark} onCheckedChange={toggleTheme} size={12} />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md relative z-10"
      >
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 text-primary mb-4 border border-primary/20 shadow-inner">
            <KeyRound className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {success ? "Password Updated" : "Reset Your Password"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {success ? "You can now log in with your new credentials" : `Secure access for @${APP_DOMAIN}`}
          </p>
        </div>

        <div className="bg-card/90 backdrop-blur-xl border border-border rounded-2xl shadow-xl p-6 sm:p-8">
          {verifying ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
              <Loader2 className="w-9 h-9 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Verifying security reset link...</p>
            </div>
          ) : success ? (
            <div className="py-4 flex flex-col items-center text-center space-y-5">
              <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-foreground">Success!</h3>
                <p className="text-sm text-muted-foreground">
                  Your password has been changed successfully. You can now use your new password to sign in.
                </p>
              </div>
              <Button
                className="w-full mt-2 h-11 gap-2 text-sm font-medium"
                onClick={() => navigate("/login")}
              >
                Continue to Login <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          ) : !tokenValid ? (
            <div className="py-4 flex flex-col items-center text-center space-y-5">
              <div className="w-14 h-14 rounded-full bg-destructive/10 border border-destructive/20 flex items-center justify-center text-destructive">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-foreground">Invalid or Expired Link</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {errorMessage || "This password reset link is invalid, expired, or has already been used."}
                </p>
                <p className="text-xs text-muted-foreground">
                  Please ask your administrator to generate a new reset link.
                </p>
              </div>
              <Button
                variant="outline"
                className="w-full mt-2 h-11"
                onClick={() => navigate("/login")}
              >
                Back to Login
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {userEmail && (
                <div className="rounded-xl bg-surface-3 p-3 border border-border/60 text-xs text-muted-foreground flex items-center justify-between">
                  <span>Resetting account:</span>
                  <span className="font-mono font-medium text-foreground">{userEmail}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  New Password
                </label>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="At least 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pr-10 h-11"
                    disabled={submitting}
                    autoFocus
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Confirm Password
                </label>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="pr-10 h-11"
                    disabled={submitting}
                    required
                  />
                </div>
                {confirmPassword && newPassword !== confirmPassword && (
                  <p className="text-xs text-destructive mt-1">Passwords do not match</p>
                )}
                {confirmPassword && newPassword === confirmPassword && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Passwords match
                  </p>
                )}
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={submitting || !newPassword || newPassword.length < 8 || newPassword !== confirmPassword}
                  className="w-full h-11 text-sm font-semibold tracking-wide"
                >
                  {submitting ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Updating Password...
                    </span>
                  ) : (
                    "Set New Password"
                  )}
                </Button>
              </div>

              <div className="text-center pt-2">
                <Link to="/login" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                  Remember password? Sign in
                </Link>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
