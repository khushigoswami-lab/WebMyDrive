import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { X, User, Phone, Mail, ShieldCheck, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface EditUserModalProps {
  open: boolean;
  user: {
    id: number;
    name: string | null;
    email: string;
    phone?: string | null;
    recoveryEmail?: string | null;
    recoveryPhone?: string | null;
  } | null;
  onClose: () => void;
  onUpdated: (updatedUser: any) => void;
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
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      const { firstName: f, lastName: l } = splitFullName(user.name);
      setFirstName(f);
      setLastName(l);
      setPhone(user.phone || "");
      setRecoveryEmail(user.recoveryEmail || "");
      setRecoveryPhone(user.recoveryPhone || "");
    }
  }, [user]);

  if (!open || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put(`/admin/users/${user.id}`, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        phone: phone.trim() || null,
        recoveryEmail: recoveryEmail.trim() || null,
        recoveryPhone: recoveryPhone.trim() || null,
      });

      toast.success(res.message || "User profile updated successfully");
      if (res.googleSynced) {
        toast.info("Profile changes synchronized to Google Workspace");
      }
      onUpdated({
        ...user,
        name: `${firstName.trim()} ${lastName.trim()}`.trim() || user.name,
        phone: phone.trim() || null,
        recoveryEmail: recoveryEmail.trim() || null,
        recoveryPhone: recoveryPhone.trim() || null,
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
        className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between p-6 border-b border-border bg-surface-2/40">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <User className="w-5 h-5 text-primary" /> Edit User Profile
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Account: <span className="font-mono text-foreground font-semibold">{user.email}</span>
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

          <div className="border-t border-border/60 pt-3 space-y-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Account Recovery Information
            </p>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-muted-foreground" /> Recovery Email Address
              </Label>
              <Input
                type="email"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="recovery@example.com"
                className="bg-surface-2 border-border h-9 text-sm"
              />
              <p className="text-[11px] text-muted-foreground">Used for security alerts and password reset links.</p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-muted-foreground" /> Recovery Mobile Phone
              </Label>
              <Input
                value={recoveryPhone}
                onChange={(e) => setRecoveryPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="bg-surface-2 border-border h-9 text-sm"
              />
            </div>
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
              disabled={saving}
              className="bg-primary hover:bg-primary/90 text-white text-xs gap-1.5"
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
