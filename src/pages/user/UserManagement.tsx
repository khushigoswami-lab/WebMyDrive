import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users, Search, ShieldCheck, RefreshCw, KeyRound, ArrowRightLeft,
  AtSign, UserX, UserCheck, Edit3, ShieldAlert, Sparkles, Filter,
  CheckCircle2, AlertTriangle, ChevronLeft, ChevronRight, HardDrive,
  Mail, Phone
} from "lucide-react";
import UserLayout from "@/components/user/UserLayout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useUser } from "@/contexts/UserContext";
import { FadeUp, StaggerContainer, StaggerItem } from "@/components/animations";
import RenameIdModal from "@/components/admin/RenameIdModal";
import ChangePasswordModal from "@/components/admin/ChangePasswordModal";
import UserAliasesModal from "@/components/admin/UserAliasesModal";
import EditUserModal from "@/components/admin/EditUserModal";

interface ManagedUser {
  id: number;
  name: string | null;
  email: string;
  role: string;
  status?: string;
  isDisabled?: boolean;
  phone?: string | null;
  recoveryEmail?: string | null;
  recoveryPhone?: string | null;
  plan?: string;
  createdAt?: string;
}

export default function UserManagement() {
  const { user: currentUser } = useUser();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">("ALL");

  // Modals state
  const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showAliasesModal, setShowAliasesModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // Suspend/Unsuspend confirm
  const [confirmSuspendUser, setConfirmSuspendUser] = useState<{ user: ManagedUser; isSuspending: boolean } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const data = await api.get("/admin/users?limit=300");
      const list = Array.isArray(data) ? data : (data?.users || []);
      setUsers(list);
    } catch (err: any) {
      toast.error(err.message || "Failed to load managed users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // Filtered users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        (u.name || "").toLowerCase().includes(search.toLowerCase()) ||
        (u.email || "").toLowerCase().includes(search.toLowerCase());

      if (!matchesSearch) return false;

      if (statusFilter === "ACTIVE") return !u.isDisabled && u.status !== "SUSPENDED";
      if (statusFilter === "SUSPENDED") return !!u.isDisabled || u.status === "SUSPENDED";
      return true;
    });
  }, [users, search, statusFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => !u.isDisabled && u.status !== "SUSPENDED").length;
    const suspended = total - active;
    return { total, active, suspended };
  }, [users]);

  // Suspend/Unsuspend Handler
  const handleToggleSuspend = async () => {
    if (!confirmSuspendUser) return;
    const { user, isSuspending } = confirmSuspendUser;
    setActionLoading(true);
    try {
      const endpoint = isSuspending ? `/admin/users/${user.id}/suspend` : `/admin/users/${user.id}/unsuspend`;
      await api.post(endpoint, {});
      toast.success(isSuspending ? `Account ${user.email} suspended` : `Account ${user.email} restored`);
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, isDisabled: isSuspending, status: isSuspending ? "SUSPENDED" : "ACTIVE" } : u))
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to update account status");
    } finally {
      setActionLoading(false);
      setConfirmSuspendUser(null);
    }
  };

  return (
    <UserLayout>
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Top Header Banner */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-6 md:p-8 bg-gradient-to-r from-primary/15 via-brand-magenta/10 to-brand-magenta/15 border border-primary/20 backdrop-blur-md shadow-sm"
        >
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Domain Management Console</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
                Organization & User Control
              </h1>
              <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
                Perform administrative operations across your domain accounts: rename account IDs, change passwords, manage email aliases, and monitor user statuses.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchUsers}
                disabled={loading}
                className="gap-2 bg-background/50 hover:bg-background border-border/80"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-primary" : ""}`} />
                <span>Sync Directory</span>
              </Button>
            </div>
          </div>
        </motion.div>

        {/* Metric Cards */}
        <StaggerContainer staggerDelay={0.08} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StaggerItem>
          <Card className="glass border-border/50 shadow-sm relative overflow-hidden h-full">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Managed Accounts</p>
                <h3 className="text-2xl font-bold mt-1 text-foreground">{stats.total}</h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
                <Users className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
          </StaggerItem>

          <StaggerItem>
          <Card className="glass border-border/50 shadow-sm relative overflow-hidden h-full">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active Users</p>
                <h3 className="text-2xl font-bold mt-1 text-emerald-500">{stats.active}</h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
          </StaggerItem>

          <StaggerItem>
          <Card className="glass border-border/50 shadow-sm relative overflow-hidden h-full">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Suspended Accounts</p>
                <h3 className="text-2xl font-bold mt-1 text-amber-500">{stats.suspended}</h3>
              </div>
              <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
          </StaggerItem>
        </StaggerContainer>

        {/* Filters and Search Bar */}
        <FadeUp delay={0.08}>
        <Card className="glass border-border/50 shadow-sm">
          <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Search user name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 bg-surface-2 border-border/60 focus:border-primary/50 text-sm h-10"
              />
            </div>
            <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
              {(["ALL", "ACTIVE", "SUSPENDED"] as const).map((filter) => (
                <Button
                  key={filter}
                  variant={statusFilter === filter ? "default" : "outline"}
                  size="sm"
                  onClick={() => setStatusFilter(filter)}
                  className={`text-xs h-8 capitalize font-medium ${
                    statusFilter === filter ? "glow-primary" : "bg-surface-2 text-muted-foreground border-border/60"
                  }`}
                >
                  {filter.toLowerCase()} ({filter === "ALL" ? stats.total : filter === "ACTIVE" ? stats.active : stats.suspended})
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Directory Table / List */}
        <Card className="glass border-border/50 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-border/50 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              Accounts Directory ({filteredUsers.length})
            </h2>
            <span className="text-xs text-muted-foreground">Click any action to manage credentials & aliases</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2/60 text-muted-foreground text-xs uppercase tracking-wider border-b border-border/50">
                <tr>
                  <th className="py-3 px-4">User Account</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Role / Plan</th>
                  <th className="py-3 px-4">Recovery Contact</th>
                  <th className="py-3 px-4 text-right">Administrative Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-muted-foreground">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto text-primary mb-2" />
                      Loading directory...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-muted-foreground">
                      No matching user accounts found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isSuspended = !!u.isDisabled || u.status === "SUSPENDED";
                    const initials = ((u.name || u.email || "U").slice(0, 2)).toUpperCase();

                    return (
                      <tr key={u.id} className="hover:bg-surface-2/40 transition-colors group">
                        {/* User info */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-primary to-brand-magenta text-white font-semibold flex items-center justify-center text-xs shrink-0 shadow-sm">
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-foreground truncate">{u.name || (u.email ? u.email.split("@")[0] : "User")}</p>
                              <p className="text-xs text-muted-foreground truncate">{u.email || "—"}</p>
                            </div>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4">
                          {isSuspended ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                              Suspended
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Active
                            </span>
                          )}
                        </td>

                        {/* Role / Plan */}
                        <td className="py-3.5 px-4">
                          <div className="space-y-0.5">
                            <Badge variant="outline" className="text-[11px] font-medium border-border/80">
                              {u.role}
                            </Badge>
                            {u.plan && <p className="text-xs text-muted-foreground">{u.plan}</p>}
                          </div>
                        </td>

                        {/* Recovery */}
                        <td className="py-3.5 px-4 text-xs text-muted-foreground">
                          {u.recoveryEmail ? (
                            <div className="flex items-center gap-1 truncate max-w-[180px]">
                              <Mail className="w-3 h-3 shrink-0 text-muted-foreground" />
                              <span className="truncate">{u.recoveryEmail}</span>
                            </div>
                          ) : u.recoveryPhone ? (
                            <div className="flex items-center gap-1 truncate">
                              <Phone className="w-3 h-3 shrink-0 text-muted-foreground" />
                              <span>{u.recoveryPhone}</span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground/60 italic">None configured</span>
                          )}
                        </td>

                        {/* Action buttons */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Rename ID */}
                            <Button
                              variant="outline"
                              size="sm"
                              title="Rename ID"
                              onClick={() => {
                                setSelectedUser(u);
                                setShowRenameModal(true);
                              }}
                              className="h-8 px-2.5 text-xs gap-1.5 hover:border-primary/50 hover:text-primary"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Rename</span>
                            </Button>

                            {/* Change Password */}
                            <Button
                              variant="outline"
                              size="sm"
                              title="Change Password"
                              onClick={() => {
                                setSelectedUser(u);
                                setShowPasswordModal(true);
                              }}
                              className="h-8 px-2.5 text-xs gap-1.5 hover:border-primary/50 hover:text-primary"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Password</span>
                            </Button>

                            {/* Aliases */}
                            <Button
                              variant="outline"
                              size="sm"
                              title="Manage Aliases"
                              onClick={() => {
                                setSelectedUser(u);
                                setShowAliasesModal(true);
                              }}
                              className="h-8 px-2.5 text-xs gap-1.5 hover:border-primary/50 hover:text-primary"
                            >
                              <AtSign className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Aliases</span>
                            </Button>

                            {/* More Actions Dropdown */}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                                  <Edit3 className="w-3.5 h-3.5 text-muted-foreground" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem
                                  onClick={() => {
                                    setSelectedUser(u);
                                    setShowEditModal(true);
                                  }}
                                  className="gap-2 cursor-pointer text-xs"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-primary" />
                                  Edit Contact Details
                                </DropdownMenuItem>

                                <DropdownMenuSeparator />

                                {isSuspended ? (
                                  <DropdownMenuItem
                                    onClick={() => setConfirmSuspendUser({ user: u, isSuspending: false })}
                                    className="gap-2 cursor-pointer text-xs text-emerald-500 focus:text-emerald-500"
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    Unsuspend Account
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem
                                    onClick={() => setConfirmSuspendUser({ user: u, isSuspending: true })}
                                    className="gap-2 cursor-pointer text-xs text-amber-500 focus:text-amber-500"
                                  >
                                    <UserX className="w-3.5 h-3.5" />
                                    Suspend Account
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
        </FadeUp>
      </div>

      {/* ── Modals ──────────────────────────────────────────────────────────── */}

      {/* Rename ID Modal */}
      {selectedUser && (
        <RenameIdModal
          open={showRenameModal}
          user={selectedUser}
          onClose={() => {
            setShowRenameModal(false);
            setSelectedUser(null);
          }}
          onRenamed={(oldEmail, newEmail) => {
            setUsers((prev) =>
              prev.map((u) => (u.id === selectedUser.id ? { ...u, email: newEmail } : u))
            );
            setShowRenameModal(false);
            setSelectedUser(null);
            fetchUsers();
          }}
        />
      )}

      {/* Change Password Modal */}
      {selectedUser && (
        <ChangePasswordModal
          open={showPasswordModal}
          user={selectedUser}
          onClose={() => {
            setShowPasswordModal(false);
            setSelectedUser(null);
          }}
          onSuccess={() => {
            setShowPasswordModal(false);
            setSelectedUser(null);
          }}
        />
      )}

      {/* Aliases Modal */}
      {selectedUser && (
        <UserAliasesModal
          open={showAliasesModal}
          user={selectedUser}
          onClose={() => {
            setShowAliasesModal(false);
            setSelectedUser(null);
          }}
        />
      )}

      {/* Edit User Details Modal */}
      {selectedUser && (
        <EditUserModal
          open={showEditModal}
          user={selectedUser}
          onClose={() => {
            setShowEditModal(false);
            setSelectedUser(null);
          }}
          onUpdated={(updated) => {
            setUsers((prev) =>
              prev.map((u) => (u.id === selectedUser.id ? { ...u, ...updated } : u))
            );
            setShowEditModal(false);
            setSelectedUser(null);
          }}
        />
      )}

      {/* Suspend Confirmation Alert Dialog */}
      <AlertDialog open={!!confirmSuspendUser} onOpenChange={() => setConfirmSuspendUser(null)}>
        <AlertDialogContent className="glass border-border/60">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              {confirmSuspendUser?.isSuspending ? (
                <>
                  <AlertTriangle className="w-5 h-5 text-amber-500" />
                  <span>Suspend User Account?</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  <span>Restore User Account?</span>
                </>
              )}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              {confirmSuspendUser?.isSuspending ? (
                <>
                  Are you sure you want to suspend <strong>{confirmSuspendUser?.user.email}</strong>? The user will immediately be blocked from logging into the portal and their Google Workspace account will be temporarily suspended.
                </>
              ) : (
                <>
                  Are you sure you want to unsuspend <strong>{confirmSuspendUser?.user.email}</strong>? Their login access and Google Workspace account will be restored to active status immediately.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleToggleSuspend}
              disabled={actionLoading}
              className={confirmSuspendUser?.isSuspending ? "bg-amber-600 hover:bg-amber-700 text-white" : "bg-emerald-600 hover:bg-emerald-700 text-white"}
            >
              {actionLoading ? "Updating..." : confirmSuspendUser?.isSuspending ? "Suspend Account" : "Restore Account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </UserLayout>
  );
}
