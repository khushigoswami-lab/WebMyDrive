import { useEffect, useState, useMemo, useCallback } from "react";
import {
  UserCheck, Shield, KeyRound, ArrowRightLeft, AtSign,
  Send, RefreshCw, Grid, HardDrive, Users, Gift,
  Wallet, RotateCcw, Save, Loader2, AlertCircle, Search,
  Sparkles, CheckCircle2, Lock, Unlock, LayoutGrid,
  ListFilter, SlidersHorizontal, Zap, ShieldAlert,
  Info, Check, X, Sliders, ChevronRight, Layers,
  Edit2, Trash2, FolderOpen, UserX, LogOut, MoreHorizontal,
  Eye, FileText, CheckSquare, Square
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface UserRightsConfig {
  // ── 12 User Operations (from Admin Users Actions dropdown) ──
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

  // ── Customer Portal Self-Service Privileges ──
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

const DEFAULT_USER_RIGHTS: UserRightsConfig = {
  // User Operations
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

  // Self-Service Privileges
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

// Preset Profiles for quick 1-click admin configuration
const PRESET_PROFILES = [
  {
    id: "standard",
    name: "Full Freedom (Default)",
    description: "All 12 user action privileges & customer portal self-service enabled.",
    badge: "Recommended",
    rights: DEFAULT_USER_RIGHTS,
  },
  {
    id: "safe_ops",
    name: "Safe Operations",
    description: "Restricts destructive actions: Delete User, Suspend, and Rename ID.",
    badge: "Accident Guard",
    rights: {
      ...DEFAULT_USER_RIGHTS,
      canDeleteUser: false,
      canSuspendUser: false,
      canRenameId: false,
    },
  },
  {
    id: "strict_security",
    name: "Strict Security Audit",
    description: "Disables manual password setting, 2FA backup export, and force logout.",
    badge: "High Security",
    rights: {
      ...DEFAULT_USER_RIGHTS,
      canSetNewPassword: false,
      canManage2FABackupCodes: false,
      canRenameId: false,
      canDeleteUser: false,
    },
  },
  {
    id: "core_only",
    name: "Basic Administration",
    description: "Disables Bin Recovery, Send-As, Shared Drives & Referral Engine.",
    badge: "Minimal",
    rights: {
      ...DEFAULT_USER_RIGHTS,
      canDriveBinRecovery: false,
      canManageSendAs: false,
      canManageSharedDrives: false,
      canAccessReferrals: false,
      canEarnCommissions: false,
    },
  },
];

interface RightItem {
  key: keyof UserRightsConfig;
  title: string;
  category: string;
  description: string;
  impact: string;
  location: string;
  risk: "Low" | "Medium" | "High" | "Critical";
  isActionMenu: boolean; // Is it in the 12 items from the dropdown screenshot
  icon: any;
  color: string;
  bgColor: string;
  borderColor: string;
}

interface RightCategory {
  id: string;
  title: string;
  description: string;
  badge: string;
  items: RightItem[];
}

const CATEGORIES: RightCategory[] = [
  {
    id: "actions_identity",
    title: "User Profile & Identity Actions",
    description: "Actions for updating user details, primary login addresses, aliases, and outbound send-as identities",
    badge: "Identity",
    items: [
      {
        key: "canEditProfile",
        title: "Edit Profile",
        category: "User Profile & Identity Actions",
        description: "Allow modifying user first/last names, contact details, and organization unit assignments.",
        impact: "When disabled, hides 'Edit Profile' modal in admin users table and rejects profile updates.",
        location: "Admin Users → Actions [···]",
        risk: "Low",
        isActionMenu: true,
        icon: Edit2,
        color: "text-blue-500",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/20",
      },
      {
        key: "canRenameId",
        title: "Rename ID",
        category: "User Profile & Identity Actions",
        description: "Allow renaming user's primary login email ID (@domain.com) with automatic alias transition.",
        impact: "When disabled, locks ID rename across both Admin Users actions and User Portal settings.",
        location: "Admin Users [···] & User Settings",
        risk: "High",
        isActionMenu: true,
        icon: ArrowRightLeft,
        color: "text-amber-500",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/20",
      },
      {
        key: "canManageAliases",
        title: "Manage Aliases",
        category: "User Profile & Identity Actions",
        description: "Allow administrators and users to create, inspect, and remove alternate email aliases.",
        impact: "When disabled, removes 'Manage Aliases' from action menu and blocks alias addition API.",
        location: "Admin Users [···] & User Settings",
        risk: "Medium",
        isActionMenu: true,
        icon: AtSign,
        color: "text-sky-500",
        bgColor: "bg-sky-500/10",
        borderColor: "border-sky-500/20",
      },
      {
        key: "canManageSendAs",
        title: "Send-As Addresses",
        category: "User Profile & Identity Actions",
        description: "Allow managing custom outbound Gmail send-as email addresses and reply-to headers.",
        impact: "When disabled, hides 'Send-As Addresses' modal and blocks Google Workspace Gmail send-as sync.",
        location: "Admin Users → Actions [···]",
        risk: "Medium",
        isActionMenu: true,
        icon: AtSign,
        color: "text-indigo-500",
        bgColor: "bg-indigo-500/10",
        borderColor: "border-indigo-500/20",
      },
    ],
  },
  {
    id: "actions_security",
    title: "Authentication & Security Actions",
    description: "Direct administrator controls for user credentials, 2-step verification, and active sessions",
    badge: "Security",
    items: [
      {
        key: "canSetNewPassword",
        title: "Set New Password",
        category: "Authentication & Security Actions",
        description: "Allow administrators to directly set and overwrite a user's password without email verification.",
        impact: "When disabled, hides 'Set New Password' option to enforce self-service or link resets only.",
        location: "Admin Users → Actions [···]",
        risk: "High",
        isActionMenu: true,
        icon: Lock,
        color: "text-rose-500",
        bgColor: "bg-rose-500/10",
        borderColor: "border-rose-500/20",
      },
      {
        key: "canGenerateResetLink",
        title: "Generate Reset Link",
        category: "Authentication & Security Actions",
        description: "Allow generating and dispatching a secure, expiring password reset link to user's recovery email.",
        impact: "When disabled, hides 'Generate Reset Link' from the user actions menu.",
        location: "Admin Users → Actions [···]",
        risk: "Medium",
        isActionMenu: true,
        icon: ShieldAlert,
        color: "text-amber-600",
        bgColor: "bg-amber-600/10",
        borderColor: "border-amber-600/20",
      },
      {
        key: "canManage2FABackupCodes",
        title: "2FA Backup Codes",
        category: "Authentication & Security Actions",
        description: "Allow generating, viewing, and exporting Google 2-Step Verification emergency backup codes.",
        impact: "When disabled, hides '2FA Backup Codes' modal to prevent unauthorized MFA recovery code disclosure.",
        location: "Admin Users → Actions [···]",
        risk: "Critical",
        isActionMenu: true,
        icon: KeyRound,
        color: "text-blue-600",
        bgColor: "bg-blue-600/10",
        borderColor: "border-blue-600/20",
      },
      {
        key: "canForceLogout",
        title: "Force Logout",
        category: "Authentication & Security Actions",
        description: "Allow terminating all active user sessions and invalidating browser authentication cookies.",
        impact: "When disabled, hides 'Force Logout' from the action dropdown.",
        location: "Admin Users → Actions [···]",
        risk: "Medium",
        isActionMenu: true,
        icon: LogOut,
        color: "text-slate-600",
        bgColor: "bg-slate-500/10",
        borderColor: "border-slate-500/20",
      },
    ],
  },
  {
    id: "actions_storage",
    title: "Storage & Workspace Services",
    description: "Drive bin file recovery, shared drive allocations, live refresh, and application shortcuts",
    badge: "Drive & Apps",
    items: [
      {
        key: "canDriveBinRecovery",
        title: "Drive Bin Recovery",
        category: "Storage & Workspace Services",
        description: "Allow inspecting, searching, and restoring deleted files from user's Google Drive trash bin.",
        impact: "When disabled, hides 'Drive Bin Recovery' modal and blocks trash file recovery operations.",
        location: "Admin Users → Actions [···]",
        risk: "Medium",
        isActionMenu: true,
        icon: Trash2,
        color: "text-amber-600",
        bgColor: "bg-amber-600/10",
        borderColor: "border-amber-600/20",
      },
      {
        key: "canManageSharedDrives",
        title: "Shared Drives & Storage",
        category: "Storage & Workspace Services",
        description: "Allow inspecting connected Google Shared Drives, usage quotas, and member access lists.",
        impact: "When disabled, hides 'Shared Drives & Storage' modal and locks shared drive assignments.",
        location: "Admin Users → Actions [···]",
        risk: "Medium",
        isActionMenu: true,
        icon: FolderOpen,
        color: "text-emerald-600",
        bgColor: "bg-emerald-600/10",
        borderColor: "border-emerald-600/20",
      },
      {
        key: "canRefreshStorage",
        title: "Live Storage Refresh",
        category: "Storage & Workspace Services",
        description: "Allow querying Google Workspace live storage directly from the user dashboard (3/day rate limit).",
        impact: "When disabled, locks the live sync button and blocks real-time storage API calls.",
        location: "User Dashboard → Storage",
        risk: "Low",
        isActionMenu: false,
        icon: RefreshCw,
        color: "text-sky-500",
        bgColor: "bg-sky-500/10",
        borderColor: "border-sky-500/20",
      },
      {
        key: "canAccessWorkspaceApps",
        title: "Workspace 9-App Launcher",
        category: "Storage & Workspace Services",
        description: "Display the 9 Google Workspace application tiles (Drive, Gmail, Meet, Docs, Sheets, etc.) on Dashboard.",
        impact: "When disabled, hides the entire Google Workspace 9-app launcher from the user dashboard.",
        location: "User Dashboard → Apps",
        risk: "Low",
        isActionMenu: false,
        icon: Grid,
        color: "text-blue-600",
        bgColor: "bg-blue-600/10",
        borderColor: "border-blue-600/20",
      },
      {
        key: "canAccessDriveShortcuts",
        title: "Drive Quick Access Shortcuts",
        category: "Storage & Workspace Services",
        description: "Display quick action shortcuts to Recent, Starred, Shared with Me, and Trash on Dashboard.",
        impact: "When disabled, hides the Drive Quick Access shortcut panel.",
        location: "User Dashboard → Quick Links",
        risk: "Low",
        isActionMenu: false,
        icon: HardDrive,
        color: "text-purple-600",
        bgColor: "bg-purple-600/10",
        borderColor: "border-purple-600/20",
      },
    ],
  },
  {
    id: "actions_lifecycle",
    title: "Account Lifecycle & Moderation",
    description: "Account suspension, un-suspension, and permanent or soft-deletion actions",
    badge: "Lifecycle",
    items: [
      {
        key: "canSuspendUser",
        title: "Suspend User",
        category: "Account Lifecycle & Moderation",
        description: "Allow suspending or un-suspending user accounts to instantly block Google login access.",
        impact: "When disabled, hides 'Suspend User' / 'Unsuspend' options to avoid accidental lockouts.",
        location: "Admin Users → Actions [···]",
        risk: "High",
        isActionMenu: true,
        icon: UserX,
        color: "text-amber-600",
        bgColor: "bg-amber-600/10",
        borderColor: "border-amber-600/20",
      },
      {
        key: "canDeleteUser",
        title: "Delete User",
        category: "Account Lifecycle & Moderation",
        description: "Allow soft-deleting or permanently deleting user accounts and clearing associated mailboxes.",
        impact: "When disabled, hides 'Delete User' from action menu and blocks user deletion API.",
        location: "Admin Users → Actions [···]",
        risk: "Critical",
        isActionMenu: true,
        icon: Trash2,
        color: "text-rose-600",
        bgColor: "bg-rose-600/10",
        borderColor: "border-rose-600/20",
      },
    ],
  },
  {
    id: "portal_selfservice",
    title: "Customer Self-Service & Growth",
    description: "Customer portal self-service permissions, 2FA management, referrals, and commissions",
    badge: "Self-Service",
    items: [
      {
        key: "canManage2FA",
        title: "2-Factor Authentication (2FA) Self-Service",
        category: "Customer Self-Service & Growth",
        description: "Allow customers to view 2FA status and launch direct 2-Step Verification enrollment.",
        impact: "When disabled, hides self-service 2FA controls from customer dashboard and settings.",
        location: "Customer Dashboard & Settings",
        risk: "High",
        isActionMenu: false,
        icon: Shield,
        color: "text-emerald-500",
        bgColor: "bg-emerald-500/10",
        borderColor: "border-emerald-500/20",
      },
      {
        key: "canChangePassword",
        title: "Self-Service Password Change",
        category: "Customer Self-Service & Growth",
        description: "Allow users to change their own account password from User Settings.",
        impact: "When disabled, hides password change form in user portal.",
        location: "User Settings → Security",
        risk: "High",
        isActionMenu: false,
        icon: Lock,
        color: "text-rose-500",
        bgColor: "bg-rose-500/10",
        borderColor: "border-rose-500/20",
      },
      {
        key: "canManageForwarding",
        title: "Email Auto-Forwarding",
        category: "Customer Self-Service & Growth",
        description: "Allow users to set up in-app Gmail forwarding rules to route emails to an external inbox.",
        impact: "When disabled, hides forwarding configuration form in User Settings.",
        location: "User Settings → Email",
        risk: "Medium",
        isActionMenu: false,
        icon: Send,
        color: "text-indigo-500",
        bgColor: "bg-indigo-500/10",
        borderColor: "border-indigo-500/20",
      },
      {
        key: "canAccessReferrals",
        title: "Referral Sharing & Vanity Codes",
        category: "Customer Self-Service & Growth",
        description: "Allow users to generate referral links, monitor clicks, and create custom vanity referral codes.",
        impact: "When disabled, hides referral cards and locks code customization in user dashboard.",
        location: "User Dashboard & /user/referrals",
        risk: "Low",
        isActionMenu: false,
        icon: Gift,
        color: "text-pink-500",
        bgColor: "bg-pink-500/10",
        borderColor: "border-pink-500/20",
      },
      {
        key: "canEarnCommissions",
        title: "Wallet Commission Credits",
        category: "Customer Self-Service & Growth",
        description: "Automatically credit customer wallets when referred users complete qualifying renewals.",
        impact: "When disabled, pauses automated reward distribution for new referral conversions.",
        location: "Referral Engine & Wallet",
        risk: "Medium",
        isActionMenu: false,
        icon: Wallet,
        color: "text-emerald-600",
        bgColor: "bg-emerald-600/10",
        borderColor: "border-emerald-600/20",
      },
    ],
  },
];

export default function UserRightsPermissions() {
  const [rights, setRights] = useState<UserRightsConfig>(DEFAULT_USER_RIGHTS);
  const [initialRights, setInitialRights] = useState<UserRightsConfig>(DEFAULT_USER_RIGHTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  useEffect(() => {
    fetchRights();
  }, []);

  const fetchRights = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/config?type=USER_RIGHTS_SETTINGS");
      if (res && typeof res === "object" && !res.error) {
        setRights({ ...DEFAULT_USER_RIGHTS, ...res });
        setInitialRights({ ...DEFAULT_USER_RIGHTS, ...res });
      }
    } catch (e: any) {
      toast.error("Failed to load user rights configuration");
    } finally {
      setLoading(false);
    }
  };

  const hasUnsavedChanges = useMemo(() => {
    return JSON.stringify(rights) !== JSON.stringify(initialRights);
  }, [rights, initialRights]);

  // Keyboard shortcut: Ctrl+S or Cmd+S to save
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        if (hasUnsavedChanges && !saving) {
          handleSave();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasUnsavedChanges, saving, rights]);

  const stats = useMemo(() => {
    const keys = Object.keys(DEFAULT_USER_RIGHTS) as (keyof UserRightsConfig)[];
    const enabled = keys.filter((k) => rights[k]).length;
    const total = keys.length;
    const percentage = Math.round((enabled / total) * 100);

    const actionKeys = CATEGORIES.flatMap((c) => c.items.filter((i) => i.isActionMenu)).map((i) => i.key);
    const actionsEnabled = actionKeys.filter((k) => rights[k]).length;

    return {
      total,
      enabled,
      disabled: total - enabled,
      percentage,
      actionKeysTotal: actionKeys.length,
      actionsEnabled,
    };
  }, [rights]);

  const handleToggle = useCallback((key: keyof UserRightsConfig, checked: boolean) => {
    setRights((prev) => ({ ...prev, [key]: checked }));
  }, []);

  const handleCategoryToggle = (category: RightCategory, enable: boolean) => {
    setRights((prev) => {
      const updated = { ...prev };
      category.items.forEach((item) => {
        updated[item.key] = enable;
      });
      return updated;
    });
    toast.success(`${enable ? "Enabled" : "Disabled"} all in "${category.title}"`);
  };

  const handleApplyPreset = (preset: typeof PRESET_PROFILES[0]) => {
    setRights({ ...preset.rights });
    toast.success(`Applied preset: ${preset.name}`);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.post("/admin/config", {
        type: "USER_RIGHTS_SETTINGS",
        data: rights,
      });
      setInitialRights({ ...rights });
      toast.success("User rights & permissions saved successfully!");
    } catch (e: any) {
      toast.error(e.message || "Failed to save user rights");
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardChanges = () => {
    setRights({ ...initialRights });
    toast.info("Reverted all unsaved changes");
  };

  // Filter items by active tab & search
  const filteredCategories = useMemo(() => {
    return CATEGORIES.map((cat) => {
      let catItems = cat.items;

      if (activeTab === "dropdown") {
        catItems = catItems.filter((i) => i.isActionMenu);
      } else if (activeTab === "selfservice") {
        catItems = catItems.filter((i) => !i.isActionMenu);
      } else if (activeTab !== "all" && cat.id !== activeTab) {
        return null;
      }

      if (!searchQuery.trim()) {
        return catItems.length > 0 ? { ...cat, items: catItems } : null;
      }

      const q = searchQuery.toLowerCase().trim();
      const filtered = catItems.filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.description.toLowerCase().includes(q) ||
          it.impact.toLowerCase().includes(q) ||
          it.location.toLowerCase().includes(q)
      );

      return filtered.length > 0 ? { ...cat, items: filtered } : null;
    }).filter(Boolean) as RightCategory[];
  }, [searchQuery, activeTab]);

  const allItems = useMemo(() => {
    return CATEGORIES.flatMap((c) => c.items);
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] gap-3">
        <div className="relative">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary animate-pulse">
            <UserCheck className="w-6 h-6" />
          </div>
          <Loader2 className="w-5 h-5 animate-spin text-primary absolute -bottom-1 -right-1" />
        </div>
        <p className="text-sm font-medium text-foreground">Loading User Rights Matrix...</p>
        <p className="text-xs text-muted-foreground">Fetching permission configuration</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-28">
      {/* Top Breadcrumb & Live Sync Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
          <span>Administration</span>
          <ChevronRight className="w-3.5 h-3.5" />
          <span>Security &amp; Permissions</span>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-foreground font-semibold">User Rights Matrix</span>
        </div>

        <div className="flex items-center gap-2">
          {hasUnsavedChanges ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-medium text-[11px] animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Unsaved changes pending
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-medium text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Permissions active &amp; enforced
            </div>
          )}
        </div>
      </div>

      {/* Hero Header Section */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-card via-card to-primary/5 p-6 sm:p-8 shadow-xs">
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Superadmin Control Center
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              User Rights &amp; Action Permissions
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Granularly configure which user actions (from the <span className="font-semibold text-foreground">Admin Users [···]</span> dropdown menu) and customer self-service privileges are active across your platform.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowPreviewModal(!showPreviewModal)}
              className="gap-1.5 border-border hover:bg-muted/50 text-xs"
            >
              <Eye className="w-3.5 h-3.5 text-primary" />
              {showPreviewModal ? "Hide Action Preview" : "Live Action Preview"}
            </Button>
            {hasUnsavedChanges && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDiscardChanges}
                className="gap-1.5 border-border hover:bg-muted/50 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Discard
              </Button>
            )}
            <Button
              onClick={handleSave}
              disabled={saving || !hasUnsavedChanges}
              className={cn(
                "gap-2 text-xs font-semibold shadow-md transition-all",
                hasUnsavedChanges
                  ? "bg-primary hover:bg-primary/90 text-primary-foreground shadow-primary/25 hover:shadow-lg"
                  : "bg-muted text-muted-foreground border border-border"
              )}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? "Saving..." : "Save Permissions"}
            </Button>
          </div>
        </div>
      </div>

      {/* Interactive Dropdown Preview Drawer (When Toggled) */}
      {showPreviewModal && (
        <Card className="border-primary/30 bg-card shadow-md animate-in slide-in-from-top-4 duration-200">
          <CardHeader className="pb-3 border-b border-border/80 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <MoreHorizontal className="w-4 h-4 text-primary" />
                Live Preview: Admin Users [···] Actions Dropdown
              </CardTitle>
              <CardDescription className="text-xs">
                Shows how the Actions menu appears in real-time on <span className="font-mono text-foreground">/admin/users</span> based on your current permission toggles.
              </CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setShowPreviewModal(false)} className="h-7 w-7 p-0">
              <X className="w-4 h-4" />
            </Button>
          </CardHeader>
          <CardContent className="p-4 flex flex-col md:flex-row items-start gap-6">
            {/* Visual simulation of dropdown */}
            <div className="w-64 rounded-xl border border-border bg-popover shadow-lg p-1.5 space-y-1 text-xs shrink-0">
              <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                User Actions Menu
              </div>

              {/* 1. Edit Profile */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canEditProfile ? "text-foreground" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <Edit2 className="w-3.5 h-3.5 text-primary" /> Edit Profile {!rights.canEditProfile && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              {/* 2. Rename ID */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canRenameId ? "text-foreground" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <ArrowRightLeft className="w-3.5 h-3.5 text-amber-500" /> Rename ID {!rights.canRenameId && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              {/* 3. Manage Aliases */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canManageAliases ? "text-foreground" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <AtSign className="w-3.5 h-3.5 text-blue-500" /> Manage Aliases {!rights.canManageAliases && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              <div className="h-px bg-border my-1" />

              {/* 4. Set New Password */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canSetNewPassword ? "text-foreground" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <Lock className="w-3.5 h-3.5 text-foreground" /> Set New Password {!rights.canSetNewPassword && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              {/* 5. Generate Reset Link */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canGenerateResetLink ? "text-foreground" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <ShieldAlert className="w-3.5 h-3.5 text-foreground" /> Generate Reset Link {!rights.canGenerateResetLink && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              {/* 6. 2FA Backup Codes */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canManage2FABackupCodes ? "text-blue-600" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <KeyRound className="w-3.5 h-3.5" /> 2FA Backup Codes {!rights.canManage2FABackupCodes && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              {/* 7. Drive Bin Recovery */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canDriveBinRecovery ? "text-amber-600" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <Trash2 className="w-3.5 h-3.5" /> Drive Bin Recovery {!rights.canDriveBinRecovery && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              {/* 8. Send-As Addresses */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canManageSendAs ? "text-indigo-600" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <AtSign className="w-3.5 h-3.5" /> Send-As Addresses {!rights.canManageSendAs && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              {/* 9. Shared Drives & Storage */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canManageSharedDrives ? "text-emerald-600" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <FolderOpen className="w-3.5 h-3.5" /> Shared Drives &amp; Storage {!rights.canManageSharedDrives && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              <div className="h-px bg-border my-1" />

              {/* 10. Suspend User */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canSuspendUser ? "text-amber-600" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <UserX className="w-3.5 h-3.5" /> Suspend User {!rights.canSuspendUser && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              {/* 11. Force Logout */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canForceLogout ? "text-foreground" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <LogOut className="w-3.5 h-3.5" /> Force Logout {!rights.canForceLogout && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>

              <div className="h-px bg-border my-1" />

              {/* 12. Delete User */}
              <div className={cn("flex items-center gap-2 px-2.5 py-1.5 rounded-md", rights.canDeleteUser ? "text-rose-600 font-medium" : "text-muted-foreground/40 line-through bg-muted/20")}>
                <Trash2 className="w-3.5 h-3.5" /> Delete User {!rights.canDeleteUser && <Lock className="w-3 h-3 ml-auto text-rose-500" />}
              </div>
            </div>

            <div className="space-y-3 flex-1">
              <h4 className="text-sm font-bold text-foreground">Interactive Dropdown Synchronization</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                When you disable any right on this page, the corresponding action will be disabled or hidden in the Admin Users table (<span className="font-mono text-xs">/admin/users</span>) and protected by backend permission checks.
              </p>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                  {stats.actionsEnabled} of {stats.actionKeysTotal} Actions Active
                </Badge>
                <Badge variant="outline" className="bg-muted text-muted-foreground">
                  Changes apply immediately upon saving
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* KPI Overview & Security Presets Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Metric 1: Granted Rights & Progress */}
        <Card className="lg:col-span-4 border-border shadow-xs bg-card overflow-hidden">
          <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Overall Privileges</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-black text-foreground tracking-tight">{stats.enabled}</span>
                  <span className="text-xs text-muted-foreground font-medium">of {stats.total} total active</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 font-bold text-sm">
                {stats.percentage}%
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] font-medium text-muted-foreground">
                <span>{stats.actionsEnabled} / 12 Dropdown Actions Active</span>
                <span>{stats.disabled} Restricted</span>
              </div>
              <Progress value={stats.percentage} className="h-2 bg-muted [&>div]:bg-emerald-500" />
            </div>
          </CardContent>
        </Card>

        {/* Metric 2: Security Enforcement Status */}
        <Card className="lg:col-span-3 border-border shadow-xs bg-card">
          <CardContent className="p-5 flex items-center justify-between h-full">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Security Guard</p>
              <p className="text-lg font-bold text-foreground flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-primary" /> Active API Enforcement
              </p>
              <p className="text-[11px] text-muted-foreground">
                Disabled operations reject requests with HTTP 403 Forbidden.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Presets Bar */}
        <Card className="lg:col-span-5 border-border shadow-xs bg-card">
          <CardContent className="p-5 flex flex-col justify-between h-full gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-bold text-foreground">One-Click Presets</span>
              </div>
              <span className="text-[11px] text-muted-foreground">Fast policy templates</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {PRESET_PROFILES.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => handleApplyPreset(preset)}
                  className="flex flex-col items-start p-2.5 rounded-xl border border-border bg-muted/20 hover:bg-muted/60 hover:border-primary/40 transition-all text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                      {preset.name}
                    </span>
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4 font-normal">
                      {preset.badge}
                    </Badge>
                  </div>
                  <span className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">
                    {preset.description}
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter & View Switcher Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-2xl bg-card border border-border shadow-xs">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search rights (e.g., reset, bin recovery, alias, password)..."
            className="pl-9 h-9 text-xs bg-muted/30 border-border focus-visible:ring-primary/20"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Navigation Tabs & View switcher */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-muted/40 p-0.5 rounded-xl border border-border">
            <button
              onClick={() => setActiveTab("all")}
              className={cn(
                "px-2.5 py-1 text-xs font-medium rounded-lg transition-all",
                activeTab === "all"
                  ? "bg-card text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              All ({allItems.length})
            </button>
            <button
              onClick={() => setActiveTab("dropdown")}
              className={cn(
                "px-2.5 py-1 text-xs font-medium rounded-lg transition-all flex items-center gap-1",
                activeTab === "dropdown"
                  ? "bg-card text-primary shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
              Actions Menu (12)
            </button>
            <button
              onClick={() => setActiveTab("selfservice")}
              className={cn(
                "hidden sm:inline-flex px-2.5 py-1 text-xs font-medium rounded-lg transition-all",
                activeTab === "selfservice"
                  ? "bg-card text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Self-Service (5)
            </button>
          </div>

          {/* View Mode Switcher */}
          <div className="flex items-center bg-muted/40 p-0.5 rounded-xl border border-border">
            <button
              onClick={() => setViewMode("grid")}
              className={cn(
                "p-1.5 rounded-lg transition-all",
                viewMode === "grid" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              )}
              title="Card Grid View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode("table")}
              className={cn(
                "p-1.5 rounded-lg transition-all",
                viewMode === "table" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              )}
              title="Compact Table Matrix"
            >
              <ListFilter className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: Category Sections */}
      <div className="space-y-8">
        {filteredCategories.map((category) => {
          const categoryEnabledCount = category.items.filter((i) => rights[i.key]).length;
          const isCategoryAllEnabled = categoryEnabledCount === category.items.length;

          return (
            <div key={category.id} className="space-y-4">
              {/* Category Header with Section Master Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/80">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold text-xs">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-foreground">{category.title}</h2>
                      <Badge variant="outline" className="text-[10px] py-0 px-2 font-mono">
                        {categoryEnabledCount}/{category.items.length} Active
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{category.description}</p>
                  </div>
                </div>

                {/* Section Toggle Button */}
                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCategoryToggle(category, !isCategoryAllEnabled)}
                    className="h-7 text-xs px-2.5 text-muted-foreground hover:text-foreground gap-1.5"
                  >
                    {isCategoryAllEnabled ? (
                      <>
                        <Lock className="w-3 h-3 text-rose-500" />
                        <span>Revoke Section</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span>Grant Section</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* View: Cards Grid */}
              {viewMode === "grid" ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {category.items.map((item) => {
                    const isEnabled = Boolean(rights[item.key]);
                    const Icon = item.icon;

                    return (
                      <Card
                        key={item.key}
                        onClick={() => handleToggle(item.key, !isEnabled)}
                        className={cn(
                          "relative transition-all duration-200 cursor-pointer select-none group border rounded-2xl overflow-hidden",
                          isEnabled
                            ? "bg-card hover:border-primary/50 shadow-xs hover:shadow-md border-border"
                            : "bg-muted/15 border-border/70 opacity-75 hover:opacity-100 hover:border-border"
                        )}
                      >
                        {/* Top Accent Strip */}
                        <div
                          className={cn(
                            "h-1 w-full transition-all",
                            isEnabled ? (item.risk === "Critical" ? "bg-rose-500" : "bg-primary") : "bg-transparent"
                          )}
                        />

                        <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                          {/* Top: Icon + Title + Switch */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div
                                className={cn(
                                  "w-11 h-11 rounded-2xl border flex items-center justify-center transition-transform group-hover:scale-105 shadow-2xs",
                                  isEnabled
                                    ? `${item.bgColor} ${item.borderColor}`
                                    : "bg-muted border-border text-muted-foreground"
                                )}
                              >
                                <Icon className={cn("w-5 h-5", isEnabled ? item.color : "text-muted-foreground")} />
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors leading-snug">
                                    {item.title}
                                  </h3>
                                  {item.isActionMenu && (
                                    <span className="text-[9px] font-semibold px-1.5 py-0 rounded bg-primary/10 text-primary border border-primary/20">
                                      Dropdown
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-muted-foreground font-mono flex items-center gap-1 mt-0.5">
                                  {item.location}
                                </span>
                              </div>
                            </div>

                            {/* Direct Switch */}
                            <div onClick={(e) => e.stopPropagation()} className="pt-0.5">
                              <Switch
                                checked={isEnabled}
                                onCheckedChange={(checked) => handleToggle(item.key, checked)}
                              />
                            </div>
                          </div>

                          {/* Description */}
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {item.description}
                          </p>

                          {/* Impact Note & Risk Meter */}
                          <div className="pt-3 border-t border-border/60 space-y-2">
                            <div className="flex items-center justify-between text-[10px]">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-md border",
                                  isEnabled
                                    ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                    : "bg-rose-500/10 text-rose-500 border-rose-500/20"
                                )}
                              >
                                <span className={cn("w-1.5 h-1.5 rounded-full", isEnabled ? "bg-emerald-500" : "bg-rose-500")} />
                                {isEnabled ? "Active & Permitted" : "Restricted / Disabled"}
                              </span>

                              <span
                                className={cn(
                                  "font-mono px-1.5 py-0.5 rounded text-[10px] font-semibold",
                                  item.risk === "Critical"
                                    ? "text-rose-600 bg-rose-500/15 border border-rose-500/30"
                                    : item.risk === "High"
                                    ? "text-rose-500 bg-rose-500/10"
                                    : item.risk === "Medium"
                                    ? "text-amber-500 bg-amber-500/10"
                                    : "text-blue-500 bg-blue-500/10"
                                )}
                              >
                                {item.risk}
                              </span>
                            </div>

                            <p className="text-[11px] text-muted-foreground/90 italic line-clamp-2">
                              🛡️ {item.impact}
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                /* View: Compact Table Matrix */
                <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                  <div className="divide-y divide-border">
                    {category.items.map((item) => {
                      const isEnabled = Boolean(rights[item.key]);
                      const Icon = item.icon;

                      return (
                        <div
                          key={item.key}
                          onClick={() => handleToggle(item.key, !isEnabled)}
                          className={cn(
                            "p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer select-none transition-colors",
                            isEnabled ? "hover:bg-muted/30" : "bg-muted/10 opacity-75 hover:opacity-100"
                          )}
                        >
                          <div className="flex items-start gap-3.5 flex-1">
                            <div
                              className={cn(
                                "w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5",
                                isEnabled ? `${item.bgColor} ${item.borderColor}` : "bg-muted border-border text-muted-foreground"
                              )}
                            >
                              <Icon className={cn("w-4 h-4", isEnabled ? item.color : "text-muted-foreground")} />
                            </div>
                            <div className="space-y-0.5 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-semibold text-foreground">{item.title}</span>
                                {item.isActionMenu && (
                                  <Badge variant="secondary" className="text-[9px] py-0 px-1 font-normal bg-primary/10 text-primary">
                                    Dropdown Action
                                  </Badge>
                                )}
                                <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono">
                                  {item.location}
                                </Badge>
                                <span
                                  className={cn(
                                    "text-[10px] font-semibold px-2 py-0.5 rounded-full border",
                                    isEnabled
                                      ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                      : "bg-muted text-muted-foreground border-border"
                                  )}
                                >
                                  {isEnabled ? "Granted" : "Restricted"}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground">{item.description}</p>
                              <p className="text-[11px] text-muted-foreground/80 font-mono">
                                💡 {item.impact}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 self-end sm:self-center" onClick={(e) => e.stopPropagation()}>
                            <Switch
                              checked={isEnabled}
                              onCheckedChange={(checked) => handleToggle(item.key, checked)}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filteredCategories.length === 0 && (
          <div className="p-12 text-center border border-dashed border-border rounded-2xl bg-card">
            <AlertCircle className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <h3 className="text-base font-semibold text-foreground">No permissions matched</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
              No rights match your search query "{searchQuery}". Clear your search or change the active tab.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery("");
                setActiveTab("all");
              }}
              className="mt-4 text-xs"
            >
              Reset Filters
            </Button>
          </div>
        )}
      </div>

      {/* Floating Bottom Unsaved Action Bar */}
      {hasUnsavedChanges && (
        <div className="fixed bottom-6 inset-x-4 sm:inset-x-auto sm:right-8 z-50 animate-in slide-in-from-bottom-5 duration-200">
          <div className="bg-background/95 backdrop-blur-md border border-primary/30 shadow-2xl rounded-2xl p-4 flex items-center justify-between gap-4 max-w-xl">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-foreground">Unsaved Modifications</p>
                <p className="text-[11px] text-muted-foreground">Press Ctrl+S or click Save to update live permissions.</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDiscardChanges}
                disabled={saving}
                className="h-8 text-xs px-2.5 text-muted-foreground hover:text-foreground"
              >
                Discard
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving}
                size="sm"
                className="h-8 gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-md shadow-primary/25"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
