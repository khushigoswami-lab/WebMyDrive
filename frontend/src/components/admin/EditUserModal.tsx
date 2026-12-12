import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { X, User, Phone, Mail, ShieldCheck, Loader2, KeyRound, Calendar, CreditCard, Eye, EyeOff, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface EditUserModalProps {
  open: boolean;
  user: {
    id: number;
    name: string | null;
    email: string;
    phone?: string | null;
    recoveryEmail?: string | null;
    recoveryPhone?: string | null;
    plan?: string | null;
    wsPlanId?: number | null;
    renewalDate?: string | null;
    status?: string | null;
    isDisabled?: boolean;
  } | null;
  onClose: () => void;
  onUpdated: (updatedUser: any) => void;
}

interface PlanOption {
  id: number;
  name: string;
  storageGB?: number;
}

function splitFullName(fullName?: string | null): { firstName: string; lastName: string } {
  const parts = (fullName || "").trim().split(/\s+/);
  return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
}

export default function EditUserModal({ open, user, onClose, onUpdated }: EditUserModalProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryPhone, setRecoveryPhone] = useState("");
  const [planId, setPlanId] = useState("");
  const [renewalDate, setRenewalDate] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "SUSPENDED">("ACTIVE");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      api.get("/admin/plans")
        .then(res => setPlans(Array.isArray(res?.plans) ? res.plans : Array.isArray(res) ? res : []))
        .catch(() => setPlans([]));
    }
  }, [open]);

  useEffect(() => {
    if (user) {
      const { firstName: f, lastName: l } = splitFullName(user.name);
      setFirstName(f);
      setLastName(l);
      setPhone(user.phone || "");
      setRecoveryEmail(user.recoveryEmail || "");
      setRecoveryPhone(user.recoveryPhone || "");
      setPlanId(user.wsPlanId ? String(user.wsPlanId) : "");
      
      const ren = user.renewalDate ? user.renewalDate.slice(0, 10) : "";
      setRenewalDate(ren);

      const isSuspended = user.isDisabled || user.status === "SUSPENDED";
      setStatus(isSuspended ? "SUSPENDED" : "ACTIVE");
      setPassword("");
      setShowPassword(false);
    }
  }, [user]);

  if (!open || !user) return null;

  const handleGeneratePassword = () => {
    const raw = (firstName || user.name || user.email.split("@")[0] || "User").replace(/[^a-zA-Z0-9]/g, "");
    const base = raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : "User";
    const pass = `${base}${new Date().getFullYear()}!${Math.floor(100 + Math.random() * 900)}`;
    setPassword(pass);
    setShowPassword(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: any = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        phone: phone.trim() || null,
        recoveryEmail: recoveryEmail.trim() || null,
        recoveryPhone: recoveryPhone.trim() || null,
        status,
      };

      if (planId) {
        payload.planId = parseInt(planId);
      }
      if (renewalDate) {
        payload.renewalDate = renewalDate;
      }
      if (password.trim()) {
        payload.password = password.trim();
      }

      const res = await api.put(`/admin/users/${user.id}`, payload);

      toast.success(res.message || "User profile updated successfully");
      if (res.googleSynced) {
        toast.info("Changes synchronized to Google Workspace");
      }

      const selectedPlan = plans.find(p => String(p.id) === planId);

      onUpdated({
        ...user,
        name: `${firstName.trim()} ${lastName.trim()}`.trim() || user.name,
        phone: phone.trim() || null,
        recoveryEmail: recoveryEmail.trim() || null,
        recoveryPhone: recoveryPhone.trim() || null,
        plan: selectedPlan ? selectedPlan.name : user.plan,
        wsPlanId: planId ? parseInt(planId) : user.wsPlanId,
        renewalDate: renewalDate || user.renewalDate,
        status,
        isDisabled: status === "SUSPENDED",
      });
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to update user profile");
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
        className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between p-5 border-b border-border bg-surface-2/40">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <User className="w-5 h-5 text-primary" /> Edit User Profile
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="font-mono text-xs text-foreground font-semibold">{user.email}</span>
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px] h-4 px-1.5",
                  status === "ACTIVE"
                    ? "text-emerald-600 border-emerald-400/40 bg-emerald-500/10"
                    : "text-red-500 border-red-400/40 bg-red-500/10"
                )}
              >
                {status}
              </Badge>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface-3 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Section 1: Names & Phone */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">First Name</Label>
              <Input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="John"
                className="bg-surface-2 border-border h-9 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Last Name</Label>
              <Input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Doe"
                className="bg-surface-2 border-border h-9 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-muted-foreground" /> Contact Mobile Phone
            </Label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 9876543210"
              className="bg-surface-2 border-border h-9 text-sm"
            />
          </div>

          {/* Section 2: Plan, Renewal & Status */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3.5 border border-border space-y-3">
            <p className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-primary" /> Plan &amp; Subscription Details
            </p>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Allocated Storage Plan</Label>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">— Select Plan —</option>
                {(Array.isArray(plans) ? plans : []).map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name} {p.storageGB ? `(${p.storageGB} GB)` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground" /> Renewal Date
                </Label>
                <Input
                  type="date"
                  value={renewalDate}
                  onChange={(e) => setRenewalDate(e.target.value)}
                  className="bg-background border-border h-9 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Account Status</Label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="ACTIVE">ACTIVE (Enabled)</option>
                  <option value="SUSPENDED">SUSPENDED (Disabled)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Backup ID & Recovery Info */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3.5 border border-border space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Backup ID &amp; Recovery Info
              </p>
              <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-300">
                Google Recovery Sync
              </Badge>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-muted-foreground" /> Backup ID (Recovery Email)
              </Label>
              <Input
                type="email"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="backup.id@example.com"
                className="bg-background border-border h-9 text-sm"
              />
              <p className="text-[11px] text-muted-foreground">Used as the backup ID for account verification and OTP resets.</p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-muted-foreground" /> Backup Phone (Recovery Mobile)
              </Label>
              <Input
                value={recoveryPhone}
                onChange={(e) => setRecoveryPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="bg-background border-border h-9 text-sm"
              />
            </div>
          </div>

          {/* Section 4: Password Reset */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3.5 border border-border space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-500" /> Reset Password
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleGeneratePassword}
                className="h-6 text-[11px] gap-1 px-2 border-border"
              >
                <Sparkles className="w-3 h-3 text-amber-500" />
                Generate
              </Button>
            </div>

            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leave blank to keep current password unchanged"
                className="bg-background border-border h-9 text-sm pr-10 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              If entered, updates both the portal login password and the Google Workspace password.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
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
              disabled={saving}
              className="bg-primary hover:bg-primary/90 text-white text-xs gap-1.5 min-w-28"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {saving ? "Saving Changes..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
