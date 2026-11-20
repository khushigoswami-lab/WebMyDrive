import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  CalendarClock, Search, RefreshCw, HardDrive, AlertTriangle, Clock,
  CheckCircle2, FolderOpen, MessageSquare, Mail, Phone, Filter,
  ChevronLeft, ChevronRight, UserCheck, ArrowUpRight, Sparkles, Send,
  FileSpreadsheet, ChevronDown, Check, Loader2, Pencil, X
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { formatBytes, safeDistanceToNow } from "@/lib/utils";
import { RenewalFollowupModal, RenewalFollowupUser } from "@/components/admin/RenewalFollowupModal";
import { MarkRenewedModal } from "@/components/admin/MarkRenewedModal";
import AdminUserSharedDrivesModal from "@/components/admin/AdminUserSharedDrivesModal";

interface SummaryKPIs {
  totalUsers: number;
  expiringIn7Days: number;
  expiringIn15Days: number;
  expiringIn30Days: number;
  overdue: number;
  highStorage: number;
  pendingFollowups: number;
  totalStorageUsedBytes: number;
  totalSharedDrives: number;
}

export default function RenewalsFollowups() {
  const [users, setUsers] = useState<RenewalFollowupUser[]>([]);
  const [summary, setSummary] = useState<SummaryKPIs>({
    totalUsers: 0,
    expiringIn7Days: 0,
    expiringIn15Days: 0,
    expiringIn30Days: 0,
    overdue: 0,
    highStorage: 0,
    pendingFollowups: 0,
    totalStorageUsedBytes: 0,
    totalSharedDrives: 0,
  });

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchParams] = useSearchParams();
  const [filter, setFilter] = useState(() => searchParams.get("filter") || "all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Modals
  const [selectedUser, setSelectedUser] = useState<RenewalFollowupUser | null>(null);
  const [showFollowupModal, setShowFollowupModal] = useState(false);
  const [markRenewedUser, setMarkRenewedUser] = useState<RenewalFollowupUser | null>(null);
  const [sharedDrivesTarget, setSharedDrivesTarget] = useState<RenewalFollowupUser | null>(null);

  const fetchRenewals = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        search,
        filter,
        status: statusFilter,
        page: page.toString(),
        limit: "50",
      });
      const res: any = await api.get(`/admin/renewals-followups?${q.toString()}`);
      if (res.summary) setSummary(res.summary);
      if (Array.isArray(res.users)) setUsers(res.users);
      setTotalPages(res.totalPages || 1);
      setTotalCount(res.total || 0);
    } catch (err: any) {
      toast.error(err.message || "Failed to load renewals and follow-ups");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRenewals();
  }, [search, filter, statusFilter, page]);

  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [editingRenewalId, setEditingRenewalId] = useState<number | null>(null);
  const [editingRenewalValue, setEditingRenewalValue] = useState("");
  const [savingRenewalId, setSavingRenewalId] = useState<number | null>(null);

  const startEditRenewal = (u: RenewalFollowupUser) => {
    setEditingRenewalId(u.id);
    setEditingRenewalValue(u.renewalDate ? u.renewalDate.slice(0, 10) : "");
  };

  const cancelEditRenewal = () => {
    setEditingRenewalId(null);
    setEditingRenewalValue("");
  };

  const saveRenewalDate = async (u: RenewalFollowupUser) => {
    if (!editingRenewalValue) {
      toast.error("Pick a renewal date");
      return;
    }
    setSavingRenewalId(u.id);
    try {
      const res: any = await api.put(`/admin/users/${u.id}/renewal-date`, {
        renewalDate: editingRenewalValue,
      });
      setUsers(prev => prev.map(row => row.id === u.id ? {
        ...row,
        renewalDate: res.renewalDate || (editingRenewalValue + " 00:00:00"),
        daysUntilRenewal: res.daysUntilRenewal ?? row.daysUntilRenewal,
        isOverdue: !!res.isOverdue,
      } : row));
      toast.success(res.message || "Renewal Due updated");
      cancelEditRenewal();
      fetchRenewals();
    } catch (err: any) {
      toast.error(err.message || "Failed to update Renewal Due");
    } finally {
      setSavingRenewalId(null);
    }
  };

  const handleUpdateStatus = async (u: RenewalFollowupUser, newStatus: string) => {
    if (newStatus === "RENEWED") {
      setMarkRenewedUser(u);
      return;
    }

    setUpdatingStatusId(u.id);
    // Optimistic UI update
    setUsers(prev => prev.map(user => user.id === u.id ? {
      ...user,
      followupStatus: newStatus,
      followup: (user as any).followup ? { ...(user as any).followup, status: newStatus } : { status: newStatus }
    } : user));

    try {
      await api.post(`/admin/users/${u.id}/followups`, {
        status: newStatus,
        note: `Status changed to ${newStatus} directly from Renewals Queue`,
      });
      toast.success(`Follow-up status changed to ${newStatus}`);
      fetchRenewals();
    } catch (err: any) {
      toast.error(err.message || "Failed to update status");
      fetchRenewals();
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleOpenFollowup = (u: RenewalFollowupUser) => {
    setSelectedUser(u);
    setShowFollowupModal(true);
  };

  const handleQuickWhatsApp = (u: RenewalFollowupUser, e: React.MouseEvent) => {
    e.stopPropagation();
    const phone = u.phone || u.recoveryPhone;
    if (!phone) {
      handleOpenFollowup(u);
      toast.info("Add a phone number to message via WhatsApp");
      return;
    }
    const rawNumber = phone.replace(/[^0-9]/g, "");
    const renStr = u.renewalDate ? new Date(u.renewalDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "upcoming";
    const daysStr = u.daysUntilRenewal !== null && u.daysUntilRenewal !== undefined
      ? (u.daysUntilRenewal < 0 ? `${Math.abs(u.daysUntilRenewal)} days overdue` : `in ${u.daysUntilRenewal} days`)
      : "";

    const origin = typeof window !== "undefined" ? window.location.origin : "https://webmydrive.com";
    const message = `Hello ${u.name || "there"}! 👋\nThis is WebMyDrive Support regarding your ${u.plan || "Storage"} plan.\n\nYour plan is due for renewal on *${renStr}* ${daysStr ? `(${daysStr})` : ""}.\n📊 Current Storage: ${formatBytes(u.storageUsed || 0)} / ${formatBytes(u.storageLimit || 0)}\n📁 Shared Drives: ${u.sharedDrivesCount || 0} Active\n\nRenew or upgrade here:\n${origin}/user/plans\n\nLet us know if you have any questions!`;

    window.open(`https://wa.me/${rawNumber}?text=${encodeURIComponent(message)}`, "_blank");
  };

  const handleQuickEmailReminder = async (u: RenewalFollowupUser, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res: any = await api.post(`/admin/users/${u.id}/send-renewal-reminder`);
      toast.success(res.message || "Renewal reminder email sent!");
      fetchRenewals();
    } catch (err: any) {
      toast.error(err.message || "Failed to send reminder email");
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-[1600px] mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <CalendarClock className="w-6 h-6 text-primary" />
            Renewals & Follow-ups
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Monitor client storage utilization, renewal due dates, shared drives, and coordinate renewal follow-ups.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchRenewals}
            disabled={loading}
            className="gap-2 bg-card hover:bg-surface-3 border-border text-xs h-9"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-primary" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* KPI Stats Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Card 1: Expiring 7d */}
        <button
          onClick={() => { setFilter(filter === "expiring_7" ? "all" : "expiring_7"); setPage(1); }}
          className={`p-3.5 rounded-xl border text-left transition-all relative overflow-hidden group ${
            filter === "expiring_7"
              ? "bg-amber-500/10 border-amber-500 shadow-sm ring-1 ring-amber-500/30"
              : "bg-card border-border hover:border-amber-500/40 hover:bg-surface-2"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Due in 7 Days</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1.5">{summary.expiringIn7Days}</p>
          <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium mt-0.5">Urgent renewals</p>
        </button>

        {/* Card 2: Expiring 30d */}
        <button
          onClick={() => { setFilter(filter === "expiring_30" ? "all" : "expiring_30"); setPage(1); }}
          className={`p-3.5 rounded-xl border text-left transition-all relative overflow-hidden group ${
            filter === "expiring_30"
              ? "bg-blue-500/10 border-blue-500 shadow-sm ring-1 ring-blue-500/30"
              : "bg-card border-border hover:border-blue-500/40 hover:bg-surface-2"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Due in 30 Days</span>
            <CalendarClock className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1.5">{summary.expiringIn30Days}</p>
          <p className="text-[10px] text-blue-600 dark:text-blue-400 font-medium mt-0.5">This month pipeline</p>
        </button>

        {/* Card 3: Overdue */}
        <button
          onClick={() => { setFilter(filter === "overdue" ? "all" : "overdue"); setPage(1); }}
          className={`p-3.5 rounded-xl border text-left transition-all relative overflow-hidden group ${
            filter === "overdue"
              ? "bg-red-500/10 border-red-500 shadow-sm ring-1 ring-red-500/30"
              : "bg-card border-border hover:border-red-500/40 hover:bg-surface-2"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Overdue</span>
            <AlertTriangle className="w-4 h-4 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1.5">{summary.overdue}</p>
          <p className="text-[10px] text-red-600 dark:text-red-400 font-medium mt-0.5">Needs immediate call</p>
        </button>

        {/* Card 4: High Storage */}
        <button
          onClick={() => { setFilter(filter === "high_storage" ? "all" : "high_storage"); setPage(1); }}
          className={`p-3.5 rounded-xl border text-left transition-all relative overflow-hidden group ${
            filter === "high_storage"
              ? "bg-purple-500/10 border-purple-500 shadow-sm ring-1 ring-purple-500/30"
              : "bg-card border-border hover:border-purple-500/40 hover:bg-surface-2"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Storage &gt;80%</span>
            <HardDrive className="w-4 h-4 text-purple-500" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1.5">{summary.highStorage}</p>
          <p className="text-[10px] text-purple-600 dark:text-purple-400 font-medium mt-0.5">Upgrade candidates</p>
        </button>

        {/* Card 5: Pending Follow-up */}
        <button
          onClick={() => { setFilter(filter === "pending_followup" ? "all" : "pending_followup"); setPage(1); }}
          className={`p-3.5 rounded-xl border text-left transition-all relative overflow-hidden group ${
            filter === "pending_followup"
              ? "bg-primary/10 border-primary shadow-sm ring-1 ring-primary/30"
              : "bg-card border-border hover:border-primary/40 hover:bg-surface-2"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Follow-up Due</span>
            <MessageSquare className="w-4 h-4 text-primary" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1.5">{summary.pendingFollowups}</p>
          <p className="text-[10px] text-primary font-medium mt-0.5">Pending outreach</p>
        </button>

        {/* Card 6: Total Consumed Storage */}
        <div className="p-3.5 rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Managed Data</span>
            <FolderOpen className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-foreground mt-1.5">{formatBytes(summary.totalStorageUsedBytes)}</p>
          <p className="text-[10px] text-muted-foreground font-medium mt-0.5">Across {summary.totalSharedDrives} Shared Drives</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="glass border-border/50 shadow-sm">
        <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search by name, email, phone..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              className="pl-10 bg-surface-2 border-border/60 focus:border-primary/50 text-sm h-10"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            {[
              { id: "all", label: "All Users" },
              { id: "expiring_7", label: "Due in 7d" },
              { id: "expiring_15", label: "Due in 15d" },
              { id: "expiring_30", label: "Due in 30d" },
              { id: "overdue", label: "Overdue" },
              { id: "high_storage", label: "Storage >80%" },
              { id: "pending_followup", label: "Needs Follow-up" },
              { id: "renewed", label: "Renewed" },
            ].map(tab => (
              <Button
                key={tab.id}
                variant={filter === tab.id ? "default" : "outline"}
                size="sm"
                onClick={() => { setFilter(tab.id); setPage(1); }}
                className={`text-xs h-8 capitalize font-medium shrink-0 ${
                  filter === tab.id ? "glow-primary" : "bg-surface-2 text-muted-foreground border-border/60"
                }`}
              >
                {tab.label}
              </Button>
            ))}

            <select
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
              className="px-3 h-8 rounded-md bg-surface-2 border border-border/60 text-xs text-foreground appearance-none min-w-[130px] focus:outline-none shrink-0"
            >
              <option value="all">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="CONTACTED">Contacted</option>
              <option value="IN_DISCUSSION">In Discussion</option>
              <option value="RENEWED">Renewed</option>
              <option value="DECLINED">Declined</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Renewals Table */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="rounded-xl bg-card border border-border shadow-sm overflow-hidden"
      >
        <div className="p-4 border-b border-border/50 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-primary" />
            Accounts Renewal Queue ({totalCount})
          </h2>
          <span className="text-xs text-muted-foreground">Click "Follow-up" to record communication & send reminders</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border bg-surface-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                <th className="px-4 py-3">Client Account</th>
                <th className="px-4 py-3">Plan & Billing</th>
                <th className="px-4 py-3 min-w-[180px]">Personal Storage</th>
                <th className="px-4 py-3">Shared Drives</th>
                <th className="px-4 py-3">Renewal Due</th>
                <th className="px-4 py-3">Follow-up Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-16 text-center text-sm text-muted-foreground">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-primary mb-2" />
                    Loading accounts renewal pipeline...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-16 text-center text-sm text-muted-foreground">
                    No accounts found matching this renewal filter.
                  </td>
                </tr>
              ) : (
                users.map((u, i) => {
                  const storagePct = u.storageLimit ? Math.min(100, ((u.storageUsed || 0) / u.storageLimit) * 100) : 0;
                  const isSoon = u.daysUntilRenewal !== null && u.daysUntilRenewal !== undefined && u.daysUntilRenewal <= 15 && u.daysUntilRenewal >= 0;
                  const isOver = !!u.isOverdue || (u.daysUntilRenewal !== null && u.daysUntilRenewal !== undefined && u.daysUntilRenewal < 0);

                  return (
                    <motion.tr
                      key={u.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.02 }}
                      className="border-b border-border hover:bg-surface-2/60 transition-colors group"
                    >
                      {/* 1. Client Account */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary text-xs font-bold shrink-0">
                            {(u.name || u.email).charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate max-w-[180px]">
                              {u.name || "Domain User"}
                            </p>
                            <p className="text-xs text-muted-foreground truncate max-w-[200px] font-mono">
                              {u.email}
                            </p>
                            {u.phone ? (
                              <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                                <Phone className="w-3 h-3 text-muted-foreground/80" /> {u.phone}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      {/* 2. Plan & Billing */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                        <p className="font-semibold text-foreground">{u.plan || "500GB Storage"}</p>
                        <div className="flex items-center gap-1.5 text-muted-foreground text-[11px] mt-0.5">
                          <span className="capitalize">{u.billingPeriod || "yearly"}</span>
                          <span>•</span>
                          <span className={u.autoRenew ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-muted-foreground"}>
                            {u.autoRenew ? "Auto-renew ON" : "Manual"}
                          </span>
                        </div>
                      </td>

                      {/* 3. Personal Storage */}
                      <td className="px-4 py-3.5">
                        <div className="space-y-1.5 max-w-[220px]">
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="font-bold text-foreground">
                              {formatBytes(u.storageUsed || 0)}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {storagePct.toFixed(1)}% of {formatBytes(u.storageLimit || 0)}
                            </span>
                          </div>
                          <div className="w-full bg-surface-3 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                storagePct >= 90 ? "bg-red-500" : storagePct >= 75 ? "bg-amber-500" : "bg-primary"
                              }`}
                              style={{ width: `${Math.max(3, storagePct)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* 4. Shared Drives */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                        <button
                          onClick={() => setSharedDrivesTarget(u)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border/80 bg-surface-2 hover:bg-surface-3 transition-colors text-foreground font-medium text-xs group-hover:border-primary/40"
                          title="Click to view shared drives breakdown"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-blue-500" />
                          <span>{u.sharedDrivesCount || 0} Drives</span>
                          <span className="text-[11px] text-muted-foreground font-normal">
                            ({formatBytes(u.sharedDrivesStorage || 0)})
                          </span>
                        </button>
                      </td>

                      {/* 5. Renewal Due Date — inline edit only */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                        {editingRenewalId === u.id ? (
                          <div className="flex flex-col gap-1.5 min-w-[160px]">
                            <Input
                              type="date"
                              value={editingRenewalValue}
                              onChange={(e) => setEditingRenewalValue(e.target.value)}
                              className="h-8 text-xs bg-background"
                              autoFocus
                              disabled={savingRenewalId === u.id}
                            />
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                className="h-7 px-2 text-[11px] gap-1"
                                onClick={() => saveRenewalDate(u)}
                                disabled={savingRenewalId === u.id}
                              >
                                {savingRenewalId === u.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Check className="w-3 h-3" />
                                )}
                                Save
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px]"
                                onClick={cancelEditRenewal}
                                disabled={savingRenewalId === u.id}
                              >
                                <X className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="group/renewal flex items-start gap-1.5">
                            <div className="space-y-1 min-w-0">
                              {u.renewalDate ? (
                                <>
                                  <p className="font-semibold text-foreground">
                                    {new Date(u.renewalDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                                  </p>
                                  {isOver ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/15 text-red-600 border border-red-500/30">
                                      <AlertTriangle className="w-3 h-3" /> Overdue ({Math.abs(u.daysUntilRenewal ?? 0)}d)
                                    </span>
                                  ) : isSoon ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-600 border border-amber-500/30">
                                      <Clock className="w-3 h-3" /> Due in {u.daysUntilRenewal}d
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                                      <CheckCircle2 className="w-3 h-3" /> {u.daysUntilRenewal}d left
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-muted-foreground/60 italic">—</span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => startEditRenewal(u)}
                              className="mt-0.5 p-1 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors opacity-70 group-hover:opacity-100 group-hover/renewal:opacity-100"
                              title="Edit Renewal Due date"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>

                      {/* 6. Follow-up Status (Inline Interactive Dropdown) */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                        <div className="space-y-1">
                          <DropdownMenu>
                            {(() => {
                              const curStatus = u.followupStatus || (u as any).followup?.status || "PENDING";
                              return (
                                <>
                                  <DropdownMenuTrigger asChild>
                                    <button
                                      type="button"
                                      disabled={updatingStatusId === u.id}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold border transition-all cursor-pointer hover:shadow-xs hover:brightness-105 active:scale-95 ${
                                        curStatus === "RENEWED"
                                          ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/25"
                                          : curStatus === "IN_DISCUSSION"
                                          ? "bg-purple-500/15 text-purple-600 border-purple-500/30 hover:bg-purple-500/25"
                                          : curStatus === "CONTACTED"
                                          ? "bg-blue-500/15 text-blue-600 border-blue-500/30 hover:bg-blue-500/25"
                                          : curStatus === "DECLINED"
                                          ? "bg-rose-500/15 text-rose-600 border-rose-500/30 hover:bg-rose-500/25"
                                          : curStatus === "CHURNED"
                                          ? "bg-zinc-500/15 text-zinc-600 border-zinc-500/30 hover:bg-zinc-500/25"
                                          : "bg-surface-3 text-muted-foreground border-border hover:bg-surface-3/80"
                                      }`}
                                      title="Click to change follow-up status"
                                    >
                                      {updatingStatusId === u.id ? (
                                        <Loader2 className="w-3 h-3 animate-spin mr-0.5" />
                                      ) : null}
                                      <span>{curStatus}</span>
                                      <ChevronDown className="w-3 h-3 opacity-60 ml-0.5" />
                                    </button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="start" className="bg-card border-border w-52 p-1.5 shadow-xl rounded-xl z-50">
                                    <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1">
                                      Update Status Directly
                                    </DropdownMenuLabel>
                                    <DropdownMenuSeparator className="my-1" />
                                    <DropdownMenuItem
                                      onClick={() => handleUpdateStatus(u, "PENDING")}
                                      className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium"
                                    >
                                      <span className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                                        Pending
                                      </span>
                                      {curStatus === "PENDING" && <Check className="w-3.5 h-3.5 text-primary" />}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => handleUpdateStatus(u, "CONTACTED")}
                                      className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium"
                                    >
                                      <span className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                                        Contacted
                                      </span>
                                      {curStatus === "CONTACTED" && <Check className="w-3.5 h-3.5 text-primary" />}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => handleUpdateStatus(u, "IN_DISCUSSION")}
                                      className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium"
                                    >
                                      <span className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-purple-500" />
                                        In Discussion
                                      </span>
                                      {curStatus === "IN_DISCUSSION" && <Check className="w-3.5 h-3.5 text-primary" />}
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator className="my-1" />
                                    <DropdownMenuItem
                                      onClick={() => handleUpdateStatus(u, "RENEWED")}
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
                                      onClick={() => handleUpdateStatus(u, "DECLINED")}
                                      className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium text-rose-600"
                                    >
                                      <span className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                                        Declined
                                      </span>
                                      {curStatus === "DECLINED" && <Check className="w-3.5 h-3.5 text-rose-600" />}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => handleUpdateStatus(u, "CHURNED")}
                                      className="text-xs cursor-pointer flex items-center justify-between py-1.5 px-2 rounded-lg font-medium text-zinc-500"
                                    >
                                      <span className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-zinc-400" />
                                        Churned
                                      </span>
                                      {curStatus === "CHURNED" && <Check className="w-3.5 h-3.5 text-zinc-500" />}
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </>
                              );
                            })()}
                          </DropdownMenu>

                          {u.nextFollowupDate ? (
                            <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Next: {new Date(u.nextFollowupDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                            </p>
                          ) : null}
                        </div>
                      </td>

                      {/* 7. Actions */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-right text-xs">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* WhatsApp */}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={e => handleQuickWhatsApp(u, e)}
                            className="h-8 w-8 p-0 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10 rounded-lg"
                            title="Message on WhatsApp"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </Button>

                          {/* Email Reminder */}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={e => handleQuickEmailReminder(u, e)}
                            className="h-8 w-8 p-0 text-blue-600 hover:text-blue-700 hover:bg-blue-500/10 rounded-lg"
                            title="Send Renewal Reminder Email"
                          >
                            <Mail className="w-4 h-4" />
                          </Button>

                          {/* Mark as Renewed Quick Action */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setMarkRenewedUser(u)}
                            className="h-8 px-2.5 gap-1.5 text-xs font-semibold text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10 rounded-lg"
                            title="Mark Offline / Advance Renewal"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Renew</span>
                          </Button>

                          {/* Follow-up Drawer Trigger */}
                          <Button
                            size="sm"
                            onClick={() => handleOpenFollowup(u)}
                            className="h-8 px-2.5 gap-1.5 text-xs font-semibold bg-primary hover:bg-primary/90 text-white shadow-xs rounded-lg"
                          >
                            <span>Follow-up</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </motion.tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-4 border-t border-border/50 flex items-center justify-between text-xs text-muted-foreground">
          <p>
            Showing {users.length} of {totalCount} monitored accounts
          </p>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="h-8 px-2.5 text-xs"
            >
              <ChevronLeft className="w-4 h-4 mr-1" /> Previous
            </Button>
            <span className="font-semibold text-foreground px-2">
              Page {page} of {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage(p => p + 1)}
              className="h-8 px-2.5 text-xs"
            >
              Next <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        </div>
      </motion.div>

      {/* Renewal Follow-up Modal */}
      <RenewalFollowupModal
        open={showFollowupModal}
        onClose={() => { setShowFollowupModal(false); setSelectedUser(null); }}
        user={selectedUser}
        onUpdated={fetchRenewals}
      />

      {/* Mark Renewed Modal */}
      <MarkRenewedModal
        open={!!markRenewedUser}
        onClose={() => setMarkRenewedUser(null)}
        user={markRenewedUser}
        onSuccess={fetchRenewals}
      />

      {/* Shared Drives Inspector Modal */}
      {sharedDrivesTarget && (
        <AdminUserSharedDrivesModal
          open={!!sharedDrivesTarget}
          onClose={() => setSharedDrivesTarget(null)}
          user={{
            id: sharedDrivesTarget.id,
            email: sharedDrivesTarget.email,
            name: sharedDrivesTarget.name || sharedDrivesTarget.email,
          }}
          isSuperAdmin={true}
        />
      )}
    </div>
  );
}
