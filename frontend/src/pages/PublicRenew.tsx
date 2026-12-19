import { useEffect, useState, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, CheckCircle2, AlertTriangle, HardDrive, Wallet, ArrowUpRight, ArrowDownRight, RefreshCw, Tag, X } from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL ?? "/";

interface PublicRenewPlan {
  id: number;
  name: string;
  storageGB: number;
  priceMonthlyINR: number;
  priceYearlyINR: number;
  features: string[];
}

interface PublicRenewAccount {
  userId: number;
  name: string;
  email: string;
  recoveryEmail: string;
  planId: number | null;
  planName: string;
  storageGB: number;
  storageUsed: number;
  storageLimit: number;
  renewalDate: string | null;
  billingPeriod: "monthly" | "yearly";
  status: string;
}

const inr = (v: number | string | null | undefined) =>
  `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 GB";
  const tb = bytes / 1024 ** 4;
  if (tb >= 1) return `${tb.toFixed(2)} TB`;
  const gb = bytes / 1024 ** 3;
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

function formatStorageCap(gb: number): string {
  if (!gb || gb <= 0) return "Cloud Storage";
  if (gb >= 1000) {
    const divisor = gb % 1024 === 0 ? 1024 : 1000;
    const tb = gb / divisor;
    return `${Number(tb.toFixed(2))} TB`;
  }
  return `${gb} GB`;
}

function loadZohoPayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as any).ZPayments) return resolve(true);
    const existing = document.getElementById("zpay-sdk");
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      return;
    }
    const script = document.createElement("script");
    script.id = "zpay-sdk";
    script.src = "https://static.zohocdn.com/zpay/zpay-js/v1/zpayments.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export default function PublicRenew() {
  const [searchParams] = useSearchParams();
  const userId = Number(searchParams.get("user") || 0);
  const sig = (searchParams.get("sig") || "").trim();
  const isReactivateParam = searchParams.get("reactivate") === "1";
  const urlCoupon = (searchParams.get("coupon") || searchParams.get("promo") || "").trim();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [account, setAccount] = useState<PublicRenewAccount | null>(null);
  const [plans, setPlans] = useState<PublicRenewPlan[]>([]);
  const [reactivationFee, setReactivationFee] = useState<number>(0);
  const [selectedPlanId, setSelectedPlanId] = useState<number>(0);
  const [billingPeriod, setBillingPeriod] = useState<"yearly" | "monthly">("yearly");
  const [paying, setPaying] = useState(false);
  const [paidSuccess, setPaidSuccess] = useState(false);
  const [couponInput, setCouponInput] = useState(urlCoupon);
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [discountPct, setDiscountPct] = useState(0);
  const [couponError, setCouponError] = useState("");
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const load = useCallback(async () => {
    if (!userId || !sig) {
      setError("Invalid or incomplete renewal link.");
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `${BASE_URL}api/public/renew?user=${encodeURIComponent(String(userId))}&sig=${encodeURIComponent(sig)}${isReactivateParam ? "&reactivate=1" : ""}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Invalid or expired renewal link.");
      const acct = data.account || data.user;
      setAccount(acct);
      setPlans(Array.isArray(data.plans) ? data.plans : []);
      setReactivationFee(Number(data.reactivationFee || 0));
      const accPlanId = Number(acct?.planId || 0);
      setSelectedPlanId((prev) =>
        prev > 0 ? prev : accPlanId || Number(data.plans?.[0]?.id || 0)
      );
      const bp = acct?.billingPeriod === "monthly" ? "monthly" : "yearly";
      setBillingPeriod(bp);
      setError("");
    } catch (e: any) {
      setError(e?.message || "Could not load your subscription details.");
    } finally {
      setLoading(false);
    }
  }, [userId, sig]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) || null,
    [plans, selectedPlanId]
  );

  const baseAmount = useMemo(() => {
    if (!selectedPlan) return 0;
    return billingPeriod === "monthly"
      ? Number(selectedPlan.priceMonthlyINR || 0)
      : Number(selectedPlan.priceYearlyINR || 0);
  }, [selectedPlan, billingPeriod]);

  const discountAmount = Math.round(baseAmount * (discountPct / 100) * 100) / 100;
  const discountedBase = Math.round(Math.max(0, baseAmount - discountAmount) * 100) / 100;
  const taxableBase = Math.round((discountedBase + reactivationFee) * 100) / 100;
  const gstAmount = Math.round(taxableBase * 0.18 * 100) / 100;
  const totalAmount = Math.round((taxableBase + gstAmount) * 100) / 100;

  const applyCoupon = useCallback(
    async (rawCode: string, planNameForCheck?: string) => {
      const trimmed = rawCode.trim().toUpperCase();
      if (!trimmed) return;
      setApplyingCoupon(true);
      setCouponError("");
      try {
        const res = await fetch(`${BASE_URL}api/referral/validate-code`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            promoCode: trimmed,
            planName: planNameForCheck ?? selectedPlan?.name ?? "",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.valid) {
          throw new Error(data?.error || "Invalid or expired coupon code.");
        }
        const pct = Number(data.discountPct || 0);
        setAppliedCoupon(trimmed);
        setCouponInput(trimmed);
        setDiscountPct(pct);
        toast.success(pct > 0 ? `Coupon ${trimmed} applied (${pct}% off)!` : `Coupon ${trimmed} applied!`);
      } catch (e: any) {
        setAppliedCoupon("");
        setDiscountPct(0);
        setCouponError(e?.message || "Invalid coupon code.");
      } finally {
        setApplyingCoupon(false);
      }
    },
    [selectedPlan?.name]
  );

  useEffect(() => {
    if (urlCoupon && selectedPlan && !appliedCoupon) {
      applyCoupon(urlCoupon, selectedPlan.name);
    }
  }, [urlCoupon, selectedPlan?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const actionType = useMemo(() => {
    if (!account || !selectedPlan) return "Renew";
    if (selectedPlan.id === account.planId) return "Renew Current Plan";
    if (selectedPlan.storageGB >= (account.storageGB || 0)) return "Upgrade Plan";
    return "Downgrade Plan";
  }, [account, selectedPlan]);

  const handlePay = async () => {
    if (!account || !selectedPlan) return;
    setPaying(true);
    try {
      const res = await fetch(`${BASE_URL}api/public/renew/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: account.userId,
          sig,
          planId: selectedPlan.id,
          billingPeriod,
          reactivate: isReactivateParam,
          promoCode: appliedCoupon || undefined,
        }),
      });
      const s = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(s.error || "Could not start checkout.");

      if (s.account_id === "mock_account") {
        setPaidSuccess(true);
        toast.success("Payment successful! Your subscription has been updated.");
        await load();
        return;
      }

      if (!(await loadZohoPayScript())) {
        throw new Error("Could not load the payment gateway.");
      }

      const zpay = new (window as any).ZPayments({
        account_id: s.account_id,
        domain: "IN",
        otherOptions: { api_key: s.api_key },
      });

      let completed = false;
      const poll = setInterval(async () => {
        try {
          const stRes = await fetch(
            `${BASE_URL}api/payment/status?reference=${encodeURIComponent(s.referenceNumber)}`
          );
          const st = await stRes.json().catch(() => ({}));
          if (st?.status === "COMPLETED") {
            completed = true;
            clearInterval(poll);
          }
        } catch {
          /* pending */
        }
      }, 3000);

      let result: any;
      try {
        result = await zpay.requestPaymentMethod({
          payments_session_id: s.payments_session_id,
          transaction_type: "payment",
          amount: parseFloat(s.amount).toFixed(2),
          currency_code: "INR",
          reference_number: s.referenceNumber,
          business: "WebMyDrive",
          description: s.description,
          address: { name: s.name, email: s.email },
        });
      } finally {
        clearInterval(poll);
      }

      if (completed || result?.status === "success" || result?.status === "succeeded") {
        for (let i = 0; i < 12; i++) {
          const stRes = await fetch(
            `${BASE_URL}api/payment/status?reference=${encodeURIComponent(s.referenceNumber)}`
          ).catch(() => null);
          const st = stRes ? await stRes.json().catch(() => ({})) : null;
          if (st?.status === "COMPLETED") {
            completed = true;
            break;
          }
          await new Promise((r) => setTimeout(r, 1500));
        }
        setPaidSuccess(true);
        toast.success("Payment successful! Your subscription has been updated.");
        await load();
      } else if (result?.status !== "widget_closed" && result?.status !== "cancelled") {
        toast.error("Payment was not completed.");
      }
    } catch (e: any) {
      toast.error(e?.message || "Payment failed");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-slate-50/50 dark:bg-slate-950 flex items-start justify-center p-4 sm:p-8 overflow-hidden">
      <div className="fixed inset-0 pointer-events-none select-none z-0 overflow-hidden">
        <img
          src={`${BASE_URL}hero_background.png`}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-bottom opacity-85 dark:opacity-15"
        />
      </div>

      <div className="relative z-10 w-full max-w-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-900/80">
          <img src={`${BASE_URL}Logo-2.png`} alt="WebMyDrive" className="h-8 w-auto" />
          <span className="text-xs font-medium text-muted-foreground">
            Direct Renewal &amp; Plan Change (No Login Needed)
          </span>
        </div>

        <div className="p-6 space-y-5">
          {loading ? (
            <div className="py-12 flex flex-col items-center gap-3 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <p className="text-sm">Loading your subscription details...</p>
            </div>
          ) : error ? (
            <div className="py-10 text-center space-y-3">
              <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
              <p className="text-sm font-medium text-foreground">{error}</p>
              <p className="text-xs text-muted-foreground">
                Need help? Contact support@webmydrive.com
              </p>
            </div>
          ) : account ? (
            <>
              {paidSuccess && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-center gap-3 text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <div className="text-sm">
                    <p className="font-semibold">Payment confirmed!</p>
                    <p className="text-xs opacity-90">
                      Your WebMyDrive plan and renewal date have been updated.
                    </p>
                  </div>
                </div>
              )}

              {/* Account & Storage Summary */}
              <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-semibold text-foreground">{account.name}</p>
                    <p className="text-xs text-muted-foreground">{account.email}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Current Plan</p>
                    <p className="text-sm font-semibold text-primary">{account.planName}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5" />
                    Storage: <strong className="text-foreground">{formatBytes(account.storageUsed)}</strong> /{" "}
                    {account.storageGB > 0 ? formatStorageCap(account.storageGB) : formatBytes(account.storageLimit)}
                  </span>
                  <span>
                    Expiry:{" "}
                    <strong className="text-foreground font-mono">
                      {account.renewalDate ? account.renewalDate.slice(0, 10) : "—"}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Billing Cycle */}
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">Billing Cycle</span>
                <div className="inline-flex rounded-lg border border-border bg-muted/30 p-0.5">
                  {(["yearly", "monthly"] as const).map((bp) => (
                    <button
                      key={bp}
                      type="button"
                      onClick={() => setBillingPeriod(bp)}
                      className={`px-3 py-1 rounded-md text-xs font-medium capitalize cursor-pointer transition-colors ${
                        billingPeriod === bp
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {bp}
                    </button>
                  ))}
                </div>
              </div>

              {/* Plan Options (Renew / Upgrade / Downgrade) */}
              <div className="space-y-2">
                <p className="text-sm font-medium">Choose Plan (Renew, Upgrade, or Downgrade)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {plans.map((p) => {
                    const price = billingPeriod === "monthly" ? p.priceMonthlyINR : p.priceYearlyINR;
                    const capBytes = p.storageGB > 0 ? p.storageGB * 1024 ** 3 : 0;
                    const tooSmall = capBytes > 0 && account.storageUsed > capBytes;
                    const isCurrent = p.id === account.planId;
                    const isSel = p.id === selectedPlanId;
                    const isUp = !isCurrent && p.storageGB >= (account.storageGB || 0);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={tooSmall}
                        onClick={() => setSelectedPlanId(p.id)}
                        className={`text-left rounded-xl border p-3.5 transition-all ${
                          tooSmall
                            ? "opacity-50 cursor-not-allowed bg-muted/20 border-border/50"
                            : isSel
                            ? "border-primary bg-primary/5 ring-2 ring-primary/30 cursor-pointer"
                            : "border-border hover:border-primary/40 cursor-pointer"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">{p.name}</span>
                          {isCurrent ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600">
                              <RefreshCw className="w-2.5 h-2.5" /> Current
                            </span>
                          ) : isUp ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                              <ArrowUpRight className="w-2.5 h-2.5" /> Upgrade
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600">
                              <ArrowDownRight className="w-2.5 h-2.5" /> Downgrade
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex items-baseline justify-between text-xs text-muted-foreground">
                          <span>{formatStorageCap(p.storageGB)}</span>
                          <span className="font-mono font-semibold text-foreground">
                            {inr(price)}/{billingPeriod === "monthly" ? "mo" : "yr"} + GST
                          </span>
                        </div>
                        {tooSmall && (
                          <p className="text-[10px] text-destructive mt-1">
                            Usage ({formatBytes(account.storageUsed)}) exceeds {formatStorageCap(p.storageGB)}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Coupon Code */}
              <div className="rounded-xl border border-border bg-muted/10 p-3.5 space-y-2">
                <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-primary" />
                  Do you have a coupon code?
                </label>
                {appliedCoupon ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs">
                    <span className="font-medium text-emerald-700 dark:text-emerald-300">
                      Coupon <span className="font-mono font-bold">{appliedCoupon}</span> applied
                      {discountPct > 0 ? ` (${discountPct}% off)` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon("");
                        setDiscountPct(0);
                        setCouponInput("");
                        setCouponError("");
                      }}
                      className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                    >
                      <X className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        if (couponError) setCouponError("");
                      }}
                      placeholder="Enter coupon or referral code"
                      className="h-9 text-sm font-mono uppercase"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 px-4 shrink-0"
                      disabled={applyingCoupon || !couponInput.trim()}
                      onClick={() => applyCoupon(couponInput)}
                    >
                      {applyingCoupon ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Apply"}
                    </Button>
                  </div>
                )}
                {couponError && <p className="text-xs text-red-500">{couponError}</p>}
              </div>

              {/* Price Summary + Pay */}
              <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-1.5 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>{actionType} ({selectedPlan?.name || "—"})</span>
                  <span className="font-mono">{inr(baseAmount)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                    <span>Coupon Discount on Plan ({appliedCoupon} - {discountPct}%)</span>
                    <span className="font-mono">-{inr(discountAmount)}</span>
                  </div>
                )}
                {reactivationFee > 0 && (
                  <div className="flex justify-between text-amber-600 dark:text-amber-400">
                    <span>Reactivation Charges (Fixed, non-discountable)</span>
                    <span className="font-mono">{inr(reactivationFee)}</span>
                  </div>
                )}
                <div className="flex justify-between text-muted-foreground">
                  <span>GST (18%)</span>
                  <span className="font-mono">{inr(gstAmount)}</span>
                </div>
                <div className="flex justify-between font-bold text-base pt-2 border-t border-border/60">
                  <span>Total Payable</span>
                  <span className="font-mono text-primary">{inr(totalAmount)}</span>
                </div>
              </div>

              <Button
                type="button"
                onClick={handlePay}
                disabled={paying || totalAmount <= 0}
                className="w-full h-11 text-sm font-semibold gap-2"
              >
                {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
                {paying ? "Opening Payment..." : `${actionType} — Pay ${inr(totalAmount)}`}
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
