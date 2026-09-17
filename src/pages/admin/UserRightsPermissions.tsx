import { useEffect, useState, useMemo } from "react";
import {
  Edit2, ArrowRightLeft, AtSign, Lock, ShieldAlert,
  KeyRound, Trash2, FolderOpen, UserX, LogOut, Shield,
  RefreshCw, Grid, HardDrive, Gift, Wallet, Save,
  Loader2, CheckSquare, Square
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface UserRightsConfig {
  // 12 User Actions (from Admin Users `···` Menu)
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
}

const DEFAULT_RIGHTS: UserRightsConfig = {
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
};

interface RightItem {
  key: keyof UserRightsConfig;
  title: string;
  icon: any;
  iconColor: string;
}

const USER_ACTIONS: RightItem[] = [
  { key: "canEditProfile", title: "Edit Profile", icon: Edit2, iconColor: "text-blue-500" },
  { key: "canRenameId", title: "Rename ID", icon: ArrowRightLeft, iconColor: "text-amber-500" },
  { key: "canManageAliases", title: "Manage Aliases", icon: AtSign, iconColor: "text-blue-500" },
  { key: "canSetNewPassword", title: "Set New Password", icon: Lock, iconColor: "text-muted-foreground" },
  { key: "canGenerateResetLink", title: "Generate Reset Link", icon: ShieldAlert, iconColor: "text-muted-foreground" },
  { key: "canManage2FABackupCodes", title: "2FA Backup Codes", icon: KeyRound, iconColor: "text-blue-600" },
  { key: "canDriveBinRecovery", title: "Drive Bin Recovery", icon: Trash2, iconColor: "text-amber-600" },
  { key: "canManageSendAs", title: "Send-As Addresses", icon: AtSign, iconColor: "text-indigo-600" },
  { key: "canManageSharedDrives", title: "Shared Drives & Storage", icon: FolderOpen, iconColor: "text-emerald-600" },
  { key: "canSuspendUser", title: "Suspend User", icon: UserX, iconColor: "text-amber-600" },
  { key: "canForceLogout", title: "Force Logout", icon: LogOut, iconColor: "text-muted-foreground" },
  { key: "canDeleteUser", title: "Delete User", icon: Trash2, iconColor: "text-red-500" },
];

const PORTAL_FEATURES: RightItem[] = [
  { key: "canManage2FA", title: "2-Factor Authentication (2FA)", icon: Shield, iconColor: "text-emerald-500" },
  { key: "canRefreshStorage", title: "Live Storage Refresh", icon: RefreshCw, iconColor: "text-sky-500" },
  { key: "canAccessWorkspaceApps", title: "Workspace 9-App Launcher", icon: Grid, iconColor: "text-blue-600" },
  { key: "canAccessDriveShortcuts", title: "Drive Quick Shortcuts", icon: HardDrive, iconColor: "text-purple-600" },
  { key: "canAccessReferrals", title: "Referrals & Vanity Codes", icon: Gift, iconColor: "text-pink-500" },
  { key: "canEarnCommissions", title: "Wallet Commissions", icon: Wallet, iconColor: "text-emerald-600" },
];

export default function UserRightsPermissions() {
  const [rights, setRights] = useState<UserRightsConfig>(DEFAULT_RIGHTS);
  const [initialRights, setInitialRights] = useState<UserRightsConfig>(DEFAULT_RIGHTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchRights();
  }, []);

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
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <h1 className="text-xl font-bold text-foreground">User Rights</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Select the rights and features enabled for users.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAll(true)}
            className="h-8 text-xs px-2.5 gap-1 border-border"
          >
            <CheckSquare className="w-3.5 h-3.5 text-emerald-500" /> Select All
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAll(false)}
            className="h-8 text-xs px-2.5 gap-1 border-border"
          >
            <Square className="w-3.5 h-3.5 text-muted-foreground" /> Deselect All
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || !hasChanges}
            size="sm"
            className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold ml-1"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save
          </Button>
        </div>
      </div>

      {/* Section 1: User Actions */}
      <Card className="border-border shadow-xs">
        <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
          <CardTitle className="text-sm font-semibold text-foreground flex items-center justify-between">
            <span>User Actions</span>
            <span className="text-xs font-normal text-muted-foreground">
              {USER_ACTIONS.filter((r) => rights[r.key]).length} / {USER_ACTIONS.length} selected
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
            {USER_ACTIONS.map((item) => {
              const isChecked = Boolean(rights[item.key]);
              const Icon = item.icon;

              return (
                <label
                  key={item.key}
                  className={cn(
                    "flex items-center gap-2.5 p-2 rounded-md cursor-pointer select-none transition-colors border",
                    isChecked
                      ? "bg-card hover:bg-muted/40 border-border/80"
                      : "bg-muted/15 border-transparent opacity-60 hover:opacity-100"
                  )}
                >
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={() => toggle(item.key)}
                  />
                  <Icon className={cn("w-4 h-4 shrink-0", item.iconColor)} />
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
        <CardHeader className="py-3 px-4 border-b border-border bg-muted/20">
          <CardTitle className="text-sm font-semibold text-foreground flex items-center justify-between">
            <span>Portal &amp; Self-Service</span>
            <span className="text-xs font-normal text-muted-foreground">
              {PORTAL_FEATURES.filter((r) => rights[r.key]).length} / {PORTAL_FEATURES.length} selected
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
            {PORTAL_FEATURES.map((item) => {
              const isChecked = Boolean(rights[item.key]);
              const Icon = item.icon;

              return (
                <label
                  key={item.key}
                  className={cn(
                    "flex items-center gap-2.5 p-2 rounded-md cursor-pointer select-none transition-colors border",
                    isChecked
                      ? "bg-card hover:bg-muted/40 border-border/80"
                      : "bg-muted/15 border-transparent opacity-60 hover:opacity-100"
                  )}
                >
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={() => toggle(item.key)}
                  />
                  <Icon className={cn("w-4 h-4 shrink-0", item.iconColor)} />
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
