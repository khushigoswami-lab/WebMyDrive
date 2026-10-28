import React, { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Mail, Loader2, RefreshCw, Plus, Trash2,
  Forward, Save, Users, Eye,
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface AdminEmailForwardingModalProps {
  open: boolean;
  user: any | null;
  onClose: () => void;
}

interface ForwardingAddress {
  forwardingEmail: string;
  verificationStatus?: string;
  inDefaultCc?: boolean;
  inDefaultBcc?: boolean;
}

interface AutoForwardingConfig {
  enabled: boolean;
  email: string;
  disposition: "leaveInInbox" | "archive" | "markRead" | "trash";
}

export default function AdminEmailForwardingModal({
  open,
  user,
  onClose,
}: AdminEmailForwardingModalProps) {
  const [loading, setLoading] = useState(false);
  const [forwardingAddresses, setForwardingAddresses] = useState<ForwardingAddress[]>([]);
  const [autoForwarding, setAutoForwarding] = useState<AutoForwardingConfig>({
    enabled: false,
    email: "",
    disposition: "leaveInInbox",
  });
  const [defaultCc, setDefaultCc] = useState<string[]>([]);
  const [defaultBcc, setDefaultBcc] = useState<string[]>([]);
  const [provisioned, setProvisioned] = useState(true);

  const [forwardingInput, setForwardingInput] = useState("");
  const [forwardingAdding, setForwardingAdding] = useState(false);
  const [forwardingTargetEmail, setForwardingTargetEmail] = useState("");
  const [forwardingDisposition, setForwardingDisposition] = useState<AutoForwardingConfig["disposition"]>("leaveInInbox");
  const [autoForwardingSaving, setAutoForwardingSaving] = useState(false);
  const [forwardingDeletingEmail, setForwardingDeletingEmail] = useState<string | null>(null);

  const [ccInput, setCcInput] = useState("");
  const [bccInput, setBccInput] = useState("");
  const [ccAdding, setCcAdding] = useState(false);
  const [bccAdding, setBccAdding] = useState(false);
  const [deletingRecipient, setDeletingRecipient] = useState<string | null>(null);

  useEffect(() => {
    if (open && user?.id) {
      resetForm();
      fetchForwarding(user.id);
    }
  }, [open, user]);

  const resetForm = () => {
    setForwardingInput("");
    setCcInput("");
    setBccInput("");
    setForwardingAddresses([]);
    setDefaultCc([]);
    setDefaultBcc([]);
    setAutoForwarding({ enabled: false, email: "", disposition: "leaveInInbox" });
    setForwardingTargetEmail("");
    setForwardingDisposition("leaveInInbox");
  };

  const fetchForwarding = async (userId: number) => {
    setLoading(true);
    try {
      const res = await api.get(`/admin/users/${userId}/email/forwarding`);
      if (res.success) {
        setProvisioned(Boolean(res.provisioned));
        const addrs: ForwardingAddress[] = res.addresses || [];
        setForwardingAddresses(addrs);
        setDefaultCc(res.defaultCc || []);
        setDefaultBcc(res.defaultBcc || []);

        const autoFw = res.autoForwarding;
        if (autoFw) {
          setAutoForwarding(autoFw);
          if (autoFw.email) {
            setForwardingTargetEmail(autoFw.email);
          } else if (addrs.length > 0) {
            setForwardingTargetEmail(addrs[0].forwardingEmail);
          }
          if (autoFw.disposition) {
            setForwardingDisposition(autoFw.disposition);
          }
        } else if (addrs.length > 0) {
          setForwardingTargetEmail(addrs[0].forwardingEmail);
        }
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || "Failed to load forwarding settings");
    } finally {
      setLoading(false);
    }
  };

  const handleAddForwarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !forwardingInput.trim()) return;

    setForwardingAdding(true);
    try {
      const res = await api.post(`/admin/users/${user.id}/email/forwarding`, {
        forwardingEmail: forwardingInput.trim(),
      });
      if (res.success) {
        toast.success(`Verification link sent to ${forwardingInput.trim()}`);
        if (res.warning) toast.info(res.warning, { duration: 6000 });
        setForwardingInput("");
        fetchForwarding(user.id);
      } else {
        toast.error(res.error || "Failed to add forwarding address");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || "Failed to add forwarding address");
    } finally {
      setForwardingAdding(false);
    }
  };

  const handleSaveAutoForwarding = async (enableState: boolean) => {
    if (!user?.id) return;
    if (enableState && !forwardingTargetEmail) {
      toast.error("Select a forwarding destination first");
      return;
    }

    setAutoForwardingSaving(true);
    try {
      const res = await api.put(`/admin/users/${user.id}/email/forwarding/auto`, {
        enabled: enableState,
        forwardingEmail: enableState ? forwardingTargetEmail : "",
        disposition: forwardingDisposition,
      });
      if (res.success) {
        toast.success(enableState ? "Auto-forwarding enabled" : "Auto-forwarding disabled");
        if (res.warning) toast.info(res.warning, { duration: 6000 });
        fetchForwarding(user.id);
      } else {
        toast.error(res.error || "Failed to update auto-forwarding");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || "Failed to update auto-forwarding");
    } finally {
      setAutoForwardingSaving(false);
    }
  };

  const handleDeleteForwarding = async (email: string) => {
    if (!user?.id) return;
    if (!confirm(`Remove ${email} from forwarding addresses?`)) return;

    setForwardingDeletingEmail(email);
    try {
      const res = await api.delete(`/admin/users/${user.id}/email/forwarding`, {
        forwardingEmail: email,
      });
      if (res.success) {
        toast.success(`Removed ${email}`);
        fetchForwarding(user.id);
      } else {
        toast.error(res.error || "Failed to remove forwarding address");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || "Failed to remove forwarding address");
    } finally {
      setForwardingDeletingEmail(null);
    }
  };

  const handleAddDefaultRecipient = async (type: "cc" | "bcc", e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    const email = (type === "cc" ? ccInput : bccInput).trim();
    if (!email) return;

    if (type === "cc") setCcAdding(true); else setBccAdding(true);
    try {
      const res = await api.post(`/admin/users/${user.id}/email/default-recipients`, { type, email });
      if (res.success) {
        toast.success(`Added ${email} to default ${type.toUpperCase()}`);
        setDefaultCc(res.defaultCc || []);
        setDefaultBcc(res.defaultBcc || []);
        if (type === "cc") setCcInput("");
        else setBccInput("");
        fetchForwarding(user.id);
      } else {
        toast.error(res.error || `Failed to add default ${type.toUpperCase()}`);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || `Failed to add default ${type.toUpperCase()}`);
    } finally {
      if (type === "cc") setCcAdding(false); else setBccAdding(false);
    }
  };

  const handleDeleteDefaultRecipient = async (type: "cc" | "bcc", email: string) => {
    if (!user?.id) return;
    if (!confirm(`Remove ${email} from default ${type.toUpperCase()}?`)) return;

    setDeletingRecipient(`${type}:${email}`);
    try {
      const res = await api.delete(
        `/admin/users/${user.id}/email/default-recipients?type=${type}&email=${encodeURIComponent(email)}`
      );
      if (res.success) {
        toast.success(`Removed ${email} from default ${type.toUpperCase()}`);
        setDefaultCc(res.defaultCc || []);
        setDefaultBcc(res.defaultBcc || []);
        fetchForwarding(user.id);
      } else {
        toast.error(res.error || "Failed to remove address");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || "Failed to remove address");
    } finally {
      setDeletingRecipient(null);
    }
  };

  const forwardingEmailSet = new Set(
    forwardingAddresses.map((a) => a.forwardingEmail.toLowerCase())
  );

  const overlappingForwarding = forwardingAddresses.filter(
    (a) => a.inDefaultCc || a.inDefaultBcc
  );

  const defaultsOnlyCc = defaultCc.filter((e) => !forwardingEmailSet.has(e.toLowerCase()));
  const defaultsOnlyBcc = defaultBcc.filter((e) => !forwardingEmailSet.has(e.toLowerCase()));

  const renderRecipientList = (type: "cc" | "bcc", list: string[]) => (
    <div className="space-y-2">
      {list.length === 0 ? (
        <p className="text-[11px] text-muted-foreground py-3 text-center border border-dashed rounded-lg bg-surface-2/20">
          No default {type.toUpperCase()} addresses configured.
        </p>
      ) : (
        <div className="rounded-lg border border-border divide-y divide-border/60">
          {list.map((email) => {
            const inForwarding = forwardingAddresses.some(
              (a) => a.forwardingEmail.toLowerCase() === email.toLowerCase()
            );
            return (
              <div key={email} className="flex items-center justify-between p-2.5 text-xs bg-card">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-medium truncate">{email}</span>
                  {inForwarding && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
                      Also Forwarding
                    </span>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={deletingRecipient === `${type}:${email}`}
                  onClick={() => handleDeleteDefaultRecipient(type, email)}
                  className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                >
                  {deletingRecipient === `${type}:${email}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[680px] max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b border-border/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
              <Forward className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                Email Forwarding & Default Recipients
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-brand-magenta/10 text-brand-magenta border border-brand-magenta/20">
                  Superadmin
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Manage forwarding, auto-forward rules, and default CC/BCC for{" "}
                <span className="font-semibold text-foreground">{user?.email}</span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {!provisioned ? (
            <div className="py-8 text-center text-xs text-muted-foreground border border-dashed rounded-xl">
              This user does not have an active Google Workspace account.
            </div>
          ) : loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              {/* Current defaults — shown first */}
              <div className="p-4 rounded-xl border border-brand-magenta/25 bg-brand-magenta/5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-brand-magenta" />
                    Current Default Recipients
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {defaultCc.length} CC · {defaultBcc.length} BCC
                  </span>
                </div>

                {(defaultCc.length === 0 && defaultBcc.length === 0) ? (
                  <p className="text-[11px] text-muted-foreground py-2 text-center border border-dashed rounded-lg bg-background/60">
                    No default CC or BCC configured for this user yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-bold uppercase tracking-wide text-primary-dim dark:text-primary-glow">
                        Default CC ({defaultCc.length})
                      </Label>
                      {defaultCc.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground italic">None</p>
                      ) : (
                        <ul className="space-y-1">
                          {defaultCc.map((email) => (
                            <li key={email} className="flex items-center gap-2 text-xs font-mono bg-background/80 border border-primary/20 rounded-md px-2 py-1.5">
                              <span className="truncate flex-1">{email}</span>
                              {forwardingEmailSet.has(email.toLowerCase()) && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                                  Forwarding
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-bold uppercase tracking-wide text-brand-magenta dark:text-brand-magenta">
                        Default BCC ({defaultBcc.length})
                      </Label>
                      {defaultBcc.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground italic">None</p>
                      ) : (
                        <ul className="space-y-1">
                          {defaultBcc.map((email) => (
                            <li key={email} className="flex items-center gap-2 text-xs font-mono bg-background/80 border border-brand-magenta/20 rounded-md px-2 py-1.5">
                              <span className="truncate flex-1">{email}</span>
                              {forwardingEmailSet.has(email.toLowerCase()) && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                                  Forwarding
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}

                {overlappingForwarding.length > 0 && (
                  <div className="pt-2 border-t border-brand-magenta/15 space-y-1.5">
                    <Label className="text-[10px] font-bold uppercase tracking-wide text-foreground">
                      Forwarding addresses already in Default
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {overlappingForwarding.map((item) => (
                        <span
                          key={item.forwardingEmail}
                          className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-1 rounded-md bg-background border border-border"
                        >
                          {item.forwardingEmail}
                          {item.inDefaultCc && (
                            <span className="font-bold text-primary">CC</span>
                          )}
                          {item.inDefaultBcc && (
                            <span className="font-bold text-brand-magenta">BCC</span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {(defaultsOnlyCc.length > 0 || defaultsOnlyBcc.length > 0) && (
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    {defaultsOnlyCc.length + defaultsOnlyBcc.length} default address
                    {defaultsOnlyCc.length + defaultsOnlyBcc.length === 1 ? "" : "es"} not used as a forwarding destination.
                  </p>
                )}
              </div>

              {/* Auto-Forwarding */}
              <div className="p-4 rounded-xl border border-border bg-surface-2/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Forward className="w-3.5 h-3.5 text-emerald-600" />
                    Auto-Forwarding Rule
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    autoForwarding.enabled
                      ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                      : "bg-muted text-muted-foreground border-border"
                  }`}>
                    {autoForwarding.enabled ? "Active" : "Disabled"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Forward incoming mail to</Label>
                    <select
                      value={forwardingTargetEmail}
                      onChange={(e) => setForwardingTargetEmail(e.target.value)}
                      className="w-full h-8 text-xs rounded-md border border-border bg-background px-2"
                      disabled={forwardingAddresses.length === 0}
                    >
                      {forwardingAddresses.length === 0 ? (
                        <option value="">No addresses configured</option>
                      ) : (
                        forwardingAddresses.map((item, idx) => (
                          <option key={idx} value={item.forwardingEmail}>
                            {item.forwardingEmail}
                            {item.inDefaultCc ? " [Default CC]" : ""}
                            {item.inDefaultBcc ? " [Default BCC]" : ""}{" "}
                            {item.verificationStatus === "accepted" ? "(Verified)" : "(Pending)"}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">After forwarding</Label>
                    <select
                      value={forwardingDisposition}
                      onChange={(e) => setForwardingDisposition(e.target.value as AutoForwardingConfig["disposition"])}
                      className="w-full h-8 text-xs rounded-md border border-border bg-background px-2"
                    >
                      <option value="leaveInInbox">Keep in inbox</option>
                      <option value="archive">Archive</option>
                      <option value="markRead">Mark as read</option>
                      <option value="trash">Move to trash</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={autoForwardingSaving || forwardingAddresses.length === 0}
                    onClick={() => handleSaveAutoForwarding(true)}
                    className="h-8 text-xs gap-1.5"
                  >
                    {autoForwardingSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    {autoForwarding.enabled ? "Update Rule" : "Enable Forwarding"}
                  </Button>
                  {autoForwarding.enabled && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={autoForwardingSaving}
                      onClick={() => handleSaveAutoForwarding(false)}
                      className="h-8 text-xs"
                    >
                      Disable Forwarding
                    </Button>
                  )}
                </div>
              </div>

              {/* Forwarding Addresses */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    Forwarding Destinations
                  </Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => user?.id && fetchForwarding(user.id)}
                    className="h-6 text-[11px] px-2 gap-1 text-muted-foreground"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Refresh
                  </Button>
                </div>

                {forwardingAddresses.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground py-4 text-center border border-dashed rounded-lg">
                    No forwarding addresses configured.
                  </p>
                ) : (
                  <div className="rounded-xl border border-border divide-y divide-border/60">
                    {forwardingAddresses.map((item, idx) => {
                      const isTarget = autoForwarding.enabled &&
                        autoForwarding.email.toLowerCase() === item.forwardingEmail.toLowerCase();
                      const isVerified = item.verificationStatus === "accepted";
                      return (
                        <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 gap-2 text-xs bg-card">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              isTarget ? "bg-emerald-500/10 text-emerald-600" : "bg-surface-2 text-muted-foreground"
                            }`}>
                              <Mail className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-medium">{item.forwardingEmail}</span>
                                {isTarget && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                                    Active Target
                                  </span>
                                )}
                                {item.inDefaultCc && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                                    Default CC
                                  </span>
                                )}
                                {item.inDefaultBcc && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-magenta/10 text-brand-magenta border border-brand-magenta/20">
                                    Default BCC
                                  </span>
                                )}
                              </div>
                              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-block mt-1 ${
                                isVerified
                                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                  : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                              }`}>
                                {isVerified ? "Verified" : "Pending Confirmation"}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                            {!isTarget && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={autoForwardingSaving}
                                onClick={() => {
                                  setForwardingTargetEmail(item.forwardingEmail);
                                  handleSaveAutoForwarding(true);
                                }}
                                className="h-7 text-[11px] px-2"
                              >
                                Forward to this
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={forwardingDeletingEmail === item.forwardingEmail}
                              onClick={() => handleDeleteForwarding(item.forwardingEmail)}
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            >
                              {forwardingDeletingEmail === item.forwardingEmail ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form onSubmit={handleAddForwarding} className="flex flex-col sm:flex-row gap-2 pt-1">
                  <Input
                    type="email"
                    value={forwardingInput}
                    onChange={(e) => setForwardingInput(e.target.value)}
                    placeholder="forward-to@example.com"
                    className="text-xs h-8 flex-1"
                    required
                  />
                  <Button type="submit" disabled={forwardingAdding} className="h-8 text-xs gap-1.5 shrink-0">
                    {forwardingAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    Add Forwarding Address
                  </Button>
                </form>
              </div>

              {/* Manage Default CC / BCC */}
              <div className="pt-2 border-t border-border/60 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Users className="w-3.5 h-3.5 text-brand-magenta" />
                  Manage Default CC & BCC
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Default CC */}
                  <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 space-y-2.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-primary-dim dark:text-primary-glow">
                      <Users className="w-3.5 h-3.5" />
                      Default CC
                    </Label>
                    {renderRecipientList("cc", defaultCc)}
                    <form onSubmit={(e) => handleAddDefaultRecipient("cc", e)} className="flex gap-2">
                      <Input
                        type="email"
                        value={ccInput}
                        onChange={(e) => setCcInput(e.target.value)}
                        placeholder="cc@example.com"
                        className="text-xs h-8 flex-1"
                        required
                      />
                      <Button type="submit" disabled={ccAdding} size="sm" className="h-8 text-xs gap-1 shrink-0">
                        {ccAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                        Add
                      </Button>
                    </form>
                  </div>

                  {/* Default BCC */}
                  <div className="p-3.5 rounded-xl border border-brand-magenta/20 bg-brand-magenta/5 space-y-2.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-brand-magenta dark:text-brand-magenta">
                      <Users className="w-3.5 h-3.5" />
                      Default BCC
                    </Label>
                    {renderRecipientList("bcc", defaultBcc)}
                    <form onSubmit={(e) => handleAddDefaultRecipient("bcc", e)} className="flex gap-2">
                      <Input
                        type="email"
                        value={bccInput}
                        onChange={(e) => setBccInput(e.target.value)}
                        placeholder="bcc@example.com"
                        className="text-xs h-8 flex-1"
                        required
                      />
                      <Button type="submit" disabled={bccAdding} size="sm" className="h-8 text-xs gap-1 shrink-0">
                        {bccAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                        Add
                      </Button>
                    </form>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <DialogFooter className="p-4 border-t border-border/60 bg-muted/10">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
