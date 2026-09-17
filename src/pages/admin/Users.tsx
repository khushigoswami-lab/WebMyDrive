import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, Wallet, UserX, UserCheck, ShieldAlert, RefreshCw,
  LogOut, Trash2, MoreHorizontal, UserCircle2, ChevronLeft,
  ChevronRight, Filter, UserPlus, X, Loader2, Download, Mail,
  Edit2, ArrowRightLeft, AtSign, Lock, Sparkles, ShieldCheck,
  CheckCircle2, AlertTriangle, Users as UsersIcon, KeyRound,
  FolderOpen, History,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { usePermissions } from "@/contexts/PermissionsContext";
import { useUser } from "@/contexts/UserContext";
import EditUserModal from "@/components/admin/EditUserModal";
import RenameIdModal from "@/components/admin/RenameIdModal";
import ChangePasswordModal from "@/components/admin/ChangePasswordModal";
import UserAliasesModal from "@/components/admin/UserAliasesModal";
import ProductPresentationModal from "@/components/presentation/ProductPresentationModal";
import AdminBackupCodesModal from "@/components/admin/AdminBackupCodesModal";
import AdminDriveTrashModal from "@/components/admin/AdminDriveTrashModal";
import AdminSendAsModal from "@/components/admin/AdminSendAsModal";
import AdminUserSharedDrivesModal from "@/components/admin/AdminUserSharedDrivesModal";
import AdminUserAuditLogsModal from "@/components/admin/AdminUserAuditLogsModal";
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
function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <tr>
      <td colSpan={6} className="py-20">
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
  const { user: adminUser } = useUser();
  const isSuperAdmin = (adminUser?.role ?? "").toUpperCase() === "SUPERADMIN";
  const userRights = adminUser?.userRights;
  const [users, setUsers] = useState<User[]>([]);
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
  const [userSharedDrivesModal, setUserSharedDrivesModal] = useState<User | null>(null);
  const [userAuditLogsModal, setUserAuditLogsModal] = useState<User | null>(null);
  const [showProductPresentation, setShowProductPresentation] = useState(false);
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

  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">("ALL");

  const fetchUsers = () => {
    setLoading(true);
    api.get("/admin/users?limit=500&skip=0")
      .then(data => setUsers(data.users || []))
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
      return matchesSearch && matchesSource && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const paginated = filtered.slice((page - 1) * PAGE, page * PAGE);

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
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowProductPresentation(true)}
            className="border-primary/30 text-primary hover:bg-primary/10 gap-1.5 text-xs h-9"
          >
            <Sparkles className="w-3.5 h-3.5" /> Product Presentation
          </Button>
          {can("users", "create") && (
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

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="glass border-border/50 shadow-sm relative overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Managed Accounts</p>
              <h3 className="text-2xl font-bold mt-1 text-foreground">{users.length}</h3>
            </div>
            <div className="w-11 h-11 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center border border-blue-500/20">
              <UsersIcon className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="glass border-border/50 shadow-sm relative overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active Users</p>
              <h3 className="text-2xl font-bold mt-1 text-emerald-500">{activeCount}</h3>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="glass border-border/50 shadow-sm relative overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Suspended Accounts</p>
              <h3 className="text-2xl font-bold mt-1 text-amber-500">{suspendedCount}</h3>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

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
          </div>
        </CardContent>
      </Card>

      {/* Accounts Directory Table */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
        className="rounded-xl bg-card border border-border shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border/50 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <UsersIcon className="w-4 h-4 text-primary" />
            Accounts Directory ({filtered.length})
          </h2>
          <span className="text-xs text-muted-foreground">Click any action to manage credentials & aliases</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-surface-2">
                {["User Account", "Status", "Role / Plan", "Recovery Contact", "Rights", "Joined", "Actions"].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                <EmptyState filtered={!!(search || roleFilter)} />
              ) : (
                paginated.map((user, i) => (
                  <motion.tr key={user.id}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.025 }}
                    className="border-b border-border hover:bg-blue-50/30 transition-colors group">

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold shrink-0">
                          {(user.name ?? user.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate max-w-[160px]">{user.name ?? "—"}</p>
                          <p className="text-xs text-muted-foreground truncate max-w-[180px]">{user.email}</p>
                        </div>
                      </div>
                    </td>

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

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs text-muted-foreground truncate max-w-[120px]">{user.plan ?? "None"}</span>
                        {user.role === "ADMIN" && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-500/15 text-violet-600 border border-violet-500/30">Admin</span>
                        )}
                        {user.planMismatch && (
                          <span title="Plan mismatch: latest order plan differs from workspace plan" className="flex-shrink-0 w-4 h-4 rounded-full bg-amber-100 border border-amber-400 flex items-center justify-center text-amber-600 text-[9px] font-bold cursor-help">!</span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-xs text-muted-foreground">
                      {user.recoveryEmail ? (
                        <div className="flex items-center gap-1 truncate max-w-[180px]">
                          <Mail className="w-3 h-3 shrink-0 text-muted-foreground" />
                          <span className="truncate">{user.recoveryEmail}</span>
                        </div>
                      ) : user.recoveryPhone ? (
                        <div className="flex items-center gap-1 truncate">
                          <Phone className="w-3 h-3 shrink-0 text-muted-foreground" />
                          <span>{user.recoveryPhone}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground/60 italic">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {user.role === "ADMIN" || user.role === "SUPERADMIN" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-violet-500/10 text-violet-600 border border-violet-500/20">
                          <ShieldCheck className="w-3.5 h-3.5" /> Full Admin
                        </span>
                      ) : isSuperAdmin ? (
                        <div className="flex items-center gap-2.5">
                          <Switch
                            checked={Boolean(user.hasAdminAccess)}
                            disabled={togglingId === user.id}
                            onCheckedChange={() => handleToggleManagement(user)}
                            aria-label={`Toggle rights for ${user.email}`}
                          />
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${
                            user.hasAdminAccess
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                              : "bg-surface-3 text-muted-foreground border-border"
                          }`}>
                            {togglingId === user.id ? "..." : user.hasAdminAccess ? "On" : "Off"}
                          </span>
                        </div>
                      ) : (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                          user.hasAdminAccess
                            ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                            : "bg-surface-3 text-muted-foreground border-border"
                        }`}>
                          <ShieldCheck className="w-3 h-3" />
                          {user.hasAdminAccess ? "On" : "Off"}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDistanceToNow(new Date(user.createdAt), { addSuffix: true })}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0 border border-border/40 hover:bg-surface-3">
                            <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-card border-border w-52">
                          {user.role !== "DISTRIBUTOR" && (
                            <>
                              {userRights?.canEditProfile !== false && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => setEditUserModal(user)}>
                                  <Edit2 className="w-3.5 h-3.5 text-primary" /> Edit Profile
                                </DropdownMenuItem>
                              )}
                              {userRights?.canRenameId !== false && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => setRenameIdModal(user)}>
                                  <ArrowRightLeft className="w-3.5 h-3.5 text-amber-500" /> Rename ID
                                </DropdownMenuItem>
                              )}
                              {userRights?.canManageAliases !== false && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => setUserAliasesModal(user)}>
                                  <AtSign className="w-3.5 h-3.5 text-blue-500" /> Manage Aliases
                                </DropdownMenuItem>
                              )}
                              {(userRights?.canEditProfile !== false || userRights?.canRenameId !== false || userRights?.canManageAliases !== false) && (
                                <DropdownMenuSeparator />
                              )}
                              {userRights?.canSetNewPassword !== false && (
                                <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => setChangePasswordModal(user)}>
                                  <Lock className="w-3.5 h-3.5 text-foreground" /> Set New Password
                                </DropdownMenuItem>
                              )}
                              {userRights?.canSetNewPassword !== false && (
                                <DropdownMenuSeparator />
                              )}
                            </>
                          )}

                          {userRights?.canGenerateResetLink !== false && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => handleAction(user, "reset-password")}>
                              <ShieldAlert className="w-3.5 h-3.5 text-foreground" /> Generate Reset Link
                            </DropdownMenuItem>
                          )}

                          {userRights?.canManage2FABackupCodes !== false && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-blue-600 focus:text-blue-600" onClick={() => setBackupCodesModal(user)}>
                              <KeyRound className="w-3.5 h-3.5" /> 2FA Backup Codes
                            </DropdownMenuItem>
                          )}

                          {userRights?.canDriveBinRecovery !== false && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-amber-600 focus:text-amber-600" onClick={() => setDriveTrashModal(user)}>
                              <Trash2 className="w-3.5 h-3.5" /> Drive Bin Recovery
                            </DropdownMenuItem>
                          )}

                          {userRights?.canManageSendAs !== false && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer text-indigo-600 focus:text-indigo-600" onClick={() => setSendAsModal(user)}>
                              <AtSign className="w-3.5 h-3.5" /> Send-As Addresses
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

                          <DropdownMenuSeparator />

                          {userRights?.canSuspendUser !== false && (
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

                          {userRights?.canForceLogout !== false && (
                            <DropdownMenuItem className="gap-2 text-xs cursor-pointer" onClick={() => handleAction(user, "force-logout")}>
                              <LogOut className="w-3.5 h-3.5" /> Force Logout
                            </DropdownMenuItem>
                          )}

                          {userRights?.canDeleteUser !== false && can("users", "delete") && (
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
                ))
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > PAGE && (
          <div className="px-4 py-3 border-t border-border flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, filtered.length)} of {filtered.length}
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

      <ProductPresentationModal
        open={showProductPresentation}
        onClose={() => setShowProductPresentation(false)}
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

      <AdminUserSharedDrivesModal
        open={!!userSharedDrivesModal}
        user={userSharedDrivesModal}
        onClose={() => setUserSharedDrivesModal(null)}
      />

      <AdminUserAuditLogsModal
        open={!!userAuditLogsModal}
        user={userAuditLogsModal}
        onClose={() => setUserAuditLogsModal(null)}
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
    </div>
  );
}
