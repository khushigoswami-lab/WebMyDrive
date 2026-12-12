import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { X, Lock, Key, Copy, Check, Eye, EyeOff, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface ChangePasswordModalProps {
  open: boolean;
  user: {
    id: number;
    name: string | null;
    email: string;
  } | null;
  onClose: () => void;
  onSuccess?: () => void;
}

function generateRandomPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%";
  let pass = "Wmd@";
  for (let i = 0; i < 8; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

export default function ChangePasswordModal({ open, user, onClose, onSuccess }: ChangePasswordModalProps) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [requireReset, setRequireReset] = useState(true);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setPassword(generateRandomPassword());
      setShowPassword(true);
      setRequireReset(true);
      setCopied(false);
    }
  }, [open]);

  if (!open || !user) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(password);
    setCopied(true);
    toast.success("Password copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    setSaving(true);
    try {
      const res = await api.post(`/admin/users/${user.id}/change-password`, {
        password,
        requireReset,
      });

      toast.success(res.message || "Password updated successfully");
      if (res.googleSynced) {
        toast.info("Password also updated in Google Workspace");
      }
      onSuccess?.();
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to update password");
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
              <Key className="w-5 h-5 text-primary" /> Set Account Password
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Target: <span className="font-mono text-foreground font-semibold">{user.email}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface-3 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">New Password</Label>
              <button
                type="button"
                onClick={() => setPassword(generateRandomPassword())}
                className="text-xs text-primary hover:underline font-medium"
              >
                Regenerate Random
              </button>
            </div>
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password (min 8 characters)"
                className="bg-surface-2 border-border h-10 text-sm pr-20 font-mono"
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  onClick={handleCopy}
                  title="Copy password"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </Button>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-surface-3 border border-border space-y-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={requireReset}
                onChange={(e) => setRequireReset(e.target.checked)}
                className="w-4 h-4 rounded text-primary focus:ring-primary border-border"
              />
              <span className="text-xs font-medium text-foreground">
                Require user to change password upon next login
              </span>
            </label>
            <p className="text-[11px] text-muted-foreground pl-6">
              When enabled, the user will be forced to choose their own personal password after signing in with this temporary credential.
            </p>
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
              disabled={saving || password.length < 8}
              className="bg-primary hover:bg-primary/90 text-white text-xs gap-1.5"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
              {saving ? "Setting Password..." : "Set Password"}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
