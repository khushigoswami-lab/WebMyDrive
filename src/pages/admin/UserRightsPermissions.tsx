import { useEffect, useState, useMemo } from "react";
import {
  UserCheck, Shield, KeyRound, ArrowRightLeft, AtSign,
  Send, RefreshCw, Grid, HardDrive, Users, Gift,
  Wallet, CheckSquare, Square, RotateCcw, Save, Loader2,
  AlertCircle, Search, Sparkles, Check, CheckCircle2, Lock
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface UserRightsConfig {
  canManage2FA: boolean;
  canChangePassword: boolean;
  canManageSessions: boolean;
  canRenameId: boolean;
  canManageAliases: boolean;
  canManageForwarding: boolean;
  canRefreshStorage: boolean;
  canAccessWorkspaceApps: boolean;
  canAccessDriveShortcuts: boolean;
  canManageDomainUsers: boolean;
  canAccessReferrals: boolean;
  canEarnCommissions: boolean;
}

const DEFAULT_USER_RIGHTS: UserRightsConfig = {
  canManage2FA: true,
  canChangePassword: true,
  canManageSessions: true,
  canRenameId: true,
  canManageAliases: true,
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
  description: string;
  impact: string;
  icon: any;
  color: string;
  bgColor: string;
  borderColor: string;
}

interface RightCategory {
  title: string;
  description: string;
  items: RightItem[];
}

const CATEGORIES: RightCategory[] = [
  {
    title: "Identity & Account Management",
    description: "Control user identity modification and email address management",
    items: [
      {
        key: "canRenameId",
        title: "Account ID Rename",
        description: "Allow users with domain admin rights to rename their primary account login email once.",
        impact: "Disabling this removes the 'Rename ID' button in User Settings and blocks the rename API.",
        icon: ArrowRightLeft,
        color: "text-amber-500",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/20",
      },
      {
        key: "canManageAliases",
        title: "Email Aliases Management",
        description: "Allow users to create, view, and remove secondary email aliases under their domain.",
        impact: "Disabling this hides the 'Add Alias' form and blocks alias creation requests.",
        icon: AtSign,
        color: "text-blue-500",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/20",
      },
      {
        key: "canManageForwarding",
        title: "Email Auto-Forwarding",
        description: "Allow users to set up in-app Gmail forwarding rules to route emails to an external inbox.",
        impact: "Disabling this disables the forwarding panel and blocks forwarding configuration endpoints.",
        icon: Send,
        color: "text-indigo-500",
        bgColor: "bg-indigo-500/10",
        borderColor: "border-indigo-500/20",
      },
    ],
  },
  {
    title: "Security & Authentication",
    description: "Permissions for 2-step verification, passwords, and sessions",
    items: [
      {
        key: "canManage2FA",
        title: "2-Factor Authentication (2FA) Self-Service",
        description: "Allow users to enroll, view status, or turn off Google 2-Step Verification directly.",
        impact: "Disabling this hides the 2FA direct management controls in Dashboard and Settings.",
        icon: Shield,
        color: "text-emerald-500",
        bgColor: "bg-emerald-500/10",
        borderColor: "border-emerald-500/20",
      },
      {
        key: "canChangePassword",
        title: "Password Updates",
        description: "Allow users to change their own account password from User Settings.",
        impact: "Disabling this hides the password change card and enforces admin-only password resets.",
        icon: KeyRound,
        color: "text-rose-500",
        bgColor: "bg-rose-500/10",
        borderColor: "border-rose-500/20",
      },
      {
        key: "canManageSessions",
        title: "Session & Device Management",
        description: "Allow users to view connected devices, active sessions, and remotely log out devices.",
        impact: "Disabling this hides the active device list from user settings.",
        icon: Lock,
        color: "text-violet-500",
        bgColor: "bg-violet-500/10",
        borderColor: "border-violet-500/20",
      },
    ],
  },
  {
    title: "Workspace & Storage Services",
    description: "Features related to Google Workspace apps launcher and Drive storage",
    items: [
      {
        key: "canRefreshStorage",
        title: "Live Storage Refresh",
        description: "Allow users to manually query Google Workspace live storage usage (subject to 3/day quota).",
        impact: "Disabling this disables the Refresh button on the dashboard and blocks live sync calls.",
        icon: RefreshCw,
        color: "text-sky-500",
        bgColor: "bg-sky-500/10",
        borderColor: "border-sky-500/20",
      },
      {
        key: "canAccessWorkspaceApps",
        title: "Workspace 9-App Launcher",
        description: "Display the 9 Google Workspace application cards (Drive, Gmail, Meet, Docs, Sheets, etc.) on Dashboard.",
        impact: "Disabling this hides the Google Workspace Apps section on user dashboard.",
        icon: Grid,
        color: "text-blue-600",
        bgColor: "bg-blue-600/10",
        borderColor: "border-blue-600/20",
      },
      {
        key: "canAccessDriveShortcuts",
        title: "Drive Quick Access Shortcuts",
        description: "Display quick links to Recent Files, Starred, Shared with Me, and Trash on Dashboard.",
        impact: "Disabling this hides the Drive Quick Access shortcut panel.",
        icon: HardDrive,
        color: "text-amber-600",
        bgColor: "bg-amber-600/10",
        borderColor: "border-amber-600/20",
      },
    ],
  },
  {
    title: "Domain Administration",
    description: "Domain-level user administration rights",
    items: [
      {
        key: "canManageDomainUsers",
        title: "Domain User Management",
        description: "Allow primary workspace holders to add, edit, reset passwords, or suspend sub-accounts in their domain.",
        impact: "Disabling this restricts domain management access even if user has admin privileges.",
        icon: Users,
        color: "text-cyan-600",
        bgColor: "bg-cyan-600/10",
        borderColor: "border-cyan-600/20",
      },
    ],
  },
  {
    title: "Growth & Referral Engine",
    description: "Customer referral program participation and wallet earnings",
    items: [
      {
        key: "canAccessReferrals",
        title: "Referral Sharing & Custom Vanity Codes",
        description: "Allow users to view their referral link, stats, and customize vanity or anonymous referral codes.",
        impact: "Disabling this hides the referral navigation and locks code updates.",
        icon: Gift,
        color: "text-pink-500",
        bgColor: "bg-pink-500/10",
        borderColor: "border-pink-500/20",
      },
      {
        key: "canEarnCommissions",
        title: "Wallet & Commission Credits",
        description: "Credit referral rewards to user wallets when referred users make qualifying purchases.",
        impact: "Disabling this pauses wallet reward distribution for user referrals.",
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

  const stats = useMemo(() => {
    const keys = Object.keys(DEFAULT_USER_RIGHTS) as (keyof UserRightsConfig)[];
    const enabled = keys.filter((k) => rights[k]).length;
    return {
      total: keys.length,
      enabled,
      disabled: keys.length - enabled,
    };
  }, [rights]);

  const handleToggle = (key: keyof UserRightsConfig, checked: boolean) => {
    setRights((prev) => ({ ...prev, [key]: checked }));
  };

  const handleSelectAll = () => {
    const allOn = { ...rights };
    (Object.keys(DEFAULT_USER_RIGHTS) as (keyof UserRightsConfig)[]).forEach((k) => {
      allOn[k] = true;
    });
    setRights(allOn);
    toast.info("All user rights selected");
  };

  const handleDeselectAll = () => {
    const allOff = { ...rights };
    (Object.keys(DEFAULT_USER_RIGHTS) as (keyof UserRightsConfig)[]).forEach((k) => {
      allOff[k] = false;
    });
    setRights(allOff);
    toast.info("All user rights deselected");
  };

  const handleResetDefaults = () => {
    setRights({ ...DEFAULT_USER_RIGHTS });
    toast.info("Reset to default system permissions");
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

  // Filter categories and items based on search query
  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return CATEGORIES;
    const q = searchQuery.toLowerCase().trim();
    return CATEGORIES.map((cat) => {
      const filteredItems = cat.items.filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.description.toLowerCase().includes(q) ||
          it.impact.toLowerCase().includes(q)
      );
      return { ...cat, items: filteredItems };
    }).filter((cat) => cat.items.length > 0);
  }, [searchQuery]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading user rights configuration...</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-border">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xs">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">User Rights &amp; Permissions</h1>
              <p className="text-xs text-muted-foreground">
                Control which self-service capabilities and features are granted to end-users across the platform.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasUnsavedChanges && (
            <Badge variant="outline" className="text-amber-600 bg-amber-500/10 border-amber-500/20 text-xs py-1 animate-pulse">
              Unsaved changes
            </Badge>
          )}
          <Button
            onClick={handleSave}
            disabled={saving || !hasUnsavedChanges}
            className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs shadow-xs"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Permissions
          </Button>
        </div>
      </div>

      {/* KPI & Quick Action Bar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border-border shadow-xs bg-card">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Total Rights</p>
              <p className="text-2xl font-bold text-foreground mt-0.5">{stats.total}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground">
              <CheckSquare className="w-4 h-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs bg-card">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Granted Rights</p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{stats.enabled}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600">
              <Check className="w-4 h-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-xs bg-card">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-rose-500 font-medium">Revoked / Disabled</p>
              <p className="text-2xl font-bold text-rose-500 mt-0.5">{stats.disabled}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500">
              <Lock className="w-4 h-4" />
            </div>
          </CardContent>
        </Card>

        {/* Quick Batch Actions */}
        <Card className="border-border shadow-xs bg-muted/20">
          <CardContent className="p-3 flex flex-col justify-center gap-1.5 h-full">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Quick Actions</div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <Button size="sm" variant="outline" onClick={handleSelectAll} className="h-7 text-xs px-2.5 gap-1 border-border">
                <CheckSquare className="w-3 h-3 text-emerald-500" /> Select All
              </Button>
              <Button size="sm" variant="outline" onClick={handleDeselectAll} className="h-7 text-xs px-2.5 gap-1 border-border">
                <Square className="w-3 h-3 text-muted-foreground" /> Deselect All
              </Button>
              <Button size="sm" variant="ghost" onClick={handleResetDefaults} className="h-7 text-xs px-2 gap-1 text-muted-foreground hover:text-foreground">
                <RotateCcw className="w-3 h-3" /> Reset
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search & Filter */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search rights (e.g. rename, 2fa, forwarding, storage)..."
            className="pl-9 h-9 text-xs bg-card border-border"
          />
        </div>
        {searchQuery && (
          <Button variant="ghost" size="sm" onClick={() => setSearchQuery("")} className="h-8 text-xs">
            Clear filter
          </Button>
        )}
      </div>

      {/* Categories & Rights Matrix */}
      <div className="space-y-6">
        {filteredCategories.map((category) => (
          <Card key={category.title} className="border-border shadow-xs overflow-hidden">
            <CardHeader className="bg-muted/30 py-3.5 px-5 border-b border-border/80">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-bold text-foreground">{category.title}</CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    {category.description}
                  </CardDescription>
                </div>
                <Badge variant="secondary" className="text-[11px] font-medium font-mono">
                  {category.items.filter((i) => rights[i.key]).length}/{category.items.length} Enabled
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-0 divide-y divide-border">
              {category.items.map((item) => {
                const isEnabled = Boolean(rights[item.key]);
                const IconComponent = item.icon;

                return (
                  <div
                    key={item.key}
                    onClick={() => handleToggle(item.key, !isEnabled)}
                    className={cn(
                      "p-4.5 sm:px-6 transition-all duration-150 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer select-none",
                      isEnabled ? "bg-card hover:bg-muted/30" : "bg-muted/10 hover:bg-muted/25 opacity-80"
                    )}
                  >
                    {/* Left: Icon, Title, Description */}
                    <div className="flex items-start gap-3.5 flex-1">
                      <div
                        className={cn(
                          "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 transition-transform group-hover:scale-105 shadow-2xs",
                          isEnabled ? `${item.bgColor} ${item.borderColor}` : "bg-muted border-border text-muted-foreground"
                        )}
                      >
                        <IconComponent className={cn("w-5 h-5", isEnabled ? item.color : "text-muted-foreground")} />
                      </div>

                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-foreground">{item.title}</span>
                          <span
                            className={cn(
                              "text-[10px] font-semibold px-2 py-0.5 rounded-full border",
                              isEnabled
                                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                : "bg-muted text-muted-foreground border-border"
                            )}
                          >
                            {isEnabled ? "Granted" : "Revoked"}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
                        <p className="text-[11px] text-muted-foreground/80 italic font-mono pt-0.5">
                          💡 {item.impact}
                        </p>
                      </div>
                    </div>

                    {/* Right: Interactive Checkbox & Switch */}
                    <div className="flex items-center gap-3 shrink-0 self-end sm:self-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2 bg-muted/40 px-3 py-1.5 rounded-lg border border-border">
                        <Checkbox
                          id={`check-${item.key}`}
                          checked={isEnabled}
                          onCheckedChange={(checked) => handleToggle(item.key, Boolean(checked))}
                          className="data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
                        />
                        <label
                          htmlFor={`check-${item.key}`}
                          className="text-xs font-medium cursor-pointer select-none text-foreground"
                        >
                          {isEnabled ? "Enabled" : "Disabled"}
                        </label>
                      </div>

                      <Switch
                        checked={isEnabled}
                        onCheckedChange={(checked) => handleToggle(item.key, checked)}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}

        {filteredCategories.length === 0 && (
          <div className="p-12 text-center border border-dashed border-border rounded-xl">
            <AlertCircle className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm font-medium text-foreground">No rights matched your filter</p>
            <p className="text-xs text-muted-foreground mt-1">Try searching with a different keyword or clear the search.</p>
          </div>
        )}
      </div>

      {/* Floating Save Reminder when changes are pending */}
      {hasUnsavedChanges && (
        <div className="fixed bottom-6 right-6 z-40 bg-card border border-primary/30 shadow-xl rounded-2xl p-4 flex items-center gap-4 animate-in slide-in-from-bottom-5">
          <div>
            <p className="text-xs font-bold text-foreground">You have unsaved changes</p>
            <p className="text-[11px] text-muted-foreground">Click Save to apply updated user rights immediately.</p>
          </div>
          <Button
            onClick={handleSave}
            disabled={saving}
            size="sm"
            className="gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Changes
          </Button>
        </div>
      )}
    </div>
  );
}
