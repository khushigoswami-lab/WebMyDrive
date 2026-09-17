import { useEffect, useState, useMemo } from "react";
import {
  Edit2, ArrowRightLeft, AtSign, Lock, ShieldAlert,
  KeyRound, Trash2, FolderOpen, UserX, LogOut, Shield,
  RefreshCw, Grid, HardDrive, Gift, Wallet, Save,
  Loader2, CheckSquare, Square, RotateCcw, Search
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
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

interface RightRow {
  key: keyof UserRightsConfig;
  title: string;
  description: string;
  icon: any;
  iconColor: string;
}

const DROPDOWN_ACTIONS: RightRow[] = [
  {
    key: "canEditProfile",
    title: "Edit Profile",
    description: "Allow modifying user profile names, department, and contact info",
    icon: Edit2,
    iconColor: "text-blue-500",
  },
  {
    key: "canRenameId",
    title: "Rename ID",
    description: "Allow renaming user's primary login email address (@domain.com)",
    icon: ArrowRightLeft,
    iconColor: "text-amber-500",
  },
  {
    key: "canManageAliases",
    title: "Manage Aliases",
    description: "Allow adding, viewing, and deleting alternate email aliases",
    icon: AtSign,
    iconColor: "text-blue-500",
  },
  {
    key: "canSetNewPassword",
    title: "Set New Password",
    description: "Allow directly setting and overwriting a user's account password",
    icon: Lock,
    iconColor: "text-gray-700 dark:text-gray-300",
  },
  {
    key: "canGenerateResetLink",
    title: "Generate Reset Link",
    description: "Allow generating and sending temporary password reset links",
    icon: ShieldAlert,
    iconColor: "text-gray-700 dark:text-gray-300",
  },
  {
    key: "canManage2FABackupCodes",
    title: "2FA Backup Codes",
    description: "Allow viewing, printing, and downloading 2-Step Verification backup codes",
    icon: KeyRound,
    iconColor: "text-blue-600",
  },
  {
    key: "canDriveBinRecovery",
    title: "Drive Bin Recovery",
    description: "Allow searching and recovering deleted files from user's Google Drive trash",
    icon: Trash2,
    iconColor: "text-amber-600",
  },
  {
    key: "canManageSendAs",
    title: "Send-As Addresses",
    description: "Allow configuring custom Gmail outbound send-as addresses",
    icon: AtSign,
    iconColor: "text-indigo-600",
  },
  {
    key: "canManageSharedDrives",
    title: "Shared Drives & Storage",
    description: "Allow inspecting Google Shared Drives, storage quotas, and member access",
    icon: FolderOpen,
    iconColor: "text-emerald-600",
  },
  {
    key: "canSuspendUser",
    title: "Suspend User",
    description: "Allow suspending or unsuspending accounts to control Google login access",
    icon: UserX,
    iconColor: "text-amber-600",
  },
  {
    key: "canForceLogout",
    title: "Force Logout",
    description: "Allow instantly logging out all active user sessions and devices",
    icon: LogOut,
    iconColor: "text-gray-700 dark:text-gray-300",
  },
  {
    key: "canDeleteUser",
    title: "Delete User",
    description: "Allow permanently deleting user accounts and clearing data",
    icon: Trash2,
    iconColor: "text-red-500",
  },
];

const PORTAL_FEATURES: RightRow[] = [
  {
    key: "canManage2FA",
    title: "2-Factor Authentication (2FA)",
    description: "Allow users to start and stop 2-Step Verification from their dashboard",
    icon: Shield,
    iconColor: "text-emerald-500",
  },
  {
    key: "canRefreshStorage",
    title: "Live Storage Refresh",
    description: "Allow users to manually query live Google Drive storage usage (3/day)",
    icon: RefreshCw,
    iconColor: "text-sky-500",
  },
  {
    key: "canAccessWorkspaceApps",
    title: "Workspace 9-App Launcher",
    description: "Show Google Workspace app tiles (Drive, Gmail, Docs, Sheets, etc.) on Dashboard",
    icon: Grid,
    iconColor: "text-blue-600",
  },
  {
    key: "canAccessDriveShortcuts",
    title: "Drive Quick Shortcuts",
    description: "Show quick links to Recent, Starred, Shared, and Trash in user portal",
    icon: HardDrive,
    iconColor: "text-purple-600",
  },
  {
    key: "canAccessReferrals",
    title: "Referral Sharing & Vanity Codes",
    description: "Allow users to view referral links, stats, and create custom vanity codes",
    icon: Gift,
    iconColor: "text-pink-500",
  },
  {
    key: "canEarnCommissions",
    title: "Wallet Commissions",
    description: "Automatically credit user wallets when referred friends make purchases",
    icon: Wallet,
    iconColor: "text-emerald-600",
  },
];

export default function UserRightsPermissions() {
  const [rights, setRights] = useState<UserRightsConfig>(DEFAULT_RIGHTS);
  const [initialRights, setInitialRights] = useState<UserRightsConfig>(DEFAULT_RIGHTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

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
    toast.info(val ? "All rights enabled" : "All rights disabled");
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

  const filterRows = (rows: RightRow[]) => {
    if (!search.trim()) return rows;
    const q = search.toLowerCase();
    return rows.filter(
      (r) => r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
    );
  };

  const filteredDropdown = filterRows(DROPDOWN_ACTIONS);
  const filteredPortal = filterRows(PORTAL_FEATURES);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[350px] gap-2">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
        <span className="text-xs text-muted-foreground">Loading rights...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Minimal Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <h1 className="text-xl font-bold text-foreground">User Rights &amp; Permissions</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Turn features and user actions on or off across the platform.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasChanges && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRights({ ...initialRights })}
              className="text-xs h-8"
            >
              Reset
            </Button>
          )}
          <Button
            onClick={handleSave}
            disabled={saving || !hasChanges}
            size="sm"
            className="text-xs h-8 gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>

      {/* Quick Search & Batch Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rights..."
            className="pl-8 h-8 text-xs bg-card border-border"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAll(true)}
            className="h-8 text-xs px-2.5 gap-1 border-border"
          >
            <CheckSquare className="w-3.5 h-3.5 text-emerald-500" /> Enable All
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAll(false)}
            className="h-8 text-xs px-2.5 gap-1 border-border"
          >
            <Square className="w-3.5 h-3.5 text-muted-foreground" /> Disable All
          </Button>
        </div>
      </div>

      {/* Section 1: 12 User Actions (from Dropdown) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-sm font-semibold text-foreground">User Actions (`···` Dropdown Menu)</h2>
            <p className="text-[11px] text-muted-foreground">
              Controls the 12 actions available in the Users table action dropdown.
            </p>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">
            {DROPDOWN_ACTIONS.filter((r) => rights[r.key]).length} / {DROPDOWN_ACTIONS.length} on
          </span>
        </div>

        <Card className="border-border shadow-xs overflow-hidden">
          <div className="divide-y divide-border">
            {filteredDropdown.map((item) => {
              const isOn = Boolean(rights[item.key]);
              const Icon = item.icon;

              return (
                <div
                  key={item.key}
                  onClick={() => toggle(item.key)}
                  className={cn(
                    "flex items-center justify-between p-3.5 sm:px-4 cursor-pointer select-none transition-colors",
                    isOn ? "hover:bg-muted/40" : "bg-muted/15 opacity-70 hover:opacity-100"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-4">
                    <div className="w-8 h-8 rounded-lg bg-muted/60 border border-border flex items-center justify-center shrink-0">
                      <Icon className={cn("w-4 h-4", item.iconColor)} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-foreground truncate">{item.title}</span>
                        {!isOn && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground font-mono">
                            Disabled
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">{item.description}</p>
                    </div>
                  </div>

                  <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                    <Switch
                      checked={isOn}
                      onCheckedChange={() => toggle(item.key)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Section 2: Customer Portal Self-Service */}
      <div className="space-y-2 pt-2">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-sm font-semibold text-foreground">User Portal &amp; Self-Service</h2>
            <p className="text-[11px] text-muted-foreground">
              Controls what features users can access on their dashboard and settings.
            </p>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">
            {PORTAL_FEATURES.filter((r) => rights[r.key]).length} / {PORTAL_FEATURES.length} on
          </span>
        </div>

        <Card className="border-border shadow-xs overflow-hidden">
          <div className="divide-y divide-border">
            {filteredPortal.map((item) => {
              const isOn = Boolean(rights[item.key]);
              const Icon = item.icon;

              return (
                <div
                  key={item.key}
                  onClick={() => toggle(item.key)}
                  className={cn(
                    "flex items-center justify-between p-3.5 sm:px-4 cursor-pointer select-none transition-colors",
                    isOn ? "hover:bg-muted/40" : "bg-muted/15 opacity-70 hover:opacity-100"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-4">
                    <div className="w-8 h-8 rounded-lg bg-muted/60 border border-border flex items-center justify-center shrink-0">
                      <Icon className={cn("w-4 h-4", item.iconColor)} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-foreground truncate">{item.title}</span>
                        {!isOn && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground font-mono">
                            Disabled
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">{item.description}</p>
                    </div>
                  </div>

                  <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                    <Switch
                      checked={isOn}
                      onCheckedChange={() => toggle(item.key)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Floating Save Button when Unsaved Changes exist */}
      {hasChanges && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-3 duration-150">
          <div className="bg-card border border-primary/40 shadow-xl rounded-xl p-3 flex items-center gap-3">
            <span className="text-xs text-foreground font-medium">Unsaved changes</span>
            <Button
              onClick={handleSave}
              disabled={saving}
              size="sm"
              className="text-xs h-7 gap-1 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
            >
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
              Save
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
