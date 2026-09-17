import { useState, useEffect } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Copy,
  Check,
  Download,
  RefreshCw,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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

interface User2FAModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function User2FAModal({ open, onOpenChange }: User2FAModalProps) {
  const { user } = useUser();
  const [twoFAEnabled, setTwoFAEnabled] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);

  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [backupCodesLoading, setBackupCodesLoading] = useState(false);
  const [backupCodesGenerating, setBackupCodesGenerating] = useState(false);
  const [backupCodesCopied, setBackupCodesCopied] = useState(false);
  const [backupCodesScopeNeeded, setBackupCodesScopeNeeded] = useState(false);

  useEffect(() => {
    if (open) {
      fetchSecurityStatus();
      fetchBackupCodes();
    }
  }, [open]);

  const fetchSecurityStatus = async () => {
    setLoading(true);
    try {
      const res = await api.get("/user/workspace-security");
      setTwoFAEnabled(res.twoFAEnabled ?? null);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  const fetchBackupCodes = () => {
    setBackupCodesLoading(true);
    api.get("/user/backup-codes")
      .then((d) => {
        if (d.success) {
          setBackupCodes(d.codes || []);
          setBackupCodesScopeNeeded(false);
        } else if (
          d.error &&
          (d.error.includes("unauthorized_client") ||
            d.error.includes("insufficientPermissions") ||
            d.error.includes("PERMISSION_DENIED"))
        ) {
          setBackupCodesScopeNeeded(true);
        }
      })
      .catch(() => {})
      .finally(() => setBackupCodesLoading(false));
  };

  const handleGenerateBackupCodes = async () => {
    setBackupCodesGenerating(true);
    try {
      const d = await api.post("/user/backup-codes/generate", {});
      if (d.success) {
        setBackupCodes(d.codes || []);
        setBackupCodesScopeNeeded(false);
        toast.success("10 new emergency backup codes generated!");
      } else {
        toast.error(d.error || "Failed to generate backup codes");
      }
    } catch (err: any) {
      if (
        err.message?.includes("unauthorized_client") ||
        err.message?.includes("PERMISSION_DENIED")
      ) {
        setBackupCodesScopeNeeded(true);
        toast.error("Google Admin scope required: admin.directory.user.security");
      } else {
        toast.error(err.message || "Failed to generate backup codes");
      }
    } finally {
      setBackupCodesGenerating(false);
    }
  };

  const copyBackupCodes = () => {
    if (!backupCodes.length) return;
    navigator.clipboard.writeText(backupCodes.join("\n"));
    setBackupCodesCopied(true);
    toast.success("All backup codes copied to clipboard");
    setTimeout(() => setBackupCodesCopied(false), 2500);
  };

  const downloadBackupCodes = () => {
    if (!backupCodes.length) return;
    const content =
      `Google Workspace 2-Step Verification Backup Codes\nAccount: ${user?.email}\nGenerated: ${new Date().toLocaleString()}\n\nEach code can only be used once:\n` +
      backupCodes.map((c, i) => `${i + 1}. ${c}`).join("\n") +
      "\n\nStore these codes in a safe, confidential place.";
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `google-backup-codes-${user?.email}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Backup codes downloaded");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-foreground">
                2-Step Verification & Backup Codes
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Account security status and emergency one-time recovery codes
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          {/* Status Box */}
          <div className="p-3.5 rounded-xl border border-border bg-surface-2 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                ) : twoFAEnabled === true ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-500" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-amber-500" />
                )}
                <div>
                  <p className="text-xs font-semibold text-foreground">Google 2-Step Verification</p>
                  <p className="text-[11px] text-muted-foreground font-mono">{user?.email}</p>
                </div>
              </div>

              {loading ? (
                <span className="text-[10px] text-muted-foreground">Checking...</span>
              ) : twoFAEnabled === true ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 text-[10px] font-bold">
                  Protected
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20 text-[10px] font-bold">
                  Not Enabled
                </span>
              )}
            </div>

            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {twoFAEnabled === true
                ? "Your Google Workspace login is protected by 2-Step verification. You will be prompted on your phone or security key when signing in on a new device."
                : "Your account is not protected by 2FA. We strongly recommend turning on 2-Step Verification to safeguard your files and emails."}
            </p>

            <div className="pt-1">
              <a
                href="https://myaccount.google.com/signinoptions/two-step-verification"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs transition-colors"
              >
                {twoFAEnabled === true ? "Manage or Turn Off on Google" : "Enable 2FA on Google"}
                <ExternalLink className="w-3.5 h-3.5 ml-0.5" />
              </a>
            </div>
          </div>

          {/* Backup Codes Section */}
          <div className="p-3.5 rounded-xl border border-border bg-card space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-primary" />
                  <span className="text-xs font-semibold text-foreground">Emergency Backup Codes</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {backupCodes.length > 0
                    ? `${backupCodes.length} active emergency single-use codes ready`
                    : "Single-use 8-digit emergency codes to sign in if your phone is unavailable"}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleGenerateBackupCodes}
                  disabled={backupCodesGenerating}
                  className="h-7 text-xs gap-1 border-border"
                >
                  {backupCodesGenerating ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  {backupCodes.length > 0 ? "Generate New" : "Generate 10 Codes"}
                </Button>

                {backupCodes.length > 0 && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={copyBackupCodes}
                      className="h-7 text-xs gap-1 border-border"
                    >
                      {backupCodesCopied ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {backupCodesCopied ? "Copied" : "Copy All"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={downloadBackupCodes}
                      className="h-7 text-xs gap-1 border-border"
                    >
                      <Download className="w-3 h-3" />
                      Download
                    </Button>
                  </>
                )}
              </div>
            </div>

            {backupCodesScopeNeeded ? (
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-2">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      Google Admin Security Scope Required
                    </p>
                    <p className="text-[11px] text-amber-800/90 dark:text-amber-300/80 leading-relaxed">
                      To view or generate 2FA backup codes via WebMyDrive, the administrator must authorize the security scope, or you can manage them directly on Google:
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs border-amber-500/40 text-amber-900 dark:text-amber-100"
                  >
                    <a
                      href="https://myaccount.google.com/two-step-verification"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>Open Google 2FA Security</span>
                      <ExternalLink className="w-3 h-3 ml-1" />
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs"
                    onClick={fetchBackupCodes}
                    disabled={backupCodesLoading}
                  >
                    <RefreshCw className={`w-3 h-3 mr-1 ${backupCodesLoading ? "animate-spin" : ""}`} />
                    Check Again
                  </Button>
                </div>
              </div>
            ) : backupCodesLoading ? (
              <div className="flex items-center justify-center py-4 text-xs text-muted-foreground gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading backup codes...
              </div>
            ) : backupCodes.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                {backupCodes.map((code, idx) => (
                  <div
                    key={idx}
                    className="group relative flex items-center justify-between p-2 rounded-lg border border-border bg-surface-2 hover:border-primary/50 transition-colors shadow-xs"
                  >
                    <div className="space-y-0.5">
                      <span className="text-[9px] text-muted-foreground font-mono">#{idx + 1}</span>
                      <p className="font-mono text-xs font-bold tracking-wider text-foreground">
                        {code.slice(0, 4)} {code.slice(4)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(code);
                        toast.success(`Copied code #${idx + 1}`);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                      title="Copy single code"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 text-center rounded-lg border border-dashed border-border text-muted-foreground">
                <p className="text-xs">No active backup codes loaded.</p>
                <p className="text-[11px] mt-0.5">Click &ldquo;Generate 10 Codes&rdquo; to create emergency recovery keys.</p>
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
