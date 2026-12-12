import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  CheckCircle2,
  Calendar,
  CreditCard,
  Hash,
  IndianRupee,
  FileText,
  Mail,
  Loader2,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Clock,
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

export interface MarkRenewedUser {
  id: number;
  name?: string | null;
  email: string;
  renewalDate?: string | null;
  plan?: string | null;
  planName?: string | null;
  price?: number | null;
  yearlyPrice?: number | null;
}

interface MarkRenewedModalProps {
  open: boolean;
  onClose: () => void;
  user: MarkRenewedUser | null;
  onSuccess?: () => void;
}

const DURATIONS = [
  { id: "1_year", label: "+1 Year", badge: "Recommended" },
  { id: "2_years", label: "+2 Years" },
  { id: "6_months", label: "+6 Months" },
  { id: "3_months", label: "+3 Months" },
  { id: "1_month", label: "+1 Month" },
  { id: "custom", label: "Custom Date" },
];

const PAYMENT_METHODS = [
  { id: "UPI", label: "UPI / QR Code (GPay, PhonePe, Paytm)" },
  { id: "BANK_TRANSFER", label: "Direct Bank Transfer / NEFT / IMPS" },
  { id: "CASH", label: "Cash Payment" },
  { id: "CHEQUE", label: "Cheque Deposit" },
  { id: "RAZORPAY", label: "Payment Gateway / Link" },
  { id: "OTHER", label: "Other Offline Method" },
];

export function MarkRenewedModal({
  open,
  onClose,
  user,
  onSuccess,
}: MarkRenewedModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [duration, setDuration] = useState("1_year");
  const [customRenewalDate, setCustomRenewalDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [sendConfirmationEmail, setSendConfirmationEmail] = useState(true);

  useEffect(() => {
    if (!open || !user) return;
    setDuration("1_year");
    setCustomRenewalDate("");
    setPaymentMethod("UPI");
    setReferenceNumber("");
    setAmount("");
    setNotes("");
    setSendConfirmationEmail(true);
  }, [open, user]);

  if (!user) return null;

  // Calculate live date preview
  const now = new Date();
  const currentExpiry = user.renewalDate ? new Date(user.renewalDate) : null;
  const isFuture = !!currentExpiry && !isNaN(currentExpiry.getTime()) && currentExpiry.getTime() > now.getTime();
  const baseDate = isFuture ? new Date(currentExpiry.getTime()) : new Date(now.getTime());
  const daysPreserved = isFuture ? Math.max(0, Math.floor((currentExpiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))) : 0;

  let calculatedDate = new Date(baseDate.getTime());
  if (duration === "custom" && customRenewalDate) {
    const parsed = new Date(customRenewalDate);
    if (!isNaN(parsed.getTime())) {
      calculatedDate = parsed;
    }
  } else if (duration === "1_month") {
    calculatedDate.setMonth(calculatedDate.getMonth() + 1);
  } else if (duration === "3_months") {
    calculatedDate.setMonth(calculatedDate.getMonth() + 3);
  } else if (duration === "6_months") {
    calculatedDate.setMonth(calculatedDate.getMonth() + 6);
  } else if (duration === "2_years") {
    calculatedDate.setFullYear(calculatedDate.getFullYear() + 2);
  } else {
    // 1_year
    calculatedDate.setFullYear(calculatedDate.getFullYear() + 1);
  }

  const formatDisplayDate = (d: Date) =>
    d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (duration === "custom" && !customRenewalDate) {
      toast.error("Please pick a custom renewal date");
      return;
    }

    setSubmitting(true);
    try {
      const res: any = await api.post(`/admin/users/${user.id}/mark-renewed`, {
        duration,
        customRenewalDate: duration === "custom" ? customRenewalDate : undefined,
        paymentMethod,
        referenceNumber: referenceNumber.trim(),
        amount: amount ? parseFloat(amount) : 0,
        notes: notes.trim(),
        sendConfirmationEmail,
      });

      toast.success(res.message || "Account successfully marked as renewed!");
      onSuccess?.();
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to mark account as renewed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !submitting && onClose()}>
      <DialogContent className="max-w-xl max-h-[92vh] overflow-y-auto bg-card border-border p-6 shadow-2xl rounded-2xl">
        <DialogHeader className="border-b border-border/60 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <DialogTitle className="text-xl font-bold flex items-center gap-2.5 text-foreground">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                Mark Subscription as Renewed
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-1">
                Record an offline or advance renewal payment. The validity is added cumulatively to preserve all remaining days.
              </DialogDescription>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 whitespace-nowrap">
              Advance & Offline
            </span>
          </div>
        </DialogHeader>

        {/* User Card */}
        <div className="p-3.5 rounded-xl border border-border bg-surface-2/60 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-foreground">{user.name || "Customer"}</span>
              <span className="text-xs text-muted-foreground">({user.email})</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
              <span>Plan: <strong className="text-foreground">{user.plan || user.planName || "Cloud Storage"}</strong></span>
              <span>•</span>
              <span>
                Current Expiry:{" "}
                <strong className={isFuture ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"}>
                  {currentExpiry ? formatDisplayDate(currentExpiry) : "Expired / None"}
                </strong>
              </span>
            </div>
          </div>
          {isFuture ? (
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 whitespace-nowrap">
              {daysPreserved}d Remaining
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-600 border border-rose-500/30 whitespace-nowrap">
              Expired
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* Duration Extension Selection */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-primary" /> Extension Period
            </Label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {DURATIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDuration(d.id)}
                  className={`p-2 rounded-lg text-xs font-semibold border transition-all text-center flex flex-col items-center justify-center gap-0.5 ${
                    duration === d.id
                      ? "bg-primary text-white border-primary shadow-xs"
                      : "bg-surface-2 hover:bg-surface-3 text-foreground border-border"
                  }`}
                >
                  <span>{d.label}</span>
                  {d.badge && (
                    <span
                      className={`text-[9px] px-1 rounded-sm uppercase tracking-wider font-bold ${
                        duration === d.id ? "bg-white/20 text-white" : "bg-primary/10 text-primary"
                      }`}
                    >
                      {d.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Date Input if selected */}
          {duration === "custom" && (
            <div className="space-y-1 p-3 rounded-lg border border-primary/30 bg-primary/5">
              <Label className="text-xs font-semibold text-foreground">Specify Exact New Expiry Date</Label>
              <Input
                type="date"
                value={customRenewalDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setCustomRenewalDate(e.target.value)}
                className="bg-card border-border text-xs h-9"
                required
              />
            </div>
          )}

          {/* Cumulative Date Calculation Banner */}
          <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Previous Expiry:</span>
              <span className="font-semibold text-foreground">
                {currentExpiry ? formatDisplayDate(currentExpiry) : "N/A (Reset to today)"}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm font-bold pt-1 border-t border-emerald-500/20">
              <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-500" /> New Extended Expiry Date:
              </span>
              <span className="text-emerald-600 dark:text-emerald-300 font-extrabold text-base">
                {formatDisplayDate(calculatedDate)}
              </span>
            </div>
            {isFuture && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 pt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                Customer does not lose any prepaid days! All <strong>{daysPreserved} remaining days</strong> are preserved and extended.
              </p>
            )}
          </div>

          {/* Payment Method & UTR */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-primary" /> Payment Method
              </Label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full bg-surface-2 border border-border rounded-lg text-xs h-9 px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {pm.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-primary" /> Reference / UTR / Cheque No
              </Label>
              <Input
                placeholder="e.g. UPI/2026/98234710 or NEFT129847"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                className="bg-surface-2 border-border text-xs h-9"
              />
            </div>
          </div>

          {/* Amount Paid & Admin Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-primary" /> Amount Paid (₹)
              </Label>
              <Input
                type="number"
                step="0.01"
                placeholder="e.g. 1999"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="bg-surface-2 border-border text-xs h-9"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-primary" /> Admin Remarks / Notes
              </Label>
              <Input
                placeholder="e.g. Received advance renewal via GPay"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="bg-surface-2 border-border text-xs h-9"
              />
            </div>
          </div>

          {/* Email Confirmation Checkbox */}
          <div className="flex items-center space-x-2 pt-1">
            <Checkbox
              id="sendConfirmEmail"
              checked={sendConfirmationEmail}
              onCheckedChange={(c) => setSendConfirmationEmail(!!c)}
            />
            <label
              htmlFor="sendConfirmEmail"
              className="text-xs text-muted-foreground font-medium cursor-pointer flex items-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5 text-primary" /> Send official renewal confirmation email to client
            </label>
          </div>

          <DialogFooter className="border-t border-border/60 pt-4 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
              className="border-border text-xs h-9"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs h-9 px-5 shadow-xs"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Processing Renewal...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Confirm & Mark as Renewed</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
