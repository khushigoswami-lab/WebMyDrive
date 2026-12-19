import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useSearchParams, useLocation, useParams } from "react-router-dom";
import { useEffect } from "react";
import { toast } from "sonner";
import Index from "./pages/Index";
import AdminLogin from "./pages/admin/Login";
import ProtectedLayout from "./pages/admin/ProtectedLayout";
import Dashboard from "./pages/admin/Dashboard";
import AuditLogs from "./pages/admin/AuditLogs";
import Users from "./pages/admin/Users";
import RenewalsFollowups from "./pages/admin/RenewalsFollowups";
import WhatsappAutomation from "./pages/admin/WhatsappAutomation";
import Plans from "./pages/admin/Plans";
import Alerts from "./pages/admin/Alerts";
import Billing from "./pages/admin/Billing";
import Distributors from "./pages/admin/Distributors";
import ReferralEngine from "./pages/admin/ReferralEngine";
import Vouchers from "./pages/admin/Vouchers";
import Settings from "./pages/admin/Settings";
import PricingPage from "./pages/PricingPage";
import Subscribe from "./pages/Subscribe";
import SubscribeUsername from "./pages/SubscribeUsername";
import PaymentSuccess from "./pages/PaymentSuccess";
import Resell from "./pages/Resell";
import DistributorsHub from "./pages/admin/DistributorsHub";
import PaymentReferralHub from "./pages/admin/PaymentReferralHub";
import ChangePlan from "./pages/admin/ChangePlan";
import ImportUsers from "./pages/admin/ImportUsers";
import RolePermissions from "./pages/admin/RolePermissions";
import UserRightsPermissions from "./pages/admin/UserRightsPermissions";
import PortalUsers from "./pages/admin/PortalUsers";
import AdminInvoices from "./pages/admin/AdminInvoices";
import ReactivateAccount from "./pages/ReactivateAccount";
import QuotePublic from "./pages/QuotePublic";
import PublicRenew from "./pages/PublicRenew";
import ShortPayLink from "./pages/ShortPayLink";
import LegalPage from "./pages/LegalPage";
import { PermissionsProvider } from "@/contexts/PermissionsContext";
import { PortalUiConfigProvider } from "@/contexts/PortalUiConfigContext";
import UserLogin from "./pages/user/UserLogin";
import UserDashboard from "./pages/user/UserDashboard";
import { UserShell } from "@/components/user/UserLayout";
import UserFiles from "./pages/user/UserFiles";
import UserBilling from "./pages/user/UserBilling";
import UserPlans from "./pages/user/UserPlans";
import UserReferrals from "./pages/user/UserReferrals";
import UserSettings from "./pages/user/UserSettings";
import UserAuditLogs from "./pages/user/UserAuditLogs";
import UserManagement from "./pages/user/UserManagement";
import DistributorDashboard from "./pages/distributor/DistributorDashboard";
import DistributorReferrals from "./pages/distributor/DistributorReferrals";
import DistributorEarnings from "./pages/distributor/DistributorEarnings";
import DistributorWallet from "./pages/distributor/DistributorWallet";
import DistributorCustomers from "./pages/distributor/DistributorCustomers";
import DistributorPayouts from "./pages/distributor/DistributorPayouts";
import DistributorMarketing from "./pages/distributor/DistributorMarketing";
import DistributorSettings from "./pages/distributor/DistributorSettings";
import { UserProvider } from "@/contexts/UserContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthGuard } from "@/components/AuthGuard";
import ReferralRedirect from "./pages/ref/ReferralRedirect";
import AccountActivate from "./pages/AccountActivate";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { SmoothScrollProvider } from "@/components/animations";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RefCapture() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref && !location.pathname.includes("/payment/success")) {
      const code = ref.toUpperCase();
      localStorage.setItem("wmd_pending_ref", code);
      toast(`🎉 Referral code ${code} applied! You'll get your discount at checkout.`, {
        duration: 5000,
      });
    }
  }, [searchParams, location.pathname]);
  return null;
}

function ScrollToTop() {
  const { pathname, state } = useLocation();

  useEffect(() => {
    // If navigation passed a specific scrollTo target, don't override it
    if ((state as { scrollTo?: string } | null)?.scrollTo) {
      return;
    }
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant",
    });
  }, [pathname, state]);

  return null;
}

function ComingSoon({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full min-h-[60vh] text-center gap-3 p-8">
      <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-border flex items-center justify-center text-2xl">🚧</div>
      <h2 className="text-xl font-bold text-foreground">{label}</h2>
      <p className="text-muted-foreground text-sm">This page is coming soon in Phase 2.</p>
    </div>
  );
}

function RootShortCodeRoute() {
  const { code = "" } = useParams<{ code: string }>();
  if (/^[0-9A-Za-z]{6}$|^[0-9A-Za-z]{3}$/.test(code)) {
    return <ShortPayLink />;
  }
  return <NotFound />;
}

const App = () => (
  <ErrorBoundary>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner richColors position="top-right" />
      <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID || "337424619711-d1c8p7gkvn2d61h72o91l24t12j6v2n7.apps.googleusercontent.com"}>
        <BrowserRouter basename="/">
          <SmoothScrollProvider>
            <ScrollToTop />
            <RefCapture />
            <ThemeProvider>
              <UserProvider>
                <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/pricing" element={<Navigate to="/" state={{ scrollTo: "pricing" }} replace />} />
                <Route path="/features" element={<Navigate to="/" state={{ scrollTo: "features" }} replace />} />
                <Route path="/how-it-works" element={<Navigate to="/" state={{ scrollTo: "how-it-works" }} replace />} />
                <Route path="/faq" element={<Navigate to="/" state={{ scrollTo: "faq" }} replace />} />
                <Route path="/contact" element={<Navigate to="/" state={{ scrollTo: "contact" }} replace />} />
                <Route path="/subscribe/:planSlug" element={<Subscribe />} />
                <Route path="/subscribe/:planSlug/username" element={<SubscribeUsername />} />
                <Route path="/payment/success" element={<PaymentSuccess />} />
                <Route path="/resell" element={<Resell />} />
                <Route path="/privacy" element={<LegalPage initialDoc="privacy" />} />
                <Route path="/terms" element={<LegalPage initialDoc="terms" />} />
                <Route path="/security" element={<LegalPage initialDoc="security" />} />
                <Route path="/refund-policy" element={<LegalPage initialDoc="terms" />} />
                <Route path="/legal" element={<LegalPage initialDoc="privacy" />} />
                <Route path="/activate" element={<AccountActivate />} />
                <Route path="/reactivate" element={<ReactivateAccount />} />
                <Route path="/reactivate/:code" element={<ShortPayLink />} />
                <Route path="/quote/:token" element={<QuotePublic />} />
                <Route path="/pay/:token" element={<QuotePublic />} />
                <Route path="/payment/:token" element={<QuotePublic />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/plans" element={<UserPlans />} />
                <Route path="/renew" element={<PublicRenew />} />
                <Route path="/renew/:code" element={<ShortPayLink />} />
                <Route path="/r/:code" element={<ShortPayLink />} />
                <Route path="/p/:code" element={<ShortPayLink />} />
                <Route path="/ref/:code" element={<ReferralRedirect />} />

                {/* ── Legacy / shorthand redirects ─────────────────────────────── */}
                <Route path="/dashboard" element={<Navigate to="/user/dashboard" replace />} />
                <Route path="/referrals" element={<Navigate to="/user/referrals" replace />} />
                <Route path="/billing" element={<Navigate to="/user/billing" replace />} />
                <Route path="/settings" element={<Navigate to="/user/settings" replace />} />
                <Route path="/files" element={<Navigate to="/user/files" replace />} />

                {/* ── Shared Login ─────────────────────────────────────────────── */}
                <Route path="/login" element={<UserLogin />} />
                <Route path="/user/login" element={<UserLogin />} />

                {/* ── USER Portal — auth-guarded ────────────────────────────────── */}
                <Route path="/user" element={<Navigate to="/user/dashboard" replace />} />
                <Route element={<UserShell />}>
                <Route path="/user/dashboard" element={
                  <AuthGuard requiredRole="user" redirectTo="/login">
                    <UserDashboard />
                  </AuthGuard>
                } />
                <Route path="/user/files" element={
                  <AuthGuard requiredRole="user" redirectTo="/login">
                    <UserFiles />
                  </AuthGuard>
                } />
                <Route path="/user/plans" element={
                  <AuthGuard requiredRole="user" redirectTo="/login">
                    <UserPlans />
                  </AuthGuard>
                } />
                <Route path="/user/referrals" element={
                  <AuthGuard requiredRole="user" redirectTo="/login">
                    <UserReferrals />
                  </AuthGuard>
                } />
                <Route path="/user/billing" element={
                  <AuthGuard requiredRole="user" redirectTo="/login">
                    <UserBilling />
                  </AuthGuard>
                } />
                <Route path="/user/settings" element={
                  <AuthGuard requiredRole="user" redirectTo="/login">
                    <UserSettings />
                  </AuthGuard>
                } />
                <Route path="/user/audit-logs" element={
                  <AuthGuard requiredRole="user" redirectTo="/login">
                    <UserAuditLogs />
                  </AuthGuard>
                } />
                </Route>
                <Route path="/user/management" element={<Navigate to="/user/settings" replace />} />
                {/* Catch-all for unknown /user/* paths */}
                <Route path="/user/*" element={<Navigate to="/login" replace />} />

                {/* ── DISTRIBUTOR Portal — auth-guarded ────────────────────────── */}
                <Route path="/distributor" element={<Navigate to="/distributor/dashboard" replace />} />
                <Route path="/distributor/dashboard" element={
                  <AuthGuard requiredRole="distributor" redirectTo="/login">
                    <DistributorDashboard />
                  </AuthGuard>
                } />
                <Route path="/distributor/referrals" element={
                  <AuthGuard requiredRole="distributor" redirectTo="/login">
                    <DistributorReferrals />
                  </AuthGuard>
                } />
                <Route path="/distributor/earnings" element={
                  <AuthGuard requiredRole="distributor" redirectTo="/login">
                    <DistributorEarnings />
                  </AuthGuard>
                } />
                <Route path="/distributor/wallet" element={
                  <AuthGuard requiredRole="distributor" redirectTo="/login">
                    <DistributorWallet />
                  </AuthGuard>
                } />
                <Route path="/distributor/customers" element={
                  <AuthGuard requiredRole="distributor" redirectTo="/login">
                    <DistributorCustomers />
                  </AuthGuard>
                } />
                <Route path="/distributor/plans" element={
                  <AuthGuard requiredRole="distributor" redirectTo="/login">
                    <UserPlans />
                  </AuthGuard>
                } />
                <Route path="/distributor/payouts" element={
                  <AuthGuard requiredRole="distributor" redirectTo="/login">
                    <DistributorPayouts />
                  </AuthGuard>
                } />
                <Route path="/distributor/marketing" element={
                  <AuthGuard requiredRole="distributor" redirectTo="/login">
                    <DistributorMarketing />
                  </AuthGuard>
                } />
                <Route path="/distributor/settings" element={
                  <AuthGuard requiredRole="distributor" redirectTo="/login">
                    <DistributorSettings />
                  </AuthGuard>
                } />
                {/* Catch-all for unknown /distributor/* paths */}
                <Route path="/distributor/*" element={<Navigate to="/login" replace />} />

                {/* ── ADMIN Console — JWT-guarded via ProtectedLayout ───────────── */}
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route path="/admin" element={<PermissionsProvider><PortalUiConfigProvider><ProtectedLayout /></PortalUiConfigProvider></PermissionsProvider>}>
                  <Route index element={<Navigate to="/admin/dashboard" replace />} />
                  <Route path="dashboard" element={<Dashboard />} />
                  <Route path="users" element={<Users />} />
                  <Route path="renewals-followups" element={<RenewalsFollowups />} />
                  <Route path="whatsapp-automation" element={<WhatsappAutomation />} />
                  <Route path="plans" element={<Plans />} />
                  <Route path="orders" element={<Billing />} />
                  <Route path="referral-engine" element={<ReferralEngine />} />
                  <Route path="vouchers" element={<Vouchers />} />
                  <Route path="distributors" element={<DistributorsHub />} />
                  <Route path="distributor-applications" element={<Navigate to="/admin/distributors?tab=applications" replace />} />
                  <Route path="distributor-payouts" element={<Navigate to="/admin/distributors?tab=payouts" replace />} />
                  <Route path="change-plan" element={<ChangePlan />} />
                  <Route path="assign-distributor" element={<Navigate to="/admin/distributors?tab=assign" replace />} />
                  <Route path="assign-referral" element={<Navigate to="/admin/payment-audit?tab=assign-referral" replace />} />
                  <Route path="payment-audit" element={<PaymentReferralHub />} />
                  <Route path="import-users" element={<ImportUsers />} />
                  <Route path="audit-logs" element={<AuditLogs />} />
                  <Route path="alerts" element={<Alerts />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="permissions" element={<Navigate to="/admin/settings?tab=permissions" replace />} />
                  <Route path="user-rights" element={<Navigate to="/admin/settings?tab=user-rights" replace />} />
                  <Route path="portal-users" element={<Navigate to="/admin/settings?tab=portal-users" replace />} />
                  <Route path="invoices" element={<AdminInvoices />} />
                  {/* Legacy redirects */}
                  <Route path="promo" element={<Navigate to="/admin/referral-engine" replace />} />
                  <Route path="referrals-engine" element={<Navigate to="/admin/referral-engine" replace />} />
                  <Route path="queues" element={<ComingSoon label="Queues & Jobs" />} />
                  <Route path="controls" element={<ComingSoon label="Feature Controls" />} />
                </Route>

                {/* Root-level 6-char short links (e.g. /a7K9mP) */}
                <Route path="/:code" element={<RootShortCodeRoute />} />

                {/* Global catch-all */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </UserProvider>
          </ThemeProvider>
        </SmoothScrollProvider>
      </BrowserRouter>
      </GoogleOAuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
