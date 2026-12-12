import React, { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AtSign, Mail, Loader2, RefreshCw, Plus,
  Trash2, ShieldCheck, ExternalLink, Star, Check
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { APP_DOMAIN } from "@/lib/api-config";

interface AdminSendAsModalProps {
  open: boolean;
  user: any | null;
  onClose: () => void;
}

export default function AdminSendAsModal({
  open,
  user,
  onClose,
}: AdminSendAsModalProps) {
  const [sendAsList, setSendAsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [scopeNeeded, setScopeNeeded] = useState(false);

  const [sendAsEmail, setSendAsEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [treatAsAlias, setTreatAsAlias] = useState(true);

  useEffect(() => {
    if (open && user?.id) {
      setSendAsList([]);
      setScopeNeeded(false);
      setSendAsEmail("");
      setDisplayName("");
      setReplyTo("");
      fetchSendAs(user.id);
    }
  }, [open, user]);

  const fetchSendAs = async (userId: number) => {
    setLoading(true);
    try {
      const res = await api.get(`/admin/users/${userId}/send-as`);
      if (res.success) {
        setSendAsList(res.sendAs || []);
        setScopeNeeded(Boolean(res.scopeNeeded));
      } else if (
        res.error &&
        (res.error.includes("unauthorized_client") ||
          res.error.includes("insufficientPermissions") ||
          res.error.includes("PERMISSION_DENIED"))
      ) {
        setScopeNeeded(true);
      }
    } catch (err: any) {
      if (
        err.message?.includes("unauthorized_client") ||
        err.message?.includes("PERMISSION_DENIED")
      ) {
        setScopeNeeded(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    if (!sendAsEmail.trim() || !displayName.trim()) {
      toast.error("Email and Display Name are required");
      return;
    }

    setAdding(true);
    try {
      const res = await api.post(`/admin/users/${user.id}/send-as`, {
        sendAsEmail: sendAsEmail.trim(),
        displayName: displayName.trim(),
        replyTo: replyTo.trim() || undefined,
        treatAsAlias,
      });

      if (res.success) {
        if (res.warning) {
          toast.info(res.warning, { duration: 6000 });
        } else {
          toast.success(`Configured ${sendAsEmail} as Send-As for ${user.email}`);
        }
        setSendAsEmail("");
        setDisplayName("");
        setReplyTo("");
        fetchSendAs(user.id);
      } else {
        toast.error(res.error || "Failed to configure Send-As");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || "Failed to configure Send-As");
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (email: string) => {
    if (!user?.id) return;
    if (!confirm(`Remove ${email} from ${user.email}'s Send-As addresses?`)) return;

    try {
      const res = await api.delete(`/admin/users/${user.id}/send-as?email=${encodeURIComponent(email)}`);
      if (res.success) {
        toast.success(`Removed ${email}`);
        setSendAsList((prev) => prev.filter((item) => item.sendAsEmail.toLowerCase() !== email.toLowerCase()));
      } else {
        toast.error(res.error || "Failed to remove Send-As");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || err.message || "Failed to remove Send-As");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[620px] max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b border-border/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0">
              <AtSign className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                Send-As Account Setup
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
                  Task 31
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Manage alternative sender addresses & outbound aliases for{" "}
                <span className="font-semibold text-foreground">{user?.email}</span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {scopeNeeded && (
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 text-amber-900 dark:text-amber-200 text-xs space-y-2">
              <div className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                <ExternalLink className="w-4 h-4" />
                Google Workspace Scope Delegation Required
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                To manage Gmail Send-As addresses live, the service account client ID needs the scope:
              </p>
              <code className="block p-1.5 bg-black/10 dark:bg-white/10 rounded font-mono text-[10px] break-all">
                https://www.googleapis.com/auth/gmail.settings.sharing
              </code>
            </div>
          )}

          {/* Add Form */}
          <form onSubmit={handleAdd} className="p-4 rounded-xl border border-border bg-surface-2/30 space-y-3">
            <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-indigo-600" />
              Add Alternative Sender Address
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px]">Send-As Email Address</Label>
                <Input
                  type="email"
                  placeholder={`alias@${APP_DOMAIN}`}
                  value={sendAsEmail}
                  onChange={(e) => setSendAsEmail(e.target.value)}
                  className="h-8 text-xs"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Outbound Display Name</Label>
                <Input
                  type="text"
                  placeholder="e.g. Support Team / Sales"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-8 text-xs"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Optional Reply-To</Label>
                <Input
                  type="email"
                  placeholder="replies@example.com (optional)"
                  value={replyTo}
                  onChange={(e) => setReplyTo(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-3 pt-1">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={treatAsAlias}
                    onChange={(e) => setTreatAsAlias(e.target.checked)}
                    className="rounded border-border"
                  />
                  <span>Treat as alias</span>
                </label>
                <Button
                  type="submit"
                  disabled={adding}
                  className="h-8 text-xs gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Add Address
                </Button>
              </div>
            </div>
          </form>

          {/* Send As List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">Configured Send-As Identities</Label>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => user?.id && fetchSendAs(user.id)}
                disabled={loading}
                className="h-6 text-[11px] px-2 gap-1 text-muted-foreground"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>

            {loading ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : sendAsList.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground border border-dashed rounded-xl bg-surface-2/20">
                No custom Send-As addresses configured for this user.
              </div>
            ) : (
              <div className="rounded-xl border border-border divide-y divide-border/60">
                {sendAsList.map((item, idx) => (
                  <div key={idx} className="p-3 text-xs flex items-center justify-between gap-3 bg-card">
                    <div className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-md bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                        <Mail className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-foreground">{item.sendAsEmail}</span>
                          {item.isPrimary && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-blue-500/10 text-blue-600 border border-blue-500/20">
                              Primary
                            </span>
                          )}
                          {item.isDefault && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                              Default
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          Name: <strong className="text-foreground">{item.displayName || "Not set"}</strong>
                          {item.replyToAddress && (
                            <span className="ml-2">| Reply-To: <span className="font-mono">{item.replyToAddress}</span></span>
                          )}
                        </div>
                      </div>
                    </div>

                    {!item.isPrimary && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(item.sendAsEmail)}
                        className="h-7 w-7 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                        title="Delete Send-As address"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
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
