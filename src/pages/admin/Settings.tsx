import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Save,
  Globe,
  Shield,
  CreditCard,
  Cpu,
  Server,
  Palette,
  Cloud,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Upload,
  ExternalLink,
  Copy,
  Lock,
  Unlock,
  KeyRound,
  Eye,
  EyeOff,
  LayoutGrid,
  Users,
  Receipt,
  ShieldCheck,
  UserCheck,
  RotateCcw,
  Loader2,
  HardDrive,
  FolderOpen,
  CalendarClock,
  MousePointerClick,
  AlertTriangle,
  Sparkles,
  Paperclip,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { useTheme } from "@/contexts/ThemeContext";
import { usePermissions } from "@/contexts/PermissionsContext";
import {
  usePortalUiConfig,
  PortalUiConfig,
  DEFAULT_PORTAL_UI_CONFIG,
  AccountClickAction,
  mergePortalUiConfig,
} from "@/contexts/PortalUiConfigContext";
import { useUser } from "@/contexts/UserContext";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { api, getGwsPassphrase, setGwsPassphrase, clearGwsPassphrase } from "@/lib/api";
import { cn } from "@/lib/utils";
import PortalUsers from "./PortalUsers";
import RolePermissions from "./RolePermissions";
import UserRightsPermissions from "./UserRightsPermissions";

const FEATURE_DESCRIPTIONS: Record<string, { label: string; description: string }> = {
  REFERRAL_SYSTEM: {
    label: "Referral Rewards System",
    description: "Enable user referral codes, discounts, and multi-level wallet credits",
  },
  DISTRIBUTOR_PORTAL: {
    label: "Distributor Partner Portal",
    description: "Allow distributor partners to log in, track referrals, and request payouts",
  },
  WALLET_PAYOUTS: {
    label: "Customer Wallet Withdrawals",
    description: "Allow customers to withdraw wallet balance directly",
  },
  GOOGLE_PROVISIONING: {
    label: "Auto Google Workspace Provisioning",
    description: "Automatically create @webmydrive.com accounts after verified payment",
  },
  MAINTENANCE_MODE: {
    label: "Maintenance Mode",
    description: "Place customer-facing checkout and self-service actions in maintenance mode",
  },
};

interface GoogleConnectionState {
  domain: string;
  adminEmail: string;
  hasCredentials: boolean;
  encrypted?: boolean;
  lockMode?: "passphrase" | "env" | "plaintext" | "none";
  passphraseLocked?: boolean;
  locked?: boolean;
  unlocked?: boolean;
  credentialsPath?: string;
  projectId?: string | null;
  clientEmail?: string | null;
  clientId?: string | null;
  connected: boolean;
  sampleUsers?: string[];
  error?: string | null;
}

interface PlatformConfigState {
  general: {
    siteName: string;
    supportEmail: string;
    locale: string;
    currency: string;
  };
  features: Record<string, boolean>;
  gateways: {
    activeGateway: "primary" | "backup";
    primary: string;
    primaryStatus: string;
  };
  limits: {
    sleepInterval: number;
    burstLimit: number;
    syncConcurrency: number;
    availabilityCheckLimit: number;
  };
}

const DEFAULT_PLATFORM_CONFIG: PlatformConfigState = {
  general: {
    siteName: "WebMyDrive",
    supportEmail: "support@webmydrive.com",
    locale: "en-IN",
    currency: "INR",
  },
  features: {
    REFERRAL_SYSTEM: true,
    DISTRIBUTOR_PORTAL: true,
    WALLET_PAYOUTS: false,
    GOOGLE_PROVISIONING: true,
    MAINTENANCE_MODE: false,
  },
  gateways: {
    activeGateway: "primary",
    primary: "Zoho Payments",
    primaryStatus: "online",
  },
  limits: {
    sleepInterval: 500,
    burstLimit: 300,
    syncConcurrency: 1,
    availabilityCheckLimit: 5,
  },
};

function ConfigToggleRow({
  icon: Icon,
  iconClass = "text-primary bg-primary/10 border-primary/20",
  title,
  description,
  checked,
  onCheckedChange,
  badge,
}: {
  icon: any;
  iconClass?: string;
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (val: boolean) => void;
  badge?: string;
}) {
  return (
    <div
      onClick={() => onCheckedChange(!checked)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onCheckedChange(!checked);
        }
      }}
      className={cn(
        "flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-all cursor-pointer select-none",
        checked
          ? "bg-card border-primary/30 shadow-2xs"
          : "bg-muted/20 border-border/60 opacity-80 hover:opacity-100"
      )}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className={cn("w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5", iconClass)}>
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-foreground">{title}</span>
            {badge && (
              <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                {badge}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{description}</p>
        </div>
      </div>
      <div onClick={(e) => e.stopPropagation()} className="shrink-0">
        <Switch checked={checked} onCheckedChange={onCheckedChange} />
      </div>
    </div>
  );
}

export default function Settings() {
  const { can } = usePermissions();
  const { user } = useUser();
  const { isDark, toggleTheme } = useTheme();
  const { uiConfig, saveUiConfig } = usePortalUiConfig();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isSuperAdmin = (user?.role ?? "").toUpperCase() === "SUPERADMIN";

  const defaultTab = isSuperAdmin ? "ui-views" : "google";
  const allowedTabs = isSuperAdmin
    ? ["ui-views", "portal-users", "permissions", "user-rights", "google", "platform"]
    : ["google"];
  const requestedTab = searchParams.get("tab") || "";
  const activeTab = allowedTabs.includes(requestedTab) ? requestedTab : defaultTab;
  const handleTabChange = (nextTab: string) => {
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const handleThemeChange = (next: boolean) => {
    if (next !== isDark) toggleTheme();
  };

  // ── UI & Page Views Configuration State ───────────────────────────────────
  const [draftUi, setDraftUi] = useState<PortalUiConfig>(() => mergePortalUiConfig(uiConfig));
  const [savingUi, setSavingUi] = useState(false);

  useEffect(() => {
    setDraftUi(mergePortalUiConfig(uiConfig));
  }, [uiConfig]);

  const uiHasChanges = useMemo(
    () => JSON.stringify(draftUi) !== JSON.stringify(uiConfig),
    [draftUi, uiConfig]
  );

  const updateAccountsUi = <K extends keyof PortalUiConfig["accounts"]>(
    key: K,
    value: PortalUiConfig["accounts"][K]
  ) => {
    setDraftUi((prev) => ({
      ...prev,
      accounts: { ...prev.accounts, [key]: value },
    }));
  };

  const updateInvoicesUi = <K extends keyof PortalUiConfig["invoices"]>(
    key: K,
    value: PortalUiConfig["invoices"][K]
  ) => {
    setDraftUi((prev) => ({
      ...prev,
      invoices: { ...prev.invoices, [key]: value },
    }));
  };

  const updateTxModalUi = <K extends keyof PortalUiConfig["transactionsModal"]>(
    key: K,
    value: PortalUiConfig["transactionsModal"][K]
  ) => {
    setDraftUi((prev) => ({
      ...prev,
      transactionsModal: { ...prev.transactionsModal, [key]: value },
    }));
  };

  const handleSaveUiConfig = async () => {
    setSavingUi(true);
    try {
      await saveUiConfig(draftUi);
      toast.success("UI & view configuration saved", {
        description: "All admin tables and modals have been updated live.",
      });
    } catch (err: any) {
      toast.error(err?.message || "Failed to save UI configuration");
    } finally {
      setSavingUi(false);
    }
  };

  const handleResetUiDefaults = async () => {
    setDraftUi(mergePortalUiConfig(DEFAULT_PORTAL_UI_CONFIG));
    toast.info("Reset to recommended defaults — click Save UI Configuration to apply.");
  };

  const activeAccountColumns = useMemo(() => {
    const cols = ["User Account"];
    if (draftUi.accounts.showStorageColumn) cols.push("Storage Usage");
    if (draftUi.accounts.showPlanRenewalColumn) cols.push("Plan & Renewal");
    if (draftUi.accounts.showSharedDrivesColumn) cols.push("Shared Drives");
    if (draftUi.accounts.showInvoicesColumn) cols.push("Invoices");
    if (draftUi.accounts.showFollowupColumn) cols.push("Follow-up");
    if (draftUi.accounts.showStatusColumn) cols.push("Status");
    cols.push("Actions");
    return cols;
  }, [draftUi.accounts]);

  // ── Platform & System Configuration State ─────────────────────────────────
  const [platformConfig, setPlatformConfig] = useState<PlatformConfigState>(DEFAULT_PLATFORM_CONFIG);
  const [savingPlatform, setSavingPlatform] = useState(false);

  useEffect(() => {
    if (!isSuperAdmin) return;
    api
      .get("/admin/config?type=PLATFORM_SETTINGS")
      .then((data: any) => {
        if (data && typeof data === "object") {
          setPlatformConfig({
            general: { ...DEFAULT_PLATFORM_CONFIG.general, ...(data.general || {}) },
            features: { ...DEFAULT_PLATFORM_CONFIG.features, ...(data.features || {}) },
            gateways: { ...DEFAULT_PLATFORM_CONFIG.gateways, ...(data.gateways || {}) },
            limits: { ...DEFAULT_PLATFORM_CONFIG.limits, ...(data.limits || {}) },
          });
        }
      })
      .catch(() => {});
  }, [isSuperAdmin]);

  const handleSavePlatform = async () => {
    setSavingPlatform(true);
    try {
      await api.post("/admin/config", {
        type: "PLATFORM_SETTINGS",
        data: platformConfig,
      });
      toast.success("Platform & system settings saved");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save platform settings");
    } finally {
      setSavingPlatform(false);
    }
  };

  // ── Google Admin Console Connection State ─────────────────────────────────
  const [googleLoading, setGoogleLoading] = useState(true);
  const [googleSaving, setGoogleSaving] = useState(false);
  const [googleTesting, setGoogleTesting] = useState(false);
  const [googleSyncing, setGoogleSyncing] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [currentLockPassword, setCurrentLockPassword] = useState("");
  const [newLockPassword, setNewLockPassword] = useState("");
  const [confirmLockPassword, setConfirmLockPassword] = useState("");
  const [settingLockPassword, setSettingLockPassword] = useState(false);
  const [googleConn, setGoogleConn] = useState<GoogleConnectionState>({
    domain: "webmydrive.com",
    adminEmail: "admin@webmydrive.com",
    hasCredentials: false,
    connected: false,
  });
  const [credentialsJsonText, setCredentialsJsonText] = useState("");

  const fetchGoogleConnection = async () => {
    setGoogleLoading(true);
    try {
      const data = await api.get("/admin/google-connection");
      setGoogleConn({
        domain: data.domain || "webmydrive.com",
        adminEmail: data.adminEmail || "admin@webmydrive.com",
        hasCredentials: !!data.hasCredentials,
        encrypted: !!data.encrypted,
        lockMode: data.lockMode || "none",
        passphraseLocked: !!data.passphraseLocked,
        locked: !!data.locked,
        unlocked: !!data.unlocked,
        credentialsPath: data.credentialsPath,
        projectId: data.projectId,
        clientEmail: data.clientEmail,
        clientId: data.clientId,
        connected: !!data.connected,
        sampleUsers: data.sampleUsers || [],
        error: data.error || null,
      });
    } catch (err: any) {
      toast.error(err?.message || "Failed to load Google Admin Console status");
    } finally {
      setGoogleLoading(false);
    }
  };

  useEffect(() => {
    if (can("settings", "view")) {
      fetchGoogleConnection();
    }
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || "");
      try {
        const parsed = JSON.parse(content);
        if (!parsed.client_email || !parsed.private_key) {
          toast.error("Invalid Service Account JSON: missing client_email or private_key");
          return;
        }
        setCredentialsJsonText(content);
        toast.success(`Loaded ${file.name} (${parsed.client_email})`);
      } catch {
        toast.error("Selected file is not valid JSON");
      }
    };
    reader.readAsText(file);
  };

  const handleSaveGoogleConnection = async () => {
    setGoogleSaving(true);
    try {
      const res = await api.post("/admin/google-connection", {
        domain: googleConn.domain,
        adminEmail: googleConn.adminEmail,
        credentialsJson: credentialsJsonText.trim() || undefined,
      });
      setCredentialsJsonText("");
      await fetchGoogleConnection();
      if (res.connected) {
        toast.success("Google Admin Console connected & verified!");
      } else {
        toast.warning("Configuration saved, but connection check returned an error.", {
          description: res.error || "Please verify Domain-Wide Delegation scopes.",
        });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to save Google Admin Console settings");
    } finally {
      setGoogleSaving(false);
    }
  };

  const handleTestGoogleConnection = async () => {
    setGoogleTesting(true);
    try {
      const res = await api.post("/admin/google-connection/test", {
        domain: googleConn.domain,
        adminEmail: googleConn.adminEmail,
      });
      setGoogleConn((prev) => ({
        ...prev,
        connected: !!res.connected,
        sampleUsers: res.sampleUsers || [],
        error: res.error || null,
      }));
      if (res.connected) {
        toast.success("Google Admin Console connection successful!");
      } else {
        toast.error("Google Admin Console connection failed", {
          description: res.error || "Check service account delegation",
        });
      }
    } catch (err: any) {
      toast.error(err?.message || "Connection test failed");
    } finally {
      setGoogleTesting(false);
    }
  };

  const handleSyncUsersFromGoogle = async () => {
    setGoogleSyncing(true);
    try {
      const res = await api.post("/admin/existing-users/sync-google", {});
      toast.success(`Synced ${res.synced ?? res.total ?? ""} users from Google Admin Console!`);
      navigate("/admin/users?tab=import");
    } catch (err: any) {
      toast.error(err?.message || "Failed to sync users from Google Admin Console");
    } finally {
      setGoogleSyncing(false);
    }
  };

  const handleUnlockGoogle = async () => {
    if (!unlockPassword.trim()) {
      toast.error("Please enter the Google credentials lock password");
      return;
    }
    setUnlocking(true);
    try {
      const res = await api.post("/admin/google-connection/unlock", { password: unlockPassword });
      setGwsPassphrase(unlockPassword);
      setUnlockPassword("");
      await fetchGoogleConnection();
      if (res.connected) {
        toast.success("Google credentials unlocked for this browser session");
      } else {
        toast.success("Credentials decrypted & unlocked for this session");
      }
    } catch (err: any) {
      toast.error(err?.message || "Invalid lock password");
    } finally {
      setUnlocking(false);
    }
  };

  const handleLockGoogleNow = async () => {
    clearGwsPassphrase();
    await fetchGoogleConnection();
    toast.success("Google credentials locked for this browser session");
  };

  const handleSetLockPassword = async () => {
    if (newLockPassword.length < 8) {
      toast.error("Lock password must be at least 8 characters long");
      return;
    }
    if (newLockPassword !== confirmLockPassword) {
      toast.error("New lock password and confirmation do not match");
      return;
    }
    setSettingLockPassword(true);
    try {
      const existingPass = currentLockPassword || getGwsPassphrase() || undefined;
      await api.post("/admin/google-connection/lock-password", {
        currentPassword: existingPass,
        newPassword: newLockPassword,
      });
      setGwsPassphrase(newLockPassword);
      setCurrentLockPassword("");
      setNewLockPassword("");
      setConfirmLockPassword("");
      await fetchGoogleConnection();
      toast.success("google_credentials.enc is now locked with your new password (key removed from server .env)");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update credentials lock password");
    } finally {
      setSettingLockPassword(false);
    }
  };

  if (!can("settings", "view")) return <Navigate to="/admin/dashboard" replace />;

  return (
    <div className="p-6 space-y-6">
      {/* Unified Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Settings &amp; Configuration
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Centralized control hub for table columns, UI behaviors, admin access, Google Workspace, and platform settings
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-card text-xs text-muted-foreground">
            <Palette className="w-3.5 h-3.5 text-primary" />
            <span>{isDark ? "Dark" : "Light"}</span>
            <ThemeSwitch checked={isDark} onCheckedChange={handleThemeChange} size={9} ariaLabel="Toggle theme" />
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <TabsList className="w-full justify-start h-auto p-1.5 bg-muted/50 border border-border rounded-xl mb-6 flex flex-wrap gap-1">
          {isSuperAdmin && (
            <>
              <TabsTrigger
                value="ui-views"
                className="gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <LayoutGrid className="w-3.5 h-3.5" /> UI &amp; Page Views
              </TabsTrigger>
              <TabsTrigger
                value="portal-users"
                className="gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <Shield className="w-3.5 h-3.5" /> Portal Admins
              </TabsTrigger>
              <TabsTrigger
                value="permissions"
                className="gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Role Permissions
              </TabsTrigger>
              <TabsTrigger
                value="user-rights"
                className="gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <UserCheck className="w-3.5 h-3.5" /> User &amp; GWS Rights
              </TabsTrigger>
            </>
          )}
          <TabsTrigger
            value="google"
            className="gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
          >
            <Cloud className="w-3.5 h-3.5" /> Google Workspace
          </TabsTrigger>
          {isSuperAdmin && (
            <TabsTrigger
              value="platform"
              className="gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <Server className="w-3.5 h-3.5" /> Platform &amp; System
            </TabsTrigger>
          )}
        </TabsList>

        {/* ── 1. UI & Page Views Configuration ────────────────────────────── */}
        {isSuperAdmin && (
          <TabsContent value="ui-views">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              {/* Action Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-primary/25 bg-primary/5">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center text-primary shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">
                      Live Portal View &amp; Column Configuration
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Control which columns, KPI cards, filters, hyperlinks, and warning popups appear across Accounts and Invoices for all admins.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleResetUiDefaults}
                    disabled={savingUi}
                    className="h-8 text-xs gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Defaults
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSaveUiConfig}
                    disabled={savingUi || !uiHasChanges}
                    className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-4"
                  >
                    {savingUi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save UI Configuration
                  </Button>
                </div>
              </div>

              {/* Section A: Accounts Directory (/admin/users) */}
              <Card className="border-border shadow-xs">
                <CardHeader className="pb-4 border-b border-border/60">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <Users className="w-4 h-4 text-primary" />
                        Accounts Directory Page (<code>/admin/users</code>)
                      </CardTitle>
                      <CardDescription className="text-xs mt-0.5">
                        Customize visible columns, top KPI summary strip, filter chips, and what happens when clicking an account name.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] text-muted-foreground font-medium mr-1">Live Column Order:</span>
                      {activeAccountColumns.map((col) => (
                        <Badge key={col} variant="secondary" className="text-[10px] font-semibold">
                          {col}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-5 space-y-6">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                      Table Columns
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      <ConfigToggleRow
                        icon={HardDrive}
                        iconClass="text-indigo-600 bg-indigo-500/10 border-indigo-500/20"
                        title="Storage Usage Column"
                        description="Show storage quota bar, live sync icon, and shared drive bytes"
                        checked={draftUi.accounts.showStorageColumn}
                        onCheckedChange={(v) => updateAccountsUi("showStorageColumn", v)}
                      />
                      <ConfigToggleRow
                        icon={CreditCard}
                        iconClass="text-violet-600 bg-violet-500/10 border-violet-500/20"
                        title="Plan & Renewal Column"
                        description="Show current plan name, Admin badge, and renewal countdown"
                        checked={draftUi.accounts.showPlanRenewalColumn}
                        onCheckedChange={(v) => updateAccountsUi("showPlanRenewalColumn", v)}
                      />
                      <ConfigToggleRow
                        icon={FolderOpen}
                        iconClass="text-blue-600 bg-blue-500/10 border-blue-500/20"
                        title="Shared Drives Column"
                        description="Show per-user Shared Drives count button"
                        checked={draftUi.accounts.showSharedDrivesColumn}
                        onCheckedChange={(v) => updateAccountsUi("showSharedDrivesColumn", v)}
                      />
                      <ConfigToggleRow
                        icon={Paperclip}
                        iconClass="text-emerald-600 bg-emerald-500/10 border-emerald-500/20"
                        title="Invoices & Attachments Column"
                        description="Show attached/total invoice count badge (e.g. 1/3 · 2 missing)"
                        checked={draftUi.accounts.showInvoicesColumn}
                        onCheckedChange={(v) => updateAccountsUi("showInvoicesColumn", v)}
                      />
                      <ConfigToggleRow
                        icon={CalendarClock}
                        iconClass="text-amber-600 bg-amber-500/10 border-amber-500/20"
                        title="Follow-up Column (Default)"
                        description="Show Follow-up status column by default when opening Accounts"
                        checked={draftUi.accounts.showFollowupColumn}
                        onCheckedChange={(v) => updateAccountsUi("showFollowupColumn", v)}
                        badge="Optional"
                      />
                      <ConfigToggleRow
                        icon={CheckCircle2}
                        iconClass="text-emerald-600 bg-emerald-500/10 border-emerald-500/20"
                        title="Status Column"
                        description="Show Active, Suspended, or Pending Deletion account badge"
                        checked={draftUi.accounts.showStatusColumn}
                        onCheckedChange={(v) => updateAccountsUi("showStatusColumn", v)}
                      />
                    </div>
                  </div>

                  <Separator />

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                      KPI Strip, Filters &amp; Click Behavior
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <ConfigToggleRow
                        icon={Receipt}
                        title="Top Invoice & Attachment KPI Strip"
                        description="Display Total Invoices, Attached, and clickable Missing Attachments cards above Accounts"
                        checked={draftUi.accounts.showInvoiceKpiStrip}
                        onCheckedChange={(v) => updateAccountsUi("showInvoiceKpiStrip", v)}
                      />
                      <ConfigToggleRow
                        icon={Paperclip}
                        iconClass="text-amber-600 bg-amber-500/10 border-amber-500/20"
                        title="'Needs Attach' Quick Filter Button"
                        description="Show one-click filter chip for accounts missing invoice PDFs"
                        checked={draftUi.accounts.showNeedsAttachFilter}
                        onCheckedChange={(v) => updateAccountsUi("showNeedsAttachFilter", v)}
                      />
                      <ConfigToggleRow
                        icon={Globe}
                        title="Account Source Filter Dropdown"
                        description="Show All Sources / Distributor / Direct / User Referral filter"
                        checked={draftUi.accounts.showSourceFilter}
                        onCheckedChange={(v) => updateAccountsUi("showSourceFilter", v)}
                      />
                      <ConfigToggleRow
                        icon={CalendarClock}
                        title="Quick 'Show / Hide Follow-up' Button"
                        description="Show toggle button in the Accounts Directory table header"
                        checked={draftUi.accounts.showFollowupToggleBtn}
                        onCheckedChange={(v) => updateAccountsUi("showFollowupToggleBtn", v)}
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 p-4 rounded-xl bg-muted/30 border border-border/60">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold flex items-center gap-1.5">
                          <MousePointerClick className="w-3.5 h-3.5 text-primary" />
                          When Clicking an Account Name / Email
                        </Label>
                        <Select
                          value={draftUi.accounts.accountClickAction}
                          onValueChange={(v) => updateAccountsUi("accountClickAction", v as AccountClickAction)}
                        >
                          <SelectTrigger className="h-9 text-xs bg-background">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="invoices">
                              Open Transactions &amp; Invoices Popup (Recommended)
                            </SelectItem>
                            <SelectItem value="portal">
                              Open User Portal Preview Drawer
                            </SelectItem>
                            <SelectItem value="edit">
                              Open Edit User Profile Modal
                            </SelectItem>
                            <SelectItem value="none">
                              Disabled (Plain Text — Use 3-Dots Menu Only)
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-[11px] text-muted-foreground">
                          Controls what opens immediately when clicking a user's name or email hyperlink.
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Accounts Rows Per Page</Label>
                        <Select
                          value={String(draftUi.accounts.pageSize)}
                          onValueChange={(v) => updateAccountsUi("pageSize", Number(v) || 20)}
                        >
                          <SelectTrigger className="h-9 text-xs bg-background">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="10">10 accounts per page</SelectItem>
                            <SelectItem value="20">20 accounts per page (Default)</SelectItem>
                            <SelectItem value="50">50 accounts per page</SelectItem>
                            <SelectItem value="100">100 accounts per page</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-[11px] text-muted-foreground">
                          Number of accounts displayed on each page of the Accounts Directory.
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Section B & C: Invoices Page + User Transactions Popup */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="border-border shadow-xs">
                  <CardHeader className="pb-4 border-b border-border/60">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-primary" />
                      Invoices Page (<code>/admin/invoices</code>)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Configure KPI cards, grouping, customer links, and deletion safeguards.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-5 space-y-3">
                    <ConfigToggleRow
                      icon={Receipt}
                      title="Show Top KPI Summary Cards"
                      description="Display Total Invoiced, Paid Amount, Zoho Synced, Manual, and Attachments cards"
                      checked={draftUi.invoices.showKpiCards}
                      onCheckedChange={(v) => updateInvoicesUi("showKpiCards", v)}
                    />
                    <ConfigToggleRow
                      icon={CalendarClock}
                      iconClass="text-indigo-600 bg-indigo-500/10 border-indigo-500/20"
                      title="Group by Renewal Year by Default"
                      description="Automatically group invoices under Renewal Year headers on load"
                      checked={draftUi.invoices.defaultGroupByRenewal}
                      onCheckedChange={(v) => updateInvoicesUi("defaultGroupByRenewal", v)}
                    />
                    <ConfigToggleRow
                      icon={MousePointerClick}
                      iconClass="text-blue-600 bg-blue-500/10 border-blue-500/20"
                      title="Clickable Customer Name Hyperlink"
                      description="Clicking a customer opens their full Transactions & Invoices popup"
                      checked={draftUi.invoices.customerClickOpensModal}
                      onCheckedChange={(v) => updateInvoicesUi("customerClickOpensModal", v)}
                    />
                    <ConfigToggleRow
                      icon={AlertTriangle}
                      iconClass="text-amber-600 bg-amber-500/10 border-amber-500/20"
                      title="Delete Warning Confirmation Popup"
                      description="Require 'Are you sure you want to delete?' confirmation before deleting an invoice"
                      checked={draftUi.invoices.confirmBeforeDelete}
                      onCheckedChange={(v) => updateInvoicesUi("confirmBeforeDelete", v)}
                    />
                  </CardContent>
                </Card>

                <Card className="border-border shadow-xs">
                  <CardHeader className="pb-4 border-b border-border/60">
                    <CardTitle className="text-base flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-primary" />
                      Transactions &amp; Invoices Popup
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Configure the per-user Transaction &amp; Invoice History modal.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-5 space-y-3">
                    <ConfigToggleRow
                      icon={Receipt}
                      title="Show Top KPI Summary Cards"
                      description="Display Total Invoices, Total Billed, Total Paid, and Attachments strip"
                      checked={draftUi.transactionsModal.showKpiCards}
                      onCheckedChange={(v) => updateTxModalUi("showKpiCards", v)}
                    />
                    <ConfigToggleRow
                      icon={CalendarClock}
                      iconClass="text-indigo-600 bg-indigo-500/10 border-indigo-500/20"
                      title="Group by Renewal Year by Default"
                      description="Group user invoices by Renewal Year with subtotals on open"
                      checked={draftUi.transactionsModal.defaultGroupByRenewal}
                      onCheckedChange={(v) => updateTxModalUi("defaultGroupByRenewal", v)}
                    />
                    <ConfigToggleRow
                      icon={AlertTriangle}
                      iconClass="text-amber-600 bg-amber-500/10 border-amber-500/20"
                      title="Delete Warning Confirmation Popup"
                      description="Require confirmation warning box before single or bulk invoice deletion"
                      checked={draftUi.transactionsModal.confirmBeforeDelete}
                      onCheckedChange={(v) => updateTxModalUi("confirmBeforeDelete", v)}
                    />
                  </CardContent>
                </Card>
              </div>
            </motion.div>
          </TabsContent>
        )}

        {/* ── 2. Portal Admins (Support & View-Only Accounts) ─────────────── */}
        {isSuperAdmin && (
          <TabsContent value="portal-users">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="border-border shadow-xs">
                <CardContent className="p-6">
                  <PortalUsers embedded />
                </CardContent>
              </Card>
            </motion.div>
          </TabsContent>
        )}

        {/* ── 3. Role Permissions ─────────────────────────────────────────── */}
        {isSuperAdmin && (
          <TabsContent value="permissions">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="border-border shadow-xs">
                <CardContent className="p-6">
                  <RolePermissions embedded />
                </CardContent>
              </Card>
            </motion.div>
          </TabsContent>
        )}

        {/* ── 4. User & Google Workspace Rights ───────────────────────────── */}
        {isSuperAdmin && (
          <TabsContent value="user-rights">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="border-border shadow-xs">
                <CardContent className="p-6">
                  <UserRightsPermissions embedded />
                </CardContent>
              </Card>
            </motion.div>
          </TabsContent>
        )}

        {/* ── 5. Google Workspace Connection ──────────────────────────────── */}
        <TabsContent value="google">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <Card className="bg-surface-1 border-border">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <CardTitle>Google Admin Console Connection</CardTitle>
                    {googleLoading ? (
                      <Badge variant="outline" className="text-xs">Checking...</Badge>
                    ) : googleConn.locked ? (
                      <Badge variant="destructive" className="gap-1">
                        <Lock className="w-3.5 h-3.5" /> Password Locked
                      </Badge>
                    ) : googleConn.connected ? (
                      <Badge className="bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                      </Badge>
                    ) : (
                      <Badge variant="destructive" className="gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Disconnected
                      </Badge>
                    )}
                    {!googleLoading && googleConn.passphraseLocked && !googleConn.locked && (
                      <Badge variant="outline" className="border-amber-500/40 text-amber-500 gap-1">
                        <Unlock className="w-3 h-3" /> Unlocked in Tab
                      </Badge>
                    )}
                  </div>
                  <CardDescription className="mt-1">
                    Connect your Google Workspace domain via Service Account (Domain-Wide Delegation) to sync users, manage Organizational Units, Drive storage, and Gmail settings.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {googleConn.passphraseLocked && !googleConn.locked && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleLockGoogleNow}
                      className="gap-1.5 border-amber-500/40 text-amber-600 hover:bg-amber-500/10"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Lock Now
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleTestGoogleConnection}
                    disabled={googleTesting || googleLoading || !!googleConn.locked}
                    className="gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${googleTesting ? "animate-spin" : ""}`} />
                    {googleTesting ? "Testing..." : "Test Connection"}
                  </Button>
                  {googleConn.connected && !googleConn.locked && (
                    <Button
                      size="sm"
                      onClick={handleSyncUsersFromGoogle}
                      disabled={googleSyncing}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${googleSyncing ? "animate-spin" : ""}`} />
                      {googleSyncing ? "Syncing Users..." : "Sync Users from Google →"}
                    </Button>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {googleConn.hasCredentials && googleConn.locked && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-md bg-amber-500/15 text-amber-500 shrink-0">
                        <Lock className="w-4 h-4" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-sm font-semibold text-foreground">
                          Google Credentials File Is Password-Locked
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          <code>google_credentials.enc</code> is encrypted with AES-256-GCM + PBKDF2-SHA256. Enter your lock password to unlock Google Workspace actions in this browser session.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Input
                          type={showUnlockPassword ? "text" : "password"}
                          value={unlockPassword}
                          onChange={(e) => setUnlockPassword(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleUnlockGoogle();
                          }}
                          placeholder="Enter Google credentials lock password..."
                          className="pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowUnlockPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                          aria-label={showUnlockPassword ? "Hide password" : "Show password"}
                        >
                          {showUnlockPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <Button
                        onClick={handleUnlockGoogle}
                        disabled={unlocking || !unlockPassword.trim()}
                        className="gap-1.5"
                      >
                        <Unlock className="w-4 h-4" />
                        {unlocking ? "Unlocking..." : "Unlock Credentials"}
                      </Button>
                    </div>
                  </div>
                )}

                {googleConn.hasCredentials && !googleConn.locked && (
                  <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-2 text-xs">
                    <div className="font-semibold text-foreground flex items-center justify-between">
                      <span>Active Service Account Credentials</span>
                      <span className="text-emerald-500 font-mono">{googleConn.projectId || "Loaded"}</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-muted-foreground pt-1">
                      <div>
                        <span className="block text-[11px] uppercase tracking-wider opacity-70">Service Account Email</span>
                        <div className="flex items-center gap-1.5 mt-0.5 font-mono text-foreground break-all">
                          <span>{googleConn.clientEmail || "—"}</span>
                          {googleConn.clientEmail && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(googleConn.clientEmail || "");
                                toast.success("Copied Service Account Email");
                              }}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="block text-[11px] uppercase tracking-wider opacity-70">OAuth2 Client ID (for Domain-Wide Delegation)</span>
                        <div className="flex items-center gap-1.5 mt-0.5 font-mono text-foreground">
                          <span>{googleConn.clientId || "—"}</span>
                          {googleConn.clientId && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(googleConn.clientId || "");
                                toast.success("Copied Client ID");
                              }}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    {googleConn.connected && googleConn.sampleUsers && googleConn.sampleUsers.length > 0 && (
                      <div className="pt-2 border-t border-border/60">
                        <span className="text-[11px] uppercase tracking-wider opacity-70 block mb-1">Verified Directory Access (Sample Accounts):</span>
                        <div className="flex flex-wrap gap-1.5">
                          {googleConn.sampleUsers.map((u) => (
                            <Badge key={u} variant="secondary" className="font-mono text-[11px]">{u}</Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {!googleConn.connected && googleConn.error && (
                      <div className="pt-2 border-t border-destructive/30 text-destructive font-mono text-xs">
                        Error: {googleConn.error}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="gwsDomain">Google Workspace Domain</Label>
                    <Input
                      id="gwsDomain"
                      placeholder="webmydrive.com"
                      value={googleConn.domain}
                      onChange={(e) => setGoogleConn((prev) => ({ ...prev, domain: e.target.value }))}
                    />
                    <p className="text-xs text-muted-foreground">
                      Primary domain in your Google Admin Console (e.g., <code>webmydrive.com</code>).
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="gwsAdminEmail">Delegated SuperAdmin Email</Label>
                    <Input
                      id="gwsAdminEmail"
                      type="email"
                      placeholder="admin@webmydrive.com"
                      value={googleConn.adminEmail}
                      onChange={(e) => setGoogleConn((prev) => ({ ...prev, adminEmail: e.target.value }))}
                    />
                    <p className="text-xs text-muted-foreground">
                      Google Workspace SuperAdmin account that the Service Account impersonates.
                    </p>
                  </div>
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <Label>Service Account Key (<code>credentials.json</code>)</Label>
                      <p className="text-xs text-muted-foreground">
                        Leave blank to keep the existing key, or upload/paste a new Google Cloud Service Account JSON key.
                      </p>
                    </div>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border border-border bg-background hover:bg-muted transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      Upload JSON File
                      <input
                        type="file"
                        accept=".json,application/json"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <textarea
                    rows={5}
                    value={credentialsJsonText}
                    onChange={(e) => setCredentialsJsonText(e.target.value)}
                    placeholder='Paste Service Account JSON here (optional if already configured)... {"type": "service_account", "project_id": "...", ...}'
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <a
                    href="https://admin.google.com/ac/owl/domainwidedelegation"
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                  >
                    Open Google Admin Domain-Wide Delegation <ExternalLink className="w-3 h-3" />
                  </a>

                  <Button
                    onClick={handleSaveGoogleConnection}
                    disabled={googleSaving}
                    className="bg-primary hover:bg-primary/90 text-primary-foreground gap-2"
                  >
                    <Save className="w-4 h-4" />
                    {googleSaving ? "Connecting & Saving..." : "Save & Connect Google Admin Console"}
                  </Button>
                </div>

                {isSuperAdmin && googleConn.hasCredentials && !googleConn.locked && (
                  <>
                    <Separator />
                    <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-4">
                      <div className="flex items-start gap-3">
                        <KeyRound className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                        <div>
                          <h4 className="text-sm font-semibold text-foreground">
                            {googleConn.passphraseLocked ? "Change Credentials Lock Password" : "Lock Credentials File with a Password"}
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            Encrypts <code>google_credentials.enc</code> with your secret password (PBKDF2-SHA256 + AES-256-GCM) and removes <code>GOOGLE_CREDENTIALS_KEY</code> from server <code>.env</code>.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {googleConn.passphraseLocked && (
                          <div className="space-y-1.5">
                            <Label htmlFor="currentLockPw" className="text-xs">Current Lock Password</Label>
                            <Input
                              id="currentLockPw"
                              type="password"
                              value={currentLockPassword}
                              onChange={(e) => setCurrentLockPassword(e.target.value)}
                              placeholder="Optional if unlocked"
                            />
                          </div>
                        )}
                        <div className="space-y-1.5">
                          <Label htmlFor="newLockPw" className="text-xs">New Lock Password (min 8 chars)</Label>
                          <Input
                            id="newLockPw"
                            type="password"
                            value={newLockPassword}
                            onChange={(e) => setNewLockPassword(e.target.value)}
                            placeholder="Enter strong password"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="confirmLockPw" className="text-xs">Confirm New Password</Label>
                          <Input
                            id="confirmLockPw"
                            type="password"
                            value={confirmLockPassword}
                            onChange={(e) => setConfirmLockPassword(e.target.value)}
                            placeholder="Re-enter password"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={handleSetLockPassword}
                          disabled={settingLockPassword || !newLockPassword || !confirmLockPassword}
                          className="gap-1.5"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          {settingLockPassword ? "Updating Lock..." : googleConn.passphraseLocked ? "Update Lock Password" : "Enable Password Lock"}
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </TabsContent>

        {/* ── 6. Platform, Features, Billing & System Limits ──────────────── */}
        {isSuperAdmin && (
          <TabsContent value="platform">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="flex items-center justify-between gap-3 p-4 rounded-xl border border-border bg-card">
                <div>
                  <h2 className="text-sm font-bold text-foreground">Platform, Feature Flags &amp; System Limits</h2>
                  <p className="text-xs text-muted-foreground">
                    Persisted in the central <code>AdminConfig</code> store across all portals.
                  </p>
                </div>
                <Button
                  onClick={handleSavePlatform}
                  disabled={savingPlatform}
                  size="sm"
                  className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-4"
                >
                  {savingPlatform ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Platform Settings
                </Button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Identity & Localization */}
                <Card className="bg-surface-1 border-border">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Globe className="w-4 h-4 text-primary" /> Platform Identity &amp; Localization
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Brand details, default currency, and regional formatting.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-1.5">
                      <Label htmlFor="siteName" className="text-xs">Site Name</Label>
                      <Input
                        id="siteName"
                        value={platformConfig.general.siteName}
                        onChange={(e) =>
                          setPlatformConfig((prev) => ({
                            ...prev,
                            general: { ...prev.general, siteName: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="supportEmail" className="text-xs">Support Email</Label>
                      <Input
                        id="supportEmail"
                        type="email"
                        value={platformConfig.general.supportEmail}
                        onChange={(e) =>
                          setPlatformConfig((prev) => ({
                            ...prev,
                            general: { ...prev.general, supportEmail: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Default Currency</Label>
                        <Select
                          value={platformConfig.general.currency}
                          onValueChange={(v) =>
                            setPlatformConfig((prev) => ({
                              ...prev,
                              general: { ...prev.general, currency: v },
                            }))
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="INR">INR (₹)</SelectItem>
                            <SelectItem value="USD">USD ($)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Locale</Label>
                        <Select
                          value={platformConfig.general.locale}
                          onValueChange={(v) =>
                            setPlatformConfig((prev) => ({
                              ...prev,
                              general: { ...prev.general, locale: v },
                            }))
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="en-IN">English (India)</SelectItem>
                            <SelectItem value="en-US">English (US)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Feature Flags */}
                <Card className="bg-surface-1 border-border">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-primary" /> Global Feature Flags
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Enable or disable major platform capabilities in real time.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {Object.entries(FEATURE_DESCRIPTIONS).map(([key, meta]) => {
                      const enabled = Boolean(platformConfig.features[key]);
                      return (
                        <ConfigToggleRow
                          key={key}
                          icon={Cpu}
                          iconClass={
                            key === "MAINTENANCE_MODE"
                              ? "text-amber-600 bg-amber-500/10 border-amber-500/20"
                              : "text-primary bg-primary/10 border-primary/20"
                          }
                          title={meta.label}
                          description={meta.description}
                          checked={enabled}
                          onCheckedChange={(val) =>
                            setPlatformConfig((prev) => ({
                              ...prev,
                              features: { ...prev.features, [key]: val },
                            }))
                          }
                        />
                      );
                    })}
                  </CardContent>
                </Card>
              </div>

              {/* Payment Gateway & Rate Limits */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="bg-surface-1 border-border">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-primary" /> Billing &amp; Payment Gateway
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Active payment processor and automated Zoho Books invoicing route.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Active Gateway Route</Label>
                      <Select
                        value={platformConfig.gateways.activeGateway}
                        onValueChange={(v) =>
                          setPlatformConfig((prev) => ({
                            ...prev,
                            gateways: { ...prev.gateways, activeGateway: v as "primary" | "backup" },
                          }))
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="primary">Zoho Payments / Razorpay (Primary)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="rounded-xl border border-border p-3.5 bg-muted/20 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-foreground">
                          Primary: {platformConfig.gateways.primary}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          UPI, Credit/Debit Cards, NetBanking + Automated GST Invoice
                        </p>
                      </div>
                      <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 text-[10px] uppercase">
                        {platformConfig.gateways.primaryStatus}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-surface-1 border-border">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Server className="w-4 h-4 text-primary" /> Google API &amp; Sync Throttling
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Control Google Workspace Directory &amp; Drive API concurrency.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Google API Sleep (ms)</Label>
                        <Input
                          type="number"
                          className="h-9 text-xs"
                          value={platformConfig.limits.sleepInterval}
                          onChange={(e) =>
                            setPlatformConfig((prev) => ({
                              ...prev,
                              limits: { ...prev.limits, sleepInterval: parseInt(e.target.value) || 0 },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Burst Limit</Label>
                        <Input
                          type="number"
                          className="h-9 text-xs"
                          value={platformConfig.limits.burstLimit}
                          onChange={(e) =>
                            setPlatformConfig((prev) => ({
                              ...prev,
                              limits: { ...prev.limits, burstLimit: parseInt(e.target.value) || 0 },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Sync Concurrency</Label>
                        <Select
                          value={String(platformConfig.limits.syncConcurrency)}
                          onValueChange={(v) =>
                            setPlatformConfig((prev) => ({
                              ...prev,
                              limits: { ...prev.limits, syncConcurrency: parseInt(v) || 1 },
                            }))
                          }
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">1 (Safest)</SelectItem>
                            <SelectItem value="3">3 (Balanced)</SelectItem>
                            <SelectItem value="5">5 (High Load)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Username Check / Min</Label>
                        <Input
                          type="number"
                          className="h-9 text-xs"
                          value={platformConfig.limits.availabilityCheckLimit}
                          onChange={(e) =>
                            setPlatformConfig((prev) => ({
                              ...prev,
                              limits: { ...prev.limits, availabilityCheckLimit: parseInt(e.target.value) || 0 },
                            }))
                          }
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </motion.div>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
