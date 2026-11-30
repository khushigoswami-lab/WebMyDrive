import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  CalendarClock, MessageSquare, Mail, Phone, RefreshCw, Send,
  CheckCircle2, Clock, AlertTriangle, HardDrive, FolderOpen,
  Calendar, UserCheck, ShieldAlert, ExternalLink, Loader2, Sparkles
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { formatBytes, safeDistanceToNow } from "@/lib/utils";
import { usePermissions } from "@/contexts/PermissionsContext";
import { MarkRenewedModal } from "./MarkRenewedModal";

export interface RenewalFollowupUser {
  id: number;
  name: string | null;
  email: string;
  phone?: string | null;
  recoveryEmail?: string | null;
  recoveryPhone?: string | null;
  plan?: string | null;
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
}

interface FollowupNote {
  id: number;
  adminId: number | null;
  adminName: string | null;
  note: string;
  status: string | null;
  contactMethod: string | null;
  createdAt: string;
}

interface RenewalFollowupModalProps {
  open: boolean;
  onClose: () => void;
  user: RenewalFollowupUser | null;
  onUpdated?: () => void;
}

export function RenewalFollowupModal({
  open,
  onClose,
  user,
  onUpdated,
}: RenewalFollowupModalProps) {
  const { can } = usePermissions();
  const canEditRenewals = can("renewals", "edit");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingStorage, setSyncingStorage] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [markRenewedOpen, setMarkRenewedOpen] = useState(false);

  const handleRenewedSuccess = async () => {
    setStatus("RENEWED");
    try {
      const fresh: any = await api.get(`/admin/users/${user?.id}/followups`);
      if (Array.isArray(fresh.notes)) setNotesHistory(fresh.notes);
    } catch (e) {}
    onUpdated?.();
  };

  // Form states
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [contactMethod, setContactMethod] = useState("WHATSAPP");
  const [nextFollowupDate, setNextFollowupDate] = useState("");
  const [note, setNote] = useState("");
  const [notesHistory, setNotesHistory] = useState<FollowupNote[]>([]);

  // Local storage cache updates
  const [storageUsed, setStorageUsed] = useState(0);
  const [storageLimit, setStorageLimit] = useState(0);
  const [sharedDrivesCount, setSharedDrivesCount] = useState(0);
  const [sharedDrivesStorage, setSharedDrivesStorage] = useState(0);

  useEffect(() => {
    if (!open || !user) return;

    setPhone(user.phone || user.recoveryPhone || "");
    setStatus(user.followupStatus || "PENDING");
    setContactMethod(user.followupMethod || "WHATSAPP");
    setNextFollowupDate(user.nextFollowupDate ? user.nextFollowupDate.slice(0, 16) : "");
    setNote("");
    setStorageUsed(user.storageUsed || 0);
    setStorageLimit(user.storageLimit || (user.planStorageGB ? user.planStorageGB * 1024 * 1024 * 1024 : 500 * 1024 * 1024 * 1024));
    setSharedDrivesCount(user.sharedDrivesCount || 0);
    setSharedDrivesStorage(user.sharedDrivesStorage || 0);

    // Fetch full followup notes history
    setLoading(true);
    api.get(`/admin/users/${user.id}/followups`)
      .then((res: any) => {
        if (res.followup) {
          setStatus(res.followup.status || "PENDING");
          if (res.followup.contactMethod) setContactMethod(res.followup.contactMethod);
          if (res.followup.nextFollowupDate) {
            setNextFollowupDate(res.followup.nextFollowupDate.slice(0, 16));
          }
        }
        if (Array.isArray(res.notes)) {
          setNotesHistory(res.notes);
        }
      })
      .catch((err: any) => {
        console.error("Failed to load user followups:", err);
      })
      .finally(() => setLoading(false));
  }, [open, user]);

  if (!user) return null;

  const storagePct = storageLimit > 0 ? Math.min(100, (storageUsed / storageLimit) * 100) : 0;
  const isExpiringSoon = user.daysUntilRenewal !== null && user.daysUntilRenewal !== undefined && user.daysUntilRenewal <= 15 && user.daysUntilRenewal >= 0;
  const isOverdue = !!user.isOverdue || (user.daysUntilRenewal !== null && user.daysUntilRenewal !== undefined && user.daysUntilRenewal < 0);

  // Sync storage directly from Google Workspace API
  const handleSyncStorage = async () => {
    setSyncingStorage(true);
    try {
      const res: any = await api.post(`/admin/users/${user.id}/sync-storage`);
      if (res.success) {
        setStorageUsed(res.storageUsed);
        setSharedDrivesCount(res.sharedDrivesCount);
        setSharedDrivesStorage(res.sharedDrivesStorage);
        toast.success("Storage and shared drives synced from Google Workspace!");
        onUpdated?.();
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to sync storage from Google Workspace");
    } finally {
      setSyncingStorage(false);
    }
  };

  // WhatsApp quick trigger
  const handleOpenWhatsApp = () => {
    const rawNumber = phone.replace(/[^0-9]/g, "");
    if (!rawNumber) {
      toast.error("Please add a valid phone number first");
      return;
    }

    const renewalStr = user.renewalDate
      ? new Date(user.renewalDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
      : "upcoming";
    const daysStr = user.daysUntilRenewal !== null && user.daysUntilRenewal !== undefined
      ? (user.daysUntilRenewal < 0 ? `${Math.abs(user.daysUntilRenewal)} days overdue` : `in ${user.daysUntilRenewal} days`)
      : "";

    const origin = typeof window !== "undefined" ? window.location.origin : "https://webmydrive.com";
    const message = `Hello ${user.name || "there"}! 👋\nThis is from WebMyDrive Support.\n\nYour WebMyDrive plan (${user.plan || "Cloud Storage"}) is scheduled for renewal on *${renewalStr}* ${daysStr ? `(${daysStr})` : ""}.\n\n📊 Storage Usage: ${formatBytes(storageUsed)} / ${formatBytes(storageLimit)} (${storagePct.toFixed(1)}%)\n📁 Shared Drives: ${sharedDrivesCount} Active\n\nTo renew or upgrade your storage plan, please visit:\n${origin}/user/plans\n\nPlease let us know if you need any assistance!`;

    const encoded = encodeURIComponent(message);
    const waUrl = `https://wa.me/${rawNumber}?text=${encoded}`;
    window.open(waUrl, "_blank");

    // Auto-record note & status update
    setContactMethod("WHATSAPP");
    if (status === "PENDING") setStatus("CONTACTED");
    toast.success("WhatsApp opened! You can now log notes below.");
  };

  // Send Email Renewal Reminder
  const handleSendEmailReminder = async () => {
    setSendingReminder(true);
    try {
      const res: any = await api.post(`/admin/users/${user.id}/send-renewal-reminder`);
      toast.success(res.message || "Renewal reminder email sent!");
      setStatus("CONTACTED");
      setContactMethod("EMAIL");
      // refresh notes history
      const fresh: any = await api.get(`/admin/users/${user.id}/followups`);
      if (Array.isArray(fresh.notes)) setNotesHistory(fresh.notes);
      onUpdated?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to send email reminder");
    } finally {
      setSendingReminder(false);
    }
  };

  // Save follow-up form
  const handleSaveFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post(`/admin/users/${user.id}/followups`, {
        status,
        contactMethod,
        note: note.trim(),
        nextFollowupDate: nextFollowupDate ? new Date(nextFollowupDate).toISOString() : null,
        phone: phone.trim(),
      });
      toast.success("Follow-up record saved successfully!");
      setNote("");
      const fresh: any = await api.get(`/admin/users/${user.id}/followups`);
      if (Array.isArray(fresh.notes)) setNotesHistory(fresh.notes);
      onUpdated?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to save follow-up");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-card border-border p-6 shadow-2xl rounded-2xl">
        <DialogHeader className="border-b border-border/60 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <DialogTitle className="text-xl font-bold flex items-center gap-2.5 text-foreground">
                <CalendarClock className="w-5 h-5 text-primary" />
                Renewal & Storage Follow-up
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Client storage consumption, shared drive usage, renewal due dates, and CRM communications.
              </DialogDescription>
            </div>

            {/* Renewal Status Badge */}
            <div className="flex items-center gap-2">
              {isOverdue ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-500/15 text-red-600 border border-red-500/30">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Overdue ({Math.abs(user.daysUntilRenewal ?? 0)}d ago)
                </span>
              ) : isExpiringSoon ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-600 border border-amber-500/30">
                  <Clock className="w-3.5 h-3.5" />
                  Expiring in {user.daysUntilRenewal}d
                </span>
              ) : user.renewalDate ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Active ({user.daysUntilRenewal}d left)
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-muted text-muted-foreground">
                  No Renewal Set
                </span>
              )}
            </div>
          </div>
        </DialogHeader>

        {/* User Snapshot & Live Storage Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
          {/* User Info Card */}
          <div className="p-4 rounded-xl border border-border/70 bg-surface-2/60 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">User Profile</span>
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                {user.plan || "Standard Plan"}
              </span>
            </div>

            <div>
              <p className="text-base font-bold text-foreground leading-snug">{user.name || "Account User"}</p>
              <p className="text-xs font-mono text-muted-foreground break-all">{user.email}</p>
            </div>

            <div className="space-y-1.5 text-xs text-muted-foreground pt-1 border-t border-border/50">
              <div className="flex items-center justify-between">
                <span>Renewal Date:</span>
                <span className="font-semibold text-foreground">
                  {user.renewalDate ? new Date(user.renewalDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Billing Period:</span>
                <span className="capitalize text-foreground font-medium">{user.billingPeriod || "Yearly"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Auto-Renewal:</span>
                <span className={user.autoRenew ? "text-emerald-500 font-semibold" : "text-muted-foreground"}>
                  {user.autoRenew ? "Enabled (Mandate Active)" : "Manual Invoice"}
                </span>
              </div>
              {user.recoveryEmail && (
                <div className="flex items-center justify-between">
                  <span>Recovery Email:</span>
                  <span className="font-mono text-foreground truncate max-w-[180px]">{user.recoveryEmail}</span>
                </div>
              )}
            </div>
          </div>

          {/* Storage & Shared Drives Card */}
          <div className="p-4 rounded-xl border border-border/70 bg-surface-2/60 space-y-3 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-primary" /> Storage Usage
                </span>
                {canEditRenewals && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px] gap-1 hover:bg-surface-3 text-muted-foreground hover:text-foreground"
                    onClick={handleSyncStorage}
                    disabled={syncingStorage}
                    title="Query Google Workspace API directly"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncingStorage ? "animate-spin text-primary" : ""}`} />
                    Sync Live
                  </Button>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-base font-bold text-foreground">
                    {formatBytes(storageUsed)}
                  </span>
                  <span className="text-muted-foreground font-medium">
                    of {formatBytes(storageLimit)} ({storagePct.toFixed(1)}%)
                  </span>
                </div>

                <div className="w-full bg-surface-3 rounded-full h-2 overflow-hidden border border-border/40">
                  <div
                    className={`h-full transition-all duration-500 rounded-full ${
                      storagePct >= 90 ? "bg-red-500" : storagePct >= 75 ? "bg-amber-500" : "bg-primary"
                    }`}
                    style={{ width: `${Math.max(2, storagePct)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Shared Drives Summary */}
            <div className="p-3 rounded-lg border border-border/60 bg-card/80">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <FolderOpen className="w-3.5 h-3.5 text-blue-500" /> Shared Drives:
                </span>
                <span className="font-bold text-foreground">
                  {sharedDrivesCount} {sharedDrivesCount === 1 ? "Drive" : "Drives"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-1">
                <span>Shared Drive Storage:</span>
                <span className="font-medium text-foreground">{formatBytes(sharedDrivesStorage)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Offline / Advance Payment Renewal Banner */}
        {canEditRenewals && (
          <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-foreground">Offline / Advance Payment Received?</p>
                <p className="text-[11px] text-muted-foreground">Extend validity cumulatively and record UTR/payment details directly.</p>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => setMarkRenewedOpen(true)}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs h-8 px-4 shrink-0 shadow-xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Mark as Renewed</span>
            </Button>
          </div>
        )}

        {/* Quick Communication Action Hub */}
        {canEditRenewals && (
          <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Instant Contact & Reminder Triggers
              </span>
              <span className="text-[11px] text-muted-foreground">Click to contact user directly</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* WhatsApp Trigger */}
              <Button
                type="button"
                onClick={handleOpenWhatsApp}
                className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-9 font-semibold shadow-xs"
              >
                <MessageSquare className="w-4 h-4 fill-white/20" />
                <span>WhatsApp Reminder</span>
              </Button>

              {/* Email Reminder Trigger */}
              <Button
                type="button"
                onClick={handleSendEmailReminder}
                disabled={sendingReminder}
                className="gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs h-9 font-semibold shadow-xs"
              >
                {sendingReminder ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                <span>Send Renewal Email</span>
              </Button>

              {/* Direct Phone Call */}
              {phone ? (
                <Button asChild variant="outline" className="gap-2 border-border text-xs h-9 font-semibold hover:bg-surface-3">
                  <a href={`tel:${phone}`}>
                    <Phone className="w-3.5 h-3.5 text-primary" />
                    <span>Call {phone}</span>
                  </a>
                </Button>
              ) : (
                <Button variant="outline" disabled className="gap-2 border-border text-xs h-9 opacity-50">
                  <Phone className="w-3.5 h-3.5" />
                  <span>No Phone Recorded</span>
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Follow-up Notes & Pipeline Update Form */}
        {canEditRenewals && (
          <form onSubmit={handleSaveFollowup} className="space-y-4 pt-2 border-t border-border/60">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Phone Input */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">Contact Phone / WhatsApp</Label>
              <Input
                placeholder="+91 98765 43210"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                className="bg-surface-2 border-border text-xs h-9"
              />
            </div>

            {/* Followup Status */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">Follow-up Status</Label>
              <select
                value={status}
                onChange={e => setStatus(e.target.value)}
                className="w-full bg-surface-2 border border-border rounded-lg text-xs h-9 px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="PENDING">Pending (Not Contacted)</option>
                <option value="CONTACTED">Contacted (Reminder Sent)</option>
                <option value="IN_DISCUSSION">In Discussion (Negotiating)</option>
                <option value="RENEWED">Renewed (Plan Extended)</option>
                <option value="DECLINED">Declined / Lost</option>
                <option value="CHURNED">Churned / Cancelled</option>
              </select>
            </div>

            {/* Next Followup Date */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground">Next Follow-up Reminder</Label>
              <Input
                type="datetime-local"
                value={nextFollowupDate}
                onChange={e => setNextFollowupDate(e.target.value)}
                className="bg-surface-2 border-border text-xs h-9"
              />
            </div>
          </div>

          {/* Note Input */}
          <div className="space-y-1">
            <Label className="text-xs font-semibold text-muted-foreground">Add Interaction / Call Note</Label>
            <Textarea
              placeholder="e.g. Spoke to client on call. They requested an invoice for 2TB yearly plan. Scheduled follow-up on Friday..."
              value={note}
              onChange={e => setNote(e.target.value)}
              className="bg-surface-2 border-border text-xs min-h-[70px] resize-y"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Preferred channel:</span>
              <div className="flex gap-1">
                {(["WHATSAPP", "EMAIL", "CALL", "IN_PERSON"] as const).map(ch => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setContactMethod(ch)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                      contactMethod === ch
                        ? "bg-primary text-white"
                        : "bg-surface-3 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

              <Button type="submit" disabled={saving} size="sm" className="gap-2 bg-primary hover:bg-primary/90 text-white h-9 px-5">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{saving ? "Saving..." : "Log Note & Save"}</span>
              </Button>
            </div>
          </form>
        )}

        {/* History Notes Timeline */}
        <div className="pt-3 border-t border-border/60 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Follow-up History & Activity Log ({notesHistory.length})
          </p>

          {loading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : notesHistory.length === 0 ? (
            <div className="text-center py-6 border border-dashed border-border/80 rounded-xl bg-surface-2/40">
              <p className="text-xs text-muted-foreground">No notes logged yet for this account.</p>
              <p className="text-[11px] text-muted-foreground/80 mt-0.5">Use the form above to record your first interaction.</p>
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
              {notesHistory.map((item, idx) => (
                <div key={item.id || idx} className="p-3 rounded-lg border border-border/70 bg-surface-2/70 text-xs space-y-1">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">{item.adminName || "Admin"}</span>
                      {item.contactMethod && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] uppercase font-bold bg-surface-3 text-foreground">
                          {item.contactMethod}
                        </span>
                      )}
                      {item.status && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                          {item.status}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground">{safeDistanceToNow(item.createdAt)}</span>
                  </div>
                  <p className="text-foreground leading-relaxed whitespace-pre-wrap">{item.note}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>

    <MarkRenewedModal
      open={markRenewedOpen}
      onClose={() => setMarkRenewedOpen(false)}
      user={user}
      onSuccess={handleRenewedSuccess}
    />
    </>
  );
}
