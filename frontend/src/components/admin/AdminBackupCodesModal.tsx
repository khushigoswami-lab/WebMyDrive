import React, { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  KeyRound, Loader2, RefreshCw, Copy, Check,
  Printer, ShieldAlert, ShieldCheck, ExternalLink,
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface AdminBackupCodesModalProps {
  open: boolean;
  user: any | null;
  onClose: () => void;
}

export default function AdminBackupCodesModal({
  open,
  user,
  onClose,
}: AdminBackupCodesModalProps) {
  const [codes, setCodes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [scopeNeeded, setScopeNeeded] = useState(false);

  useEffect(() => {
    if (open && user?.id) {
      setCodes([]);
      setScopeNeeded(false);
      fetchCodes(user.id);
    }
  }, [open, user]);

  const fetchCodes = async (userId: number) => {
    setLoading(true);
    try {
      const res = await api.get(`/admin/users/${userId}/backup-codes`);
      if (res.success) {
        setCodes(res.codes || []);
        setScopeNeeded(false);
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

  const handleGenerate = async () => {
    if (!user?.id) return;
    setGenerating(true);
    try {
      const res = await api.post(`/admin/users/${user.id}/backup-codes`, {});
      if (res.success) {
        setCodes(res.codes || []);
        setScopeNeeded(false);
        toast.success(`10 new backup codes generated for ${user.email}`);
      } else {
        toast.error(res.error || "Failed to generate backup codes");
      }
    } catch (err: any) {
      if (err.message?.includes("unauthorized_client")) {
        setScopeNeeded(true);
        toast.error("Google Admin scope required: admin.directory.user.security");
      } else {
        toast.error(err.message || "Failed to generate backup codes");
      }
    } finally {
      setGenerating(false);
    }
  };

  const copyAll = () => {
    if (!codes.length) return;
    navigator.clipboard.writeText(codes.join("\n"));
    setCopied(true);
    toast.success("All 10 backup codes copied to clipboard");
    setTimeout(() => setCopied(false), 2500);
  };

  const printSlip = () => {
    if (!codes.length || !user) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Google Workspace 2FA Backup Codes - ${user.email}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 40px; color: #111827; }
          .header { border-bottom: 2px solid #2563eb; padding-bottom: 15px; margin-bottom: 20px; }
          .title { font-size: 20px; font-weight: bold; color: #1e3a8a; }
          .meta { font-size: 13px; color: #6b7280; margin-top: 5px; }
          .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin: 25px 0; }
          .code-box { border: 1px dashed #9ca3af; padding: 12px 16px; border-radius: 6px; font-family: monospace; font-size: 16px; font-weight: bold; }
          .notice { font-size: 12px; color: #4b5563; border-top: 1px solid #e5e7eb; padding-top: 15px; line-height: 1.5; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title">WebMyDrive • Google Workspace Emergency Verification Codes</div>
          <div class="meta"><strong>Account:</strong> ${user.email} &nbsp;|&nbsp; <strong>Generated:</strong> ${new Date().toLocaleString()}</div>
        </div>
        <p>Use these single-use 8-digit codes when prompted for 2-Step Verification if your mobile phone or security key is unavailable:</p>
        <div class="grid">
          ${codes.map((c, i) => `<div class="code-box">#${i + 1}&nbsp;&nbsp;${c.slice(0, 4)} ${c.slice(4)}</div>`).join("")}
        </div>
        <div class="notice">
          <strong>Security Notice:</strong> Keep these codes confidential. Each code expires after a single successful login. Generating new codes immediately invalidates any previously issued backup codes.
        </div>
        <script>window.onload = function() { window.print(); }<\/script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[550px] bg-card border-border">
        <DialogHeader className="pb-2 border-b border-border/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-foreground">
                2FA Emergency Backup Codes
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Task 34 • Single-use 8-digit verification codes for {user?.email}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {scopeNeeded ? (
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    Google Admin Authorization Scope Required
                  </h4>
                  <p className="text-xs text-amber-800/90 dark:text-amber-300/80 leading-relaxed">
                    To generate backup codes through the API, add the following scope to Domain-Wide Delegation in Google Admin Console:
                  </p>
                  <code className="inline-block mt-1 px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/20 font-mono text-[11px] text-amber-950 dark:text-amber-100 select-all">
                    https://www.googleapis.com/auth/admin.directory.user.security
                  </code>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs border-amber-500/40 hover:bg-amber-500/10 text-amber-900 dark:text-amber-100"
                >
                  <a
                    href="https://admin.google.com/ac/owl/domainwidedelegation"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>Google Admin API Delegation</span>
                    <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                  </a>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs"
                  onClick={() => user?.id && fetchCodes(user.id)}
                >
                  <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
                  Check Again
                </Button>
              </div>
            </div>
          ) : loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : codes.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 px-4 text-center space-y-3 bg-surface-2/40 rounded-xl border border-dashed border-border">
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
                <KeyRound className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">No active backup codes found</p>
                <p className="text-xs text-muted-foreground max-w-sm">
                  Click the button below to generate 10 new emergency verification codes for this user.
                </p>
              </div>
              <Button
                size="sm"
                onClick={handleGenerate}
                disabled={generating}
                className="gap-2 text-xs"
              >
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Generate 10 Codes
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">10 Valid Verification Codes:</span>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="outline" onClick={copyAll} className="h-7 text-xs gap-1.5">
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy All"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={printSlip} className="h-7 text-xs gap-1.5">
                    <Printer className="w-3.5 h-3.5" />
                    Print Slip
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleGenerate}
                    disabled={generating}
                    className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
                    title="Generate new codes (invalidates old ones)"
                  >
                    {generating ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                    Regenerate
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {codes.map((code, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-surface-2/60"
                  >
                    <span className="text-[10px] text-muted-foreground font-mono">#{idx + 1}</span>
                    <span className="font-mono text-sm font-bold tracking-wider text-foreground">
                      {code.slice(0, 4)} {code.slice(4)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(code);
                        toast.success(`Copied code #${idx + 1}`);
                      }}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      title="Copy code"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-muted-foreground/80 text-center pt-1">
                ⚠️ Each code is single-use. Share securely with the user.
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2 border-t border-border/60">
          <Button variant="outline" onClick={onClose} className="text-xs h-8">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
