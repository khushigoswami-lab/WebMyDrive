import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  Smartphone,
  KeyRound,
  ExternalLink,
  Building2,
  Users2,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Phone,
  MessageSquare,
  ArrowRight,
  Sparkles,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { WmdLogo } from "@/components/WmdLogo";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { useTheme } from "@/contexts/ThemeContext";
import { COMPANY_CONFIG, APP_DOMAIN } from "@/lib/api-config";

export default function Backup() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <WmdLogo className="h-8 w-8" />
            <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 bg-clip-text text-transparent">
              {COMPANY_CONFIG.brandName}
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <ThemeSwitch isDark={isDark} onToggle={toggleTheme} />
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-xl border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              <Link to="/">Back to Home</Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
            >
              <Link to="/admin/login">Admin Console</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        {/* Header Hero */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold uppercase tracking-wider shadow-sm mb-4">
            <ShieldCheck className="w-4 h-4 text-blue-600 animate-pulse" />
            <span>Account Security & Recovery</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-4">
            Update Backup Recovery{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 bg-clip-text text-transparent">
              Phone Number
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
            Follow the steps below to change or verify the backup recovery number for your connected
            Google Workspace, Developer, or Super Admin accounts.
          </p>
        </div>

        {/* 4 Step / Method Cards */}
        <div className="space-y-8">
          {/* Method 1: Google Account & Developer Account Direct */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl shadow-slate-200/50 dark:shadow-none relative overflow-hidden">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800 flex items-center justify-center text-blue-600 shrink-0">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                    Method 1 • Fastest & Direct
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    Google & Developer Account Recovery Phone
                  </h2>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <Button
                  className="rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                  onClick={() => window.open("https://myaccount.google.com/signinoptions/rescuephone", "_blank")}
                >
                  <span>Edit Recovery Phone</span>
                  <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </Button>
                <Button
                  variant="outline"
                  className="rounded-xl text-xs font-semibold border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  onClick={() => window.open("https://myaccount.google.com/signinoptions/two-step-verification", "_blank")}
                >
                  <span>2-Step Verification</span>
                  <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Google Cloud and Developer accounts authenticate through your primary Google email account. Updating the recovery phone here secures developer access and 2FA:
              </p>

              <ol className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2">
                <li className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 text-xs">
                  <div className="font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white inline-flex items-center justify-center text-[10px]">1</span>
                    <span>Sign In</span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Sign in with the Google account that manages your developer console.
                  </p>
                </li>

                <li className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 text-xs">
                  <div className="font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white inline-flex items-center justify-center text-[10px]">2</span>
                    <span>Security Page</span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Open <strong className="text-slate-700 dark:text-slate-200">Security</strong> &gt; <strong className="text-slate-700 dark:text-slate-200">Recovery phone</strong>.
                  </p>
                </li>

                <li className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 text-xs">
                  <div className="font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white inline-flex items-center justify-center text-[10px]">3</span>
                    <span>Edit Number</span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Click the pencil (✏️) icon next to the existing phone number.
                  </p>
                </li>

                <li className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 text-xs">
                  <div className="font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white inline-flex items-center justify-center text-[10px]">4</span>
                    <span>Verify Code</span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Enter your new mobile number and enter the 6-digit SMS code to save.
                  </p>
                </li>
              </ol>
            </div>
          </div>

          {/* Method 2: Google Workspace Admin Console */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl shadow-slate-200/50 dark:shadow-none relative overflow-hidden">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800 flex items-center justify-center text-indigo-600 shrink-0">
                  <Building2 className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                    Method 2 • Organization Wide
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    Google Workspace Admin Console (`admin.google.com`)
                  </h2>
                </div>
              </div>

              <Button
                className="rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm w-full sm:w-auto"
                onClick={() => window.open("https://admin.google.com/ac/users", "_blank")}
              >
                <span>Open Admin Users Directory</span>
                <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </div>

            <div className="mt-6 space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                If the developer or admin account is an organizational address (e.g. <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-indigo-600">admin@{APP_DOMAIN}</code>), the Super Admin can set recovery information directly:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 text-xs">
                  <p className="font-bold text-slate-900 dark:text-white mb-1">Step 1: Locate User</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Go to <strong>Directory</strong> &gt; <strong>Users</strong> in Google Admin Console and select the target account.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 text-xs">
                  <p className="font-bold text-slate-900 dark:text-white mb-1">Step 2: Security Profile</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Scroll down and click the <strong>Security</strong> panel on the user's profile card.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 text-xs">
                  <p className="font-bold text-slate-900 dark:text-white mb-1">Step 3: Update Phone</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Click <strong>Recovery phone</strong>, enter the new mobile number with country code (e.g. <code className="font-mono text-xs text-indigo-600">+91</code>), and click <strong>Save</strong>.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Method 3: WebMyDrive Portal Direct Sync */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl shadow-slate-200/50 dark:shadow-none relative overflow-hidden">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800 flex items-center justify-center text-emerald-600 shrink-0">
                  <Users2 className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                    Method 3 • WebMyDrive Connected API
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    WebMyDrive Superadmin Direct Sync
                  </h2>
                </div>
              </div>

              <Button
                asChild
                className="rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm w-full sm:w-auto"
              >
                <Link to="/admin/users">
                  <span>Go to Admin Users</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </Link>
              </Button>
            </div>

            <div className="mt-6 space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Because your Google Admin Console is connected with Domain-Wide Delegation in WebMyDrive, updating the recovery phone inside WebMyDrive automatically executes a Google Directory API patch:
              </p>

              <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-semibold mb-1">Automated Two-Way Sync:</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    Navigate to <strong>Superadmin &gt; Users</strong> &gt; click <strong>Edit User</strong> on any account &gt; modify the <strong>Recovery Phone</strong> field &gt; click <strong>Save Changes</strong>. WebMyDrive's backend immediately updates both the local database and the live Google Workspace Directory.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Method 4: Google Play Developer Console (If Applicable) */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl shadow-slate-200/50 dark:shadow-none relative overflow-hidden">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200/80 dark:border-cyan-800 flex items-center justify-center text-cyan-600 shrink-0">
                  <KeyRound className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wider">
                    Method 4 • Play Console Verification
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    Google Play Developer Console Contact Details
                  </h2>
                </div>
              </div>

              <Button
                className="rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-700 text-white shadow-sm w-full sm:w-auto"
                onClick={() => window.open("https://play.google.com/console", "_blank")}
              >
                <span>Open Google Play Console</span>
                <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </div>

            <div className="mt-6 text-xs text-slate-600 dark:text-slate-300 space-y-2">
              <p>
                If you are updating the official contact number for an active <strong>Google Play Developer Organization</strong> or public app listing:
              </p>
              <p>
                Open <strong>Google Play Console</strong> &gt; <strong>Developer account</strong> &gt; <strong>Account details</strong> &gt; <strong>Contact details</strong> &gt; update the official phone number and verify via OTP.
              </p>
            </div>
          </div>
        </div>

        {/* Security Warning Notice */}
        <div className="mt-10 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-700 p-5 flex items-start gap-3.5">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            <span className="font-bold">Important Google Security Policy:</span> When you update your recovery phone number, Google may continue to allow the previous phone number to be used for sensitive security challenges (like password resets or 2FA) for up to <strong>7 days</strong>. This is a built-in protection against unauthorized account takeovers.
          </div>
        </div>

        {/* Helpdesk Contact Banner */}
        <div className="mt-12 rounded-3xl bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white p-8 border border-slate-800 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider">Need Technical Assistance?</span>
            </div>
            <h3 className="text-xl font-bold text-white mb-1">
              Contact WebMyDrive Engineering Desk
            </h3>
            <p className="text-xs text-slate-400">
              Assistance with Google Admin Console credentials, domain delegation, or emergency admin lockout recovery.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
            <Button
              className="rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5"
              onClick={() => window.open(COMPANY_CONFIG.whatsappUrl, "_blank")}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>WhatsApp Support</span>
            </Button>
            <Button
              variant="outline"
              className="rounded-xl text-xs font-semibold border-slate-700 text-white hover:bg-slate-800 flex items-center gap-1.5"
              onClick={() => (window.location.href = `mailto:${COMPANY_CONFIG.supportEmail}?subject=Admin%20Console%20Recovery%20Assistance`)}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Direct Email</span>
            </Button>
          </div>
        </div>
      </main>

      {/* Simple Footer */}
      <footer className="mt-auto py-6 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
        <p>© {new Date().getFullYear()} {COMPANY_CONFIG.brandName} • {COMPANY_CONFIG.companyName}. All rights reserved.</p>
      </footer>
    </div>
  );
}
