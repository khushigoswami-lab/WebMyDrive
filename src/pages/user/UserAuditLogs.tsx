import React, { useState, useEffect, useMemo } from "react";
import {
  History,
  Loader2,
  RefreshCw,
  Search,
  Download,
  ChevronDown,
  ChevronUp,
  Shield,
  Calendar,
  FolderOpen,
  KeyRound,
  CreditCard,
  User,
  AlertCircle,
  Clock,
  Sparkles,
  ExternalLink,
  Laptop
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import UserLayout from "@/components/user/UserLayout";
import { FadeUp, StaggerContainer, StaggerItem } from "@/components/animations";

function safeFormatDate(dt?: string, fallback = "—"): string {
  if (!dt) return fallback;
  try {
    const cleanDt = dt.includes(" ") && !dt.includes("T") ? dt.replace(" ", "T") : dt;
    const d = new Date(cleanDt);
    if (isNaN(d.getTime())) return dt;
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return dt || fallback;
  }
}

const EVENT_MAP: Record<string, string> = {
  "PAYMENT_VERIFIED": "Payment successful",
  "PAYMENT_COMPLETED": "Payment completed",
  "PAYMENT_SESSION_CREATED": "Payment session initialized",
  "CHECKOUT_PROMO_CODE": "Promo code applied at checkout",
  "PLAN_PURCHASE_REQUEST": "Plan purchase request",
  "PLAN_UPGRADE_INITIATED": "Plan upgrade initiated",
  "PLAN_UPGRADED": "Plan upgraded successfully",
  "PLAN_DOWNGRADE_SCHEDULED": "Plan downgrade scheduled",
  "PLAN_DOWNGRADE_CANCELLED": "Plan downgrade cancelled",
  "PLAN_DOWNGRADE_ACTIVATED": "Plan downgrade activated",
  "AUTO_RENEWAL_ENABLED": "Auto-renewal enabled",
  "AUTO_RENEWAL_DISABLED": "Auto-renewal disabled",
  "MANDATE_CONFIRMED": "Payment mandate confirmed",
  "VOUCHER_REDEEMED": "Promo / Voucher redeemed",
  "REFERRAL_CODE_CHANGED": "Referral code changed",
  "REFERRAL_COMMISSION_CREDITED": "Referral commission credited",
  "DISTRIBUTOR_COMMISSION_CREDITED": "Distributor commission credited",
  "WEBMYDRIVE_ACCOUNT_CREATED": "Account registered",
  "REGISTER": "User registration",
  "LOGIN": "Sign-in successful",
  "LOGIN_ATTEMPT": "Sign-in attempt",
  "GOOGLE_LOGIN": "Google OAuth sign-in",
  "GOOGLE_REGISTER": "Google OAuth registration",
  "TEMP_LOGIN": "Temporary passkey sign-in",
  "LOGOUT": "User sign-out",
  "SHARED_DRIVE_CREATED": "Shared Drive created",
  "WORKSPACE_REFRESH": "Workspace synced",
  "USER_RENAMED_SELF": "Profile name updated",
  "USER_DELETED_SELF": "Account deletion requested",
  "USER_ADDED_ALIAS": "Email alias added",
  "USER_REMOVED_ALIAS": "Email alias removed",
  "USER_GENERATED_BACKUP_CODES": "2FA backup codes generated",
  "USER_RESTORED_DRIVE_FILE": "Drive file restored from bin",
  "USER_UPDATED_GMAIL_SIGNATURE": "Gmail signature updated",
  "USER_ADDED_EMAIL_FORWARDING": "Email forwarding configured",
  "USER_UPDATED_AUTO_FORWARDING": "Auto-forwarding modified",
  "USER_DELETED_EMAIL_FORWARDING": "Email forwarding removed",
  "USER_CREATED_SEND_AS": "Send-As address created",
  "USER_DELETED_SEND_AS": "Send-As address deleted",
  "USER_SET_DEFAULT_SEND_AS": "Default Send-As updated",
  "PASSWORD_RESET": "Password updated",
  "ADMIN_USER_UPDATED": "Superadmin updated profile",
  "ADMIN_USER_PASSWORD_RESET": "Password reset by admin",
  "ADMIN_USER_STATUS_CHANGED": "Account status updated",
};

interface AuditLog {
  id: number;
  userId: number;
  action: string;
  actionName?: string;
  details?: string;
  payloadJson?: string;
  ip?: string;
  ipAddress?: string;
  createdAt: string;
}

export default function UserAuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "50");
      if (category !== "all") params.set("category", category);
      if (search.trim()) params.set("search", search.trim());

      const res = await api.get(`/user/audit-logs?${params.toString()}`);
      if (res && res.success) {
        setLogs(res.logs || []);
        setTotalCount(res.total || 0);
      } else {
        setLogs([]);
        setTotalCount(0);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to load audit logs");
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [page, category]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchLogs();
  };

  const getEventBadgeClass = (action: string) => {
    if (action?.includes("LOGIN") || action?.includes("AUTH") || action?.includes("PASSKEY")) {
      if (action === "LOGIN_ATTEMPT") return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
    }
    if (action?.includes("PAYMENT") || action?.includes("PLAN") || action?.includes("RENEWAL") || action?.includes("BILLING")) {
      return "bg-primary/10 text-primary dark:text-primary-glow border-primary/20";
    }
    if (action?.includes("DRIVE") || action?.includes("WORKSPACE") || action?.includes("RESTORE") || action?.includes("SIGNATURE") || action?.includes("ALIAS") || action?.includes("FORWARDING")) {
      return "bg-brand-magenta/10 text-brand-magenta dark:text-brand-magenta border-brand-magenta/20";
    }
    if (action?.includes("PASSWORD") || action?.includes("2FA") || action?.includes("BACKUP_CODES")) {
      return "bg-brand-magenta/10 text-brand-magenta dark:text-brand-magenta border-brand-magenta/20";
    }
    return "bg-surface-2 text-foreground border-border";
  };

  const getEventIcon = (action: string) => {
    if (action?.includes("LOGIN") || action?.includes("AUTH")) return <KeyRound className="w-4 h-4 text-emerald-500" />;
    if (action?.includes("PAYMENT") || action?.includes("PLAN") || action?.includes("BILLING")) return <CreditCard className="w-4 h-4 text-primary" />;
    if (action?.includes("DRIVE") || action?.includes("WORKSPACE") || action?.includes("FORWARDING") || action?.includes("SIGNATURE")) return <FolderOpen className="w-4 h-4 text-brand-magenta" />;
    if (action?.includes("PASSWORD") || action?.includes("2FA") || action?.includes("BACKUP_CODES")) return <Shield className="w-4 h-4 text-brand-magenta" />;
    return <Clock className="w-4 h-4 text-muted-foreground" />;
  };

  const handleExportCSV = () => {
    if (!logs.length) {
      toast.error("No logs available to export");
      return;
    }
    const headers = ["ID", "Action", "Event Name", "IP Address", "Timestamp", "Details"];
    const rows = logs.map(l => [
      l.id,
      `"${l.action}"`,
      `"${EVENT_MAP[l.action] || l.action}"`,
      `"${l.ip || l.ipAddress || ""}"`,
      `"${l.createdAt}"`,
      `"${(l.details || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `my-audit-logs-${format(new Date(), "yyyy-MM-dd")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Audit logs downloaded as CSV");
  };

  // Metrics
  const authEventsCount = useMemo(() => {
    return logs.filter(l => (l.action || "").includes("LOGIN") || (l.action || "").includes("AUTH")).length;
  }, [logs]);

  const lastActiveTimestamp = logs[0]?.createdAt;

  return (
    <UserLayout>
      <div className="space-y-6 max-w-7xl mx-auto pb-10">
        {/* Header */}
        <FadeUp>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Activity & Audit Logs</h1>
                <Badge variant="outline" className="text-xs bg-primary/5 text-primary border-primary/20">
                  Live Trail
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">
                Chronological security trail and activity log of all actions taken on your account.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchLogs}
                disabled={loading}
                className="gap-1.5 text-xs h-9"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                Refresh
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                disabled={loading || logs.length === 0}
                className="gap-1.5 text-xs h-9"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </Button>
            </div>
          </div>
        </FadeUp>

        {/* Top Stat Cards */}
        <StaggerContainer staggerDelay={0.08} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StaggerItem>
            <Card className="border-border shadow-xs bg-card/60 backdrop-blur-xs h-full">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Total Activity Events</p>
                  <h3 className="text-2xl font-bold text-foreground mt-0.5">{totalCount}</h3>
                </div>
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <History className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </StaggerItem>

          <StaggerItem>
            <Card className="border-border shadow-xs bg-card/60 backdrop-blur-xs h-full">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Sign-ins & Auth Events</p>
                  <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {authEventsCount}
                  </h3>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold">
                  <KeyRound className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </StaggerItem>

          <StaggerItem>
            <Card className="border-border shadow-xs bg-card/60 backdrop-blur-xs h-full">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Last Account Activity</p>
                  <h3 className="text-sm font-semibold text-foreground mt-1 truncate max-w-[180px]">
                    {lastActiveTimestamp ? safeFormatDate(lastActiveTimestamp) : "No activity"}
                  </h3>
                </div>
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Clock className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </StaggerItem>
        </StaggerContainer>

        {/* Main Card with Filters & Log Stream */}
        <FadeUp delay={0.1}>
          <Card className="border-border shadow-sm">
            <CardHeader className="pb-3 border-b border-border/50">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                {/* Category Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
                  {[
                    { key: "all", label: "All Activities" },
                    { key: "auth", label: "🔑 Sign-in & Security" },
                    { key: "billing", label: "💳 Plans & Billing" },
                    { key: "workspace", label: "📁 Workspace & Email" },
                  ].map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setCategory(tab.key);
                        setPage(1);
                      }}
                      className={cn(
                        "px-3 py-1.5 text-xs rounded-lg font-medium transition-colors shrink-0",
                        category === tab.key
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-surface-2 text-muted-foreground hover:text-foreground hover:bg-surface-3"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Search Bar */}
                <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-sm w-full">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <Input
                      type="text"
                      placeholder="Search actions, details, IP..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      className="pl-8 text-xs h-8"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="secondary" className="text-xs h-8 px-3">
                    Search
                  </Button>
                </form>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-20 gap-2">
                  <Loader2 className="w-7 h-7 animate-spin text-primary" />
                  <p className="text-xs text-muted-foreground">Loading your activity logs...</p>
                </div>
              ) : logs.length === 0 ? (
                <div className="text-center py-16 px-4">
                  <div className="w-12 h-12 rounded-full bg-surface-2 flex items-center justify-center mx-auto mb-3 text-muted-foreground">
                    <History className="w-6 h-6 opacity-40" />
                  </div>
                  <h4 className="text-sm font-semibold text-foreground">No audit events found</h4>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                    {search
                      ? `No logs match "${search}". Try clearing your search query.`
                      : "No activity logs recorded for this category yet."}
                  </p>
                  {search && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearch("");
                        setPage(1);
                      }}
                      className="mt-3 text-xs h-7"
                    >
                      Clear Search
                    </Button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-border/50">
                  {logs.map(log => {
                    const isExpanded = expandedId === log.id;
                    let parsedDetails: Record<string, any> | null = null;
                    if (log.details) {
                      try {
                        parsedDetails = JSON.parse(log.details);
                      } catch {
                        parsedDetails = null;
                      }
                    }

                    return (
                      <div
                        key={log.id}
                        className="p-4 hover:bg-surface-1/50 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-surface-2 flex items-center justify-center shrink-0 mt-0.5 border border-border/60">
                              {getEventIcon(log.action)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-foreground">
                                  {EVENT_MAP[log.action] || log.action}
                                </span>
                                <span
                                  className={cn(
                                    "text-[10px] font-mono px-2 py-0.5 rounded-full border font-medium",
                                    getEventBadgeClass(log.action)
                                  )}
                                >
                                  {log.action}
                                </span>
                              </div>

                              <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-1">
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {safeFormatDate(log.createdAt)}
                                </span>
                                {(log.ip || log.ipAddress) && (
                                  <span className="font-mono bg-surface-2 px-1.5 py-0.2 rounded border border-border/60 text-[10px]">
                                    IP: {log.ip || log.ipAddress}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Expand / Details button */}
                          {log.details && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setExpandedId(isExpanded ? null : log.id)}
                              className="text-[11px] h-7 px-2 text-muted-foreground hover:text-foreground self-start sm:self-center gap-1 shrink-0"
                            >
                              <span>{isExpanded ? "Hide Details" : "View Details"}</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </Button>
                          )}
                        </div>

                        {/* Expandable JSON details box */}
                        {isExpanded && log.details && (
                          <div className="mt-3 pt-3 border-t border-border/40 pl-11">
                            <div className="p-3 rounded-lg bg-surface-2 border border-border/70 font-mono text-[11px] overflow-x-auto text-foreground">
                              {parsedDetails ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {Object.entries(parsedDetails).map(([key, val]) => (
                                    <div key={key} className="flex items-center justify-between gap-2 border-b border-border/30 pb-1">
                                      <span className="text-muted-foreground font-semibold">{key}:</span>
                                      <span className="text-foreground truncate max-w-[200px]">
                                        {typeof val === "object" ? JSON.stringify(val) : String(val)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <pre className="whitespace-pre-wrap">{log.details}</pre>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pagination Controls */}
              {totalCount > 50 && (
                <div className="p-3 px-4 border-t border-border/50 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Page {page} of {Math.ceil(totalCount / 50)} ({totalCount} total entries)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page <= 1 || loading}
                      className="text-xs h-7 px-2.5"
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => p + 1)}
                      disabled={page >= Math.ceil(totalCount / 50) || loading}
                      className="text-xs h-7 px-2.5"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </FadeUp>
      </div>
    </UserLayout>
  );
}
