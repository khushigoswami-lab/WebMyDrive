import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Download, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Filter, Loader2, X, User as UserIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

const severityConfig: Record<string, string> = {
  critical: "bg-danger/10 text-danger border-danger/20",
  warning: "bg-warning/10 text-warning border-warning/20",
  info: "bg-primary/10 text-primary border-primary/20",
};

const EVENT_MAP: Record<string, string> = {
  "PAYMENT_VERIFIED": "Payment successful",
  "PAYMENT_COMPLETED": "Payment completed",
  "CHECKOUT_PROMO_CODE": "Promo code applied at checkout",
  "PLAN_PURCHASE_REQUEST": "Plan purchase requested",
  "PLAN_UPGRADE_INITIATED": "Plan upgrade initiated",
  "PLAN_UPGRADED": "Plan upgraded successfully",
  "PLAN_DOWNGRADE_SCHEDULED": "Plan downgrade scheduled",
  "PLAN_DOWNGRADE_CANCELLED": "Plan downgrade cancelled",
  "PLAN_DOWNGRADE_ACTIVATED": "Plan downgrade activated",
  "AUTO_RENEWAL_ENABLED": "Auto-renewal enabled",
  "AUTO_RENEWAL_DISABLED": "Auto-renewal disabled",
  "MANDATE_CONFIRMED": "Mandate confirmed",
  "VOUCHER_REDEEMED": "Voucher redeemed",
  "REFERRAL_COMMISSION_CREDITED": "Referral commission credited",
  "REFERRAL_RENEWAL_COMMISSION_CREDITED": "Renewal referral commission credited",
  "DISTRIBUTOR_COMMISSION_CREDITED": "Distributor commission credited",
  "DISTRIBUTOR_PAYOUT_REQUESTED": "Distributor payout / withdrawal requested",
  "DISTRIBUTOR_PAYOUT_APPROVED": "Distributor payout approved",
  "DISTRIBUTOR_PAYOUT_REJECTED": "Distributor payout rejected",
  "WEBMYDRIVE_ACCOUNT_CREATED": "WebMyDrive account created",
  "REGISTER": "User registration",
  "LOGIN": "User login success",
  "LOGIN_ATTEMPT": "Login attempt / failed",
  "GOOGLE_LOGIN": "Google OAuth login",
  "TEMP_LOGIN": "Temporary passkey login",
  "LOGOUT": "User logout",
  "SHARED_DRIVE_CREATED": "Shared Drive created",
  "WORKSPACE_REFRESH": "Workspace synchronized",
  "USER_PROFILE_UPDATED": "User profile updated",
  "USER_RENAMED_SELF": "Profile name updated",
  "USER_ADDED_ALIAS": "Email alias added",
  "USER_REMOVED_ALIAS": "Email alias removed",
  "USER_GENERATED_BACKUP_CODES": "2FA backup codes generated",
  "USER_RESTORED_DRIVE_FILE": "Drive bin file restored",
  "USER_UPDATED_GMAIL_SIGNATURE": "Gmail signature updated",
  "USER_ADDED_EMAIL_FORWARDING": "Email forwarding added",
  "USER_CREATED_SEND_AS": "Send-As created",
  "USER_DELETED_SEND_AS": "Send-As deleted",
  "USER_SET_DEFAULT_SEND_AS": "Default Send-As updated",
  "ADMIN_USER_UPDATED": "Admin updated user",
  "ADMIN_USER_PASSWORD_RESET": "Admin reset password",
  "ADMIN_USER_STATUS_CHANGED": "Admin changed status",
  "IMPORT_EXISTING_USER": "Import user account",
  "WORKSPACE_PROVISIONED": "Workspace provisioned",
};

const formatEventName = (name: string) => EVENT_MAP[name] || name;

const formatPayload = (log: any) => {
  const raw = log.payloadJson || log.details;
  if (!raw) return "(no payload)";
  try {
    const payload = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (typeof payload !== "object" || payload === null) return String(payload);

    const email = payload.userEmail || payload.email || payload.buyerEmail;
    const plan = payload.planName || payload.plan;
    const amount = payload.amount ?? payload.amountPaid ?? payload.total;
    const commission = payload.commission ?? payload.amountCredited ?? payload.commissionEarned ?? payload.creditAmount;
    const role = payload.role;
    const status = payload.status;
    const detail = payload.detail;

    const details = [];
    if (email) details.push(`Email: ${email}`);
    if (role) details.push(`Role: ${role}`);
    if (status) details.push(`Status: ${status}`);
    if (plan) details.push(`Plan: ${plan}`);
    if (amount !== undefined) details.push(`Amount: ₹${amount}`);
    if (commission !== undefined) details.push(`Commission: ₹${commission}`);
    if (detail) details.push(`Detail: ${detail}`);

    if (details.length > 0) {
      return details.join("\n");
    }
    return JSON.stringify(payload, null, 2);
  } catch {
    return String(raw);
  }
};

const getEventBadgeClass = (action: string) => {
  if (action === "LOGIN" || action === "GOOGLE_LOGIN" || action === "TEMP_LOGIN") {
    return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
  }
  if (action === "LOGIN_ATTEMPT") {
    return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
  }
  if (action?.includes("PAYMENT") || action?.includes("ORDER")) {
    return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
  }
  if (action?.includes("COMMISSION") || action?.includes("REFERRAL")) {
    return "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20";
  }
  return "bg-surface-2 text-foreground border-border";
};

const PAGE_SIZE = 15;

export default function AuditLogs() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState<"all" | "user" | "logins" | "payments" | "admin">(
    (searchParams.get("category") as any) || "all"
  );
  const [userIdFilter, setUserIdFilter] = useState<string>(searchParams.get("userId") || "");
  const [actionFilter, setActionFilter] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [logs, setLogs] = useState<any[]>([]);
  const [serverActions, setServerActions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = () => {
    setLoading(true);
    let url = `/admin/audit-logs?page=${page}&limit=200&category=${category}`;
    if (userIdFilter) url += `&userId=${userIdFilter}`;
    api.get(url)
      .then(data => {
        setLogs(data.logs || []);
        if (data.distinctActions && Array.isArray(data.distinctActions)) {
          setServerActions(data.distinctActions);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLogs();
  }, [page, category, userIdFilter]);

  const actionTypes = useMemo(() => {
    const fromLogs = logs.map(l => l.actionName || l.action).filter(Boolean);
    return Array.from(new Set([...serverActions, ...fromLogs])).sort();
  }, [logs, serverActions]);

  const filtered = useMemo(() => {
    return logs.filter(l => {
      const q = search.toLowerCase().trim();
      const act = (l.actionName || l.action || "").toLowerCase();
      const friendlyAct = formatEventName(l.actionName || l.action || "").toLowerCase();
      const actor = String(l.actorId || l.userId || "");
      const email = String(l.userEmail || "").toLowerCase();
      const name = String(l.userName || "").toLowerCase();
      const role = String(l.userRole || "").toLowerCase();
      const ip = String(l.ipAddress || l.ip || "").toLowerCase();
      const id = String(l.id || "");
      const date = String(l.createdAt || "").toLowerCase();
      const payload = String(l.payloadJson || l.details || "").toLowerCase();

      const matchesSearch = !q ||
        act.includes(q) ||
        friendlyAct.includes(q) ||
        actor.includes(q) ||
        email.includes(q) ||
        name.includes(q) ||
        role.includes(q) ||
        ip.includes(q) ||
        id.includes(q) ||
        date.includes(q) ||
        payload.includes(q);

      const matchesAction = !actionFilter || (l.actionName || l.action) === actionFilter;
      return matchesSearch && matchesAction;
    });
  }, [logs, search, actionFilter]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleExport = () => {
    const csv = [
      ["ID", "ActorId", "UserName", "UserEmail", "UserRole", "Action", "IP", "Timestamp", "Payload"].join(","),
      ...filtered.map(l => [
        l.id,
        l.actorId || l.userId,
        `"${(l.userName || "").replace(/"/g, '""')}"`,
        l.userEmail || "",
        l.userRole || "",
        l.actionName || l.action,
        l.ipAddress || l.ip,
        l.createdAt,
        `"${JSON.stringify(l.payloadJson || l.details || "").replace(/"/g, '""')}"`
      ].join(","))
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-logs-${category}-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    toast.success("Audit log exported", { description: `${filtered.length} entries downloaded.` });
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Audit Logs</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Immutable log of user actions, authentication events, and administrative operations · {filtered.length} entries
          </p>
        </div>
        <Button onClick={handleExport} variant="outline" className="border-border text-muted-foreground hover:text-foreground gap-2">
          <Download className="w-4 h-4" />
          Export CSV
        </Button>
      </div>

      {/* Active User Filter Badge */}
      {userIdFilter && (
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-blue-600 dark:text-blue-400 w-fit">
          <UserIcon className="w-4 h-4" />
          <span>Filtered by User ID #{userIdFilter}</span>
          <button
            onClick={() => {
              setUserIdFilter("");
              setSearchParams(prev => {
                const next = new URLSearchParams(prev);
                next.delete("userId");
                return next;
              });
            }}
            className="hover:opacity-75 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Category Tabs */}
      <div className="flex gap-1.5 bg-surface-2/60 border border-border/50 p-1 rounded-xl w-fit flex-wrap">
        {[
          { key: "all", label: "⚡ All Actions" },
          { key: "user", label: "👤 User Audit Logs" },
          { key: "logins", label: "🔑 User & Admin Logins" },
          { key: "admin", label: "⚙️ Admin Operations" },
          { key: "payments", label: "💳 Payments & Billing" },
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => { setCategory(tab.key as any); setPage(1); setActionFilter(""); }}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
              category === tab.key
                ? "bg-surface-1 text-foreground shadow-xs border border-border/60"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search on any basis: user, email, action, role, IP, details, ID..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            className="pl-9 bg-surface-1 border-border/50 h-9 text-sm"
          />
        </div>
        <div className="relative">
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <select
            value={actionFilter}
            onChange={e => { setActionFilter(e.target.value); setPage(1); }}
            className="pl-9 pr-4 h-9 rounded-md bg-surface-1 border border-border/50 text-sm text-foreground appearance-none min-w-[200px] focus:outline-none focus:border-primary/50"
          >
            <option value="">All Actions</option>
            {actionTypes.map(a => <option key={a} value={a}>{formatEventName(a)}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl bg-surface-1 border border-border shadow-card overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-surface-2/50">
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">User / Actor</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Action</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">IP</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Timestamp</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Payload</th>
                </tr>
              </thead>
              <tbody>
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground text-sm">
                      {logs.length === 0 ? "No audit events recorded yet." : "No log entries match your filters."}
                    </td>
                  </tr>
                ) : (
                  paginated.map((log, i) => (
                    <>
                      <motion.tr
                        key={log.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: i * 0.02 }}
                        className="border-b border-border/30 hover:bg-surface-2/40 transition-colors cursor-pointer"
                        onClick={() => setExpandedId(expandedId === String(log.id) ? null : String(log.id))}
                      >
                        <td className="px-4 py-3">
                          {log.userEmail || log.userName ? (
                            <div className="flex flex-col">
                              <span className="font-semibold text-xs text-foreground">{log.userName || log.userEmail?.split("@")[0]}</span>
                              <span className="text-[11px] text-muted-foreground font-mono">{log.userEmail}</span>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-surface-2 border border-border text-muted-foreground uppercase font-medium">
                                  {log.userRole || "USER"}
                                </span>
                                {log.actorId && (
                                  <span className="text-[9px] text-muted-foreground font-mono">#{log.actorId}</span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="font-mono text-xs text-muted-foreground">ID #{log.actorId || log.userId || "system"}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("px-2 py-0.5 rounded-md text-[11px] font-medium border inline-block", getEventBadgeClass(log.actionName || log.action))}>
                            {formatEventName(log.actionName || log.action)}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{log.ipAddress || log.ip || "—"}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {(() => {
                            try { return format(new Date(log.createdAt), "MMM dd, HH:mm:ss"); }
                            catch { return "Invalid Date"; }
                          })()}
                        </td>
                        <td className="px-4 py-3">
                          <button className="text-xs text-primary hover:text-primary/80 flex items-center gap-1">
                            {expandedId === String(log.id) ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            {expandedId === String(log.id) ? "Hide" : "View"}
                          </button>
                        </td>
                      </motion.tr>
                      {expandedId === String(log.id) && (
                        <motion.tr key={`${log.id}-payload`} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                          <td colSpan={5} className="px-4 py-3 bg-surface-2/30 border-b border-border/30">
                            <pre className="font-mono-data text-xs text-muted-foreground p-3 rounded-lg bg-surface-2 border border-border overflow-x-auto whitespace-pre-wrap">
                              {formatPayload(log)}
                            </pre>
                          </td>
                        </motion.tr>
                      )}
                    </>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground">
              Showing {Math.min((page - 1) * PAGE_SIZE + 1, filtered.length)}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} entries
            </p>
            <div className="flex items-center gap-1">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 disabled:pointer-events-none transition-colors">
                <ChevronLeft className="w-4 h-4" />
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const p = page <= 3 ? i + 1 : page >= totalPages - 2 ? totalPages - 4 + i : page - 2 + i;
                if (p < 1 || p > totalPages) return null;
                return (
                  <button key={p} onClick={() => setPage(p)}
                    className={`w-8 h-8 rounded-md text-xs font-medium transition-colors ${p === page ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-accent"}`}>
                    {p}
                  </button>
                );
              })}
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 disabled:pointer-events-none transition-colors">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
