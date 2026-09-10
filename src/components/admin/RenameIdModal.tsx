import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { X, ArrowRightLeft, AlertTriangle, Loader2, CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface RenameIdModalProps {
  open: boolean;
  user: {
    id: number;
    name: string | null;
    email: string;
  } | null;
  onClose: () => void;
  onRenamed: (oldEmail: string, newEmail: string) => void;
}

export default function RenameIdModal({ open, user, onClose, onRenamed }: RenameIdModalProps) {
  const [usernamePart, setUsernamePart] = useState("");
  const [domainPart, setDomainPart] = useState("webmydrive.com");
  const [isCustomDomain, setIsCustomDomain] = useState(false);
  const [customDomain, setCustomDomain] = useState("");
  const [confirmUnderstood, setConfirmUnderstood] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      const parts = user.email.split("@");
      setUsernamePart(parts[0] || "");
      const d = parts[1] || "webmydrive.com";
      if (d === "webmydrive.com") {
        setDomainPart("webmydrive.com");
        setIsCustomDomain(false);
      } else {
        setIsCustomDomain(true);
        setCustomDomain(d);
      }
      setConfirmUnderstood(false);
    }
  }, [user]);

  if (!open || !user) return null;

  const resolvedDomain = isCustomDomain ? customDomain.trim() : domainPart;
  const newEmail = `${usernamePart.trim().toLowerCase()}@${resolvedDomain.toLowerCase()}`;
  const isChanged = newEmail !== user.email.toLowerCase();

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernamePart.trim()) {
      toast.error("Username cannot be empty");
      return;
    }
    if (!resolvedDomain) {
      toast.error("Domain cannot be empty");
      return;
    }
    if (!isChanged) {
      toast.error("New email must be different from the current email");
      return;
    }
    if (!confirmUnderstood) {
      toast.error("Please confirm that you understand the impact of renaming this account ID");
      return;
    }

    setSaving(true);
    try {
      const res = await api.patch(`/admin/users/${user.id}/rename`, {
        newEmail,
      });

      toast.success(res.message || `Account successfully renamed to ${newEmail}`);
      if (res.googleSynced) {
        toast.info("Google Workspace primary email updated. Previous email preserved as an alias.");
      } else if (res.googleNote) {
        toast.warning(`Note: ${res.googleNote}`);
      }
      onRenamed(user.email, newEmail);
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to rename account ID");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-md overflow-hidden"
      >
        <div className="flex items-center justify-between p-6 border-b border-border bg-surface-2/40">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-amber-500" /> Rename Account ID
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Change primary email address & domain
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface-3 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleRename} className="p-6 space-y-4">
          <div className="bg-surface-3 rounded-lg p-3 space-y-1">
            <p className="text-xs text-muted-foreground">Current Account ID</p>
            <p className="font-mono text-sm font-semibold text-foreground break-all">{user.email}</p>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-semibold">New Username & Domain</Label>
            <div className="flex items-center gap-2">
              <Input
                value={usernamePart}
                onChange={(e) => setUsernamePart(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""))}
                placeholder="username"
                className="bg-surface-2 border-border h-9 text-sm flex-1 font-mono"
              />
              <span className="text-muted-foreground font-mono font-bold">@</span>
              {!isCustomDomain ? (
                <select
                  value={domainPart}
                  onChange={(e) => {
                    if (e.target.value === "custom") {
                      setIsCustomDomain(true);
                    } else {
                      setDomainPart(e.target.value);
                    }
                  }}
                  className="px-3 h-9 rounded-md bg-surface-2 border border-border text-sm text-foreground focus:outline-none font-mono"
                >
                  <option value="webmydrive.com">webmydrive.com</option>
                  <option value="custom">Custom Domain...</option>
                </select>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Input
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value.toLowerCase().replace(/[^a-z0-9.-]/g, ""))}
                    placeholder="domain.com"
                    className="bg-surface-2 border-border h-9 text-sm w-36 font-mono"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setIsCustomDomain(false);
                      setDomainPart("webmydrive.com");
                    }}
                  >
                    Reset
                  </Button>
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground font-mono">
              Result: <span className="font-semibold text-primary">{newEmail}</span>
            </p>
          </div>

          <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-semibold">Important Notice</p>
                <p>
                  Renaming an ID updates the login address for both the WebMyDrive portal and Google Workspace.
                  The previous email address will automatically become an alias so incoming mail is preserved.
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmUnderstood}
                onChange={(e) => setConfirmUnderstood(e.target.checked)}
                className="w-4 h-4 rounded text-primary focus:ring-primary border-border"
              />
              <span className="text-xs font-medium text-foreground">
                I understand and want to rename this ID
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
              className="border-border text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || !isChanged || !confirmUnderstood}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRightLeft className="w-3.5 h-3.5" />}
              {saving ? "Renaming..." : "Confirm Rename ID"}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
