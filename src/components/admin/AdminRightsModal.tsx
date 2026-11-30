import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Shield, ShieldCheck, Check, AlertCircle, Loader2,
  Lock, RotateCcw, CheckSquare, Square, Sliders, Layers
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface AdminUserTarget {
  id: number;
  name?: string | null;
  email: string;
  role?: string;
  rights?: Record<string, boolean> | null;
  permissions?: Record<string, string> | null;
}

interface AdminRightsModalProps {
  open: boolean;
  user: AdminUserTarget | null;
  onClose: () => void;
  onSaved?: (updated: { id: number; rights: any; permissions: any }) => void;
}

type PermLevel = "full" | "limited" | "read" | "none";

export const ADMIN_MODULE_OPTIONS: { key: string; label: string; description: string }[] = [
  { key: "dashboard",               label: "Dashboard",                description: "Overview metrics and system KPIs" },
  { key: "users",                   label: "Accounts (Portal Users)",  description: "View, create, edit, delete user accounts" },
  { key: "googleUsers",             label: "Google Workspace Users",   description: "View, suspend, delete Google org users" },
  { key: "renewals",                label: "Renewals & Follow-ups",    description: "Storage monitoring, renewal dates, and followups" },
  { key: "changePlan",              label: "Change Plan",              description: "Manually change a user's subscription plan" },
  { key: "plans",                   label: "Subscription Plans",       description: "Manage subscription plans and storage tiers" },
  { key: "orders",                  label: "Orders & Billing",         description: "View customer billing transactions and order logs" },
  { key: "invoices",                label: "Invoices",                 description: "View, create, edit, and manage customer invoices" },
  { key: "referralEngine",          label: "Referral Engine",          description: "Configure referral reward rates and vanity codes" },
  { key: "vouchers",                label: "Vouchers & Promos",        description: "Create and manage promotional discount vouchers" },
  { key: "distributors",            label: "Distributors",             description: "View and manage distributor partner accounts" },
  { key: "distributorApplications", label: "Distributor Applications", description: "Review and approve distributor partner sign-ups" },
  { key: "distributorPayouts",      label: "Distributor Payouts",      description: "Approve and process wallet withdrawal payouts" },
  { key: "importUsers",             label: "Bulk Import Users",        description: "Upload and batch provision customer accounts" },
  { key: "assignDistributor",       label: "Assign Distributor",       description: "Link users and accounts to distributor partners" },
  { key: "auditLogs",               label: "Audit Logs",               description: "Review security and administrative action logs" },
];

const MODULE_OPTIONS = ADMIN_MODULE_OPTIONS;

const LEVEL_CONFIG: Record<PermLevel, { label: string; badgeCls: string }> = {
  full:    { label: "Full (All Access)",  badgeCls: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30" },
  limited: { label: "Limited (No Delete)",badgeCls: "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/30" },
  read:    { label: "Read Only",          badgeCls: "text-blue-700 dark:text-blue-400 bg-blue-500/10 border-blue-500/30" },
  none:    { label: "None (Hidden)",      badgeCls: "text-muted-foreground bg-muted border-border" },
};

const OPERATIONAL_RIGHTS = [
  { key: "googleWorkspaceMasterEnabled", label: "Google Workspace Master Access", desc: "Master switch allowing any Google Workspace operations for this admin", category: "Google Workspace" },
  { key: "canCreateGoogleUser", label: "Create / Provision Google Users", desc: "Create, import, and provision Google Workspace accounts", category: "Google Workspace" },
  { key: "canSuspendGoogleUser", label: "Suspend / Unsuspend Google Users", desc: "Suspend or unsuspend Google Workspace user access", category: "Google Workspace" },
  { key: "canDeleteGoogleUser", label: "Delete / Reactivate Google Users", desc: "Soft-delete or reactivate Google Workspace accounts", category: "Google Workspace" },
  { key: "canMoveGoogleOrgUnit", label: "Change Plan / Move Org Unit", desc: "Switch customer plan and move Google Workspace Org Unit", category: "Google Workspace" },
  { key: "canManageGoogleForwarding", label: "Email Forwarding & CC/BCC", desc: "Configure Gmail forwarding rules and default CC/BCC", category: "Google Workspace" },
  { key: "canSyncGoogleWorkspace", label: "Sync Directory & Live Storage", desc: "Sync Google Workspace directory, shared drives, and quotas", category: "Google Workspace" },
  { key: "canConfigureGoogleConnection", label: "Google Connection Settings", desc: "Modify or test Google Workspace service account connection", category: "Google Workspace" },
  { key: "canEditProfile", label: "Edit Profile", desc: "Change user names, recovery phone & email details", category: "Account Management" },
  { key: "canRenameId", label: "Rename ID", desc: "Change primary Google Workspace / WebMyDrive email", category: "Account Management" },
  { key: "canManageAliases", label: "Manage Aliases", desc: "Add, update, and remove email aliases", category: "Account Management" },
  { key: "canSetNewPassword", label: "Set New Password", desc: "Directly assign a new password for the account", category: "Security & Credentials" },
  { key: "canGenerateResetLink", label: "Generate Reset Link", desc: "Generate a 24-hour one-time password reset link", category: "Security & Credentials" },
  { key: "canManage2FABackupCodes", label: "2FA Backup Codes", desc: "Generate and view emergency two-factor backup codes", category: "Security & Credentials" },
  { key: "canDriveBinRecovery", label: "Drive Bin Recovery", desc: "Browse and restore deleted files from trash bin", category: "Storage & Files" },
  { key: "canManageSendAs", label: "Send-As Addresses", desc: "Inspect and manage send-as email aliases", category: "Account Management" },
  { key: "canManageSharedDrives", label: "Shared Drives & Storage", desc: "View, create, and manage shared drives and quotas", category: "Storage & Files" },
  { key: "canSuspendUser", label: "Suspend / Unsuspend", desc: "Temporarily suspend account or restore access", category: "Access Control" },
  { key: "canForceLogout", label: "Force Logout", desc: "Revoke active login sessions and OAuth tokens", category: "Access Control" },
  { key: "canDeleteUser", label: "Delete User", desc: "Initiate soft-delete and 32-day Google purging", category: "Access Control" },
  { key: "canAttachInvoices", label: "Attach Invoice Files", desc: "Upload or replace PDF/receipt attachments on invoices (allowed even in View-Only mode)", category: "Billing & Invoices" },
];

const PORTAL_PRIVILEGES = [
  { key: "canManage2FA", label: "2-Factor Authentication (2FA)", desc: "Enable or manage 2FA security" },
  { key: "canRefreshStorage", label: "Live Storage Refresh", desc: "Allow running live Google storage recalculation" },
  { key: "canAccessWorkspaceApps", label: "Workspace 9-App Launcher", desc: "Show Google Workspace apps launcher" },
  { key: "canAccessDriveShortcuts", label: "Drive Quick Shortcuts", desc: "Show one-click Google Drive quick links" },
  { key: "canAccessReferrals", label: "Referrals & Vanity Codes", desc: "Access referral link generation and tracking" },
  { key: "canEarnCommissions", label: "Wallet Commissions", desc: "Allow referral commission earnings to wallet" },
];

export default function AdminRightsModal({ open, user, onClose, onSaved }: AdminRightsModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("operations");

  const [rights, setRights] = useState<Record<string, boolean>>({});
  const [perms, setPerms] = useState<Record<string, PermLevel>>({});
  const [effectiveRights, setEffectiveRights] = useState<Record<string, boolean>>({});
  const [effectivePerms, setEffectivePerms] = useState<Record<string, PermLevel>>({});
  const [hasCustomRights, setHasCustomRights] = useState(false);
  const [hasCustomPerms, setHasCustomPerms] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    loadRightsAndPerms();
  }, [open, user]);

  const loadRightsAndPerms = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.get(`/admin/users/${user.id}/rights`);
      const effR = res.effectiveRights || {};
      const effP = res.effectivePerms || {};
      setEffectiveRights(effR);
      setEffectivePerms(effP);

      const custR = res.customRights;
      const custP = res.customPermissions;
      setHasCustomRights(custR !== null && typeof custR === "object");
      setHasCustomPerms(custP !== null && typeof custP === "object");

      setRights({ ...effR, ...(custR || {}) });
      setPerms({ ...effP, ...(custP || {}) });
    } catch (err: any) {
      toast.error(err.message || "Failed to load admin rights");
    } finally {
      setLoading(false);
    }
  };

  if (!open || !user) return null;

  const handleToggleRight = (key: string, val: boolean) => {
    setRights(prev => ({ ...prev, [key]: val }));
    setHasCustomRights(true);
  };

  const handleSetPerm = (key: string, val: PermLevel) => {
    setPerms(prev => ({ ...prev, [key]: val }));
    setHasCustomPerms(true);
  };

  const handleSetAllRights = (state: boolean) => {
    const updated: Record<string, boolean> = {};
    OPERATIONAL_RIGHTS.forEach(r => { updated[r.key] = state; });
    PORTAL_PRIVILEGES.forEach(r => { updated[r.key] = state; });
    setRights(prev => ({ ...prev, ...updated }));
    setHasCustomRights(true);
  };

  const handleSetAllPerms = (lvl: PermLevel) => {
    const updated: Record<string, PermLevel> = {};
    MODULE_OPTIONS.forEach(m => { updated[m.key] = lvl; });
    setPerms(prev => ({ ...prev, ...updated }));
    setHasCustomPerms(true);
  };

  const handleResetToDefaults = () => {
    setRights({ ...effectiveRights });
    setPerms({ ...effectivePerms });
    setHasCustomRights(false);
    setHasCustomPerms(false);
    toast.info("Reset to role defaults. Click Save to commit.");
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload: { rights?: any; permissions?: any } = {
        rights: hasCustomRights ? rights : null,
        permissions: hasCustomPerms ? perms : null,
      };

      const res = await api.post(`/admin/users/${user.id}/rights`, payload);
      toast.success(res.message || "Admin rights and permissions saved successfully");
      if (onSaved) {
        onSaved({
          id: user.id,
          rights: res.effectiveRights,
          permissions: res.effectivePerms,
        });
      }
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to save rights");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-muted/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-foreground">Manage Admin Rights & Permissions</h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 uppercase tracking-wider">
                  {user.role || "ADMIN"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Target: <span className="font-semibold text-foreground">{user.name || user.email}</span> ({user.email})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface-3 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Loading current rights and module permissions...</p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
                <TabsList className="grid grid-cols-2 w-full sm:w-80">
                  <TabsTrigger value="operations" className="gap-2 text-xs">
                    <Sliders className="w-3.5 h-3.5" /> Operational Rights
                  </TabsTrigger>
                  <TabsTrigger value="modules" className="gap-2 text-xs">
                    <Layers className="w-3.5 h-3.5" /> Module Permissions
                  </TabsTrigger>
                </TabsList>

                {activeTab === "operations" ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      onClick={() => handleSetAllRights(true)}
                    >
                      <CheckSquare className="w-3 h-3 text-emerald-600" /> Grant All
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      onClick={() => handleSetAllRights(false)}
                    >
                      <Square className="w-3 h-3 text-rose-500" /> Revoke All
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs gap-1 text-muted-foreground"
                      onClick={handleResetToDefaults}
                      title="Reset to global defaults"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      onClick={() => handleSetAllPerms("full")}
                    >
                      All Full
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      onClick={() => handleSetAllPerms("read")}
                    >
                      All Read-Only
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      onClick={() => handleSetAllPerms("none")}
                    >
                      Hide All (None)
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs gap-1 text-muted-foreground"
                      onClick={handleResetToDefaults}
                      title="Reset to global defaults"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </Button>
                  </div>
                )}
              </div>

              {/* Tab 1: Operational Rights */}
              <TabsContent value="operations" className="mt-4 space-y-6">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-primary" />
                      Google Workspace &amp; Account Operations
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      Controls which actions this admin can execute on accounts
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {OPERATIONAL_RIGHTS.map(right => {
                      const enabled = rights[right.key] !== false;
                      return (
                        <div
                          key={right.key}
                          className={cn(
                            "flex items-center justify-between p-3.5 rounded-xl border transition-colors",
                            enabled ? "bg-card border-border/80" : "bg-muted/30 border-dashed border-border/60 opacity-80"
                          )}
                        >
                          <div className="space-y-0.5 pr-3">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-foreground">{right.label}</span>
                              <span className="text-[10px] font-medium text-muted-foreground bg-muted px-1.5 py-0.2 rounded">
                                {right.category}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-snug">{right.desc}</p>
                          </div>
                          <Switch
                            checked={enabled}
                            onCheckedChange={checked => handleToggleRight(right.key, checked)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Additional Privileges */}
                <div className="pt-2 border-t border-border">
                  <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-sky-500" />
                    Portal Features & Self-Service Privileges
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {PORTAL_PRIVILEGES.map(item => {
                      const enabled = rights[item.key] !== false;
                      return (
                        <div
                          key={item.key}
                          className={cn(
                            "flex items-center justify-between p-3.5 rounded-xl border transition-colors",
                            enabled ? "bg-card border-border/80" : "bg-muted/30 border-dashed border-border/60 opacity-80"
                          )}
                        >
                          <div className="space-y-0.5 pr-3">
                            <span className="text-xs font-semibold text-foreground">{item.label}</span>
                            <p className="text-[11px] text-muted-foreground leading-snug">{item.desc}</p>
                          </div>
                          <Switch
                            checked={enabled}
                            onCheckedChange={checked => handleToggleRight(item.key, checked)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </TabsContent>

              {/* Tab 2: Module Permissions */}
              <TabsContent value="modules" className="mt-4 space-y-4">
                {rights.viewOnly && (
                  <div className="flex items-start gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs text-blue-700 dark:text-blue-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>View-Only Admin:</strong> <strong>None (Hidden)</strong> hides a page from the sidebar, while <strong>Read Only</strong> makes it visible in read-only mode.
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">
                    Set granular role permissions (Full, Limited, Read-only, or None) for each section of the admin portal.
                  </p>
                </div>

                <div className="rounded-xl border border-border divide-y divide-border overflow-hidden">
                  {MODULE_OPTIONS.map(m => {
                    const level = perms[m.key] || "read";
                    const meta = LEVEL_CONFIG[level] || LEVEL_CONFIG.none;
                    return (
                      <div
                        key={m.key}
                        className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 hover:bg-muted/20 transition-colors gap-3"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-foreground">{m.label}</span>
                            <span className={cn("text-[10px] font-bold px-1.5 py-0.2 rounded border", meta.badgeCls)}>
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground">{m.description}</p>
                        </div>
                        <div className="w-48 shrink-0">
                          <Select
                            value={level}
                            onValueChange={(val: PermLevel) => handleSetPerm(m.key, val)}
                          >
                            <SelectTrigger className="h-8 text-xs bg-card">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-card border-border">
                              <SelectItem value="full" className="text-xs">Full (All Access)</SelectItem>
                              <SelectItem value="limited" className="text-xs">Limited (No Delete)</SelectItem>
                              <SelectItem value="read" className="text-xs">Read Only</SelectItem>
                              <SelectItem value="none" className="text-xs text-muted-foreground">None (Hidden)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border flex items-center justify-between bg-muted/40">
          <div className="text-xs text-muted-foreground">
            {hasCustomRights || hasCustomPerms ? (
              <span className="text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                Custom overrides will be applied for this admin
              </span>
            ) : (
              <span>Using global default rights and role permissions</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving || loading}
              className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              Save Rights & Permissions
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
