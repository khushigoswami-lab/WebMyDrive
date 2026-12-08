import { useState, useEffect, useCallback, useRef } from "react";
import {
  Download, CheckCircle2, Loader2, Copy,
  Users, RefreshCw, ChevronDown, ChevronUp, X, CloudDownload, Zap,
  UserPlus, Search, Eye, EyeOff, Edit2, KeyRound, ShieldCheck, Calendar, CreditCard, Sparkles, Mail, Phone, UploadCloud, FileSpreadsheet, AlertTriangle,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { api, getApiUrl, getAuthToken } from "@/lib/api";
import CustomerCsvImportMappingModal from "@/components/admin/CustomerCsvImportMappingModal";
import { toast } from "sonner";
import { cn, safeDistanceToNow } from "@/lib/utils";
import { APP_DOMAIN } from "@/lib/api-config";


// ── Types ─────────────────────────────────────────────────────────────────────

interface ExistingUser {
  id: number;
  username: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string;
  status: string;
  activePlanId: number | null;
  planName: string | null;
  ou: string | null;
  recoveryEmail: string | null;
  recoveryPhone: string | null;
  lastSignIn: string | null;
  googleCreatedAt: string | null;
  linkedUserId: number | null;
  linkedUserEmail?: string | null;
  importedAt?: string | null;
  renewalDate?: string | null;
  notes: string | null;
}

interface Plan {
  id: number;
  name: string;
}

interface ImportResult {
  id: number;
  success: boolean;
  email?: string;
  plainPassword?: string;
  alreadyExists?: boolean;
  error?: string;
}

interface ImportFormData {
  name?: string;
  recoveryEmail?: string;
  recoveryPhone?: string;
  password?: string;
  planId: string;
  activationDate: string;
  lastPaymentDate: string;
  lastPaymentAmount: string;
  renewalDate: string;
  notes: string;
}

type Tab = "pending" | "imported";

// ── Helpers ───────────────────────────────────────────────────────────────────

function today() {
  return new Date().toISOString().slice(0, 10);
}

function addOneYear(date: string): string {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

// ── Password reveal row ───────────────────────────────────────────────────────

function PasswordRow({ result }: { result: ImportResult }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(result.plainPassword ?? "");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex items-center gap-2 text-sm py-1">
      <span className="text-muted-foreground w-48 truncate">{result.email}</span>
      {result.alreadyExists ? (
        <Badge variant="outline" className="text-xs text-blue-500 border-blue-300">Already existed — linked</Badge>
      ) : (
        <>
          <span className="font-mono font-medium text-foreground">{result.plainPassword}</span>
          <button onClick={copy} className="text-muted-foreground hover:text-foreground">
            {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </>
      )}
    </div>
  );
}

// ── Import Details Modal ──────────────────────────────────────────────────────

function ImportModal({
  user,
  plans,
  onClose,
  onDone,
}: {
  user: ExistingUser;
  plans: Plan[];
  onClose: () => void;
  onDone: (result: ImportResult) => void;
}) {
  const defaultPaymentDate = user.googleCreatedAt
    ? user.googleCreatedAt.slice(0, 10)
    : today();

  const [form, setForm] = useState<ImportFormData>({
    name: user.fullName || user.username.split("@")[0],
    recoveryEmail: user.recoveryEmail ?? "",
    recoveryPhone: user.recoveryPhone ?? "",
    password: "",
    planId: user.activePlanId ? String(user.activePlanId) : "",
    activationDate: user.googleCreatedAt ? user.googleCreatedAt.slice(0, 10) : today(),
    lastPaymentDate: defaultPaymentDate,
    lastPaymentAmount: "",
    renewalDate: addOneYear(defaultPaymentDate),
    notes: user.notes ?? "",
  });
  const [saving, setSaving] = useState(false);

  const set = (k: keyof ImportFormData, v: string) => {
    setForm(prev => {
      const next = { ...prev, [k]: v };
      // Auto-update renewal date when last payment date changes
      if (k === "lastPaymentDate" && v) {
        next.renewalDate = addOneYear(v);
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.activationDate || !form.lastPaymentDate || !form.renewalDate) {
      toast.error("Please fill in all required dates.");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post(`/admin/existing-users/${user.id}/import`, {
        name: form.name?.trim(),
        recoveryEmail: form.recoveryEmail?.trim() || null,
        recoveryPhone: form.recoveryPhone?.trim() || null,
        password: form.password?.trim() || undefined,
        planId: form.planId ? parseInt(form.planId) : null,
        activationDate: form.activationDate,
        lastPaymentDate: form.lastPaymentDate,
        lastPaymentAmount: form.lastPaymentAmount ? parseFloat(form.lastPaymentAmount) : 0,
        renewalDate: form.renewalDate,
        notes: form.notes,
      });
      onDone({
        id: user.id,
        success: true,
        email: res.email,
        plainPassword: res.plainPassword,
        alreadyExists: res.alreadyExists,
      });
    } catch (e: any) {
      toast.error(e?.message ?? "Import failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import: {user.username}</DialogTitle>
          <DialogDescription>
            Review and adjust account credentials, recovery details, and billing before importing to the portal.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          {/* Account Credentials & Recovery */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3 border border-border space-y-3">
            <p className="text-xs font-bold text-foreground uppercase tracking-wider">Account Details</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Full Name</Label>
                <Input
                  value={form.name ?? ""}
                  onChange={e => set("name", e.target.value)}
                  placeholder="Full name"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Custom Password (optional)</Label>
                <Input
                  type="text"
                  value={form.password ?? ""}
                  onChange={e => set("password", e.target.value)}
                  placeholder="Leave blank for default"
                  className="h-9 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Recovery Email</Label>
                <Input
                  type="email"
                  value={form.recoveryEmail ?? ""}
                  onChange={e => set("recoveryEmail", e.target.value)}
                  placeholder="personal@example.com"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Recovery Phone</Label>
                <Input
                  type="tel"
                  value={form.recoveryPhone ?? ""}
                  onChange={e => set("recoveryPhone", e.target.value)}
                  placeholder="+91 9876543210"
                  className="h-9 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Plan & Dates */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3 border border-border space-y-3">
            <p className="text-xs font-bold text-foreground uppercase tracking-wider">Plan &amp; Subscription</p>
            <div className="space-y-1">
              <Label className="text-xs">Plan</Label>
              <select
                value={form.planId}
                onChange={e => set("planId", e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">— No plan selected —</option>
                {plans.map(p => (
                  <option key={p.id} value={String(p.id)}>{p.name}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Activation Date <span className="text-red-500">*</span></Label>
                <Input
                  type="date"
                  value={form.activationDate}
                  onChange={e => set("activationDate", e.target.value)}
                  className="h-9 text-sm"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Renewal Date <span className="text-red-500">*</span></Label>
                <Input
                  type="date"
                  value={form.renewalDate}
                  onChange={e => set("renewalDate", e.target.value)}
                  className="h-9 text-sm"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Last Payment Date <span className="text-red-500">*</span></Label>
                <Input
                  type="date"
                  value={form.lastPaymentDate}
                  onChange={e => set("lastPaymentDate", e.target.value)}
                  className="h-9 text-sm"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Last Payment Amount (₹)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 1500"
                  value={form.lastPaymentAmount}
                  onChange={e => set("lastPaymentAmount", e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1">
            <Label className="text-xs">Notes (optional)</Label>
            <textarea
              value={form.notes}
              onChange={e => set("notes", e.target.value)}
              placeholder="Any additional info about this account…"
              rows={2}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving} className="gap-2 min-w-36">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Import User
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Add Manual User with Complete Details Modal ───────────────────────────────

function AddManualUserModal({
  plans,
  open,
  onClose,
  onDone,
}: {
  plans: Plan[];
  open: boolean;
  onClose: () => void;
  onDone: (result: ImportResult) => void;
}) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [planId, setPlanId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryPhone, setRecoveryPhone] = useState("");
  const [activationDate, setActivationDate] = useState(today());
  const [lastPaymentDate, setLastPaymentDate] = useState(today());
  const [lastPaymentAmount, setLastPaymentAmount] = useState("");
  const [renewalDate, setRenewalDate] = useState(addOneYear(today()));
  const [status, setStatus] = useState<"ACTIVE" | "SUSPENDED">("ACTIVE");
  const [ou, setOu] = useState("/");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleGeneratePassword = () => {
    const raw = (name || username || "User").replace(/[^a-zA-Z0-9]/g, "");
    const base = raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : "User";
    const pass = `${base}${new Date().getFullYear()}!${Math.floor(100 + Math.random() * 900)}`;
    setPassword(pass);
    setShowPassword(true);
  };

  const handlePaymentDateChange = (val: string) => {
    setLastPaymentDate(val);
    if (val) {
      setRenewalDate(addOneYear(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      toast.error("Username or email is required.");
      return;
    }
    if (!activationDate || !lastPaymentDate || !renewalDate) {
      toast.error("Please fill in all required dates.");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post("/admin/existing-users/create-manual", {
        name: name.trim(),
        username: username.trim(),
        planId: planId ? parseInt(planId) : null,
        password: password.trim() || undefined,
        recoveryEmail: recoveryEmail.trim() || null,
        recoveryPhone: recoveryPhone.trim() || null,
        activationDate,
        lastPaymentDate,
        lastPaymentAmount: lastPaymentAmount ? parseFloat(lastPaymentAmount) : 0,
        renewalDate,
        status,
        ou,
        notes: notes.trim(),
      });
      toast.success(res.message || "User created successfully!");
      onDone({
        id: res.id,
        success: true,
        email: res.email,
        plainPassword: res.plainPassword,
        alreadyExists: false,
      });
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create user.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-primary" />
            Add User with Complete Details
          </DialogTitle>
          <DialogDescription>
            Manually create a new Google Workspace user with full billing, recovery, and plan details.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          {/* Section 1: User & Login Details */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3.5 border border-border space-y-3">
            <p className="text-xs font-bold text-foreground uppercase tracking-wider">Account Credentials</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Full Name</Label>
                <Input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Username / Workspace Email <span className="text-red-500">*</span></Label>
                <div className="flex">
                  <Input
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="john"
                    className="h-9 text-sm rounded-r-none"
                    required
                  />
                  {!username.includes("@") && (
                    <span className="inline-flex items-center px-2.5 bg-muted border border-l-0 border-input rounded-r-md text-xs text-muted-foreground select-none">
                      @{APP_DOMAIN}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Password */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Account Password</Label>
                <button
                  type="button"
                  onClick={handleGeneratePassword}
                  className="text-xs text-primary hover:underline font-medium cursor-pointer"
                >
                  ⚡ Generate Password
                </button>
              </div>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Leave blank to auto-generate default (Name2026!)"
                  className="h-9 text-sm pr-10 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(p => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Recovery Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <Label className="text-xs">Current / Recovery Email</Label>
                <Input
                  type="email"
                  value={recoveryEmail}
                  onChange={e => setRecoveryEmail(e.target.value)}
                  placeholder="personal@gmail.com"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Recovery Mobile / Phone</Label>
                <Input
                  type="tel"
                  value={recoveryPhone}
                  onChange={e => setRecoveryPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="h-9 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Plan & Subscription Details */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3.5 border border-border space-y-3">
            <p className="text-xs font-bold text-foreground uppercase tracking-wider">Plan &amp; Billing Details</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Assigned Storage Plan</Label>
                <select
                  value={planId}
                  onChange={e => setPlanId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">— Select Plan —</option>
                  {plans.map(p => (
                    <option key={p.id} value={String(p.id)}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Account Status</Label>
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value as any)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Activation Date <span className="text-red-500">*</span></Label>
                <Input
                  type="date"
                  value={activationDate}
                  onChange={e => setActivationDate(e.target.value)}
                  className="h-9 text-sm"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Renewal Date <span className="text-red-500">*</span></Label>
                <Input
                  type="date"
                  value={renewalDate}
                  onChange={e => setRenewalDate(e.target.value)}
                  className="h-9 text-sm"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Last Payment Date <span className="text-red-500">*</span></Label>
                <Input
                  type="date"
                  value={lastPaymentDate}
                  onChange={e => handlePaymentDateChange(e.target.value)}
                  className="h-9 text-sm"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Last Payment Amount (₹)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 3000"
                  value={lastPaymentAmount}
                  onChange={e => setLastPaymentAmount(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Notes & Organizational Unit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Organizational Unit (OU)</Label>
              <Input
                value={ou}
                onChange={e => setOu(e.target.value)}
                placeholder="/"
                className="h-9 text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Admin Notes (optional)</Label>
              <Input
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Any special remarks..."
                className="h-9 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-border">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving} className="gap-2 min-w-36 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              Create &amp; Import User
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Edit Current / Existing User Modal ───────────────────────────────────────

function EditExistingUserModal({
  user,
  plans,
  open,
  onClose,
  onDone,
}: {
  user: ExistingUser | null;
  plans: Plan[];
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [planId, setPlanId] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "SUSPENDED">("ACTIVE");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryPhone, setRecoveryPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [renewalDate, setRenewalDate] = useState("");
  const [ou, setOu] = useState("/");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.fullName || user.username.split("@")[0]);
      setPlanId(user.activePlanId ? String(user.activePlanId) : "");
      setStatus(user.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE");
      setRecoveryEmail(user.recoveryEmail ?? "");
      setRecoveryPhone(user.recoveryPhone ?? "");
      setPassword("");
      setShowPassword(false);
      setRenewalDate(
        user.renewalDate
          ? user.renewalDate.slice(0, 10)
          : user.googleCreatedAt
            ? addOneYear(user.googleCreatedAt.slice(0, 10))
            : today()
      );
      setOu(user.ou ?? "/");
      setNotes(user.notes ?? "");
    }
  }, [user]);

  if (!open || !user) return null;

  const handleGeneratePassword = () => {
    const raw = (name || user.username || "User").replace(/[^a-zA-Z0-9]/g, "");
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
        name: name.trim(),
        planId: planId ? parseInt(planId) : null,
        status,
        recoveryEmail: recoveryEmail.trim() || null,
        recoveryPhone: recoveryPhone.trim() || null,
        ou: ou.trim() || "/",
        notes: notes.trim(),
      };
      if (renewalDate) {
        payload.renewalDate = renewalDate;
      }
      if (password.trim()) {
        payload.password = password.trim();
      }

      const res = await api.put(`/admin/existing-users/${user.id}`, payload);
      toast.success(res.message || "User details updated successfully!");
      if (res.googleSynced) {
        toast.info("Changes synchronized with Google Workspace");
      }
      onDone();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update user");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Edit2 className="w-5 h-5 text-primary" />
            Edit User: {user.username}
          </DialogTitle>
          <DialogDescription>
            Modify account credentials, plan allocation, renewal dates, and Google Workspace security details.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          {/* Section 1: User & Login Details */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3.5 border border-border space-y-3">
            <p className="text-xs font-bold text-foreground uppercase tracking-wider">Account Credentials</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Full Name</Label>
                <Input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="h-9 text-sm bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Account Email (Google Workspace)</Label>
                <Input
                  value={user.username}
                  disabled
                  className="h-9 text-sm font-mono bg-muted/50 cursor-not-allowed opacity-80"
                />
              </div>
            </div>

            {/* Password Reset */}
            <div className="border-t border-border/60 pt-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                  Reset Password (optional)
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGeneratePassword}
                  className="h-6 text-[11px] gap-1 px-2 border-border"
                >
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  Generate Strong Password
                </Button>
              </div>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Leave blank to keep current password unchanged"
                  className="h-9 text-sm font-mono pr-10 bg-background"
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
                Updates both portal login credentials and Google Workspace account password.
              </p>
            </div>
          </div>

          {/* Section 2: Backup ID & Recovery Info */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3.5 border border-border space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Backup ID &amp; Recovery Info
              </p>
              <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-300">
                Google Recovery Sync
              </Badge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-muted-foreground" />
                  Backup ID (Recovery Email)
                </Label>
                <Input
                  type="email"
                  value={recoveryEmail}
                  onChange={e => setRecoveryEmail(e.target.value)}
                  placeholder="personal@gmail.com"
                  className="h-9 text-sm bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                  Backup Phone (Recovery Mobile)
                </Label>
                <Input
                  type="tel"
                  value={recoveryPhone}
                  onChange={e => setRecoveryPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="h-9 text-sm bg-background"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Plan, Renewal & Status */}
          <div className="bg-surface-2/60 dark:bg-slate-900/60 rounded-xl p-3.5 border border-border space-y-3">
            <p className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-primary" /> Plan &amp; Subscription Details
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Allocated Plan</Label>
                <select
                  value={planId}
                  onChange={e => setPlanId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">— No plan selected —</option>
                  {plans.map(p => (
                    <option key={p.id} value={String(p.id)}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                  Renewal Date
                </Label>
                <Input
                  type="date"
                  value={renewalDate}
                  onChange={e => setRenewalDate(e.target.value)}
                  className="h-9 text-sm bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Account Status</Label>
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value as any)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="ACTIVE">ACTIVE (Enabled)</option>
                  <option value="SUSPENDED">SUSPENDED (Disabled)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 4: Org Unit & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Organizational Unit (OU)</Label>
              <Input
                value={ou}
                onChange={e => setOu(e.target.value)}
                placeholder="/ or /Users"
                className="h-9 text-sm bg-background"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Admin Notes (optional)</Label>
              <Input
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Internal notes about this user…"
                className="h-9 text-sm bg-background"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="text-xs">
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="gap-2 min-w-32 text-xs">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {saving ? "Saving Changes…" : "Save Changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function ImportUsersPage({ embedded = false }: { embedded?: boolean }) {
  const [tab, setTab] = useState<Tab>("pending");
  const [pending, setPending] = useState<ExistingUser[]>([]);
  const [imported, setImported] = useState<ExistingUser[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalUser, setModalUser] = useState<ExistingUser | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [pendingCsvFile, setPendingCsvFile] = useState<File | null>(null);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvResults, setCsvResults] = useState<{ email: string; password?: string; success: boolean; updated?: boolean; error?: string }[]>([]);
  const [csvImportSummary, setCsvImportSummary] = useState<{
    imported: number;
    created: number;
    updated: number;
    skipped: number;
    totalRows?: number;
    errors: string[];
  } | null>(null);
  const [showCsvResults, setShowCsvResults] = useState(false);
  const csvFileRef = useRef<HTMLInputElement>(null);
  const [editExistingUser, setEditExistingUser] = useState<ExistingUser | null>(null);
  const [results, setResults] = useState<ImportResult[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{ created: number; updated: number; total: number } | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.get("/admin/existing-users"),
      api.get("/admin/plans"),
    ]).then(([euRes, planRes]) => {
      setPending(euRes.pending ?? []);
      setImported(euRes.imported ?? []);
      setPlans(planRes.plans ?? planRes ?? []);
    }).catch((err: any) => toast.error(err?.message || "Failed to load data"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredPending = pending.filter(u => {
    if (!search) return true;
    const q = search.toLowerCase().trim();
    return (
      u.username.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q) ||
      (u.firstName ?? "").toLowerCase().includes(q) ||
      (u.lastName ?? "").toLowerCase().includes(q) ||
      (u.planName ?? "").toLowerCase().includes(q) ||
      (u.recoveryEmail ?? "").toLowerCase().includes(q) ||
      (u.recoveryPhone ?? "").toLowerCase().includes(q) ||
      (u.ou ?? "").toLowerCase().includes(q) ||
      (u.status ?? "").toLowerCase().includes(q) ||
      (u.notes ?? "").toLowerCase().includes(q) ||
      String(u.id).includes(q)
    );
  });

  const filteredImported = imported.filter(u => {
    if (!search) return true;
    const q = search.toLowerCase().trim();
    return (
      u.username.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q) ||
      (u.firstName ?? "").toLowerCase().includes(q) ||
      (u.lastName ?? "").toLowerCase().includes(q) ||
      (u.planName ?? "").toLowerCase().includes(q) ||
      (u.recoveryEmail ?? "").toLowerCase().includes(q) ||
      (u.recoveryPhone ?? "").toLowerCase().includes(q) ||
      (u.ou ?? "").toLowerCase().includes(q) ||
      (u.status ?? "").toLowerCase().includes(q) ||
      (u.notes ?? "").toLowerCase().includes(q) ||
      (u.linkedUserEmail ?? "").toLowerCase().includes(q) ||
      String(u.linkedUserId ?? "").includes(q) ||
      String(u.id).includes(q)
    );
  });

  const handleSync = async () => {
    if (!window.confirm(
      "Sync will fetch all accounts from Google Admin and update this list.\n\nExisting billing / Renewal Due data will NOT be overwritten.\n\nProceed?"
    )) return;
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await api.post("/admin/existing-users/sync-google", {});
      setSyncResult({ created: res.created, updated: res.updated, total: res.total });
      toast.success(res.message);
      load();
    } catch (e: any) {
      toast.error(e?.message ?? "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const [autoImporting, setAutoImporting] = useState(false);
  const [backfillingRenewals, setBackfillingRenewals] = useState(false);

  const handleBackfillRenewals = async () => {
    if (!window.confirm(
      "Sync REAL Renewal Due dates?\n\n• From paid portal orders → Last Payment + 1 year\n• Clears invented Google-create dates\n• Blank rows stay blank until you set Last Payment / Renewal Date in Import / Edit boxes\n\nProceed?"
    )) return;
    setBackfillingRenewals(true);
    try {
      const res = await api.post("/admin/existing-users/backfill-renewals", {});
      toast.success(res.message || "Renewal Due synced from real payments");
      load();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to sync renewal dates");
    } finally {
      setBackfillingRenewals(false);
    }
  };

  const handleAutoImportAll = async () => {
    if (pending.length === 0) {
      toast.info("No pending users to import. Set Renewal Due via Import/Edit Last Payment boxes, or Sync real Renewal Due.");
      return;
    }
    if (!window.confirm(
      `Auto-import all ${pending.length} pending user accounts into WebMyDrive?\n\nEach user will receive portal access and their Google Workspace account will be linked.\nRenewal Due stays blank until you enter Last Payment / Renewal Date in the Import boxes.\n\nProceed?`
    )) return;
    setAutoImporting(true);
    try {
      const res = await api.post("/admin/existing-users/auto-import-all", {});
      const resResults = res.results || [];
      if (resResults.length > 0) {
        setResults(prev => [...resResults, ...prev]);
        setShowResults(true);
      }
      toast.success(res.message || `Successfully processed auto-import for ${resResults.length} accounts!`);
      load();
    } catch (e: any) {
      toast.error(e?.message ?? "Auto-import failed");
    } finally {
      setAutoImporting(false);
    }
  };

  const handleImportDone = (result: ImportResult) => {
    setResults(prev => [result, ...prev]);
    setShowResults(true);
    setPending(prev => prev.filter(u => u.id !== result.id));
    setModalUser(null);
    toast.success(`${result.email} imported successfully`);
  };

  const downloadCustomerSampleCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextYear = new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10);
    const csvContent =
      "Email,First Name,Last Name,Mobile Phone,Recovery Email,WhatsApp,Company Name,GST Number,Plan Name,Billing Period,Invoice Number,Base Amount,GST Amount,Total Amount,Activation Date,Last Payment Date,Renewal Date,Billing Address,City,State,Country,Zip Code,Status,Password,Notes\n" +
      `john@webmydrive.com,John,Doe,+919876543210,john@gmail.com,+919876543210,Acme Pvt Ltd,27AABCU9603R1ZX,Cloud Storage - 5 TB,yearly,INV-2025-001,4200,756,4956,${today},${today},${nextYear},123 Main Street,Ahmedabad,Gujarat,India,380001,ACTIVE,,Annual subscription\n` +
      `jane@webmydrive.com,Jane,Smith,+919876543211,jane@gmail.com,,,,Cloud Storage - 50 TB,yearly,,7500,1350,8850,${today},${today},${nextYear},,Mumbai,Maharashtra,India,400001,ACTIVE,,Renewal\n`;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "webmydrive_customers_sample.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Customer CSV template downloaded");
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingCsvFile(file);
    if (csvFileRef.current) csvFileRef.current.value = "";
  };

  const handleConfirmCsvImport = async (file: File, columnMap: Record<string, number>) => {
    setCsvImporting(true);
    setCsvImportSummary(null);
    try {
      const formData = new FormData();
      formData.append("csvFile", file);
      formData.append("columnMap", JSON.stringify(columnMap));
      const token = getAuthToken();
      const res = await fetch(getApiUrl("/admin/existing-users/import-csv"), {
        method: "POST",
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error || data?.message || `Import failed (HTTP ${res.status})`);
      }
      const importedCount = Number(data?.imported) || 0;
      const createdCount = Number(data?.created) || 0;
      const updatedCount = Number(data?.updated) || 0;
      const skippedCount = Number(data?.skipped) || 0;
      const totalRows =
        data?.totalRows != null && !Number.isNaN(Number(data.totalRows))
          ? Number(data.totalRows)
          : undefined;
      const errors: string[] = Array.isArray(data?.errors) ? data.errors.map(String) : [];

      setCsvResults(Array.isArray(data?.results) ? data.results : []);
      setCsvImportSummary({
        imported: importedCount,
        created: createdCount,
        updated: updatedCount,
        skipped: skippedCount,
        totalRows,
        errors,
      });
      setShowCsvResults(true);
      setPendingCsvFile(null);
      toast.success(
        `Processed ${importedCount} customer${importedCount !== 1 ? "s" : ""} (${createdCount} created, ${updatedCount} updated)${skippedCount > 0 ? `, ${skippedCount} skipped` : ""}`
      );
      if (errors.length > 0) {
        toast.warning(`${errors.length} row issue${errors.length !== 1 ? "s" : ""} reported — check the summary banner.`);
      }
      load();
    } catch (err: any) {
      toast.error(err?.message || "CSV import failed");
    } finally {
      setCsvImporting(false);
    }
  };

  return (
    <div className={embedded ? "space-y-6" : "p-6 space-y-6"}>
      {/* Import details modal */}
      {modalUser && (
        <ImportModal
          user={modalUser}
          plans={plans}
          onClose={() => setModalUser(null)}
          onDone={handleImportDone}
        />
      )}

      {/* Manual Add User modal */}
      <AddManualUserModal
        plans={plans}
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        onDone={(res) => {
          setResults(prev => [res, ...prev]);
          setShowResults(true);
          load();
        }}
      />

      {/* Edit Current / Existing User modal */}
      <EditExistingUserModal
        user={editExistingUser}
        plans={plans}
        open={!!editExistingUser}
        onClose={() => setEditExistingUser(null)}
        onDone={load}
      />

      {/* Customer CSV Column Mapping & Preview modal */}
      <CustomerCsvImportMappingModal
        open={Boolean(pendingCsvFile)}
        file={pendingCsvFile}
        importing={csvImporting}
        onClose={() => !csvImporting && setPendingCsvFile(null)}
        onConfirm={handleConfirmCsvImport}
      />

      {/* Header */}
      <div className={`flex flex-col sm:flex-row sm:items-center gap-4 ${embedded ? "justify-end" : "justify-between"}`}>
        {!embedded && (
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Import Users</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {pending.length} pending import · {imported.length} already imported from Google Workspace
            </p>
          </div>
        )}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            onClick={() => setShowAddModal(true)}
            className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm"
          >
            <UserPlus className="w-4 h-4" />
            Add User
          </Button>
          {/* Customer CSV Upload */}
          <div className="flex items-center gap-1">
            <label
              htmlFor="customer-csv-upload"
              className={`inline-flex items-center gap-2 h-9 px-3 text-sm font-medium rounded-md border border-border cursor-pointer
                bg-background hover:bg-surface-2 text-foreground transition-colors
                ${csvImporting ? "opacity-60 pointer-events-none" : ""}`}
              title="Upload a CSV file with customer details to bulk-create accounts"
            >
              {csvImporting
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <UploadCloud className="w-4 h-4 text-primary" />}
              {csvImporting ? "Importing…" : "Upload Customer CSV"}
            </label>
            <input
              id="customer-csv-upload"
              ref={csvFileRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={handleCsvUpload}
              disabled={csvImporting}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={downloadCustomerSampleCsv}
              className="h-9 px-2.5 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              title="Download sample CSV template for customer import"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Sample
            </Button>
          </div>
          <Button
            onClick={handleAutoImportAll}
            disabled={autoImporting || loading || pending.length === 0}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm font-semibold"
          >
            {autoImporting
              ? <Loader2 className="w-4 h-4 animate-spin" />
              : <Zap className="w-4 h-4 text-emerald-100" />}
            {autoImporting ? "Auto-Importing…" : `⚡ Auto-Import All (${pending.length})`}
          </Button>
          <Button
            onClick={handleBackfillRenewals}
            disabled={backfillingRenewals || loading || imported.length === 0}
            variant="outline"
            className="gap-2 border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
            title="Fill missing Renewal Due dates on Renewals & Follow-ups from Import Users defaults"
          >
            {backfillingRenewals
              ? <Loader2 className="w-4 h-4 animate-spin" />
              : <Calendar className="w-4 h-4" />}
            {backfillingRenewals ? "Syncing real dates…" : "Sync real Renewal Due"}
          </Button>
          <Button
            onClick={handleSync}
            disabled={syncing || loading}
            variant="outline"
            className="gap-2 border-border text-foreground hover:bg-surface-2"
          >
            {syncing
              ? <Loader2 className="w-4 h-4 animate-spin" />
              : <CloudDownload className="w-4 h-4" />}
            {syncing ? "Sync from Google" : "Sync from Google"}
          </Button>
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="gap-2 h-9">
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Sync result banner */}
      {syncResult && (
        <div className="flex items-center justify-between bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl px-5 py-3">
          <div className="flex items-center gap-2 text-sm text-blue-700 dark:text-blue-300">
            <CheckCircle2 className="w-4 h-4" />
            Sync complete — <strong>{syncResult.total}</strong> accounts fetched from Google.
            <span className="text-blue-500">{syncResult.created} new</span> ·
            <span className="text-blue-500">{syncResult.updated} updated</span>
          </div>
          <button onClick={() => setSyncResult(null)} className="text-blue-400 hover:text-blue-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Results accordion */}
      {results.length > 0 && (
        <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl overflow-hidden">
          <button
            onClick={() => setShowResults(v => !v)}
            className="w-full flex items-center justify-between px-5 py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              {results.length} import result{results.length !== 1 ? "s" : ""} — copy passwords before closing
            </span>
            {showResults ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showResults && (
            <div className="px-5 pb-4 space-y-1 border-t border-emerald-200 dark:border-emerald-800 pt-3 max-h-64 overflow-y-auto">
              {results.map(r => (
                <PasswordRow key={`${r.id}-${r.email}`} result={r} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Customer CSV Import warnings / skipped summary */}
      {csvImportSummary && (csvImportSummary.errors.length > 0 || csvImportSummary.skipped > 0) && (
        <div
          role="region"
          aria-label="Customer CSV Import Summary"
          className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl px-5 py-3.5 space-y-2"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-semibold">
                  Customer CSV import finished with {csvImportSummary.skipped} skipped row{csvImportSummary.skipped === 1 ? "" : "s"}
                  {csvImportSummary.totalRows != null ? ` (out of ${csvImportSummary.totalRows} total)` : ""}
                  {" — "}
                  {csvImportSummary.created} created, {csvImportSummary.updated} updated
                </p>
                {csvImportSummary.errors.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5 text-xs text-amber-800 dark:text-amber-300 list-disc pl-4 max-h-36 overflow-y-auto">
                    {csvImportSummary.errors.map((errMsg, idx) => (
                      <li key={idx}>{errMsg}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss CSV summary"
              onClick={() => setCsvImportSummary(null)}
              className="text-amber-600 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Customer CSV Import results */}
      {csvResults.length > 0 && (
        <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl overflow-hidden">
          <button
            onClick={() => setShowCsvResults(v => !v)}
            className="w-full flex items-center justify-between px-5 py-3 text-sm font-semibold text-blue-700 dark:text-blue-400"
          >
            <span className="flex items-center gap-2">
              <UploadCloud className="w-4 h-4" />
              {csvResults.filter(r => r.success).length} customer{csvResults.filter(r => r.success).length !== 1 ? "s" : ""} imported from CSV — copy passwords before closing
            </span>
            {showCsvResults ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showCsvResults && (
            <div className="px-5 pb-4 space-y-1 border-t border-blue-200 dark:border-blue-800 pt-3 max-h-72 overflow-y-auto">
              {csvResults.map((r, i) => (
                <div key={i} className="flex items-center justify-between text-sm py-1 border-b border-border/40 last:border-0">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground w-52 truncate font-medium">{r.email}</span>
                    {r.updated ? (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-500/15 text-blue-600 border border-blue-500/30">
                        Updated
                      </span>
                    ) : r.success ? (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                        Created
                      </span>
                    ) : null}
                  </div>
                  {r.success ? (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-foreground bg-muted/50 px-2 py-0.5 rounded border border-border">
                        {r.password}
                      </span>
                      {r.password && !r.password.includes("unchanged") && (
                        <button
                          onClick={() => { navigator.clipboard.writeText(r.password ?? ""); toast.success("Copied!"); }}
                          className="text-muted-foreground hover:text-foreground cursor-pointer"
                          title="Copy Password"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-red-500 italic">{r.error}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tabs + search */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex gap-1 bg-surface-2 p-1 rounded-xl w-fit">
          {(["pending", "imported"] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "px-4 py-1.5 rounded-lg text-sm font-medium transition-all",
                tab === t
                  ? "bg-card shadow-sm text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t === "pending" ? `Pending (${pending.length})` : `Imported (${imported.length})`}
            </button>
          ))}
        </div>
        <div className="relative flex-1 sm:max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Search by username, name, plan, recovery email, phone, OU, notes…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="h-9 pl-9 text-sm w-full"
          />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : tab === "pending" ? (
        filteredPending.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-500" />
            <p className="text-muted-foreground text-sm">
              {search ? "No matches found." : "All existing users have been imported!"}
            </p>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-surface-2/50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Email</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Name</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Plan</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">OU</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Last Sign In</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground w-40">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredPending.map(u => (
                  <tr key={u.id} className="hover:bg-surface-2/30 transition-colors">
                    <td className="px-4 py-3 text-foreground font-medium truncate max-w-[200px]">
                      {u.username}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground truncate max-w-[160px]">
                      {u.fullName || <span className="italic text-xs">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-xs",
                          u.status === "ACTIVE"
                            ? "text-emerald-600 border-emerald-400/40 bg-emerald-500/10"
                            : "text-red-500 border-red-400/40 bg-red-500/10"
                        )}
                      >
                        {u.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs truncate max-w-[120px]">
                      {u.planName ?? <span className="italic">—</span>}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs truncate max-w-[120px]">
                      {u.ou ?? <span className="italic">—</span>}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {u.lastSignIn
                        ? safeDistanceToNow(u.lastSignIn)
                        : <span className="italic">Never</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditExistingUser(u)}
                          className="gap-1 h-7 text-xs text-muted-foreground hover:text-foreground"
                          title="Edit user details (Backup ID, password, plan, status, etc.)"
                        >
                          <Edit2 className="w-3 h-3" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setModalUser(u)}
                          className="gap-1.5 h-7 text-xs"
                        >
                          <Download className="w-3 h-3" />
                          Import
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        /* Imported tab */
        filteredImported.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Users className="w-10 h-10 text-muted-foreground/40" />
            <p className="text-muted-foreground text-sm">No imported users yet.</p>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-surface-2/50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Original Email</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Name</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">GWS Status</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Plan</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Renewal Due</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Portal Account</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Imported</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredImported.map(u => (
                  <tr key={u.id} className="hover:bg-surface-2/30 transition-colors">
                    <td className="px-4 py-3 text-foreground font-medium truncate max-w-[200px]">
                      {u.username}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground truncate max-w-[160px]">
                      {u.fullName || <span className="italic text-xs">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-xs",
                          u.status === "ACTIVE"
                            ? "text-emerald-600 border-emerald-400/40 bg-emerald-500/10"
                            : "text-red-500 border-red-400/40 bg-red-500/10"
                        )}
                      >
                        {u.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {u.planName ?? <span className="italic">—</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {u.renewalDate ? (
                        new Date(u.renewalDate).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                      ) : (
                        <span className="italic text-amber-600 dark:text-amber-400">Missing</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {u.linkedUserEmail ?? `User #${u.linkedUserId}`}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {u.importedAt
                        ? safeDistanceToNow(u.importedAt)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditExistingUser(u)}
                        className="gap-1.5 h-7 text-xs"
                      >
                        <Edit2 className="w-3 h-3" />
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}
