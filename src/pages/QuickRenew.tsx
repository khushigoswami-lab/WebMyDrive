import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, HardDrive, Calendar, ArrowRight, CheckCircle2,
  AlertTriangle, Loader2, Sparkles, Tag, Lock, RefreshCw, Mail, Phone
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { formatBytes } from "@/lib/utils";

const BASE_URL = import.meta.env.BASE_URL ?? "/";

interface RenewalDetails {
  userId: number;
  name: string;
  email: string;
  phone?: string;
  planName: string;
  storageGB: number;
  storageUsed: number;
  storageLimit: number;
  currentRenewalDate: string | null;
  newRenewalDate: string;
  daysLeft: number | null;
  billingPeriod: string;
  baseAmount: number;
  discountPercent: number;
  discountedBase: number;
  gstAmount: number;
  total: number;
  promoCode?: string;
}

export default function QuickRenew() {
  const [params] = useSearchParams();
  const userId = params.get("user") || params.get("userId") || "";
  const sig = params.get("sig") || "";

  const [details, setDetails] = useState<RenewalDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState("");
  const [isApplyingPromo, setIsApplyingPromo] = useState(false);
  const [paying, setPaying] = useState(false);
  const [successData, setSuccessData] = useState<{
    ref: string;
    newRenewalDate: string;
    amount: number;
  } | null>(null);

  // Fetch renewal details
  const fetchDetails = async (promo?: string) => {
    if (!userId || !sig) {
      setError("Invalid renewal link. User ID and security signature are required.");
      setLoading(false);
      return;
    }
    try {
      const query = new URLSearchParams({
        user: userId,
        sig: sig,
      });
      if (promo) query.set("promo", promo);

      const res = await fetch(`${BASE_URL}api/public/renewal-details?${query.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to load renewal details.");
      }
      setDetails(data);
      if (promo && data.discountPercent > 0) {
        setAppliedPromo(promo);
        toast.success(`Coupon code ${promo} applied! (${data.discountPercent}% OFF)`);
      } else if (promo && data.discountPercent === 0) {
        toast.error("Invalid or inactive coupon code.");
      }
    } catch (err: any) {
      setError(err.message || "Failed to load renewal details.");
    } finally {
      setLoading(false);
      setIsApplyingPromo(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [userId, sig]);

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim()) return;
    setIsApplyingPromo(true);
    fetchDetails(promoInput.trim().toUpperCase());
  };

  const handlePay = async () => {
    if (!details || paying) return;
    setPaying(true);

    try {
      const res = await fetch(`${BASE_URL}api/public/renewal-pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: userId,
          sig: sig,
          promo: appliedPromo || undefined,
          phone: details.phone || undefined,
        }),
      });
      const sessionData = await res.json();
      if (!res.ok) {
        throw new Error(sessionData.error || "Failed to initiate renewal session.");
      }

      const ref = sessionData.referenceNumber;

      // Handle mock test bypass
      if (sessionData.payments_session_id === "mock_session") {
        setSuccessData({
          ref: ref,
          newRenewalDate: details.newRenewalDate,
          amount: details.total,
        });
        setPaying(false);
        return;
      }

      const loadWidget = async () => {
        try {
          const zpay = new (window as any).ZPayments({
            account_id: sessionData.account_id,
            domain: "IN",
            otherOptions: { api_key: sessionData.api_key },
          });

          let pollStopped = false;
          const poll = setInterval(async () => {
            if (pollStopped) return;
            try {
              const statusRes = await fetch(`${BASE_URL}api/payment/status?ref=${encodeURIComponent(ref)}`);
              const statusData = await statusRes.json();
              if (statusData?.status === "COMPLETED") {
                pollStopped = true;
                clearInterval(poll);
                setSuccessData({
                  ref: ref,
                  newRenewalDate: details.newRenewalDate,
                  amount: sessionData.amount || details.total,
                });
                setPaying(false);
              }
            } catch { /* ignore */ }
          }, 2000);

          const result = await zpay.requestPaymentMethod({
            payments_session_id: sessionData.payments_session_id,
            transaction_type: "payment",
            amount: parseFloat(sessionData.amount).toFixed(2),
            currency_code: "INR",
            reference_number: ref,
            business: "WebMyDrive",
            description: `WebMyDrive Renewal — ${details.planName}`,
            address: {
              name: details.name || details.email,
              email: details.email,
              phone: details.phone || "",
            },
          });

          // Verify status after widget returns (e.g. UPI on mobile resolves with widget_closed)
          const verifyPayment = async () => {
            for (let i = 0; i < 4; i++) {
              try {
                const sres = await fetch(`${BASE_URL}api/payment/status?ref=${encodeURIComponent(ref)}`);
                const sdata = await sres.json();
                if (sdata?.status === "COMPLETED") {
                  pollStopped = true;
                  clearInterval(poll);
                  setSuccessData({
                    ref: ref,
                    newRenewalDate: details.newRenewalDate,
                    amount: sessionData.amount || details.total,
                  });
                  return true;
                }
              } catch { /* ignore */ }
              if (i < 3) await new Promise((r) => setTimeout(r, 1200));
            }
            return false;
          };

          const isPaid = await verifyPayment();
          pollStopped = true;
          clearInterval(poll);

          if (!isPaid) {
            setPaying(false);
            if (result?.status !== "widget_closed" && result?.status !== "cancelled") {
              toast.error(result?.message || "Payment was not completed. Please try again.");
            }
          }
        } catch (err: any) {
          toast.error(err.message || "Payment widget failed");
          setPaying(false);
        }
      };

      const existingScript = document.getElementById("zpay-sdk");
      if (existingScript || (window as any).ZPayments) {
        loadWidget();
      } else {
        const script = document.createElement("script");
        script.id = "zpay-sdk";
        script.src = "https://static.zohocdn.com/zpay/zpay-js/v1/zpayments.js";
        script.async = true;
        script.onload = loadWidget;
        script.onerror = () => {
          toast.error("Failed to load payment gateway");
          setPaying(false);
        };
        document.body.appendChild(script);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to start renewal payment");
      setPaying(false);
    }
  };

  const fmtCurrency = (num: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(num);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "N/A";
    return new Date(dateStr).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 flex flex-col items-center justify-center px-4 py-12">
      {/* Brand Header */}
      <div className="mb-6 text-center">
        <Link to="/" className="inline-flex items-center gap-2 mb-2">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-xl shadow-md shadow-blue-500/20">
            W
          </div>
          <span className="text-2xl font-bold tracking-tight text-slate-900">
            WebMyDrive
          </span>
        </Link>
        <p className="text-xs uppercase tracking-widest text-slate-500 font-semibold">
          1-Click Direct Renewal • No Login Required
        </p>
      </div>

      <div className="w-full max-w-xl">
        <AnimatePresence mode="wait">
          {/* 1. Loading State */}
          {loading && (
            <motion.div
              key="loading"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="bg-white rounded-2xl shadow-xl border border-slate-200/80 p-12 text-center"
            >
              <Loader2 className="w-10 h-10 animate-spin text-blue-600 mx-auto mb-4" />
              <p className="text-base font-semibold text-slate-800">Verifying secure renewal link…</p>
              <p className="text-xs text-slate-500 mt-1">Fetching your cloud storage plan details</p>
            </motion.div>
          )}

          {/* 2. Error State */}
          {!loading && error && (
            <motion.div
              key="error"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="bg-white rounded-2xl shadow-xl border border-red-100 p-8 text-center"
            >
              <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">Link Expired or Invalid</h2>
              <p className="text-sm text-slate-600 mb-6 leading-relaxed">{error}</p>
              <Button asChild variant="outline" className="rounded-xl">
                <Link to="/">Back to WebMyDrive Home</Link>
              </Button>
            </motion.div>
          )}

          {/* 3. Celebration / Success State */}
          {!loading && !error && successData && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4 }}
              className="bg-white rounded-3xl shadow-2xl border border-emerald-100 p-8 sm:p-10 text-center"
            >
              <div className="w-20 h-20 bg-emerald-50 border-2 border-emerald-200 rounded-full flex items-center justify-center mx-auto mb-5 text-emerald-600 shadow-inner">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <span className="inline-block px-3 py-1 bg-emerald-100 text-emerald-800 font-semibold text-xs rounded-full uppercase tracking-wider mb-2">
                Renewal Complete
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Plan Extended Successfully!
              </h2>
              <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
                Thank you for renewing your WebMyDrive cloud storage subscription.
              </p>

              {/* Success Info Card */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 my-6 text-left space-y-3">
                <div className="flex justify-between items-center text-sm pb-2 border-b border-slate-200">
                  <span className="text-slate-500">Account:</span>
                  <span className="font-semibold text-slate-900">{details?.email}</span>
                </div>
                <div className="flex justify-between items-center text-sm pb-2 border-b border-slate-200">
                  <span className="text-slate-500">New Renewal Date:</span>
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                    {formatDate(successData.newRenewalDate)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-sm pb-2 border-b border-slate-200">
                  <span className="text-slate-500">Payment Reference:</span>
                  <span className="font-mono text-xs text-slate-700">{successData.ref}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-500">Amount Paid:</span>
                  <span className="font-bold text-slate-900">{fmtCurrency(successData.amount)}</span>
                </div>
              </div>

              <p className="text-xs text-slate-500 mb-6">
                A confirmation invoice has been sent to your email. Your files and services continue uninterrupted.
              </p>

              <Button asChild className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl shadow-lg shadow-blue-500/20">
                <Link to="/">Go to Homepage</Link>
              </Button>
            </motion.div>
          )}

          {/* 4. Renewal Checkout Card */}
          {!loading && !error && !successData && details && (
            <motion.div
              key="checkout"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-3xl shadow-xl border border-slate-200/90 overflow-hidden"
            >
              {/* Header Banner */}
              <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 p-6 sm:p-7 text-white">
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-semibold text-blue-100">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified Customer Account
                  </span>
                  {details.daysLeft !== null && (
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                      details.daysLeft < 0
                        ? "bg-red-500 text-white"
                        : details.daysLeft <= 7
                        ? "bg-amber-400 text-amber-950"
                        : "bg-white/20 text-white"
                    }`}>
                      {details.daysLeft < 0
                        ? `${Math.abs(details.daysLeft)}d Overdue`
                        : `${details.daysLeft}d Remaining`}
                    </span>
                  )}
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-white">
                  Renew {details.planName}
                </h2>
                <p className="text-xs sm:text-sm text-blue-100 mt-1">
                  Keep your Google Workspace and {details.storageGB}GB cloud storage active without interruptions.
                </p>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                {/* Account Details */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4.5 space-y-3">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-slate-400" />
                      Account Login
                    </span>
                    <span className="font-semibold text-slate-800 font-mono text-xs sm:text-sm truncate max-w-[240px]">
                      {details.email}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <HardDrive className="w-4 h-4 text-slate-400" />
                      Storage Plan
                    </span>
                    <span className="font-semibold text-slate-800">
                      {details.storageGB} GB ({formatBytes(details.storageUsed)} used)
                    </span>
                  </div>
                </div>

                {/* Expiry Extension Visualizer */}
                <div className="bg-gradient-to-br from-emerald-50/70 to-teal-50/40 border border-emerald-200 rounded-2xl p-4.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block mb-2">
                    Cumulative Renewal Date Extension
                  </span>
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="text-left">
                      <p className="text-[11px] text-slate-500">Current Expiry</p>
                      <p className="font-bold text-slate-700">{formatDate(details.currentRenewalDate)}</p>
                    </div>
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-600 text-white shadow-sm shrink-0">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-emerald-700 font-semibold">New Expiration (+1 Year)</p>
                      <p className="font-bold text-emerald-800 text-sm sm:text-base">
                        {formatDate(details.newRenewalDate)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Coupon Code Input */}
                <form onSubmit={handleApplyPromo} className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <Input
                      type="text"
                      placeholder="Promo / Coupon Code (e.g. TST1)"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      className="pl-10 uppercase text-xs sm:text-sm h-11 rounded-xl"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={isApplyingPromo || !promoInput.trim()}
                    className="h-11 px-5 rounded-xl font-semibold text-xs sm:text-sm"
                  >
                    {isApplyingPromo ? <Loader2 className="w-4 h-4 animate-spin" /> : "Apply"}
                  </Button>
                </form>

                {/* Pricing Breakdown */}
                <div className="border-t border-slate-200 pt-4 space-y-2.5 text-xs sm:text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Base Annual Plan</span>
                    <span>{fmtCurrency(details.baseAmount)}</span>
                  </div>

                  {details.discountPercent > 0 && (
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span>Promo Discount ({details.discountPercent}%)</span>
                      <span>-{fmtCurrency(details.baseAmount - details.discountedBase)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-600">
                    <span>GST (18%)</span>
                    <span>{fmtCurrency(details.gstAmount)}</span>
                  </div>

                  <div className="border-t border-slate-200 pt-3 flex justify-between items-baseline">
                    <div>
                      <p className="text-base sm:text-lg font-extrabold text-slate-900">Total Payable</p>
                      <p className="text-[11px] text-slate-500">Includes all taxes and cumulative 1-year extension</p>
                    </div>
                    <span className="text-2xl sm:text-3xl font-extrabold text-blue-600">
                      {fmtCurrency(details.total)}
                    </span>
                  </div>
                </div>

                {/* Renew CTA Button */}
                <Button
                  onClick={handlePay}
                  disabled={paying}
                  className="w-full h-13 bg-blue-600 hover:bg-blue-700 text-white font-bold text-base rounded-2xl shadow-xl shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                >
                  {paying ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Opening Payment Gateway…
                    </>
                  ) : (
                    <>
                      <Lock className="w-5 h-5" />
                      Pay & Renew Plan Now
                    </>
                  )}
                </Button>

                <div className="flex items-center justify-center gap-2 text-slate-400 text-xs text-center">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>Secured by Zoho Payments • Instant UPI, Card & NetBanking</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
