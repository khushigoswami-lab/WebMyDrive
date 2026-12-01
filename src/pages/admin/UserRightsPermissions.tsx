import { useEffect, useState, useMemo } from "react";
import { Navigate } from "react-router-dom";
import {
  Edit2, ArrowRightLeft, AtSign, Lock, ShieldAlert,
  KeyRound, Trash2, FolderOpen, UserX, LogOut, Shield,
  RefreshCw, Grid, HardDrive, Gift, Wallet, Save,
  Loader2, CheckSquare, Square, UserPlus, Cloud,
  Forward, Layers, Settings2, Ban, Paperclip, Users, Monitor
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface UserRightsConfig {
  // Google Workspace Master & Granular Controls
  googleWorkspaceMasterEnabled: boolean;
  canCreateGoogleUser: boolean;
  canDeleteGoogleUser: boolean;
  canSuspendGoogleUser: boolean;
  canMoveGoogleOrgUnit: boolean;
  canSyncGoogleWorkspace: boolean;
  canManageGoogleForwarding: boolean;
  canConfigureGoogleConnection: boolean;

  // User Actions (from Admin Users `···` Menu)
  canEditProfile: boolean;
  canRenameId: boolean;
  canManageAliases: boolean;
  canSetNewPassword: boolean;
  canGenerateResetLink: boolean;
  canManage2FABackupCodes: boolean;
  canDriveBinRecovery: boolean;
  canManageSendAs: boolean;
  canManageSharedDrives: boolean;
  canSuspendUser: boolean;
  canForceLogout: boolean;
  canDeleteUser: boolean;

  // Portal Features & Self-Service
  canManage2FA: boolean;
  canChangePassword: boolean;
  canManageSessions: boolean;
  canManageForwarding: boolean;
  canRefreshStorage: boolean;
  canAccessWorkspaceApps: boolean;
  canAccessDriveShortcuts: boolean;
  canManageDomainUsers: boolean;
  canAccessReferrals: boolean;
  canEarnCommissions: boolean;
  canAttachInvoices?: boolean;
}

const DEFAULT_RIGHTS: UserRightsConfig = {
  googleWorkspaceMasterEnabled: true,
  canCreateGoogleUser: true,
  canDeleteGoogleUser: true,
  canSuspendGoogleUser: true,
  canMoveGoogleOrgUnit: true,
  canSyncGoogleWorkspace: true,
  canManageGoogleForwarding: true,
  canConfigureGoogleConnection: true,

  canEditProfile: true,
  canRenameId: true,
  canManageAliases: true,
  canSetNewPassword: true,
  canGenerateResetLink: true,
  canManage2FABackupCodes: true,
  canDriveBinRecovery: true,
  canManageSendAs: true,
  canManageSharedDrives: true,
  canSuspendUser: true,
  canForceLogout: true,
  canDeleteUser: true,

  canManage2FA: true,
  canChangePassword: true,
  canManageSessions: true,
  canManageForwarding: true,
  canRefreshStorage: true,
  canAccessWorkspaceApps: true,
  canAccessDriveShortcuts: true,
  canManageDomainUsers: true,
  canAccessReferrals: true,
  canEarnCommissions: true,
  canAttachInvoices: true,
};

interface RightItem {
  key: keyof UserRightsConfig;
  title: string;
  icon: any;
  iconColor: string;
}

const GOOGLE_WORKSPACE_RIGHTS: RightItem[] = [
  { key: "canCreateGoogleUser", title: "Create / Provision Google User", icon: UserPlus, iconColor: "text-emerald-600" },
  { key: "canSuspendGoogleUser", title: "Suspend / Unsuspend Google User", icon: Ban, iconColor: "text-amber-600" },
  { key: "canDeleteGoogleUser", title: "Delete / Reactivate Google User", icon: Trash2, iconColor: "text-red-500" },
  { key: "canRenameId", title: "Rename Primary Workspace Email", icon: ArrowRightLeft, iconColor: "text-amber-500" },
  { key: "canManageAliases", title: "Manage Email Aliases", icon: AtSign, iconColor: "text-blue-500" },
  { key: "canSetNewPassword", title: "Set / Sync Google Password", icon: Lock, iconColor: "text-foreground" },
  { key: "canGenerateResetLink", title: "Send Password Reset Link", icon: ShieldAlert, iconColor: "text-foreground" },
  { key: "canMoveGoogleOrgUnit", title: "Change Plan / Move Org Unit", icon: Layers, iconColor: "text-violet-600" },
  { key: "canManage2FABackupCodes", title: "2FA Backup Codes", icon: KeyRound, iconColor: "text-blue-600" },
  { key: "canForceLogout", title: "Force Google Sign-Out", icon: LogOut, iconColor: "text-muted-foreground" },
  { key: "canDriveBinRecovery", title: "Drive Bin Recovery", icon: Trash2, iconColor: "text-amber-600" },
  { key: "canManageSendAs", title: "Gmail Send-As Addresses", icon: AtSign, iconColor: "text-indigo-600" },
  { key: "canManageSharedDrives", title: "Shared Drives & Members", icon: FolderOpen, iconColor: "text-emerald-600" },
  { key: "canManageGoogleForwarding", title: "Email Forwarding & CC/BCC", icon: Forward, iconColor: "text-emerald-600" },
  { key: "canSyncGoogleWorkspace", title: "Sync Directory & Live Storage", icon: RefreshCw, iconColor: "text-sky-600" },
  { key: "canConfigureGoogleConnection", title: "Configure Google Connection", icon: Settings2, iconColor: "text-slate-600" },
];

const USER_ACTIONS: RightItem[] = [
  { key: "canEditProfile", title: "Edit Profile", icon: Edit2, iconColor: "text-blue-500" },
  { key: "canSuspendUser", title: "Portal Account Suspend", icon: UserX, iconColor: "text-amber-600" },
  { key: "canDeleteUser", title: "Portal Account Delete", icon: Trash2, iconColor: "text-red-500" },
  { key: "canAttachInvoices", title: "Attach Invoice Files", icon: Paperclip, iconColor: "text-emerald-600" },
];

const PORTAL_FEATURES: RightItem[] = [
  { key: "canManage2FA", title: "2-Factor Authentication (2FA)", icon: Shield, iconColor: "text-emerald-500" },
  { key: "canChangePassword", title: "Self-Service Change Password", icon: Lock, iconColor: "text-blue-500" },
  { key: "canManageSessions", title: "Self-Service Session Management", icon: Monitor, iconColor: "text-indigo-500" },
  { key: "canManageForwarding", title: "Self-Service Email Forwarding", icon: Forward, iconColor: "text-emerald-600" },
  { key: "canRefreshStorage", title: "Live Storage Refresh", icon: RefreshCw, iconColor: "text-sky-500" },
  { key: "canAccessWorkspaceApps", title: "Workspace 9-App Launcher", icon: Grid, iconColor: "text-blue-600" },
  { key: "canAccessDriveShortcuts", title: "Drive Quick Shortcuts", icon: HardDrive, iconColor: "text-purple-600" },
  { key: "canManageDomainUsers", title: "Manage Domain Users", icon: Users, iconColor: "text-violet-600" },
  { key: "canAccessReferrals", title: "Referrals & Vanity Codes", icon: Gift, iconColor: "text-pink-500" },
  { key: "canEarnCommissions", title: "Wallet Commissions", icon: Wallet, iconColor: "text-emerald-600" },
];

export default function UserRightsPermissions({ embedded = false }: { embedded?: boolean }) {
  const { user } = useUser();
  const isSuperAdmin = (user?.role ?? "").toUpperCase() === "SUPERADMIN";

  const [rights, setRights] = useState<UserRightsConfig>(DEFAULT_RIGHTS);
  const [initialRights, setInitialRights] = useState<UserRightsConfig>(DEFAULT_RIGHTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isSuperAdmin) {
      fetchRights();
    }
  }, [isSuperAdmin]);

  const fetchRights = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/config?type=USER_RIGHTS_SETTINGS");
      if (res && typeof res === "object" && !res.error) {
        setRights({ ...DEFAULT_RIGHTS, ...res });
        setInitialRights({ ...DEFAULT_RIGHTS, ...res });
      }
    } catch {
      toast.error("Failed to load user rights");
    } finally {
      setLoading(false);
    }
  };

  const hasChanges = useMemo(() => {
    return JSON.stringify(rights) !== JSON.stringify(initialRights);
  }, [rights, initialRights]);

  if (!isSuperAdmin) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const toggle = (key: keyof UserRightsConfig) => {
    setRights((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAll = (val: boolean) => {
    const updated = { ...rights };
    (Object.keys(DEFAULT_RIGHTS) as (keyof UserRightsConfig)[]).forEach((k) => {
      updated[k] = val;
    });
    setRights(updated);
  };

  const setAllGoogleWorkspace = (val: boolean) => {
    setRights((prev) => {
      const updated = { ...prev, googleWorkspaceMasterEnabled: val };
      GOOGLE_WORKSPACE_RIGHTS.forEach((item) => {
        updated[item.key] = val;
      });
      return updated;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.post("/admin/config", {
        type: "USER_RIGHTS_SETTINGS",
        data: rights,
      });
      setInitialRights({ ...rights });
      toast.success("User rights saved successfully");
    } catch (e: any) {
      toast.error(e.message || "Failed to save rights");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[300px] gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
        <span className="text-xs text-muted-foreground">Loading rights...</span>
      </div>
    );
  }

  return (
    <div className={cn("w-full space-y-6", !embedded && "p-6")}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <h2 className={embedded ? "text-lg font-bold text-foreground tracking-tight" : "text-2xl font-bold text-foreground tracking-tight"}>User Rights &amp; Permissions</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Configure enabled capabilities and actions for users across the platform.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAll(true)}
            className="h-8 text-xs px-3 gap-1.5 border-border hover:bg-muted/50"
          >
            <CheckSquare className="w-3.5 h-3.5 text-emerald-500" /> Select All
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAll(false)}
            className="h-8 text-xs px-3 gap-1.5 border-border hover:bg-muted/50"
          >
            <Square className="w-3.5 h-3.5 text-muted-foreground" /> Deselect All
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || !hasChanges}
            size="sm"
            className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-4 shadow-xs"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Changes
          </Button>
        </div>
      </div>

      {/* Section 1: Google Workspace Master & Granular Rights */}
      <Card className="border-border shadow-xs">
        <CardHeader className="py-3.5 px-5 border-b border-border bg-muted/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm font-semibold text-foreground">
                    Google Workspace Rights (Superadmin Control)
                  </CardTitle>
                  <Badge variant={rights.googleWorkspaceMasterEnabled ? "default" : "secondary"} className="text-[10px]">
                    {rights.googleWorkspaceMasterEnabled ? "Enabled" : "Master Disabled"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Enable or disable create, suspend, delete, and all Google Workspace admin controls.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-background">
                <span className="text-xs font-medium text-foreground">Master Switch</span>
                <Switch
                  checked={Boolean(rights.googleWorkspaceMasterEnabled)}
                  onCheckedChange={(checked) => setRights((prev) => ({ ...prev, googleWorkspaceMasterEnabled: Boolean(checked) }))}
                />
              </div>
              <Button variant="outline" size="sm" onClick={() => setAllGoogleWorkspace(true)} className="h-8 text-xs px-2.5">
                Enable All
              </Button>
              <Button variant="outline" size="sm" onClick={() => setAllGoogleWorkspace(false)} className="h-8 text-xs px-2.5">
                Disable All
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 space-y-3">
          {!rights.googleWorkspaceMasterEnabled && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300">
              Master switch is OFF: all Google Workspace operations below are disabled for support admins (only SUPERADMIN bypasses).
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {GOOGLE_WORKSPACE_RIGHTS.map((item) => {
              const isChecked = Boolean(rights[item.key]);
              const Icon = item.icon;

              return (
                <label
                  key={item.key}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg cursor-pointer select-none transition-all border",
                    isChecked && rights.googleWorkspaceMasterEnabled
                      ? "bg-card hover:bg-muted/40 border-border shadow-2xs hover:border-primary/40"
                      : "bg-muted/15 border-transparent opacity-60 hover:opacity-100 hover:border-border"
                  )}
                >
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={() => toggle(item.key)}
                  />
                  <div className="w-7 h-7 rounded-md bg-muted/60 border border-border flex items-center justify-center shrink-0">
                    <Icon className={cn("w-3.5 h-3.5", item.iconColor)} />
                  </div>
                  <span className="text-xs font-medium text-foreground truncate">
                    {item.title}
                  </span>
                </label>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Section 2: User Actions */}
      <Card className="border-border shadow-xs">
        <CardHeader className="py-3 px-5 border-b border-border bg-muted/20">
          <CardTitle className="text-sm font-semibold text-foreground flex items-center justify-between">
            <span>Portal User Actions</span>
            <span className="text-xs font-normal text-muted-foreground">
              {USER_ACTIONS.filter((r) => rights[r.key]).length} / {USER_ACTIONS.length} selected
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {USER_ACTIONS.map((item) => {
              const isChecked = Boolean(rights[item.key]);
              const Icon = item.icon;

              return (
                <label
                  key={item.key}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg cursor-pointer select-none transition-all border",
                    isChecked
                      ? "bg-card hover:bg-muted/40 border-border shadow-2xs hover:border-primary/40"
                      : "bg-muted/15 border-transparent opacity-60 hover:opacity-100 hover:border-border"
                  )}
                >
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={() => toggle(item.key)}
                  />
                  <div className="w-7 h-7 rounded-md bg-muted/60 border border-border flex items-center justify-center shrink-0">
                    <Icon className={cn("w-3.5 h-3.5", item.iconColor)} />
                  </div>
                  <span className="text-xs font-medium text-foreground truncate">
                    {item.title}
                  </span>
                </label>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Portal & Self-Service */}
      <Card className="border-border shadow-xs">
        <CardHeader className="py-3 px-5 border-b border-border bg-muted/20">
          <CardTitle className="text-sm font-semibold text-foreground flex items-center justify-between">
            <span>Portal &amp; Self-Service</span>
            <span className="text-xs font-normal text-muted-foreground">
              {PORTAL_FEATURES.filter((r) => rights[r.key]).length} / {PORTAL_FEATURES.length} selected
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {PORTAL_FEATURES.map((item) => {
              const isChecked = Boolean(rights[item.key]);
              const Icon = item.icon;

              return (
                <label
                  key={item.key}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg cursor-pointer select-none transition-all border",
                    isChecked
                      ? "bg-card hover:bg-muted/40 border-border shadow-2xs hover:border-primary/40"
                      : "bg-muted/15 border-transparent opacity-60 hover:opacity-100 hover:border-border"
                  )}
                >
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={() => toggle(item.key)}
                  />
                  <div className="w-7 h-7 rounded-md bg-muted/60 border border-border flex items-center justify-center shrink-0">
                    <Icon className={cn("w-3.5 h-3.5", item.iconColor)} />
                  </div>
                  <span className="text-xs font-medium text-foreground truncate">
                    {item.title}
                  </span>
                </label>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
