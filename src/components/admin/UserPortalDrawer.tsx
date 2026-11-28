import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  LayoutDashboard,
  FolderOpen,
  CreditCard,
  Shield,
  Users,
  ExternalLink,
  HardDrive,
  Mail,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  FileText,
  Calendar,
  Lock,
  Loader2,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatBytes, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type UserPortalPage = "dashboard" | "drives" | "billing" | "security" | "referrals";

function formatPortalDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const normalized =
    dateStr.includes(" ") && !dateStr.includes("T") ? dateStr.replace(" ", "T") : dateStr;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface UserPortalDrawerProps {
  user: {
    id: number;
    name: string | null;
    email: string;
    role?: string;
    plan?: string;
    planStorageGB?: number;
    storageUsed?: number;
    storageLimit?: number;
    sharedDrivesCount?: number;
  };
  onClose: () => void;
}

export default function UserPortalDrawer({ user, onClose }: UserPortalDrawerProps) {
  const [page, setPage] = useState<UserPortalPage>("dashboard");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [openingNewTab, setOpeningNewTab] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/admin/users/${user.id}/portal?page=${page}`)
      .then((res) => setData(res))
      .catch((err) => {
        toast.error("Failed to load user portal data");
        setData(null);
      })
      .finally(() => setLoading(false));
  }, [user.id, page]);

  const handleOpenInNewTab = async () => {
    try {
      setOpeningNewTab(true);
      const res = await api.post(`/admin/users/${user.id}/impersonate`);
      if (res?.token) {
        // Open user dashboard with the impersonation token in a new tab
        const url = `/user/dashboard?impersonate_token=${encodeURIComponent(res.token)}`;
        window.open(url, "_blank");
        toast.success(`Opening portal as ${user.name || user.email}`);
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to impersonate user");
    } finally {
      setOpeningNewTab(false);
    }
  };

  const navItems: { key: UserPortalPage; label: string; icon: React.ReactNode }[] = [
    { key: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: "drives", label: "Shared Drives", icon: <FolderOpen className="w-4 h-4" /> },
    { key: "billing", label: "Plan & Billing", icon: <CreditCard className="w-4 h-4" /> },
    { key: "security", label: "Security & Aliases", icon: <Shield className="w-4 h-4" /> },
    { key: "referrals", label: "Referrals & Wallet", icon: <Users className="w-4 h-4" /> },
  ];

  const totalUsed = data?.storage?.totalUsed ?? user.storageUsed ?? 0;
  const storageLimit = data?.storage?.limit ?? user.storageLimit ?? 500 * 1024 * 1024 * 1024;
  const pct = storageLimit > 0 ? Math.min(100, Math.round((totalUsed / storageLimit) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-xs" onClick={onClose} />

      {/* Drawer */}
      <motion.aside
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", bounce: 0, duration: 0.3 }}
        className="relative w-full max-w-4xl bg-card shadow-2xl border-l border-border flex flex-col overflow-hidden text-foreground"
      >
        {/* Top Header */}
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3 flex-shrink-0 bg-gradient-to-r from-blue-950/60 via-indigo-950/40 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0 text-primary font-bold text-base border border-primary/30">
              {user.name?.[0]?.toUpperCase() || user.email[0]?.toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-foreground">{user.name || user.email}</p>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 font-semibold uppercase tracking-wide">
                  Viewing as User
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {user.email} · {data?.user?.plan || user.plan || "Cloud Storage"} · ID #{user.id}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-xs font-semibold h-8 border-primary/40 text-primary hover:bg-primary/10"
              onClick={handleOpenInNewTab}
              disabled={openingNewTab}
            >
              {openingNewTab ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ExternalLink className="w-3.5 h-3.5" />}
              Open Portal Tab
            </Button>
            <button
              onClick={onClose}
              className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface-2 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="px-5 border-b border-border flex gap-1 bg-surface-1/50 flex-shrink-0 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => setPage(item.key)}
              className={cn(
                "flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer",
                page === item.key
                  ? "border-primary text-primary bg-primary/5"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-surface-2/60"
              )}
            >
              {item.icon}
              {item.label}
              {item.key === "drives" && (data?.sharedDrives?.length || user.sharedDrivesCount) ? (
                <span className="text-[10px] px-1.5 py-0.2 bg-primary/20 text-primary rounded-full font-bold">
                  {data?.sharedDrives?.length ?? user.sharedDrivesCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <p className="text-xs">Loading user portal details...</p>
            </div>
          ) : (
            <>
              {/* PAGE 1: DASHBOARD */}
              {page === "dashboard" && (
                <div className="space-y-6">
                  {/* Storage summary card */}
                  <div className="p-5 rounded-2xl bg-surface-1 border border-border space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <HardDrive className="w-4 h-4 text-primary" />
                        <h4 className="text-sm font-bold">Live Storage Utilization</h4>
                      </div>
                      <span className="text-xs font-bold text-muted-foreground">
                        {formatBytes(totalUsed)} of {formatBytes(storageLimit)} ({pct}%)
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-surface-3 h-3 rounded-full overflow-hidden p-0.5 border border-border/50">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          pct > 90 ? "bg-rose-500" : pct > 75 ? "bg-amber-500" : "bg-gradient-to-r from-blue-500 to-indigo-600"
                        )}
                        style={{ width: `${Math.max(2, pct)}%` }}
                      />
                    </div>

                    {/* Breakdown Pills */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                      <div className="p-3 rounded-xl bg-surface-2 border border-border/60">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">Google Drive</p>
                        <p className="text-sm font-bold text-foreground mt-0.5">
                          {formatBytes(data?.storage?.drive || 0)}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-surface-2 border border-border/60">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">Gmail & Mail</p>
                        <p className="text-sm font-bold text-foreground mt-0.5">
                          {formatBytes(data?.storage?.mail || 0)}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-surface-2 border border-border/60">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">Shared Drives</p>
                        <p className="text-sm font-bold text-foreground mt-0.5">
                          {formatBytes(data?.storage?.sharedDrives || 0)}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-surface-2 border border-border/60">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">Free Quota</p>
                        <p className="text-sm font-bold text-foreground mt-0.5">
                          {formatBytes(Math.max(0, storageLimit - totalUsed))}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Account & Workspace info */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-surface-1 border border-border space-y-2">
                      <p className="text-xs font-bold text-muted-foreground uppercase">Subscription Plan</p>
                      <p className="text-base font-bold text-foreground">{data?.user?.plan || "Cloud Storage"}</p>
                      <p className="text-xs text-muted-foreground">
                        Capacity: {data?.user?.planStorageGB || 500} GB · Renews:{" "}
                        {data?.user?.renewalDate ? new Date(data.user.renewalDate).toLocaleDateString() : "No renewal date"}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-surface-1 border border-border space-y-2">
                      <p className="text-xs font-bold text-muted-foreground uppercase">Google Workspace Status</p>
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span className="text-sm font-bold text-emerald-500">Active & Provisioned</span>
                      </div>
                      <p className="text-xs text-muted-foreground">Workspace Mailbox: {user.email}</p>
                    </div>
                  </div>

                  {/* Recent Orders */}
                  {data?.recentOrders?.length > 0 && (
                    <div className="p-4 rounded-xl bg-surface-1 border border-border space-y-3">
                      <h4 className="text-xs font-bold uppercase text-muted-foreground">Recent Billing & Orders</h4>
                      <div className="divide-y divide-border/60">
                        {data.recentOrders.map((ord: any) => (
                          <div key={ord.id} className="py-2 flex items-center justify-between text-xs">
                            <div>
                              <p className="font-semibold text-foreground">Order #{ord.id}</p>
                              <p className="text-[10px] text-muted-foreground">{new Date(ord.createdAt).toLocaleDateString()}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-foreground">₹{Number(ord.amount).toLocaleString("en-IN")}</p>
                              <span className="text-[10px] px-1.5 py-0.2 rounded font-bold bg-emerald-500/10 text-emerald-500">
                                {ord.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* PAGE 2: SHARED DRIVES */}
              {page === "drives" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-foreground">
                      User Shared Drives ({data?.drives?.length || 0})
                    </h4>
                    <span className="text-xs text-muted-foreground">
                      Total Data: {formatBytes(data?.drives?.reduce((acc: number, d: any) => acc + (d.storageUsed || 0), 0) || 0)}
                    </span>
                  </div>

                  {(!data?.drives || data.drives.length === 0) ? (
                    <div className="p-8 text-center rounded-xl bg-surface-1 border border-border text-muted-foreground text-xs">
                      No Shared Drives attached to this user mailbox.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-border overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-2 border-b border-border text-muted-foreground font-semibold">
                          <tr>
                            <th className="px-4 py-2.5">Shared Drive Name</th>
                            <th className="px-4 py-2.5">Role</th>
                            <th className="px-4 py-2.5">Storage</th>
                            <th className="px-4 py-2.5">Members</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60 bg-surface-1">
                          {data.drives.map((d: any) => (
                            <tr key={d.id} className="hover:bg-surface-2/40">
                              <td className="px-4 py-3 font-semibold text-foreground flex items-center gap-2">
                                <FolderOpen className="w-4 h-4 text-blue-500" />
                                {d.name}
                              </td>
                              <td className="px-4 py-3">
                                <span className="capitalize px-2 py-0.5 rounded text-[10px] font-bold bg-primary/10 text-primary">
                                  {d.role || "member"}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-medium">
                                {formatBytes(d.storageUsed || (d.storageMb ? d.storageMb * 1048576 : 0))}
                              </td>
                              <td className="px-4 py-3 text-muted-foreground">
                                {d.memberCount ?? "—"} members
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* PAGE 3: BILLING & ORDERS */}
              {page === "billing" && (
                <div className="space-y-6">
                  {/* Orders */}
                  <div className="space-y-3">
                    <h4 className="text-sm font-bold text-foreground">Purchase History</h4>
                    {(!data?.orders || data.orders.length === 0) ? (
                      <p className="text-xs text-muted-foreground p-4 bg-surface-1 rounded-xl border border-border">No orders found.</p>
                    ) : (
                      <div className="rounded-xl border border-border overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-surface-2 border-b border-border text-muted-foreground font-semibold">
                            <tr>
                              <th className="px-4 py-2.5">Order ID</th>
                              <th className="px-4 py-2.5">Plan</th>
                              <th className="px-4 py-2.5">Amount</th>
                              <th className="px-4 py-2.5">Status</th>
                              <th className="px-4 py-2.5">Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60 bg-surface-1">
                            {data.orders.map((o: any) => (
                              <tr key={o.id}>
                                <td className="px-4 py-3 font-bold">#{o.id}</td>
                                <td className="px-4 py-3">{o.planName || "Cloud Storage"}</td>
                                <td className="px-4 py-3 font-bold">₹{Number(o.amount).toLocaleString("en-IN")}</td>
                                <td className="px-4 py-3">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-500">
                                    {o.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-muted-foreground">
                                  {new Date(o.createdAt).toLocaleDateString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Invoices */}
                  {data?.invoices?.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-sm font-bold text-foreground">Invoices & Receipts</h4>
                      <div className="rounded-xl border border-border overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-surface-2 border-b border-border text-muted-foreground font-semibold">
                            <tr>
                              <th className="px-4 py-2.5 whitespace-nowrap">Invoice #</th>
                              <th className="px-4 py-2.5 whitespace-nowrap">Total</th>
                              <th className="px-4 py-2.5 whitespace-nowrap">Status</th>
                              <th className="px-4 py-2.5 whitespace-nowrap">Renewal Date</th>
                              <th className="px-4 py-2.5 whitespace-nowrap">Created</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60 bg-surface-1">
                            {data.invoices.map((inv: any) => {
                              const renewalRaw = inv.renewalDate ?? inv.renewal_date;
                              const createdRaw = inv.createdAt ?? inv.created_at;
                              return (
                                <tr key={inv.id}>
                                  <td className="px-4 py-3 font-bold flex items-center gap-1.5 whitespace-nowrap">
                                    <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                                    {inv.invoiceNumber || inv.invoice_number}
                                  </td>
                                  <td className="px-4 py-3 font-bold whitespace-nowrap">₹{Number(inv.totalAmount || inv.total_amount || 0).toLocaleString("en-IN")}</td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-primary/10 text-primary">
                                      {inv.status}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                                    {formatPortalDate(renewalRaw)}
                                  </td>
                                  <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                                    {createdRaw ? new Date(createdRaw).toLocaleDateString() : "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* PAGE 4: SECURITY & ALIASES */}
              {page === "security" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-surface-1 border border-border space-y-2">
                      <p className="text-xs font-bold text-muted-foreground uppercase">2-Step Verification (2SV)</p>
                      <div className="flex items-center gap-2">
                        {data?.twoFactor ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            <span className="text-sm font-bold text-emerald-500">Enrolled & Active</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-4 h-4 text-amber-500" />
                            <span className="text-sm font-bold text-amber-500">Not Enrolled</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-surface-1 border border-border space-y-2">
                      <p className="text-xs font-bold text-muted-foreground uppercase">Recovery Credentials</p>
                      <p className="text-xs text-foreground">
                        Email: <span className="font-semibold">{data?.recoveryEmail || "None"}</span>
                      </p>
                      <p className="text-xs text-foreground">
                        Phone: <span className="font-semibold">{data?.recoveryPhone || "None"}</span>
                      </p>
                    </div>
                  </div>

                  {/* Aliases */}
                  <div className="p-4 rounded-xl bg-surface-1 border border-border space-y-3">
                    <h4 className="text-xs font-bold uppercase text-muted-foreground">Google Workspace Aliases</h4>
                    {(!data?.aliases || data.aliases.length === 0) ? (
                      <p className="text-xs text-muted-foreground">No alias addresses configured.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {data.aliases.map((al: string, i: number) => (
                          <span key={i} className="px-2.5 py-1 rounded-lg bg-surface-2 border border-border text-xs font-medium">
                            {al}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* PAGE 5: REFERRALS */}
              {page === "referrals" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-surface-1 border border-border space-y-1">
                      <p className="text-xs font-bold text-muted-foreground uppercase">User Referral Code</p>
                      <p className="text-lg font-black text-primary tracking-wider">{data?.referralCode || "NONE"}</p>
                    </div>
                    <div className="p-4 rounded-xl bg-surface-1 border border-border space-y-1">
                      <p className="text-xs font-bold text-muted-foreground uppercase">Wallet Balance</p>
                      <p className="text-lg font-black text-foreground">₹{Number(data?.walletBalance || 0).toLocaleString("en-IN")}</p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-surface-1 border border-border space-y-3">
                    <h4 className="text-xs font-bold uppercase text-muted-foreground">Referred Users ({data?.referees?.length || 0})</h4>
                    {(!data?.referees || data.referees.length === 0) ? (
                      <p className="text-xs text-muted-foreground">No referred users yet.</p>
                    ) : (
                      <div className="divide-y divide-border/60">
                        {data.referees.map((ref: any) => (
                          <div key={ref.id} className="py-2 flex items-center justify-between text-xs">
                            <p className="font-semibold text-foreground">{ref.name || ref.email}</p>
                            <span className="text-[10px] text-muted-foreground">{new Date(ref.createdAt).toLocaleDateString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </motion.aside>
    </div>
  );
}
