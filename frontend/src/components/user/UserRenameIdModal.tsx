import { useState, useEffect } from "react";
import { ArrowRightLeft, AlertTriangle, CheckCircle2, Loader2, Lock, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useUser } from "@/contexts/UserContext";
import { APP_DOMAIN } from "@/lib/api-config";

interface UserRenameIdModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (newEmail: string) => void;
}

export default function UserRenameIdModal({
  open,
  onOpenChange,
  onSuccess,
}: UserRenameIdModalProps) {
  const { user, updateUser } = useUser();
  const [newEmail, setNewEmail] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [confirmUnderstood, setConfirmUnderstood] = useState(false);

  const hasRenamedId = (user?.idRenameCount || 0) >= 1;
  const isRenameDisabledByAdmin = user?.userRights?.canRenameId === false;

  useEffect(() => {
    if (open) {
      setNewEmail("");
      setShowWarningModal(false);
      setConfirmUnderstood(false);
    }
  }, [open]);

  const handleInitiateRename = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newEmail.trim().toLowerCase();

    if (!cleanEmail) {
      toast.error("Please enter a new email ID");
      return;
    }

    if (cleanEmail === (user?.email || "").toLowerCase()) {
      toast.error("The new email must be different from your current email");
      return;
    }

    if (!cleanEmail.endsWith(`@${APP_DOMAIN}`)) {
      toast.error(`Account ID must end with @${APP_DOMAIN}`);
      return;
    }

    setShowWarningModal(true);
  };

  const handleExecuteRename = async () => {
    if (!confirmUnderstood) {
      toast.error("Please confirm that you understand this action can only be done once");
      return;
    }

    setRenaming(true);
    try {
      const cleanEmail = newEmail.trim().toLowerCase();
      const res = await api.patch("/user/rename", {
        newEmail: cleanEmail,
      });

      toast.success(res.message || "Account ID renamed successfully! Please log in again with your new email.");

      updateUser({
        email: cleanEmail,
        idRenameCount: (user?.idRenameCount || 0) + 1,
      });

      setShowWarningModal(false);
      onOpenChange(false);
      if (onSuccess) onSuccess(cleanEmail);
      setTimeout(() => {
        window.location.href = `${import.meta.env.BASE_URL}login`;
      }, 2000);
    } catch (err: any) {
      toast.error(err.message || "Failed to rename account ID");
    } finally {
      setRenaming(false);
    }
  };

  return (
    <>
      <Dialog open={open && !showWarningModal} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 text-amber-600">
              <ArrowRightLeft className="w-5 h-5" />
              <DialogTitle className="text-base font-bold text-foreground">Rename Account ID</DialogTitle>
            </div>
            <DialogDescription className="text-xs text-muted-foreground">
              Change your primary Google Workspace login email address under @{APP_DOMAIN}.
            </DialogDescription>
          </DialogHeader>

          {isRenameDisabledByAdmin ? (
            <div className="py-4 space-y-3">
              <div className="p-3.5 rounded-xl bg-muted/40 border border-border flex items-start gap-3">
                <Lock className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-foreground">Account ID Rename Disabled</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    The administrator has disabled account ID renaming for your organization. Please contact support if you need to update your address.
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
                  Close
                </Button>
              </DialogFooter>
            </div>
          ) : hasRenamedId ? (
            <div className="py-4 space-y-3">
              <div className="p-3.5 rounded-xl bg-muted/40 border border-border flex items-start gap-3">
                <Lock className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-foreground">One-Time Rename Limit Reached</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    You have already used your one-time Account ID rename privilege. Your primary login email address is now permanently locked.
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
                  Close
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleInitiateRename} className="space-y-4 py-2">
              <div className="p-3 rounded-lg bg-surface-2 border border-border space-y-1">
                <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Current Account Email</Label>
                <p className="font-mono text-xs font-semibold text-foreground">{user?.email || "—"}</p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">New Account Email</Label>
                <Input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder={`newname@${APP_DOMAIN}`}
                  disabled={renaming}
                  className="h-9 text-xs font-mono"
                  required
                  autoFocus
                />
                <p className="text-[11px] text-muted-foreground">Must end with @{APP_DOMAIN}</p>
              </div>

              <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" /> One-Time Policy Warning
                </p>
                <p className="leading-relaxed">
                  You can only rename your primary ID <strong>once</strong>. After confirmation, your previous email will temporarily remain an alias for 3 minutes before permanent deletion.
                </p>
              </div>

              <DialogFooter className="gap-2 sm:gap-0 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
                  Cancel
                </Button>
                <Button type="submit" size="sm" className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5">
                  <ArrowRightLeft className="w-3.5 h-3.5" /> Continue to Review
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Warning & Confirmation Disclaimer Dialog */}
      <Dialog open={showWarningModal} onOpenChange={setShowWarningModal}>
        <DialogContent className="sm:max-w-md border-amber-500/30">
          <DialogHeader>
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="w-5 h-5" />
              <DialogTitle className="text-base font-bold text-foreground">Confirm Account ID Rename</DialogTitle>
            </div>
            <DialogDescription className="text-xs text-muted-foreground">
              Please carefully review before finalizing your account rename.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="p-3 bg-surface-2 rounded-lg border border-border space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Current ID:</span>
                <span className="font-mono font-semibold text-foreground line-through opacity-70">{user?.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">New ID:</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{newEmail}</span>
              </div>
            </div>

            <div className="bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 p-3 rounded-lg space-y-1.5 text-[11px]">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Important Disclaimers:
              </p>
              <ul className="list-disc pl-4 space-y-1 leading-relaxed">
                <li>This rename is <strong>strictly one-time only</strong>. You cannot rename again.</li>
                <li>Your previous email (<span className="font-mono">{user?.email}</span>) will be automatically deleted after <strong>3 minutes</strong>.</li>
                <li>You must use <strong className="font-mono">{newEmail}</strong> to log in next time.</li>
              </ul>
            </div>

            <div className="flex items-start gap-2 pt-1">
              <Checkbox
                id="confirm-disclaimer"
                checked={confirmUnderstood}
                onCheckedChange={(checked) => setConfirmUnderstood(Boolean(checked))}
                className="mt-0.5"
              />
              <label htmlFor="confirm-disclaimer" className="text-xs text-foreground font-medium cursor-pointer select-none leading-snug">
                I understand that this rename can only be done once and my old email will be permanently deleted after 3 minutes.
              </label>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowWarningModal(false)}
              disabled={renaming}
              className="text-xs"
            >
              Back
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={renaming || !confirmUnderstood}
              onClick={handleExecuteRename}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5 font-semibold"
            >
              {renaming ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Renaming...</> : <><CheckCircle2 className="w-3.5 h-3.5" /> Confirm &amp; Apply</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
