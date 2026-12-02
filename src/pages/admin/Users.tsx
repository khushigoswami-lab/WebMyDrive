import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, Wallet, UserX, UserCheck, ShieldAlert, RefreshCw,
  LogOut, Trash2, MoreHorizontal, UserCircle2, ChevronLeft,
  ChevronRight, Filter, UserPlus, X, Loader2, Download, Mail, Phone,
  Edit2, ArrowRightLeft, AtSign, Lock, Sparkles, ShieldCheck, Shield,
  Users as UsersIcon, KeyRound, Eye,
  FolderOpen, History, Forward, CalendarClock, Clock, MessageSquare, AlertTriangle, CheckCircle2, HardDrive,
  ChevronDown, Check, ReceiptText, FolderSync, Paperclip,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { safeDistanceToNow, formatBytes, cn } from "@/lib/utils";
import { usePermissions } from "@/contexts/PermissionsContext";
import { usePortalUiConfig } from "@/contexts/PortalUiConfigContext";
import { useUser } from "@/contexts/UserContext";
import EditUserModal from "@/components/admin/EditUserModal";
import RenameIdModal from "@/components/admin/RenameIdModal";
import ChangePasswordModal from "@/components/admin/ChangePasswordModal";
import UserAliasesModal from "@/components/admin/UserAliasesModal";
import AdminBackupCodesModal from "@/components/admin/AdminBackupCodesModal";
import AdminDriveTrashModal from "@/components/admin/AdminDriveTrashModal";
import AdminSendAsModal from "@/components/admin/AdminSendAsModal";
import AdminUserSharedDrivesModal from "@/components/admin/AdminUserSharedDrivesModal";
import AdminUserAuditLogsModal from "@/components/admin/AdminUserAuditLogsModal";
import AdminEmailForwardingModal from "@/components/admin/AdminEmailForwardingModal";
import AdminRightsModal from "@/components/admin/AdminRightsModal";
import { RenewalFollowupModal } from "@/components/admin/RenewalFollowupModal";
import { MarkRenewedModal } from "@/components/admin/MarkRenewedModal";
import UserTransactionsModal from "@/components/admin/UserTransactionsModal";
import UserPortalDrawer from "@/components/admin/UserPortalDrawer";
import { APP_DOMAIN } from "@/lib/api-config";

interface User {
  id: number;
  name: string | null;
  email: string;
  role: string;
  walletBalance: number;
  referralCode: string | null;
  createdAt: string;
  deletedAt?: string | null;
  isDisabled?: boolean;
  phone?: string | null;
  recoveryEmail?: string | null;
  recoveryPhone?: string | null;
  source?: string;
  plan?: string;
  planMismatch?: boolean;
  distributorId?: number | null;
  hasAdminAccess?: boolean;
  planStorageGB?: number;
  storageUsed?: number;
  storageLimit?: number;
  storagePercent?: number;
  sharedDrivesCount?: number;
  sharedDrivesStorage?: number;
  renewalDate?: string | null;
  daysUntilRenewal?: number | null;
  isOverdue?: boolean;
  billingPeriod?: string;
  autoRenew?: boolean;
  followupStatus?: string;
  followupMethod?: string | null;
  nextFollowupDate?: string | null;
  lastContactedAt?: string | null;
  latestFollowupNote?: string | null;
  invoicesTotal?: number;
  invoicesAttached?: number;
  invoicesMissing?: number;
}

interface InvoiceStats {
  totalCount: number;
  attachedCount: number;
  missingAttachmentCount: number;
  pre2021Count?: number;
  noRenewalCount?: number;
  earliestInvoiceDate?: string | null;
  usersWithInvoices: number;
  usersMissingAttachment: number;
}

type ZeroInvoiceCategory = "PRE_2021" | "NO_RENEWAL" | "ACTIVE_2021_PLUS";
type InvoiceCoverageFilter =
  | "ALL"
  | "HAS_INVOICES"
  | "ZERO_ALL"
  | "ZERO_PRE_2021"
  | "ZERO_NO_RENEWAL"
  | "ZERO_2021_PLUS";

const PRE_2021_CUTOFF_MS = Date.parse("2021-01-01T00:00:00Z");

function getZeroInvoiceCategory(u: User): ZeroInvoiceCategory {
  if (u.role === "ADMIN" || u.role === "DISTRIBUTOR" || !u.renewalDate) {
    return "NO_RENEWAL";
  }
  const normalized =
    u.renewalDate.includes(" ") && !u.renewalDate.includes("T")
      ? u.renewalDate.replace(" ", "T")
      : u.renewalDate;
  const ts = Date.parse(normalized);
  if (!Number.isNaN(ts) && ts < PRE_2021_CUTOFF_MS) {
    return "PRE_2021";
  }
  return "ACTIVE_2021_PLUS";
}

type Action = "suspend" | "activate" | "reset-password" | "force-logout" | "delete" | "reactivate" | "send-reactivation-link";
interface Confirm { user: User; action: Action }
type PlatformUserRole = "distributor" | "customer";

// ── Static maps ──────────────────────────────────────────────────────────────
const sourceBadge: Record<string, string> = {
  "Direct": "bg-surface-3 border-border text-muted-foreground",
  "User Referral": "bg-primary/20 text-primary border-blue-200",
  "Distributor": "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
};

const statChips: { label: string; filter: string; cls: string }[] = [
  { label: "All Accounts", filter: "", cls: "border-border text-muted-foreground hover:border-blue-300" },
  { label: "Distributor", filter: "Distributor", cls: "border-yellow-500/30 text-yellow-600 bg-yellow-500/10" },
  { label: "Direct", filter: "Direct", cls: "border-surface-3 text-muted-foreground bg-surface-2" },
  { label: "User Referral", filter: "User Referral", cls: "border-blue-200 text-primary bg-primary/10" },
];

const PAGE = 20;

// -- Password Reveal Dialog --
function PasswordRevealDialog({ info, onClose }: {
  info: { email: string; password: string; label: string } | null;
  onClose: () => void;
}) {
  if (!info) return null;
  const isLink = info.password.startsWith("http");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-md mx-4 p-6 space-y-4">
        <div className="w-12 h-12 rounded-xl bg-success/10 border border-success/20 flex items-center justify-center mx-auto">
          <UserCheck className="w-6 h-6 text-success" />
        </div>
        <div className="text-center">
          <h2 className="text-lg font-bold text-foreground">
            {isLink ? "Password Reset Link Generated" : info.label}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {isLink ? "Share this one-time link with the user. Valid for 24 hours." : "Save this password - it won't be shown again."}
          </p>
        </div>
        <div className="bg-surface-3 rounded-lg p-4 space-y-2">
          <p className="text-xs text-muted-foreground">User Email</p>
          <p className="font-mono text-sm font-semibold text-foreground break-all">{info.email}</p>
          <p className="text-xs text-muted-foreground mt-2">{isLink ? "Reset Link" : "Password"}</p>
          <p className={`font-mono font-bold text-primary break-all ${isLink ? "text-xs select-all bg-background/60 p-2.5 rounded-lg border border-border/50" : "text-xl tracking-wider"}`}>
            {info.password}
          </p>
        </div>
        <Button className="w-full" onClick={() => {
          navigator.clipboard?.writeText(info.password);
          toast.success(isLink ? "Reset link copied to clipboard!" : "Password copied to clipboard!");
          onClose();
        }}>
          {isLink ? "Copy Reset Link and Close" : "Copy Password and Close"}
        </Button>
      </motion.div>
    </div>
  );
}

// -- Add User Modal --
function AddUserModal({ open, onClose, onCreated, isSuperAdmin = false }: {
  open: boolean;
  onClose: () => void;
  onCreated: (user: User, password: string) => void;
  isSuperAdmin?: boolean;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [platformRole, setPlatformRole] = useState<PlatformUserRole>("customer");
  const [adminRole, setAdminRole] = useState<"USER" | "ADMIN">("USER");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) { toast.error("Email is required."); return; }
    setSaving(true);
    try {
      const endpoint = platformRole === "distributor" ? "/admin/distributors" : "/admin/users";
      const resolvedRole = platformRole === "distributor" ? undefined : (isSuperAdmin ? adminRole : "USER");
      const res = await api.post(endpoint, {
        name, email, password: password || undefined,
        role: resolvedRole,
      });
      const created: User = res.user || {
        id: res.distributor?.id ?? Date.now(), name: name || email, email,
        role: platformRole === "distributor" ? "DISTRIBUTOR" : "USER",
        walletBalance: 0, referralCode: null, createdAt: new Date().toISOString(),
      };
      onCreated(created, res.plainPassword);
      setName(""); setEmail(""); setPassword(""); setPlatformRole("customer");
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to create account");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-md mx-4 p-6"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-bold text-foreground">Add User</h2>
            <p className="text-sm text-muted-foreground">Manually create a Distributor or Customer</p>
          </div>
          <button onClick={onClose} className="p-2 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface-3">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-2 mb-5 p-1 bg-surface-3 rounded-lg">
          {(["customer", "distributor"] as const).map(r => (
            <button key={r} onClick={() => setPlatformRole(r)}
              className={`flex-1 py-1.5 rounded-md text-sm font-semibold transition-all ${platformRole === r
                ? "bg-card text-primary shadow-sm border border-border"
                : "text-muted-foreground hover:text-foreground"
                }`}>
              {r === "customer" ? "Customer" : "Distributor"}
            </button>
          ))}
        </div>

        {isSuperAdmin && platformRole === "customer" && (
          <div className="flex gap-2 mb-4 p-1 bg-surface-3 rounded-lg">
            {(["USER", "ADMIN"] as const).map(r => (
              <button key={r} onClick={() => setAdminRole(r)}
                className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all ${adminRole === r
                  ? "bg-card text-primary shadow-sm border border-border"
                  : "text-muted-foreground hover:text-foreground"
                  }`}>
                {r === "USER" ? "Regular User" : "Support Admin"}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Full Name</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Full name" className="mt-1" />
          </div>
          <div>
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email or Username</Label>
            <Input value={email} onChange={e => setEmail(e.target.value)} placeholder={`user@${APP_DOMAIN} or username`} className="mt-1" />
            {platformRole === "customer" && (
              <p className="text-[11px] text-muted-foreground mt-1">Directly creates a Google Workspace account (@{APP_DOMAIN})</p>
            )}
          </div>
          <div>
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Password (Optional)</Label>
            <Input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Leave blank to auto-generate" className="mt-1" autoComplete="new-password" />
          </div>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving} className="flex-1 bg-primary hover:bg-primary/90 text-white">
              {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating...</> : "Create Account"}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────
function EmptyState({ filtered, colSpan = 7 }: { filtered: boolean; colSpan?: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-20">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <UserCircle2 className="w-7 h-7 text-muted-foreground" />
          </div>
          <p className="text-sm font-medium text-muted-foreground">
            {filtered ? "No accounts match your filters" : "No accounts yet"}
          </p>
          <p className="text-xs text-muted-foreground max-w-xs">
            {filtered ? "Try adjusting your search or filter criteria." : "Accounts appear here once they sign up."}
          </p>
        </div>
      </td>
    </tr>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function UsersPage() {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { uiConfig, hydrateUiConfig } = usePortalUiConfig();
  const acctUi = uiConfig.accounts;
  const { user: adminUser, updateUser } = useUser();
  const isSuperAdmin = (adminUser?.role ?? "").toUpperCase() === "SUPERADMIN";
  const userRights = adminUser?.userRights;
  const canViewInvoices = isSuperAdmin || can("invoices", "view") || Boolean(userRights?.canAttachInvoices);
  const [users, setUsers] = useState<User[]>([]);
  const [invoiceStats, setInvoiceStats] = useState<InvoiceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [showAddUser, setShowAddUser] = useState(false);
  const [passwordReveal, setPasswordReveal] = useState<{ email: string; password: string; label: string } | null>(null);
  const [pendingImports, setPendingImports] = useState<number>(0);

  // New User Management Modal States
  const [editUserModal, setEditUserModal] = useState<User | null>(null);
  const [renameIdModal, setRenameIdModal] = useState<User | null>(null);
  const [changePasswordModal, setChangePasswordModal] = useState<User | null>(null);
  const [userAliasesModal, setUserAliasesModal] = useState<User | null>(null);
  const [backupCodesModal, setBackupCodesModal] = useState<User | null>(null);
  const [driveTrashModal, setDriveTrashModal] = useState<User | null>(null);
  const [sendAsModal, setSendAsModal] = useState<User | null>(null);
  const [emailForwardingModal, setEmailForwardingModal] = useState<User | null>(null);
  const [userSharedDrivesModal, setUserSharedDrivesModal] = useState<User | null>(null);
  const [userAuditLogsModal, setUserAuditLogsModal] = useState<User | null>(null);
  const [userTransactionsModal, setUserTransactionsModal] = useState<User | null>(null);
  const [renewalUserModal, setRenewalUserModal] = useState<User | null>(null);
  const [viewUserPortal, setViewUserPortal] = useState<User | null>(null);
  const [markRenewedUser, setMarkRenewedUser] = useState<User | null>(null);
  const [manageAdminRightsModal, setManageAdminRightsModal] = useState<User | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const handleToggleManagement = async (targetUser: User) => {
    setTogglingId(targetUser.id);
    const nextState = !targetUser.hasAdminAccess;
    try {
      await api.post(`/admin/users/${targetUser.id}/toggle-management-access`, { enabled: nextState });
      setUsers(prev => prev.map(u => u.id === targetUser.id ? { ...u, hasAdminAccess: nextState } : u));
      toast.success(nextState ? `Management portal access granted to ${targetUser.email}` : `Management portal access revoked for ${targetUser.email}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to update management portal access");
    } finally {
      setTogglingId(null);
    }
  };

  const [updatingFollowupStatusId, setUpdatingFollowupStatusId] = useState<number | null>(null);

  const handleUpdateFollowupStatus = async (targetUser: User, newStatus: string) => {
    if (newStatus === "RENEWED") {
      setMarkRenewedUser(targetUser);
      return;
    }

    setUpdatingFollowupStatusId(targetUser.id);
    setUsers(prev => prev.map(u => u.id === targetUser.id ? { ...u, followupStatus: newStatus } : u));

    try {
      await api.post(`/admin/users/${targetUser.id}/followups`, {
        status: newStatus,
        note: `Status updated to ${newStatus} directly from Users Directory`,
      });
      toast.success(`Follow-up status updated to ${newStatus}`);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.message || "Failed to update status");
      fetchUsers();
    } finally {
      setUpdatingFollowupStatusId(null);
    }
  };

  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">("ALL");
  const [needsAttachmentFilter, setNeedsAttachmentFilter] = useState(false);
  const [invoiceCoverageFilter, setInvoiceCoverageFilter] = useState<InvoiceCoverageFilter>("ALL");
  const [showFollowupColumn, setShowFollowupColumn] = useState<boolean>(Boolean(acctUi.showFollowupColumn));
  const [syncingStorageId, setSyncingStorageId] = useState<number | null>(null);

  useEffect(() => {
    setShowFollowupColumn(Boolean(acctUi.showFollowupColumn));
  }, [acctUi.showFollowupColumn]);
  const [syncingAllStorage, setSyncingAllStorage] = useState(false);
  const [syncingSharedDrives, setSyncingSharedDrives] = useState(false);

  const handleSyncStorage = async (targetUser: User) => {
    setSyncingStorageId(targetUser.id);
    try {
      const res: any = await api.post(`/admin/users/${targetUser.id}/sync-storage`);
      if (res && res.success) {
        setUsers(prev =>
          prev.map(u =>
            u.id === targetUser.id
              ? {
                  ...u,
                  storageUsed: res.storageUsed,
                  sharedDrivesCount: res.sharedDrivesCount,
                  sharedDrivesStorage: res.sharedDrivesStorage,
                }
              : u
          )
        );
        toast.success(`Live storage synced for ${targetUser.email}: ${formatBytes(res.storageUsed)}`);
      } else {
        toast.error(res?.error || "Failed to sync storage");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to sync live storage");
    } finally {
      setSyncingStorageId(null);
    }
  };

  const handleSyncAllStorage = async () => {
    setSyncingAllStorage(true);
    try {
      const res: any = await api.post("/admin/users/sync-all-storage?limit=30");
      if (res && res.success) {
        toast.success(`Live storage refreshed for ${res.synced} account(s)`);
        fetchUsers();
      } else {
        toast.error(res?.error || "Failed to batch sync storage");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to batch sync live storage");
    } finally {
      setSyncingAllStorage(false);
    }
  };

  const handleSyncSharedDrives = async () => {
    setSyncingSharedDrives(true);
    const toastId = "shared-drives-sync";
    const MAX_STAGE_BATCHES = 10;

    try {
      toast.loading("Syncing shared drives list...", { id: toastId });
      const drivesRes: any = await api.post("/admin/shared-drives/sync", { stage: "drives" });
      if (!drivesRes?.success) {
        toast.error(drivesRes?.error || "Failed to sync shared drives list", { id: toastId });
        return;
      }

      const syncedDrives = drivesRes?.drives?.synced ?? 0;
      const initialMembers =
        typeof drivesRes?.remainingMembers === "number"
          ? drivesRes.remainingMembers
          : typeof drivesRes?.members?.remaining === "number"
            ? drivesRes.members.remaining
            : 1;
      let remainingStorage =
        typeof drivesRes?.remainingStorage === "number"
          ? drivesRes.remainingStorage
          : typeof drivesRes?.storage?.remaining === "number"
            ? drivesRes.storage.remaining
            : 1;

      const runStageBatches = async (
        stage: "members" | "storage",
        initialRemaining: number
      ) => {
        let remaining = initialRemaining;
        let synced = 0;
        let batches = 0;
        while (remaining > 0 && batches < MAX_STAGE_BATCHES) {
          batches += 1;
          toast.loading(
            stage === "members"
              ? `Synced ${syncedDrives} drives. Syncing members (batch ${batches}/${MAX_STAGE_BATCHES}, ${remaining} remaining)...`
              : `Syncing shared drive storage (batch ${batches}/${MAX_STAGE_BATCHES}, ${remaining} remaining)...`,
            { id: toastId }
          );
          const res: any = await api.post("/admin/shared-drives/sync", {
            stage,
            forceAll: false,
            maxSeconds: 18,
          });
          if (!res?.success) {
            throw new Error(res?.error || `Failed to sync shared drive ${stage}`);
          }
          const stageSynced = res?.[stage]?.synced ?? 0;
          synced += stageSynced;
          const remainingKey = stage === "members" ? "remainingMembers" : "remainingStorage";
          const nextRemaining =
            typeof res?.[remainingKey] === "number"
              ? res[remainingKey]
              : typeof res?.[stage]?.remaining === "number"
                ? res[stage].remaining
                : 0;
          if (stage === "members" && typeof res?.remainingStorage === "number") {
            remainingStorage = res.remainingStorage;
          }
          if (nextRemaining >= remaining && stageSynced === 0) {
            remaining = nextRemaining;
            break;
          }
          remaining = nextRemaining;
        }
        return { synced, remaining };
      };

      const membersResult = await runStageBatches("members", initialMembers);
      const storageResult = await runStageBatches("storage", remainingStorage);

      fetchUsers();

      const summaryParts = [
        `${syncedDrives} drives`,
        `${membersResult.synced} member sets`,
        `${storageResult.synced} storage totals`,
      ];
      if (membersResult.remaining > 0 || storageResult.remaining > 0) {
        const remainingParts: string[] = [];
        if (membersResult.remaining > 0) remainingParts.push(`${membersResult.remaining} member sets`);
        if (storageResult.remaining > 0) remainingParts.push(`${storageResult.remaining} storage checks`);
        toast.success(
          `Synced ${summaryParts.join(", ")}. ${remainingParts.join(" and ")} remaining — click Sync Shared Drives again to continue.`,
          { id: toastId, duration: 6000 }
        );
      } else {
        toast.success(`Shared drives sync complete: ${summaryParts.join(", ")}.`, { id: toastId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to sync shared drives", { id: toastId });
    } finally {
      setSyncingSharedDrives(false);
    }
  };

  const fetchUsers = () => {
    setLoading(true);
    api.get("/admin/users?limit=500&skip=0")
      .then(data => {
        setUsers(data.users || []);
        if (data.invoiceStats) {
          setInvoiceStats({
            totalCount: Number(data.invoiceStats.totalCount ?? 0),
            attachedCount: Number(data.invoiceStats.attachedCount ?? 0),
            missingAttachmentCount: Number(data.invoiceStats.missingAttachmentCount ?? 0),
            pre2021Count: Number(data.invoiceStats.pre2021Count ?? 0),
            noRenewalCount: Number(data.invoiceStats.noRenewalCount ?? 0),
            earliestInvoiceDate: data.invoiceStats.earliestInvoiceDate ?? null,
            usersWithInvoices: Number(data.invoiceStats.usersWithInvoices ?? 0),
            usersMissingAttachment: Number(data.invoiceStats.usersMissingAttachment ?? 0),
          });
        } else {
          setInvoiceStats(null);
        }
        if (data.userRights || data.rolePermissions) {
          updateUser({
            userRights: data.userRights,
            rolePermissions: data.rolePermissions,
          });
        }
        if (data.portalUiConfig) {
          hydrateUiConfig(data.portalUiConfig);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    api.get("/admin/existing-users")
      .then(data => setPendingImports(data.pendingCount ?? 0))
      .catch(() => {});
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const activeCount = useMemo(() => users.filter(u => !u.isDisabled && !u.deletedAt).length, [users]);
  const suspendedCount = useMemo(() => users.filter(u => !!u.isDisabled || !!u.deletedAt).length, [users]);

  const effectiveInvoiceStats = useMemo<InvoiceStats>(() => {
    if (invoiceStats) return invoiceStats;
    return users.reduce<InvoiceStats>(
      (acc, u) => {
        const total = u.invoicesTotal ?? 0;
        const attached = u.invoicesAttached ?? 0;
        const missing = u.invoicesMissing ?? 0;
        acc.totalCount += total;
        acc.attachedCount += attached;
        acc.missingAttachmentCount += missing;
        if (total > 0) acc.usersWithInvoices += 1;
        if (missing > 0) acc.usersMissingAttachment += 1;
        return acc;
      },
      {
        totalCount: 0,
        attachedCount: 0,
        missingAttachmentCount: 0,
        usersWithInvoices: 0,
        usersMissingAttachment: 0,
      }
    );
  }, [invoiceStats, users]);

  const zeroInvoiceCounts = useMemo(() => {
    let pre2021 = 0;
    let noRenewal = 0;
    let active2021Plus = 0;
    users.forEach((u) => {
      if ((u.invoicesTotal ?? 0) === 0) {
        const cat = getZeroInvoiceCategory(u);
        if (cat === "PRE_2021") pre2021 += 1;
        else if (cat === "NO_RENEWAL") noRenewal += 1;
        else active2021Plus += 1;
      }
    });
    return {
      totalZero: pre2021 + noRenewal + active2021Plus,
      pre2021,
      noRenewal,
      active2021Plus,
    };
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return users.filter(u => {
      const matchesSearch = !q || u.email.includes(q) || (u.name ?? "").toLowerCase().includes(q);
      const matchesSource = !roleFilter || u.source === roleFilter;
      const isSuspended = !!u.isDisabled || !!u.deletedAt;
      const matchesStatus =
        statusFilter === "ALL" ? true :
        statusFilter === "ACTIVE" ? !isSuspended :
        isSuspended;
      const matchesNeedsAttachment = !needsAttachmentFilter || (u.invoicesMissing ?? 0) > 0;
      const invTotal = u.invoicesTotal ?? 0;
      let matchesInvoiceCoverage = true;
      if (invoiceCoverageFilter === "HAS_INVOICES") {
        matchesInvoiceCoverage = invTotal > 0;
      } else if (invoiceCoverageFilter === "ZERO_ALL") {
        matchesInvoiceCoverage = invTotal === 0;
      } else if (invoiceCoverageFilter === "ZERO_PRE_2021") {
        matchesInvoiceCoverage = invTotal === 0 && getZeroInvoiceCategory(u) === "PRE_2021";
      } else if (invoiceCoverageFilter === "ZERO_NO_RENEWAL") {
        matchesInvoiceCoverage = invTotal === 0 && getZeroInvoiceCategory(u) === "NO_RENEWAL";
      } else if (invoiceCoverageFilter === "ZERO_2021_PLUS") {
        matchesInvoiceCoverage = invTotal === 0 && getZeroInvoiceCategory(u) === "ACTIVE_2021_PLUS";
      }
      return matchesSearch && matchesSource && matchesStatus && matchesNeedsAttachment && matchesInvoiceCoverage;
    });
  }, [users, search, roleFilter, statusFilter, needsAttachmentFilter, invoiceCoverageFilter]);

  const pageSize = Math.max(5, Math.min(200, Number(acctUi.pageSize) || PAGE));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);

  const showStorageCol = acctUi.showStorageColumn !== false;
  const showPlanCol = acctUi.showPlanRenewalColumn !== false;
  const showSharedDrivesCol = acctUi.showSharedDrivesColumn !== false;
  const showInvoicesCol = canViewInvoices && acctUi.showInvoicesColumn !== false;
  const showStatusCol = acctUi.showStatusColumn !== false;
  const tableColSpan =
    2 +
    (showStorageCol ? 1 : 0) +
    (showPlanCol ? 1 : 0) +
    (showSharedDrivesCol ? 1 : 0) +
    (showInvoicesCol ? 1 : 0) +
    (showFollowupColumn ? 1 : 0) +
    (showStatusCol ? 1 : 0);

  const canClickAccount = (u: User): boolean => {
    if (acctUi.accountClickAction === "none") return false;
    if (acctUi.accountClickAction === "portal") return true;
    if (acctUi.accountClickAction === "edit") {
      return u.role !== "DISTRIBUTOR" && (isSuperAdmin || (userRights?.canEditProfile !== false && can("users", "edit")));
    }
    return canViewInvoices && u.role !== "DISTRIBUTOR";
  };

  const handleAccountClick = (u: User) => {
    if (acctUi.accountClickAction === "portal") {
      setViewUserPortal(u);
    } else if (acctUi.accountClickAction === "edit") {
      setEditUserModal(u);
    } else if (acctUi.accountClickAction === "invoices") {
      setUserTransactionsModal(u);
    }
  };

  const handleCreated = (user: User, password: string) => {
    setUsers(prev => [user, ...prev]);
    setPasswordReveal({ email: user.email, password, label: user.role === "DISTRIBUTOR" ? "Distributor" : "User" });
  };

  const handleConfirm = async () => {
    if (!confirm) return;
    const { user, action } = confirm;
    setConfirm(null);
    try {
      if (action === "suspend") {
        let actualId = user.id;
        let endpoint = `/admin/users/${actualId}/suspend`;
        if (user.role === "DISTRIBUTOR") {
          actualId -= 1000000;
          endpoint = `/admin/distributors/${actualId}/toggle-status`;
        }
        await api.post(endpoint, {});
        setUsers(prev => prev.map(u => u.id === user.id ? { ...u, isDisabled: true } : u));
        toast.success(`Account for ${user.name || user.email} suspended.`);
      } else if (action === "activate") {
        let actualId = user.id;
        let endpoint = `/admin/users/${actualId}/unsuspend`;
        if (user.role === "DISTRIBUTOR") {
          actualId -= 1000000;
          endpoint = `/admin/distributors/${actualId}/toggle-status`;
        }
        await api.post(endpoint, {});
        setUsers(prev => prev.map(u => u.id === user.id ? { ...u, isDisabled: false } : u));
        toast.success(`Account for ${user.name || user.email} restored and unsuspended.`);
      } else if (action === "reset-password") {
        let actualId = user.id;
        let endpoint = `/admin/users/${actualId}/reset-password`;
        if (user.role === "DISTRIBUTOR") {
          actualId -= 1000000;
          endpoint = `/admin/distributors/${actualId}/reset-password`;
        }
        const res = await api.post(endpoint, {});
        setPasswordReveal({ email: user.email, password: res.plainPassword, label: "Password Reset" });
      } else if (action === "delete") {
        let actualId = user.id;
        let endpoint = `/admin/users/${actualId}`;
        if (user.role === "DISTRIBUTOR") {
          actualId -= 1000000;
          endpoint = `/admin/distributors/${actualId}`;
        }
        await api.delete(endpoint);
        const now = new Date().toISOString();
        setUsers(prev => prev.map(u => u.id === user.id ? { ...u, deletedAt: now } : u));
        toast.success(`${user.name || user.email} suspended. Google Workspace account will be permanently deleted in 32 days.`, { duration: 6000 });
      } else if (action === "reactivate") {
        await api.post(`/admin/users/${user.id}/reactivate`, {});
        setUsers(prev => prev.map(u => u.id === user.id ? { ...u, deletedAt: null, isDisabled: false } : u));
        toast.success(`${user.name || user.email} reactivated successfully.`);
      } else if (action === "send-reactivation-link") {
        await api.post(`/admin/users/${user.id}/send-reactivation-link`, {});
        toast.success(`Reactivation link sent to ${user.email}`, { duration: 5000 });
      } else if (action === "force-logout") {
        await api.post(`/admin/users/${user.id}/force-logout`, {});
        toast.success(`All active sessions revoked for ${user.name || user.email}`);
      } else {
        toast.info(`Action "${action}" recorded`);
      }
    } catch (e: any) {
      toast.error(e.message || "Action failed");
    }
  };

  const handleAction = (user: User, action: Action) => {
    if (["suspend", "activate", "force-logout", "delete", "reset-password", "reactivate"].includes(action)) {
      setConfirm({ user, action });
    } else if (action === "send-reactivation-link") {
      api.post(`/admin/users/${user.id}/send-reactivation-link`, {})
        .then(() => toast.success(`Reactivation link sent to ${user.email}`))
        .catch((e: any) => toast.error(e.message || "Failed to send reactivation link"));
    } else {
      toast.info(`Action "${action}" noted`);
    }
  };

  const counts = statChips.reduce<Record<string, number>>((acc, chip) => {
    acc[chip.filter] = chip.filter === "" ? users.length : users.filter(u => u.source === chip.filter).length;
    return acc;
  }, {});

  const daysLeft = (u: User | undefined) => {
    if (!u?.deletedAt) return 30;
    return Math.max(0, 30 - Math.floor((Date.now() - new Date(u.deletedAt).getTime()) / 86400000));
  };

  const confirmConfig: Record<Action, { title: string; desc: React.ReactNode; btnCls: string; btnLabel: string }> = {
    "suspend": {
      title: `Suspend User: ${confirm?.user.name || confirm?.user.email}`,
      desc: (
        <div className="space-y-2">
          <p>This user will be immediately blocked from signing in to WebMyDrive.</p>
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Their Google Workspace account and mail access will also be suspended. You can unsuspend the account at any time.
          </p>
        </div>
      ),
      btnCls: "bg-amber-600 hover:bg-amber-700 text-white",
      btnLabel: "Yes, Suspend Account",
    },
    "activate": {
      title: `Unsuspend / Restore User: ${confirm?.user.name || confirm?.user.email}`,
      desc: (
        <div className="space-y-2">
          <p>This user will be restored and will be able to log in to WebMyDrive again.</p>
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            Their Google Workspace account and email access will be re-enabled immediately.
          </p>
        </div>
      ),
      btnCls: "bg-emerald-600 hover:bg-emerald-700 text-white",
      btnLabel: "Yes, Unsuspend User",
    },
    "force-logout":   { title: "Force Logout",    desc: `Revoke all active sessions for ${confirm?.user.email}?`, btnCls: "bg-danger hover:bg-danger/90 text-white", btnLabel: "Yes, Force Logout" },
    "reset-password": { title: "Reset Password",  desc: `Generate secure password reset link for ${confirm?.user.email}?`, btnCls: "bg-primary text-white", btnLabel: "Generate Reset Link" },
    "reactivate":     { title: "Reactivate User", desc: `Restore ${confirm?.user.name || confirm?.user.email} and unsuspend their Google Workspace account?`, btnCls: "bg-emerald-600 hover:bg-emerald-700 text-white", btnLabel: "Yes, Reactivate" },
    "delete": {
      title: `Delete User: ${confirm?.user.name || confirm?.user.email}`,
      desc: (
        <div className="space-y-3">
          <p>This user will be suspended from the portal and their Google Workspace account will be locked immediately.</p>
          <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-amber-700 text-xs font-medium">
            ⚠️ You can reactivate this account within <strong>30 days</strong>. After that, the Google Workspace account will be permanently deleted and cannot be restored.
          </div>
          <p className="text-xs">Are you sure you want to delete <strong>{confirm?.user.email}</strong>?</p>
        </div>
      ),
      btnCls: "bg-red-700 hover:bg-red-800 text-white",
      btnLabel: "Yes, Delete User",
    },
    "send-reactivation-link": {
      title: "Send Reactivation Link",
      desc: `Send reactivation link to ${confirm?.user.email}?`,
      btnCls: "bg-primary text-white",
      btnLabel: "Send Email",
    },
  };
  const cc = confirm ? confirmConfig[confirm.action] : null;

  if (loading) return (
    <div className="p-6 flex items-center justify-center py-24">
      <Loader2 className="w-9 h-9 animate-spin text-primary" />
    </div>
  );

  return (
    <div className="p-6 space-y-5">
      {/* Legacy import banner */}
      {pendingImports > 0 && (
        <button
          onClick={() => navigate("/admin/import-users")}
          className="w-full flex items-center justify-between px-4 py-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 rounded-xl text-left hover:bg-amber-100 dark:hover:bg-amber-950/50 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Download className="w-4 h-4 text-amber-600" />
            <span className="text-sm font-medium text-amber-800 dark:text-amber-300">
              {pendingImports} legacy Google Workspace {pendingImports === 1 ? "account has" : "accounts have"} not been imported to the portal yet.
            </span>
          </div>
          <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold shrink-0 ml-4">Import now →</span>
        </button>
      )}
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Accounts
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage domain users, Google Workspace accounts, and access permissions
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchUsers}
            disabled={loading}
            className="gap-2 bg-card hover:bg-surface-3 border-border text-xs h-9"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-primary" : ""}`} />
            <span>Sync Directory</span>
          </Button>
          {(isSuperAdmin || (can("users", "edit") && userRights?.canSyncGoogleWorkspace !== false)) && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncAllStorage}
                disabled={syncingAllStorage || syncingSharedDrives || loading}
                className="gap-2 bg-card hover:bg-surface-3 border-border text-xs h-9"
                title="Fetch real-time storage quotas from Google Workspace"
              >
                <HardDrive className={`w-3.5 h-3.5 ${syncingAllStorage ? "animate-spin text-primary" : "text-indigo-500"}`} />
                <span>{syncingAllStorage ? "Syncing Storage..." : "Sync Live Storage"}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncSharedDrives}
                disabled={syncingSharedDrives || syncingAllStorage || loading}
                className="gap-2 bg-card hover:bg-surface-3 border-border text-xs h-9"
                title="Sync tenant Shared Drives, members, and storage"
              >
                <FolderSync className={`w-3.5 h-3.5 ${syncingSharedDrives ? "animate-spin text-primary" : "text-indigo-500"}`} />
                <span>{syncingSharedDrives ? "Syncing Shared Drives..." : "Sync Shared Drives"}</span>
              </Button>
            </>
          )}
          {can("users", "create") && (isSuperAdmin || userRights?.canCreateGoogleUser !== false) && (
            <Button
              size="sm"
              onClick={() => setShowAddUser(true)}
              className="bg-primary hover:bg-primary/90 text-white gap-1.5 text-xs h-9 shadow-sm"
            >
              <UserPlus className="w-4 h-4" /> Add User
            </Button>
          )}
        </div>
      </div>

      {/* Invoice & Attachment Summary Strip */}
      {canViewInvoices && acctUi.showInvoiceKpiStrip !== false && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card className="border-border/60 bg-card/80 shadow-sm">
              <CardContent className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Total Invoices</p>
                  <p className="text-2xl font-bold text-foreground mt-0.5">{effectiveInvoiceStats.totalCount}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    across {effectiveInvoiceStats.usersWithInvoices} account{effectiveInvoiceStats.usersWithInvoices === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                  <ReceiptText className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60 bg-card/80 shadow-sm">
              <CardContent className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Attached</p>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{effectiveInvoiceStats.attachedCount}</p>
                  <p className="text-xs text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                    PDF / receipt attached
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>

            <button
              type="button"
              onClick={() => { setNeedsAttachmentFilter(prev => !prev); setPage(1); }}
              aria-pressed={needsAttachmentFilter}
              className="text-left group cursor-pointer focus:outline-none"
            >
              <Card className={cn(
                "border-border/60 bg-card/80 shadow-sm transition-all",
                needsAttachmentFilter
                  ? "ring-2 ring-amber-500 border-amber-500/60 bg-amber-500/10"
                  : "hover:border-amber-500/40 hover:bg-amber-500/5"
              )}>
                <CardContent className="p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                      <span>Missing Attachments</span>
                      {needsAttachmentFilter && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
                          Filtered
                        </span>
                      )}
                    </p>
                    <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">{effectiveInvoiceStats.missingAttachmentCount}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      across {effectiveInvoiceStats.usersMissingAttachment} account{effectiveInvoiceStats.usersMissingAttachment === 1 ? "" : "s"}
                      {" · "}
                      <span className="text-amber-600 dark:text-amber-400 font-medium">
                        {needsAttachmentFilter ? "Clear filter" : "Click to filter"}
                      </span>
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                    <Paperclip className="w-5 h-5" />
                  </div>
                </CardContent>
              </Card>
            </button>
          </div>

          {/* 0-Invoice & Excluded Scope Strip (Pre-2021 / No Renewal) */}
          {(zeroInvoiceCounts.totalZero > 0 || (effectiveInvoiceStats.noRenewalCount ?? 0) > 0) && (
            <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl border border-border/60 bg-card/60 text-[11px]">
              <span className="font-semibold text-muted-foreground">0-Invoice / Excluded Breakdown:</span>
              <button
                type="button"
                onClick={() => {
                  setInvoiceCoverageFilter(prev => prev === "ZERO_PRE_2021" ? "ALL" : "ZERO_PRE_2021");
                  setPage(1);
                }}
                title="Accounts whose workspace renewal is before 2021 (legacy pre-2021 invoices are not in Zoho Books / won't come)"
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors cursor-pointer",
                  invoiceCoverageFilter === "ZERO_PRE_2021"
                    ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 font-semibold"
                    : "bg-surface-2 text-muted-foreground border-border/70 hover:text-foreground"
                )}
              >
                <span>Pre-2021 Renewal (0 Inv): <strong>{zeroInvoiceCounts.pre2021}</strong></span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInvoiceCoverageFilter(prev => prev === "ZERO_NO_RENEWAL" ? "ALL" : "ZERO_NO_RENEWAL");
                  setPage(1);
                }}
                title="Portal Admin, Distributor, or accounts without a renewal date (no invoices expected)"
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors cursor-pointer",
                  invoiceCoverageFilter === "ZERO_NO_RENEWAL"
                    ? "bg-primary/15 text-primary border-primary/40 font-semibold"
                    : "bg-surface-2 text-muted-foreground border-border/70 hover:text-foreground"
                )}
              >
                <span>No Renewal / Admin (0 Inv): <strong>{zeroInvoiceCounts.noRenewal}</strong></span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInvoiceCoverageFilter(prev => prev === "ZERO_2021_PLUS" ? "ALL" : "ZERO_2021_PLUS");
                  setPage(1);
                }}
                title="Active 2021+ renewal accounts that currently have 0 invoices recorded"
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors cursor-pointer",
                  invoiceCoverageFilter === "ZERO_2021_PLUS"
                    ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40 font-semibold"
                    : "bg-surface-2 text-muted-foreground border-border/70 hover:text-foreground"
                )}
              >
                <span>2021+ With 0 Invoices: <strong>{zeroInvoiceCounts.active2021Plus}</strong></span>
              </button>
              {(effectiveInvoiceStats.noRenewalCount ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => navigate("/admin/invoices?renewalYear=NONE")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border/70 bg-surface-2 text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors cursor-pointer ml-auto"
                  title="Open Invoices page filtered to invoices with No Renewal Date"
                >
                  <span>Invoices w/o Renewal Date: <strong>{effectiveInvoiceStats.noRenewalCount}</strong> →</span>
                </button>
              )}
              <span className="text-muted-foreground/80">
                · Pre-2021 invoices in DB: <strong>{effectiveInvoiceStats.pre2021Count ?? 0}</strong>
              </span>
              <button
                type="button"
                onClick={() => navigate("/admin/invoices?tab=gaps")}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 font-semibold transition-colors cursor-pointer"
                title="View year-by-year (2020–2026) invoice gaps and 0-invoice IDs and export 1-tab Excel"
              >
                <span>Invoice Gaps (2020–2026) →</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search and Filters Bar */}
      <Card className="glass border-border/50 shadow-sm">
        <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search user name or email..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              className="pl-10 bg-surface-2 border-border/60 focus:border-primary/50 text-sm h-10"
            />
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            {(["ALL", "ACTIVE", "SUSPENDED"] as const).map(filter => (
              <Button
                key={filter}
                variant={statusFilter === filter ? "default" : "outline"}
                size="sm"
                onClick={() => { setStatusFilter(filter); setPage(1); }}
                className={`text-xs h-8 capitalize font-medium ${
                  statusFilter === filter ? "glow-primary" : "bg-surface-2 text-muted-foreground border-border/60"
                }`}
              >
                {filter.toLowerCase()} ({filter === "ALL" ? users.length : filter === "ACTIVE" ? activeCount : suspendedCount})
              </Button>
            ))}

            {canViewInvoices && acctUi.showNeedsAttachFilter !== false && (effectiveInvoiceStats.usersMissingAttachment > 0 || needsAttachmentFilter) && (
              <Button
                type="button"
                variant={needsAttachmentFilter ? "default" : "outline"}
                size="sm"
                aria-pressed={needsAttachmentFilter}
                onClick={() => { setNeedsAttachmentFilter(prev => !prev); setPage(1); }}
                className={cn(
                  "text-xs h-8 font-medium gap-1.5 shrink-0",
                  needsAttachmentFilter
                    ? "bg-amber-600 hover:bg-amber-700 text-white border-amber-600"
                    : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20"
                )}
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>Needs Attach ({effectiveInvoiceStats.usersMissingAttachment})</span>
              </Button>
            )}

            {canViewInvoices && (
              <select
                value={invoiceCoverageFilter}
                onChange={e => { setInvoiceCoverageFilter(e.target.value as InvoiceCoverageFilter); setPage(1); }}
                aria-label="Filter by invoice coverage"
                className="px-3 h-8 rounded-md bg-surface-2 border border-border/60 text-xs text-foreground appearance-none min-w-[140px] focus:outline-none"
              >
                <option value="ALL">All Invoice Coverage</option>
                <option value="HAS_INVOICES">Has Invoices</option>
                <option value="ZERO_ALL">0 Invoices (All)</option>
                <option value="ZERO_PRE_2021">0 Inv · Pre-2021 (Legacy)</option>
                <option value="ZERO_NO_RENEWAL">0 Inv · No Renewal / Admin</option>
                <option value="ZERO_2021_PLUS">0 Inv · 2021+ Renewal</option>
              </select>
            )}

            {acctUi.showSourceFilter !== false && (
              <select
                value={roleFilter}
                onChange={e => { setRoleFilter(e.target.value); setPage(1); }}
                className="px-3 h-8 rounded-md bg-surface-2 border border-border/60 text-xs text-foreground appearance-none min-w-[110px] focus:outline-none"
              >
                <option value="">All Sources</option>
                <option value="Distributor">Distributor</option>
                <option value="Direct">Direct</option>
                <option value="User Referral">User Referral</option>
              </select>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Accounts Directory Table */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
        className="rounded-xl bg-card border border-border shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border/50 flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <UsersIcon className="w-4 h-4 text-primary" />
            Accounts Directory ({filtered.length})
          </h2>
          <div className="flex items-center gap-3">
            {acctUi.showFollowupToggleBtn !== false && (isSuperAdmin || can("renewals", "view")) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-pressed={showFollowupColumn}
                onClick={() => setShowFollowupColumn(prev => !prev)}
                className={cn(
                  "h-7 px-2.5 text-[11px] gap-1.5 font-medium",
                  showFollowupColumn
                    ? "bg-primary/10 text-primary border-primary/40 hover:bg-primary/15"
                    : "bg-surface-2 text-muted-foreground border-border/60 hover:text-foreground"
                )}
              >
                <CalendarClock className="w-3 h-3" />
                <span>{showFollowupColumn ? "Hide Follow-up" : "Show Follow-up"}</span>
              </Button>
            )}
            <span className="text-xs text-muted-foreground hidden sm:inline">
              {acctUi.accountClickAction === "none"
                ? "Click any action to manage credentials & aliases"
                : acctUi.accountClickAction === "portal"
                ? "Click any account to preview portal"
                : acctUi.accountClickAction === "edit"
                ? "Click any account to edit profile"
                : "Click any account to view invoices"}
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-surface-2">
                {[
                  "User Account",
                  ...(showStorageCol ? ["Storage Usage"] : []),
                  ...(showPlanCol ? ["Plan & Renewal"] : []),
                  ...(showSharedDrivesCol ? ["Shared Drives"] : []),
                  ...(showInvoicesCol ? ["Invoices"] : []),
                  ...(showFollowupColumn ? ["Follow-up"] : []),
                  ...(showStatusCol ? ["Status"] : []),
                  "Actions",
                ].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                <EmptyState
                  filtered={!!(search || roleFilter || statusFilter !== "ALL" || needsAttachmentFilter || invoiceCoverageFilter !== "ALL")}
                  colSpan={tableColSpan}
                />
              ) : (
                paginated.map((user, i) => {
                  const storageLimit = user.storageLimit || ((user.planStorageGB || 500) * 1024 * 1024 * 1024);
                  const storagePct = storageLimit > 0 ? Math.min(100, ((user.storageUsed || 0) / storageLimit) * 100) : 0;
                  const isSoon = user.daysUntilRenewal !== null && user.daysUntilRenewal !== undefined && user.daysUntilRenewal <= 15 && user.daysUntilRenewal >= 0;
                  const isOver = !!user.isOverdue || (user.daysUntilRenewal !== null && user.daysUntilRenewal !== undefined && user.daysUntilRenewal < 0);

                  return (
                    <motion.tr key={user.id}
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.025 }}
                      className="border-b border-border hover:bg-surface-2/60 transition-colors group">

                      {/* 1. User Account */}
                      <td className="px-4 py-3.5">
                        {canClickAccount(user) ? (
                          <button
                            type="button"
                            onClick={() => handleAccountClick(user)}
                            title={
                              acctUi.accountClickAction === "portal"
                                ? "Click to preview user portal"
                                : acctUi.accountClickAction === "edit"
                                ? "Click to edit user profile"
                                : "Click to view transactions & invoices"
                            }
                            className="flex items-center gap-3 text-left group/acct cursor-pointer focus:outline-none"
                          >
                            <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 group-hover/acct:bg-primary/20 group-hover/acct:border-primary/40 transition-colors flex items-center justify-center text-primary text-xs font-bold shrink-0">
                              {(user.name ?? user.email).charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-primary group-hover/acct:underline truncate max-w-[160px]">
                                {user.name ?? "—"}
                              </p>
                              <p className="text-xs text-primary/80 group-hover/acct:text-primary underline-offset-2 group-hover/acct:underline truncate max-w-[180px] font-mono">
                                {user.email}
                              </p>
                              {user.phone ? (
                                <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                                  <Phone className="w-3 h-3" /> {user.phone}
                                </p>
                              ) : null}
                            </div>
                          </button>
                        ) : (
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary text-xs font-bold shrink-0">
                              {(user.name ?? user.email).charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-foreground truncate max-w-[160px]">{user.name ?? "—"}</p>
                              <p className="text-xs text-muted-foreground truncate max-w-[180px] font-mono">{user.email}</p>
                              {user.phone ? (
                                <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                                  <Phone className="w-3 h-3" /> {user.phone}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* 2. Storage Usage */}
                      {showStorageCol && (
                      <td className="px-4 py-3.5 min-w-[185px]">
                        <div className="space-y-1">
                          <div className="flex items-baseline justify-between text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-bold text-foreground">
                                {formatBytes(user.storageUsed || 0)}
                              </span>
                              {(isSuperAdmin || (can("users", "edit") && userRights?.canSyncGoogleWorkspace !== false)) && (
                                <button
                                  type="button"
                                  disabled={syncingStorageId === user.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSyncStorage(user);
                                  }}
                                  className="p-0.5 text-muted-foreground hover:text-primary transition-colors cursor-pointer rounded hover:bg-surface-3 shrink-0"
                                  title="Sync live storage quota from Google Workspace"
                                >
                                  <RefreshCw className={cn("w-3 h-3", syncingStorageId === user.id && "animate-spin text-primary")} />
                                </button>
                              )}
                            </div>
                            <span className="text-[10px] text-muted-foreground font-medium shrink-0">
                              {storagePct.toFixed(1)}% of {formatBytes(storageLimit)}
                            </span>
                          </div>
                          <div className="w-full bg-surface-3 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                storagePct >= 90 ? "bg-red-500" : storagePct >= 75 ? "bg-amber-500" : "bg-primary"
                              }`}
                              style={{ width: `${Math.max(2, storagePct)}%` }}
                            />
                          </div>
                          {(user.sharedDrivesStorage || 0) > 0 && (
                            <span className="text-[10px] text-muted-foreground font-medium block">
                              Shared: {formatBytes(user.sharedDrivesStorage || 0)} ({user.sharedDrivesCount || 0} drives)
                            </span>
                          )}
                        </div>
                      </td>
                      )}

                      {/* 3. Plan & Renewal */}
                      {showPlanCol && (
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-foreground truncate max-w-[120px]">{user.plan ?? "None"}</span>
                            {user.role === "ADMIN" && (
                              <button
                                type="button"
                                onClick={() => isSuperAdmin && setManageAdminRightsModal(user)}
                                className={cn(
                                  "inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-violet-500/15 text-violet-600 border border-violet-500/30",
                                  isSuperAdmin && "hover:bg-violet-500/25 cursor-pointer"
                                )}
                                title={isSuperAdmin ? "Click to configure rights & permissions" : "Support Admin"}
                              >
                                <Shield className="w-2.5 h-2.5" />
                                Admin
                              </button>
                            )}
                            {user.planMismatch && (
                              <span title="Plan mismatch: latest order plan differs from workspace plan" className="flex-shrink-0 w-4 h-4 rounded-full bg-amber-100 border border-amber-400 flex items-center justify-center text-amber-600 text-[9px] font-bold cursor-help">!</span>
                            )}
                          </div>
                          {user.renewalDate ? (
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <span className="text-muted-foreground">{new Date(user.renewalDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                              {isOver ? (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-red-500/15 text-red-600 border border-red-500/30">Overdue</span>
                              ) : isSoon ? (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/15 text-amber-600 border border-amber-500/30">{user.daysUntilRenewal}d left</span>
                              ) : (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-medium bg-emerald-500/10 text-emerald-600">{user.daysUntilRenewal}d</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground italic">No renewal set</span>
                          )}
                        </div>
                      </td>
                      )}

                      {/* 4. Shared Drives */}
                      {showSharedDrivesCol && (
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                        <button
                          onClick={() => setUserSharedDrivesModal(user)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border/80 bg-surface-2 hover:bg-surface-3 transition-colors text-foreground font-medium text-xs group-hover:border-primary/40"
                          title="Click to view user shared drives"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-blue-500" />
                          <span>{user.sharedDrivesCount || 0} Drives</span>
                        </button>
                      </td>
                      )}

                      {/* 4b. Invoices & Attachments */}
                      {showInvoicesCol && (() => {
                        const invTotal = user.invoicesTotal ?? 0;
                        const invAttached = user.invoicesAttached ?? 0;
                        const invMissing = user.invoicesMissing ?? 0;
                        const zeroCat = invTotal === 0 ? getZeroInvoiceCategory(user) : null;
                        return (
                          <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                            <button
                              type="button"
                              onClick={() => setUserTransactionsModal(user)}
                              title={
                                zeroCat === "PRE_2021"
                                  ? "Pre-2021 renewal — historical pre-2021 invoices are not in Zoho Books"
                                  : zeroCat === "NO_RENEWAL"
                                  ? "No renewal date / portal admin or distributor — no invoices expected"
                                  : "Click to view invoices & attach PDFs"
                              }
                              className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors font-medium text-xs cursor-pointer",
                                invMissing > 0
                                  ? "border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                  : invTotal > 0
                                  ? "border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                  : zeroCat === "PRE_2021"
                                  ? "border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/15 text-amber-700/80 dark:text-amber-300/80"
                                  : "border-border/80 bg-surface-2 hover:bg-surface-3 text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {invTotal > 0 ? (
                                <>
                                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                                  <span>{invAttached}/{invTotal}</span>
                                  {invMissing > 0 ? (
                                    <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-200">
                                      {invMissing} missing
                                    </span>
                                  ) : (
                                    <span className="text-[11px] opacity-85">attached</span>
                                  )}
                                </>
                              ) : zeroCat === "PRE_2021" ? (
                                <>
                                  <ReceiptText className="w-3.5 h-3.5 shrink-0" />
                                  <span>0 Inv · Pre-2021</span>
                                </>
                              ) : zeroCat === "NO_RENEWAL" ? (
                                <>
                                  <ReceiptText className="w-3.5 h-3.5 shrink-0" />
                                  <span>0 Inv · No Renewal</span>
                                </>
                              ) : (
                                <>
                                  <ReceiptText className="w-3.5 h-3.5 shrink-0" />
                                  <span>0 Invoices</span>
                                </>
                              )}
                            </button>
                          </td>
                        );
                      })()}

                      {/* 5. Follow-up (Optional Column, Hidden by Default) */}
                      {showFollowupColumn && (
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                        <div className="flex items-center gap-1.5">
                          {(isSuperAdmin || can("renewals", "edit") || can("users", "edit")) ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  disabled={updatingFollowupStatusId === user.id}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer hover:shadow-xs hover:brightness-105 active:scale-95 ${
                                    user.followupStatus === "RENEWED"
                                      ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/25"
                                      : user.followupStatus === "IN_DISCUSSION"
                                      ? "bg-purple-500/15 text-purple-600 border-purple-500/30 hover:bg-purple-500/25"
                                      : user.followupStatus === "CONTACTED"
                                      ? "bg-blue-500/15 text-blue-600 border-blue-500/30 hover:bg-blue-500/25"
                                      : user.followupStatus === "DECLINED"
                                      ? "bg-rose-500/15 text-rose-600 border-rose-500/30 hover:bg-rose-500/25"
                                      : user.followupStatus === "CHURNED"
                                      ? "bg-zinc-500/15 text-zinc-600 border-zinc-500/30 hover:bg-zinc-500/25"
                                      : "bg-surface-3 text-muted-foreground border-border hover:bg-surface-3/80"
                                  }`}
                                  title="Click to update follow-up status"
                                >
                                  {updatingFollowupStatusId === user.id ? (
                                    <Loader2 className="w-2.5 h-2.5 animate-spin mr-0.5" />
                                  ) : null}
                                  <span>{user.followupStatus || "PENDING"}</span>
                                  <ChevronDown className="w-2.5 h-2.5 opacity-60 ml-0.5" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="start" className="bg-card border-border w-52 p-1.5 shadow-xl rounded-xl z-50">
                                <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1">
                                  Update Status Directly
                                </DropdownMenuLabel>
                                <DropdownMenuSeparator className="my-1" />
                                <DropdownMenuItem
                                  onClick={() => handleUpdateFollowupStatus(user, "PENDING")}
                                  className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium"
                                >
                                  <span className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                                    Pending
                                  </span>
                                  {user.followupStatus === "PENDING" && <Check className="w-3.5 h-3.5 text-primary" />}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleUpdateFollowupStatus(user, "CONTACTED")}
                                  className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium"
                                >
                                  <span className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                                    Contacted
                                  </span>
                                  {user.followupStatus === "CONTACTED" && <Check className="w-3.5 h-3.5 text-primary" />}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleUpdateFollowupStatus(user, "IN_DISCUSSION")}
                                  className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium"
                                >
                                  <span className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-purple-500" />
                                    In Discussion
                                  </span>
                                  {user.followupStatus === "IN_DISCUSSION" && <Check className="w-3.5 h-3.5 text-primary" />}
                                </DropdownMenuItem>

                                <DropdownMenuSeparator className="my-1" />

                                <DropdownMenuItem
                                  onClick={() => handleUpdateFollowupStatus(user, "RENEWED")}
                                  className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-bold text-emerald-600 bg-emerald-500/10 focus:bg-emerald-500/20"
                                >
                                  <span className="flex items-center gap-2">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    Mark as Renewed
                                  </span>
                                  <Sparkles className="w-3 h-3 text-emerald-500" />
                                </DropdownMenuItem>

                                <DropdownMenuSeparator className="my-1" />

                                <DropdownMenuItem
                                  onClick={() => handleUpdateFollowupStatus(user, "DECLINED")}
                                  className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium text-rose-600"
                                >
                                  <span className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                                    Declined
                                  </span>
                                  {user.followupStatus === "DECLINED" && <Check className="w-3.5 h-3.5 text-rose-600" />}
                                </DropdownMenuItem>

                                <DropdownMenuItem
                                  onClick={() => handleUpdateFollowupStatus(user, "CHURNED")}
                                  className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium text-zinc-500"
                                >
                                  <span className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-zinc-400" />
                                    Churned
                                  </span>
                                  {user.followupStatus === "CHURNED" && <Check className="w-3.5 h-3.5 text-zinc-500" />}
                                </DropdownMenuItem>

                                {user.role !== "DISTRIBUTOR" && (isSuperAdmin || can("renewals", "view")) && (
                                  <>
                                    <DropdownMenuSeparator className="my-1" />
                                    <DropdownMenuItem
                                      onClick={() => setRenewalUserModal(user)}
                                      className="text-xs cursor-pointer flex items-center gap-2 py-1.5 px-2 rounded-lg font-semibold text-primary focus:text-primary focus:bg-primary/10"
                                    >
                                      <CalendarClock className="w-3.5 h-3.5 text-primary" />
                                      <span>Open Follow-up Notes…</span>
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : user.role !== "DISTRIBUTOR" && can("renewals", "view") ? (
                            <button
                              type="button"
                              onClick={() => setRenewalUserModal(user)}
                              title="Open Renewal Follow-up Console"
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer hover:brightness-105 ${
                                user.followupStatus === "RENEWED"
                                  ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
                                  : user.followupStatus === "IN_DISCUSSION"
                                  ? "bg-purple-500/15 text-purple-600 border-purple-500/30"
                                  : user.followupStatus === "CONTACTED"
                                  ? "bg-blue-500/15 text-blue-600 border-blue-500/30"
                                  : user.followupStatus === "DECLINED"
                                  ? "bg-rose-500/15 text-rose-600 border-rose-500/30"
                                  : user.followupStatus === "CHURNED"
                                  ? "bg-zinc-500/15 text-zinc-600 border-zinc-500/30"
                                  : "bg-surface-3 text-muted-foreground border-border hover:text-foreground"
                              }`}
                            >
                              {user.followupStatus || "PENDING"}
                            </button>
                          ) : (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${
                                user.followupStatus === "RENEWED"
                                  ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
                                  : user.followupStatus === "IN_DISCUSSION"
                                  ? "bg-purple-500/15 text-purple-600 border-purple-500/30"
                                  : user.followupStatus === "CONTACTED"
                                  ? "bg-blue-500/15 text-blue-600 border-blue-500/30"
                                  : user.followupStatus === "DECLINED"
                                  ? "bg-rose-500/15 text-rose-600 border-rose-500/30"
                                  : user.followupStatus === "CHURNED"
                                  ? "bg-zinc-500/15 text-zinc-600 border-zinc-500/30"
                                  : "bg-surface-3 text-muted-foreground border-border"
                              }`}
                            >
                              {user.followupStatus || "PENDING"}
                            </span>
                          )}
                        </div>
                      </td>
                      )}

                      {/* 6. Status */}
                      {showStatusCol && (
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {user.deletedAt ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/15 text-amber-700 border border-amber-500/30" title={`${daysLeft(user)} days to reactivate`}>
                            Pending Deletion · {daysLeft(user)}d
                          </span>
                        ) : user.isDisabled ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-red-500/15 text-red-600 border border-red-500/30">
                            Suspended
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                            Active
                          </span>
                        )}
                      </td>
                      )}

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0 border border-border/40 hover:bg-surface-3">
                            <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-card border-border w-56">
                          {/* View Portal for all accounts */}
                          <DropdownMenuItem
                            className="gap-2 text-xs cursor-pointer font-bold text-blue-600 focus:text-blue-600 focus:bg-blue-50 dark:focus:bg-blue-950/40"
                            onClick={() => setViewUserPortal(user)}
                          >
                            <Eye className="w-3.5 h-3.5 text-blue-600" /> View Portal
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />

                          {/* Superadmin: Configure Admin Rights & Permissions */}
                          {isSuperAdmin && user.role === "ADMIN" && (
                            <>
                              <DropdownMenuItem
                                className="gap-2 text-xs cursor-pointer text-indigo-600 focus:text-indigo-600 font-semibold"
                                onClick={() => setManageAdminRightsModal(user)}
                              >
                                <Shield className="w-3.5 h-3.5 text-indigo-600" /> Manage Rights & Perms
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                            </>
                          )}
                          {user.role !== "DISTRIBUTOR" && (
                            <>
                              {can("renewals", "view") && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer font-semibold text-primary" onClick={() => setRenewalUserModal(user)}>
                                  <CalendarClock className="w-3.5 h-3.5 text-primary" /> Renewal & Follow-up
                                </DropdownMenuItem>
                              )}
                              {(isSuperAdmin || can("renewals", "edit") || can("users", "edit")) && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer font-semibold text-emerald-600 focus:text-emerald-600" onClick={() => setMarkRenewedUser(user)}>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Mark as Renewed
                                </DropdownMenuItem>
                              )}
                              {(isSuperAdmin || (can("users", "edit") && userRights?.canSyncGoogleWorkspace !== false)) && (
                                <DropdownMenuItem
                                  className="gap-2 text-xs cursor-pointer font-semibold text-indigo-600 focus:text-indigo-600"
                                  onClick={() => handleSyncStorage(user)}
                                  disabled={syncingStorageId === user.id}
                                >
                                  <RefreshCw className={cn("w-3.5 h-3.5 text-indigo-600", syncingStorageId === user.id && "animate-spin")} />
                                  Sync Live Storage
                                </DropdownMenuItem>
                              )}
                              {userRights?.canManageSharedDrives !== false && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => setUserSharedDrivesModal(user)}>
                                  <FolderOpen className="w-3.5 h-3.5 text-blue-500" /> View Shared Drives
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              {userRights?.canEditProfile !== false && can("users", "edit") && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => setEditUserModal(user)}>
                                  <Edit2 className="w-3.5 h-3.5 text-primary" /> Edit Profile
                                </DropdownMenuItem>
                              )}
                              {userRights?.canRenameId !== false && can("users", "edit") && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => setRenameIdModal(user)}>
                                  <ArrowRightLeft className="w-3.5 h-3.5 text-amber-500" /> Rename ID
                                </DropdownMenuItem>
                              )}
                              {userRights?.canManageAliases !== false && can("users", "edit") && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => setUserAliasesModal(user)}>
                                  <AtSign className="w-3.5 h-3.5 text-blue-500" /> Manage Aliases
                                </DropdownMenuItem>
                              )}
                              {(userRights?.canEditProfile !== false || userRights?.canRenameId !== false || userRights?.canManageAliases !== false) && can("users", "edit") && (
                                <DropdownMenuSeparator />
                              )}
                              {userRights?.canSetNewPassword !== false && can("users", "edit") && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => setChangePasswordModal(user)}>
                                  <Lock className="w-3.5 h-3.5 text-foreground" /> Set New Password
                                </DropdownMenuItem>
                              )}
                              {userRights?.canSetNewPassword !== false && can("users", "edit") && (
                                <DropdownMenuSeparator />
                              )}
                            </>
                          )}

                          {(isSuperAdmin || (can("users", "edit") && userRights?.canGenerateResetLink !== false)) && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => handleAction(user, "reset-password")}>
                              <ShieldAlert className="w-3.5 h-3.5 text-foreground" /> Generate Reset Link
                            </DropdownMenuItem>
                          )}

                          {(isSuperAdmin || (can("users", "edit") && userRights?.canManage2FABackupCodes !== false)) && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-blue-600 focus:text-blue-600" onClick={() => setBackupCodesModal(user)}>
                              <KeyRound className="w-3.5 h-3.5" /> 2FA Backup Codes
                            </DropdownMenuItem>
                          )}

                          {(isSuperAdmin || (can("users", "edit") && userRights?.canDriveBinRecovery !== false)) && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-amber-600 focus:text-amber-600" onClick={() => setDriveTrashModal(user)}>
                              <Trash2 className="w-3.5 h-3.5" /> Drive Bin Recovery
                            </DropdownMenuItem>
                          )}

                          {(isSuperAdmin || (can("users", "edit") && userRights?.canManageSendAs !== false)) && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-indigo-600 focus:text-indigo-600" onClick={() => setSendAsModal(user)}>
                              <AtSign className="w-3.5 h-3.5" /> Send-As Addresses
                            </DropdownMenuItem>
                          )}

                          {(isSuperAdmin || (can("users", "edit") && userRights?.canManageGoogleForwarding !== false)) && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-emerald-600 focus:text-emerald-600 font-medium" onClick={() => setEmailForwardingModal(user)}>
                              <Forward className="w-3.5 h-3.5" /> Email Forwarding & CC/BCC
                            </DropdownMenuItem>
                          )}

                          {userRights?.canManageSharedDrives !== false && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-emerald-600 focus:text-emerald-600 font-medium" onClick={() => setUserSharedDrivesModal(user)}>
                              <FolderOpen className="w-3.5 h-3.5" /> Shared Drives & Storage
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-blue-600 focus:text-blue-600 font-medium" onClick={() => setUserAuditLogsModal(user)}>
                            <History className="w-3.5 h-3.5" /> User Audit Logs
                          </DropdownMenuItem>

                          {canViewInvoices && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-indigo-600 focus:text-indigo-600 font-medium" onClick={() => setUserTransactionsModal(user)}>
                              <ReceiptText className="w-3.5 h-3.5" /> View Transactions & Invoices
                            </DropdownMenuItem>
                          )}

                          {isSuperAdmin && user.role !== "ADMIN" && user.role !== "SUPERADMIN" && (
                            <DropdownMenuItem
                              className="gap-2 text-xs cursor-pointer text-violet-600 focus:text-violet-600 font-medium"
                              onClick={() => handleToggleManagement(user)}
                              disabled={togglingId === user.id}
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {togglingId === user.id ? "Updating..." : user.hasAdminAccess ? "Revoke Management Access" : "Grant Management Access"}
                            </DropdownMenuItem>
                          )}

                          <DropdownMenuSeparator />

                          {(isSuperAdmin || (userRights?.canSuspendUser !== false && userRights?.canSuspendGoogleUser !== false)) && can("users", "edit") && (
                            user.isDisabled ? (
                              <DropdownMenuItem className="text-emerald-600 focus:text-emerald-600 focus:bg-emerald-50 gap-2 text-xs cursor-pointer"
                                onClick={() => handleAction(user, "activate")}>
                                <UserCheck className="w-3.5 h-3.5" /> Unsuspend / Restore User
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem className="text-amber-600 focus:text-amber-600 focus:bg-amber-50 gap-2 text-xs cursor-pointer"
                                onClick={() => handleAction(user, "suspend")}>
                                <UserX className="w-3.5 h-3.5" /> Suspend User
                              </DropdownMenuItem>
                            )
                          )}

                          {(isSuperAdmin || (can("users", "edit") && userRights?.canForceLogout !== false)) && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => handleAction(user, "force-logout")}>
                              <LogOut className="w-3.5 h-3.5" /> Force Logout
                            </DropdownMenuItem>
                          )}

                          {(isSuperAdmin || (userRights?.canDeleteUser !== false && userRights?.canDeleteGoogleUser !== false)) && can("users", "delete") && (
                            <>
                              <DropdownMenuSeparator />
                              {user.deletedAt ? (
                                daysLeft(user) > 0 ? (
                                  <>
                                    <DropdownMenuItem className="text-emerald-600 focus:text-emerald-600 focus:bg-emerald-50 gap-2 text-xs cursor-pointer"
                                      onClick={() => handleAction(user, "reactivate")}>
                                      <UserCheck className="w-3.5 h-3.5" /> Reactivate ({daysLeft(user)}d left)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem className="gap-2 text-xs cursor-pointer"
                                      onClick={() => handleAction(user, "send-reactivation-link")}>
                                      <Mail className="w-3.5 h-3.5" /> Send Reactivation Link
                                    </DropdownMenuItem>
                                  </>
                                ) : (
                                  <DropdownMenuItem disabled className="gap-2 text-xs text-muted-foreground">
                                    <Trash2 className="w-3.5 h-3.5" /> Reactivation Expired
                                  </DropdownMenuItem>
                                )
                              ) : (
                                <DropdownMenuItem className="text-danger focus:text-red-500 focus:bg-red-50 gap-2 text-xs cursor-pointer"
                                  onClick={() => handleAction(user, "delete")}>
                                  <Trash2 className="w-3.5 h-3.5" /> Delete User
                                </DropdownMenuItem>
                              )}
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </motion.tr>
                );
              })
            )}
            </tbody>
          </table>
        </div>

        {filtered.length > pageSize && (
          <div className="px-4 py-3 border-t border-border flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}
            </p>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="h-7 w-7 p-0">
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page === pages} className="h-7 w-7 p-0">
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </motion.div>

      <PasswordRevealDialog info={passwordReveal} onClose={() => setPasswordReveal(null)} />

      <AnimatePresence>
        {showAddUser && (
          <AddUserModal open={showAddUser} onClose={() => setShowAddUser(false)} onCreated={handleCreated} isSuperAdmin={isSuperAdmin} />
        )}
      </AnimatePresence>

      <EditUserModal
        open={!!editUserModal}
        user={editUserModal}
        onClose={() => setEditUserModal(null)}
        onUpdated={(updated) => setUsers(prev => prev.map(u => u.id === updated.id ? { ...u, ...updated } : u))}
      />

      <RenameIdModal
        open={!!renameIdModal}
        user={renameIdModal}
        onClose={() => setRenameIdModal(null)}
        onRenamed={(oldEmail, newEmail) => setUsers(prev => prev.map(u => u.email === oldEmail ? { ...u, email: newEmail } : u))}
      />

      <ChangePasswordModal
        open={!!changePasswordModal}
        user={changePasswordModal}
        onClose={() => setChangePasswordModal(null)}
      />

      <UserAliasesModal
        open={!!userAliasesModal}
        user={userAliasesModal}
        onClose={() => setUserAliasesModal(null)}
      />

      <AdminBackupCodesModal
        open={!!backupCodesModal}
        user={backupCodesModal}
        onClose={() => setBackupCodesModal(null)}
      />

      <AdminDriveTrashModal
        open={!!driveTrashModal}
        user={driveTrashModal}
        onClose={() => setDriveTrashModal(null)}
      />

      <AdminSendAsModal
        open={!!sendAsModal}
        user={sendAsModal}
        onClose={() => setSendAsModal(null)}
      />

      <AdminEmailForwardingModal
        open={!!emailForwardingModal}
        user={emailForwardingModal}
        onClose={() => setEmailForwardingModal(null)}
      />

      <AdminUserSharedDrivesModal
        open={!!userSharedDrivesModal}
        user={userSharedDrivesModal}
        onClose={() => setUserSharedDrivesModal(null)}
        onSynced={fetchUsers}
      />

      <AdminUserAuditLogsModal
        open={!!userAuditLogsModal}
        user={userAuditLogsModal}
        onClose={() => setUserAuditLogsModal(null)}
      />

      <UserTransactionsModal
        open={!!userTransactionsModal}
        user={userTransactionsModal}
        onClose={() => setUserTransactionsModal(null)}
        onUpdated={fetchUsers}
      />

      <RenewalFollowupModal
        open={!!renewalUserModal}
        user={renewalUserModal}
        onClose={() => setRenewalUserModal(null)}
        onUpdated={fetchUsers}
      />

      <MarkRenewedModal
        open={!!markRenewedUser}
        user={markRenewedUser}
        onClose={() => setMarkRenewedUser(null)}
        onSuccess={fetchUsers}
      />

      <AdminRightsModal
        open={!!manageAdminRightsModal}
        user={manageAdminRightsModal}
        onClose={() => setManageAdminRightsModal(null)}
        onSaved={fetchUsers}
      />

      <AlertDialog open={!!confirm} onOpenChange={open => !open && setConfirm(null)}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">{cc?.title}</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">{cc?.desc}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-surface-2 border-border">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirm} className={cc?.btnCls}>{cc?.btnLabel}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* User Portal Impersonation Drawer */}
      <AnimatePresence>
        {viewUserPortal && (
          <UserPortalDrawer user={viewUserPortal} onClose={() => setViewUserPortal(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}
