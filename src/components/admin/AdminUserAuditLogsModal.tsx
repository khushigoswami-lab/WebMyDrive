import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  History, Loader2, RefreshCw, Search, ExternalLink,
  ChevronDown, ChevronUp, Shield, Laptop, Calendar,
  FolderOpen, KeyRound, CreditCard, User, AlertCircle
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, safeFormatDateTime } from "@/lib/utils";

interface AdminUserAuditLogsModalProps {
  open: boolean;
  user: any | null;
  onClose: () => void;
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
  "WEBMYDRIVE_ACCOUNT_CREATED": "Account created",
  "REGISTER": "User registered",
  "LOGIN": "User login success",
  "LOGIN_ATTEMPT": "Login attempt / failed",
  "GOOGLE_LOGIN": "Google OAuth login",
  "GOOGLE_REGISTER": "Google OAuth registration",
  "TEMP_LOGIN": "Temporary passkey login",
  "LOGOUT": "User logout",
  "SHARED_DRIVE_CREATED": "Shared Drive created",
  "WORKSPACE_REFRESH": "Workspace synced",
  "USER_PROFILE_UPDATED": "User profile updated",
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
  "ADMIN_ADDED_USER_EMAIL_FORWARDING": "Admin added email forwarding",
  "ADMIN_UPDATED_USER_AUTO_FORWARDING": "Admin updated auto-forwarding",
  "ADMIN_DELETED_USER_EMAIL_FORWARDING": "Admin removed email forwarding",
  "ADMIN_UPDATED_USER_DEFAULT_RECIPIENTS": "Admin updated default CC/BCC",
  "ADMIN_ADDED_USER_DEFAULT_RECIPIENT": "Admin added default CC/BCC address",
  "ADMIN_DELETED_USER_DEFAULT_RECIPIENT": "Admin removed default CC/BCC address",
  "DISTRIBUTOR_PAYOUT_REQUESTED": "Distributor payout / withdrawal requested",
  "DISTRIBUTOR_PAYOUT_APPROVED": "Distributor payout approved",
  "DISTRIBUTOR_PAYOUT_REJECTED": "Distributor payout rejected",
  "USER_CREATED_SEND_AS": "Send-As address created",
  "USER_DELETED_SEND_AS": "Send-As address deleted",
  "USER_SET_DEFAULT_SEND_AS": "Default Send-As updated",
  "ADMIN_USER_UPDATED": "Superadmin updated user",
  "ADMIN_USER_PASSWORD_RESET": "Superadmin reset password",
  "ADMIN_USER_STATUS_CHANGED": "User status modified by admin",
  "ADMIN_FORCE_LOGOUT": "Superadmin forced logout",
  "IMPORT_EXISTING_USER": "Account imported from Google",
};

const formatEventName = (name: string) => EVENT_MAP[name] || name;

const getEventBadgeClass = (action: string) => {
  if (action?.includes("LOGIN") || action?.includes("AUTH") || action?.includes("PASSKEY")) {
    if (action === "LOGIN_ATTEMPT") return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
    return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
  }
  if (action?.includes("PAYMENT") || action?.includes("PLAN") || action?.includes("RENEWAL")) {
    return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
  }
  if (action?.includes("DRIVE") || action?.includes("WORKSPACE") || action?.includes("RESTORE")) {
    return "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20";
  }
  if (action?.includes("ADMIN")) {
    return "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20";
  }
  return "bg-surface-2 text-foreground border-border";
};

const getEventIcon = (action: string) => {
  if (action?.includes("LOGIN") || action?.includes("AUTH")) return <KeyRound className="w-3.5 h-3.5 text-emerald-500" />;
  if (action?.includes("PAYMENT") || action?.includes("PLAN") || action?.includes("BILLING")) return <CreditCard className="w-3.5 h-3.5 text-blue-500" />;
  if (action?.includes("DRIVE") || action?.includes("WORKSPACE")) return <FolderOpen className="w-3.5 h-3.5 text-indigo-500" />;
  if (action?.includes("ADMIN")) return <Shield className="w-3.5 h-3.5 text-purple-500" />;
  return <User className="w-3.5 h-3.5 text-muted-foreground" />;
};

export default function AdminUserAuditLogsModal({
  open,
  user,
  onClose,
}: AdminUserAuditLogsModalProps) {
  const navigate = useNavigate();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [subFilter, setSubFilter] = useState<"all" | "logins" | "profile" | "drive" | "billing">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchUserLogs = async (userId: number) => {
    setLoading(true);
    try {
      const res = await api.get(`/admin/users/${userId}/audit-logs`);
      setLogs(res.logs || []);
    } catch (err) {
      console.error("Failed to load user audit logs", err);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && user?.id) {
      setLogs([]);
      setSearch("");
      setSubFilter("all");
      setExpandedId(null);
      fetchUserLogs(user.id);
    }
  }, [open, user?.id]);

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const act = (log.actionName || log.action || "").toUpperCase();
      const ip = log.ipAddress || log.ip || "";
      const details = typeof log.payloadJson === "string" ? log.payloadJson : JSON.stringify(log.payloadJson || "");
      const q = search.toLowerCase();

      const matchesSearch = !q || act.toLowerCase().includes(q) || ip.includes(q) || details.toLowerCase().includes(q);

      let matchesCategory = true;
      if (subFilter === "logins") {
        matchesCategory = act.includes("LOGIN") || act.includes("AUTH") || act.includes("PASSKEY") || act.includes("LOGOUT");
      } else if (subFilter === "profile") {
        matchesCategory = act.includes("USER_") || act.includes("ALIAS") || act.includes("SEND_AS") || act.includes("BACKUP") || act.includes("PASSWORD") || act.includes("SIGNATURE") || act.includes("FORWARDING");
      } else if (subFilter === "drive") {
        matchesCategory = act.includes("DRIVE") || act.includes("WORKSPACE") || act.includes("RESTORE");
      } else if (subFilter === "billing") {
        matchesCategory = act.includes("PLAN") || act.includes("PAYMENT") || act.includes("CHECKOUT") || act.includes("RENEWAL") || act.includes("VOUCHER") || act.includes("COMMISSION");
      }

      return matchesSearch && matchesCategory;
    });
  }, [logs, search, subFilter]);

  const lastLoginLog = useMemo(() => {
    return logs.find(l => (l.actionName || l.action || "").includes("LOGIN") && !(l.actionName || l.action || "").includes("ATTEMPT"));
  }, [logs]);

  return (
    <Dialog open={open} onOpenChange={openState => !openState && onClose()}>
      <DialogContent className="max-w-3xl max-h-[88vh] flex flex-col bg-card border-border p-0 overflow-hidden">
        {/* Header */}
        <DialogHeader className="p-5 pb-3 border-b border-border/60">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold shrink-0">
                <History className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <DialogTitle className="text-base sm:text-lg font-bold text-foreground">
                    User Audit Logs
                  </DialogTitle>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                    ID #{user?.id}
                  </span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-surface-2 border border-border text-muted-foreground uppercase">
                    {user?.role || "USER"}
                  </span>
                </div>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Activity trail, authentication events, and administrative changes for{" "}
                  <span className="font-semibold text-foreground">{user?.email || "User"}</span>
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 h-8 text-xs border-border"
                onClick={() => user?.id && fetchUserLogs(user.id)}
                disabled={loading}
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                Refresh
              </Button>
              <Button
                variant="default"
                size="sm"
                className="gap-1.5 h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
                onClick={() => {
                  onClose();
                  navigate(`/admin/audit-logs?userId=${user?.id}&search=${encodeURIComponent(user?.email || "")}&category=user`);
                }}
              >
                <span>Full Audit Page</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-border/40 text-xs">
            <div className="p-2.5 rounded-lg bg-surface-2/60 border border-border/50">
              <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <History className="w-3 h-3 text-primary" /> Total Actions
              </span>
              <p className="text-sm font-bold text-foreground mt-0.5">{logs.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-surface-2/60 border border-border/50">
              <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <Laptop className="w-3 h-3 text-emerald-500" /> Last Active IP
              </span>
              <p className="text-sm font-mono font-semibold text-foreground mt-0.5 truncate">
                {lastLoginLog?.ipAddress || logs[0]?.ipAddress || logs[0]?.ip || "—"}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-surface-2/60 border border-border/50">
              <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <Calendar className="w-3 h-3 text-blue-500" /> Last Activity
              </span>
              <p className="text-sm font-semibold text-foreground mt-0.5 truncate">
                {safeFormatDateTime(logs[0]?.createdAt)}
              </p>
            </div>
          </div>
        </DialogHeader>

        {/* Filter & Subcategory bar */}
        <div className="px-5 py-3 border-b border-border/50 flex flex-col sm:flex-row items-center justify-between gap-3 bg-surface-2/20">
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            {[
              { id: "all", label: "All Actions" },
              { id: "logins", label: "🔑 Logins" },
              { id: "profile", label: "⚙️ Profile & Settings" },
              { id: "drive", label: "📁 Drives & Storage" },
              { id: "billing", label: "💳 Billing & Plans" },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setSubFilter(tab.id as any)}
                className={cn(
                  "px-2.5 py-1 text-xs rounded-md font-medium transition-colors whitespace-nowrap",
                  subFilter === tab.id
                    ? "bg-surface-1 text-foreground shadow-xs border border-border font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56 shrink-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search user logs..."
              className="pl-8 h-8 text-xs bg-surface-1 border-border/60"
            />
          </div>
        </div>

        {/* Audit Log Stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2.5 min-h-[300px] max-h-[500px]">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
              <Loader2 className="w-7 h-7 animate-spin text-primary" />
              <p className="text-xs">Loading user audit history...</p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
              <AlertCircle className="w-8 h-8 text-muted-foreground/50" />
              <p className="text-xs font-medium">
                {logs.length === 0 ? "No audit logs recorded for this user yet." : "No logs match the selected filter."}
              </p>
            </div>
          ) : (
            filteredLogs.map(log => {
              const actName = log.actionName || log.action || "UNKNOWN";
              const isExpanded = expandedId === String(log.id);
              const payload = log.payloadJson || log.details;
              let payloadObj: any = null;
              try {
                payloadObj = typeof payload === "string" ? JSON.parse(payload) : payload;
              } catch {
                payloadObj = payload;
              }

              return (
                <div
                  key={log.id}
                  className="rounded-lg border border-border/70 bg-card hover:border-primary/30 transition-all p-3 text-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 p-1.5 rounded-md bg-surface-2 border border-border shrink-0">
                        {getEventIcon(actName)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={cn("px-2 py-0.5 rounded text-[11px] font-semibold border", getEventBadgeClass(actName))}>
                            {formatEventName(actName)}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {actName}
                          </span>
                        </div>
                        {payloadObj?.summary && (
                          <p className="text-[12px] text-foreground font-medium mt-1.5 leading-relaxed bg-surface-2/60 p-2 rounded border border-border/50">
                            {payloadObj.summary}
                          </p>
                        )}
                        <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-2 flex-wrap font-mono">
                          <span>IP: {log.ipAddress || log.ip || "—"}</span>
                          <span>•</span>
                          <span>{safeFormatDateTime(log.createdAt)}</span>
                        </p>
                      </div>
                    </div>

                    {payloadObj && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1"
                        onClick={() => setExpandedId(isExpanded ? null : String(log.id))}
                      >
                        <span>{isExpanded ? "Hide Details" : "View Details"}</span>
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </Button>
                    )}
                  </div>

                  {isExpanded && payloadObj && (
                    <div className="mt-2 p-2.5 rounded bg-surface-2/80 border border-border/60 text-[11px] font-mono overflow-x-auto">
                      <pre className="text-foreground/90 whitespace-pre-wrap">
                        {typeof payloadObj === "object" ? JSON.stringify(payloadObj, null, 2) : String(payloadObj)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
