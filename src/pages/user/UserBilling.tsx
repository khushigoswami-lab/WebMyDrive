import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Zap, AlertCircle, CalendarClock, ShieldCheck, CheckCircle2, Clock, Wallet, Tag, TrendingUp, TrendingDown, ArrowRightLeft, FileText, Download, Sparkles, Check, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import UserLayout from "@/components/user/UserLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription
} from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table";
import { api } from "@/lib/api";
import { safeFormatDate, safeDistanceToNow } from "@/lib/utils";

function parseFeatures(f: string | null): string[] {
    if (!f) return [];
    try { return JSON.parse(f); } catch { return f.split(",").map(s => s.trim()).filter(Boolean); }
}

interface CurrentPlan {
    hasPlan: boolean;
    planName?: string;
    billingPeriod?: string;
    renewalDate?: string;
    daysRemaining?: number;
    baseAmountPaid?: number;
    features?: string;
}

interface AutoRenewalStatus {
    autoRenew: boolean;
    mandateStatus: "none" | "pending" | "active";
}

interface Order {
    id: number;
    amount: number;
    currency: string;
    status: string;
    gatewayTxId?: string;
    createdAt: string;
}

interface DueQuote {
    id: number;
    quoteNumber: string;
    kind: string;
    periodYear?: number | null;
    renewalDate?: string | null;
    planName?: string;
    totalAmount: number | string;
    status: "APPROVED" | "ACCEPTED";
    quoteLink: string;
    paymentLink?: string | null;
}

interface Invoice {
    id: number;
    orderId?: number;
    invoiceNumber: string;
    invoiceDate: string;
    paymentDate?: string;
    expiryDate?: string;
    renewalDate?: string;
    planName?: string;
    itemDetails?: string;
    baseAmount?: number;
    gstAmount?: number;
    totalAmount?: number;
    currency: string;
    status: string;
    source: string;
    hasPdf: number;
    createdAt: string;
}

interface BillingRecord {
    id: string;
    orderId?: number;
    invoiceId?: number;
    number: string;
    date: string;
    planName: string;
    amount: number;
    status: string;
    gatewayTxId?: string;
    hasPdf?: boolean;
    isHistorical?: boolean;
    invoiceObj?: Invoice;
}

export default function UserBilling() {
    const navigate = useNavigate();

    const isAlsoDistributor = !!localStorage.getItem("wmd_dist_token");

    const switchToDistributor = (destination: string) => {
        const distToken = localStorage.getItem("wmd_dist_token");
        if (!distToken) return;
        localStorage.setItem("wmd_user_token", localStorage.getItem("token") || "");
        localStorage.setItem("token", distToken);
        sessionStorage.setItem("wmd_user_role", "distributor");
        window.location.href = import.meta.env.BASE_URL.replace(/\/$/, "") + destination;
    };
    const [pageLoading, setPageLoading] = useState(true);
    const [orders, setOrders] = useState<Order[]>([]);
    const [currentPlan, setCurrentPlan] = useState<CurrentPlan | null>(null);
    const [autoRenewal, setAutoRenewal] = useState<AutoRenewalStatus | null>(null);
    const [walletBalance, setWalletBalance] = useState<number>(0);
    const [walletTxs, setWalletTxs] = useState<any[]>([]);
    const [voucherCode, setVoucherCode] = useState("");
    const [redeemingVoucher, setRedeemingVoucher] = useState(false);
    const [voucherPreview, setVoucherPreview] = useState<{
        valid: boolean;
        code: string;
        value: number;
        expires_at?: string;
        description?: string;
        status?: string;
    } | null>(null);
    const [previewingVoucher, setPreviewingVoucher] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [downloadingId, setDownloadingId] = useState<number | null>(null);
    const [walletTxFilter, setWalletTxFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");

    const filteredWalletTxs = useMemo(() => {
        if (walletTxFilter === "ALL") return walletTxs;
        return walletTxs.filter(t => t.type === walletTxFilter);
    }, [walletTxs, walletTxFilter]);

    const fetchWallet = async () => {
        try {
            const data = await api.get("/user/wallet-transactions");
            setWalletBalance(data.walletBalance ?? 0);
            setWalletTxs(data.transactions ?? []);
        } catch { /* non-fatal */ }
    };

    useEffect(() => {
        Promise.all([
            api.get("/referral/my-orders"),
            api.get("/user/current-plan"),
            api.get("/user/autorenewal-status").catch(() => null),
            api.get("/user/wallet-transactions").catch(() => null),
            api.get("/invoices/my").catch(() => null),
            api.get("/quotations/my").catch(() => null),
        ]).then(([ordersData, planData, arData, walletData, invoiceData, quoteData]) => {
            setOrders(ordersData.orders || []);
            setCurrentPlan(planData);
            setAutoRenewal(arData);
            if (walletData) {
                setWalletBalance(walletData.walletBalance ?? 0);
                setWalletTxs(walletData.transactions ?? []);
            }
            if (invoiceData) setInvoices(invoiceData.invoices || []);
            if (quoteData) setDueQuotes(quoteData.quotations || []);
        }).catch(() => {
            setOrders([]);
            setCurrentPlan({ hasPlan: false });
        }).finally(() => {
            setPageLoading(false);
        });
    }, []);

    const billingRecords: BillingRecord[] = useMemo(() => {
        const records: BillingRecord[] = [];
        const matchedOrderIds = new Set<number>();

        // 1. Process invoices
        invoices.forEach(inv => {
            if (inv.orderId) {
                matchedOrderIds.add(inv.orderId);
            }
            const matchingOrder = orders.find(o =>
                (inv.orderId && o.id === inv.orderId) ||
                (!inv.orderId && Math.abs(o.amount - (inv.totalAmount || 0)) < 1 &&
                 Math.abs(new Date(o.createdAt).getTime() - new Date(inv.invoiceDate || inv.createdAt).getTime()) < 86400000)
            );
            if (matchingOrder) {
                matchedOrderIds.add(matchingOrder.id);
            }

            records.push({
                id: `inv-${inv.id}`,
                orderId: inv.orderId || matchingOrder?.id,
                invoiceId: inv.id,
                number: inv.invoiceNumber || (matchingOrder ? `#${matchingOrder.id}` : `INV-${inv.id}`),
                date: inv.invoiceDate || inv.createdAt || matchingOrder?.createdAt || "",
                planName: inv.planName || matchingOrder?.planName || "Cloud Storage Plan",
                amount: Number(inv.totalAmount ?? matchingOrder?.amount ?? 0),
                status: inv.status || matchingOrder?.status || "PAID",
                gatewayTxId: matchingOrder?.gatewayTxId,
                hasPdf: !!inv.hasPdf,
                isHistorical: inv.source === "MANUAL",
                invoiceObj: inv,
            });
        });

        // 2. Add remaining orders that don't have matching invoices
        orders.forEach(order => {
            if (matchedOrderIds.has(order.id)) return;
            records.push({
                id: `order-${order.id}`,
                orderId: order.id,
                number: `#${order.id}`,
                date: order.createdAt,
                planName: order.planName || "Cloud Storage Plan",
                amount: order.amount,
                status: order.status,
                gatewayTxId: order.gatewayTxId,
                hasPdf: false,
                isHistorical: false,
            });
        });

        return records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [orders, invoices]);

    const [dueQuotes, setDueQuotes] = useState<DueQuote[]>([]);

    const refreshInvoices = async () => {
        const [data, qd] = await Promise.all([
            api.get("/invoices/my").catch(() => null),
            api.get("/quotations/my").catch(() => null),
        ]);
        if (data) setInvoices(data.invoices || []);
        if (qd) setDueQuotes(qd.quotations || []);
    };

    const openQuoteStep = (q: DueQuote) => {
        const link = q.paymentLink || q.quoteLink;
        try {
            navigate(new URL(link).pathname);
        } catch {
            window.location.assign(link);
        }
    };

    const handleDownloadInvoice = async (invoice: Invoice) => {
        setDownloadingId(invoice.id);
        try {
            const token = localStorage.getItem("token") || "";
            const base = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
            const res = await fetch(`${base}/invoices/download/${invoice.id}`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error("Download failed");
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `Invoice_${invoice.invoiceNumber}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        } catch {
            toast.error("Could not download the invoice PDF");
        } finally {
            setDownloadingId(null);
        }
    };

    const handleCheckVoucher = async () => {
        const clean = voucherCode.trim().toUpperCase();
        if (!clean) return toast.error("Enter a voucher code to preview");
        setPreviewingVoucher(true);
        setPreviewError(null);
        setVoucherPreview(null);
        try {
            const data = await api.get(`/user/preview-voucher?code=${encodeURIComponent(clean)}`);
            setVoucherPreview(data);
            toast.success(`Voucher verified: ₹${Number(data.value).toLocaleString("en-IN")}`);
        } catch (e: any) {
            const errMsg = e?.message || "Invalid or expired voucher code";
            setPreviewError(errMsg);
            toast.error(errMsg);
        } finally {
            setPreviewingVoucher(false);
        }
    };

    const handleRedeemVoucher = async (codeToRedeem?: string) => {
        const target = (codeToRedeem || voucherCode).trim().toUpperCase();
        if (!target) return toast.error("Enter a voucher code");
        setRedeemingVoucher(true);
        try {
            const res = await api.post("/user/redeem-voucher", { code: target });
            toast.success(`🎉 ₹${res.credited?.toLocaleString("en-IN")} credited to your wallet!`);
            setVoucherCode("");
            setVoucherPreview(null);
            setPreviewError(null);
            await fetchWallet();
        } catch (e: any) {
            toast.error(e?.message || "Invalid or expired voucher code");
        } finally {
            setRedeemingVoucher(false);
        }
    };

    return (
        <UserLayout>
            <div className="space-y-6">
                <h1 className="text-2xl font-bold text-foreground">Plan & Billing</h1>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Current Plan */}
                    <Card className="border-border shadow-sm relative overflow-hidden group">
                        <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                            <Zap className="w-24 h-24 text-primary" />
                        </div>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-primary">
                                <Zap className="w-5 h-5 fill-current" />
                                Current Plan
                            </CardTitle>
                            <CardDescription>Your active subscription details</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {pageLoading ? (
                                <div className="flex justify-center py-8">
                                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                                </div>
                            ) : currentPlan?.hasPlan ? (
                                <>
                                    <div className="flex items-baseline gap-1 mb-1">
                                        <span className="text-3xl font-bold text-foreground">{currentPlan.planName}</span>
                                    </div>
                                    <p className="text-sm text-muted-foreground mb-4 capitalize">
                                        {currentPlan.billingPeriod} billing
                                        {currentPlan.daysRemaining != null ? ` · ${currentPlan.daysRemaining} days remaining` : ""}
                                    </p>
                                    <Button onClick={() => navigate("/user/plans")} className="w-full bg-primary text-white hover:bg-primary-dim">
                                        View All Plans
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <div className="flex items-baseline gap-1 mb-4">
                                        <span className="text-3xl font-bold text-foreground">Starter</span>
                                        <span className="text-muted-foreground text-sm ml-1">Free</span>
                                    </div>
                                    <p className="text-sm text-muted-foreground mb-6">Upgrade to unlock more storage and advanced features.</p>
                                    <Button onClick={() => navigate("/user/plans")} className="w-full bg-primary text-white hover:bg-primary-dim">
                                        Upgrade Plan
                                    </Button>
                                </>
                            )}
                        </CardContent>
                    </Card>

                    {/* Auto-Renewal / Payment Info */}
                    <Card className="border-border shadow-sm">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-muted-foreground">
                                <CalendarClock className="w-5 h-5" />
                                Auto-Renewal
                            </CardTitle>
                            <CardDescription>Your subscription renewal details</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {pageLoading ? (
                                <div className="flex justify-center py-8">
                                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                                </div>
                            ) : currentPlan?.hasPlan && currentPlan.renewalDate ? (
                                <>
                                    <div className="p-4 rounded-lg border border-border bg-surface-2/50 space-y-1">
                                        <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Next Renewal</p>
                                        <p className="text-lg font-semibold text-foreground">
                                            {safeFormatDate(currentPlan.renewalDate)}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {safeDistanceToNow(currentPlan.renewalDate)}
                                        </p>
                                    </div>
                                    {autoRenewal && (
                                        <div className={`flex items-center gap-3 p-3 rounded-lg border ${
                                            autoRenewal.mandateStatus === "active"
                                                ? "bg-success/5 border-success/20"
                                                : autoRenewal.mandateStatus === "pending"
                                                ? "bg-warning/5 border-warning/20"
                                                : "bg-muted/30 border-border"
                                        }`}>
                                            {autoRenewal.mandateStatus === "active" ? (
                                                <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                                            ) : autoRenewal.mandateStatus === "pending" ? (
                                                <Clock className="w-4 h-4 text-warning shrink-0" />
                                            ) : (
                                                <CalendarClock className="w-4 h-4 text-muted-foreground shrink-0" />
                                            )}
                                            <p className="text-xs text-muted-foreground">
                                                Auto-renewal:{" "}
                                                <span className="font-semibold text-foreground">
                                                    {autoRenewal.mandateStatus === "active" ? "Enabled" : autoRenewal.mandateStatus === "pending" ? "Pending setup" : "Not set up"}
                                                </span>
                                            </p>
                                        </div>
                                    )}
                                    <div className="flex items-start gap-3 p-3 rounded-lg bg-surface-2/50 border border-border">
                                        <ShieldCheck className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                        <p className="text-xs text-muted-foreground">
                                            Payments are processed securely by <span className="font-semibold text-foreground">Zoho Payments</span>. We never store your card details.
                                        </p>
                                    </div>
                                </>
                            ) : (
                                <div className="flex flex-col items-center gap-2 py-8 text-center">
                                    <CalendarClock className="w-8 h-8 text-muted-foreground" />
                                    <p className="text-sm text-muted-foreground">No active subscription.</p>
                                    <div className="flex items-start gap-3 p-3 rounded-lg bg-surface-2/50 border border-border mt-2 text-left">
                                        <ShieldCheck className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                        <p className="text-xs text-muted-foreground">
                                            Payments are processed securely by <span className="font-semibold text-foreground">Zoho Payments</span>. We never store your card details.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {/* Wallet Credits */}
                <Card className="border-border shadow-sm">
                    <CardHeader>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div>
                                <CardTitle className="flex items-center gap-2">
                                    <Wallet className="w-5 h-5 text-primary" />
                                    Customer Wallet
                                </CardTitle>
                                <CardDescription>Your prepaid voucher credits & referral balance for plan purchases and renewals</CardDescription>
                            </div>
                            <Badge variant="outline" className="w-fit text-xs text-muted-foreground border-border font-normal">
                                Valid 24 months from credit
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        {isAlsoDistributor && (
                            <div className="p-3.5 rounded-lg border border-primary/20 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                                <div className="space-y-0.5">
                                    <p className="font-semibold text-foreground flex items-center gap-1.5">
                                        <ArrowRightLeft className="w-3.5 h-3.5 text-primary" />
                                        Distributor Partner Account Detected
                                    </p>
                                    <p className="text-muted-foreground">
                                        Your distributor commissions and withdrawal requests are tracked separately in your Distributor Wallet. The balance below is your personal customer credits for Cloud Storage plans.
                                    </p>
                                </div>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => switchToDistributor("/distributor/wallet")}
                                    className="shrink-0 text-xs h-8 border-primary/30 text-primary hover:bg-primary/10"
                                >
                                    Open Distributor Wallet
                                </Button>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="sm:col-span-1 p-4 rounded-lg bg-primary/5 border border-primary/20 flex flex-col justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Available Credits</p>
                                    <p className="text-3xl font-bold text-primary mt-1">₹{Number(walletBalance || 0).toLocaleString("en-IN")}</p>
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-3">
                                    Auto-applied at checkout. Remaining balance stays in your wallet for future purchases.
                                </p>
                            </div>

                            <div className="sm:col-span-2 p-4 rounded-lg border border-border bg-surface-2/40 flex flex-col justify-between space-y-3">
                                <div>
                                    <p className="text-xs font-semibold text-foreground flex items-center gap-1">
                                        <Tag className="w-3.5 h-3.5 text-primary" />
                                        Prepaid Voucher
                                    </p>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        Enter your voucher code to view its details and redeem credits to your customer wallet.
                                    </p>
                                </div>
                                <div className="flex gap-2">
                                    <Input
                                        placeholder="Enter voucher code (e.g. QA-WALLET-2000)"
                                        value={voucherCode}
                                        onChange={e => {
                                            setVoucherCode(e.target.value.toUpperCase());
                                            if (voucherPreview) setVoucherPreview(null);
                                            if (previewError) setPreviewError(null);
                                        }}
                                        className="font-mono uppercase text-sm bg-background flex-1"
                                        onKeyDown={e => e.key === "Enter" && handleCheckVoucher()}
                                    />
                                    <Button
                                        type="button"
                                        onClick={handleCheckVoucher}
                                        disabled={previewingVoucher || !voucherCode.trim()}
                                        className="shrink-0 bg-primary text-white hover:bg-primary-dim text-xs h-10 px-4 gap-1.5 font-semibold"
                                    >
                                        {previewingVoucher ? <Loader2 className="w-4 h-4 animate-spin" /> : <Tag className="w-3.5 h-3.5" />}
                                        {previewingVoucher ? "Checking..." : "Verify Voucher"}
                                    </Button>
                                </div>

                                {/* Voucher Preview Card */}
                                {voucherPreview && (
                                    <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 space-y-2.5">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                                <Sparkles className="w-3.5 h-3.5" />
                                                Verified Voucher
                                            </span>
                                            <Badge className="bg-emerald-600 text-white text-[10px] font-semibold py-0.5">
                                                Active & Valid
                                            </Badge>
                                        </div>
                                        <div className="flex items-baseline justify-between border-y border-emerald-500/20 py-2">
                                            <div>
                                                <p className="font-mono text-sm font-bold text-foreground">{voucherPreview.code}</p>
                                                <p className="text-[11px] text-muted-foreground">{voucherPreview.description || "Prepaid Account Credit"}</p>
                                            </div>
                                            <div className="text-right">
                                                <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                                                    ₹{Number(voucherPreview.value).toLocaleString("en-IN")}
                                                </span>
                                            </div>
                                        </div>
                                        {voucherPreview.expires_at && (
                                            <p className="text-[11px] text-muted-foreground">
                                                Valid until: <span className="font-medium text-foreground">{safeFormatDate(voucherPreview.expires_at)}</span>
                                            </p>
                                        )}
                                        <div className="flex gap-2 pt-1">
                                            <Button
                                                type="button"
                                                onClick={() => handleRedeemVoucher(voucherPreview.code)}
                                                disabled={redeemingVoucher}
                                                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs h-8 gap-1.5"
                                            >
                                                {redeemingVoucher ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                                Redeem ₹{Number(voucherPreview.value).toLocaleString("en-IN")} to Wallet
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                onClick={() => setVoucherPreview(null)}
                                                className="text-xs h-8 text-muted-foreground"
                                            >
                                                Dismiss
                                            </Button>
                                        </div>
                                    </div>
                                )}

                                {previewError && (
                                    <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/5 flex items-center justify-between text-xs text-destructive">
                                        <div className="flex items-center gap-1.5">
                                            <AlertCircle className="w-4 h-4 shrink-0" />
                                            <span>{previewError}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setPreviewError(null)}
                                            className="text-[11px] underline opacity-80 hover:opacity-100"
                                        >
                                            Dismiss
                                        </button>
                                    </div>
                                )}

                                <p className="text-[11px] text-muted-foreground">
                                    Have a checkout discount code? Apply promo coupons directly in the checkout payment drawer instead.
                                </p>
                            </div>
                        </div>

                        {/* Transaction history */}
                        <div className="space-y-3 pt-2">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border pb-2">
                                <h3 className="text-sm font-semibold text-foreground">Transaction Ledger</h3>
                                <div className="flex items-center gap-1 text-xs">
                                    <button
                                        type="button"
                                        onClick={() => setWalletTxFilter("ALL")}
                                        className={`px-2.5 py-1 rounded-md transition-colors ${walletTxFilter === "ALL" ? "bg-primary text-white font-medium" : "text-muted-foreground hover:bg-muted"}`}
                                    >
                                        All ({walletTxs.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setWalletTxFilter("CREDIT")}
                                        className={`px-2.5 py-1 rounded-md transition-colors ${walletTxFilter === "CREDIT" ? "bg-primary text-white font-medium" : "text-muted-foreground hover:bg-muted"}`}
                                    >
                                        Credits ({walletTxs.filter(t => t.type === "CREDIT").length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setWalletTxFilter("DEBIT")}
                                        className={`px-2.5 py-1 rounded-md transition-colors ${walletTxFilter === "DEBIT" ? "bg-primary text-white font-medium" : "text-muted-foreground hover:bg-muted"}`}
                                    >
                                        Debits ({walletTxs.filter(t => t.type === "DEBIT").length})
                                    </button>
                                </div>
                            </div>

                            {filteredWalletTxs.length === 0 ? (
                                <div className="text-center py-8 text-xs text-muted-foreground border border-dashed border-border rounded-lg">
                                    No {walletTxFilter !== "ALL" ? walletTxFilter.toLowerCase() + " " : ""}transactions recorded yet.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="w-[130px]">Date</TableHead>
                                                <TableHead>Source / Type</TableHead>
                                                <TableHead>Description</TableHead>
                                                <TableHead>Credit Expiry</TableHead>
                                                <TableHead className="text-right">Amount</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {filteredWalletTxs.slice(0, 25).map((tx: any) => (
                                                <TableRow key={tx.id}>
                                                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                                        {safeFormatDate(tx.createdAt)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <Badge
                                                                variant="outline"
                                                                className={`text-[10px] uppercase font-semibold ${
                                                                    tx.type === "CREDIT"
                                                                        ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5"
                                                                        : "border-slate-500/30 text-muted-foreground bg-muted/40"
                                                                }`}
                                                            >
                                                                {tx.type}
                                                            </Badge>
                                                            <span className="text-xs text-muted-foreground font-mono">
                                                                {tx.source || "WALLET"}
                                                            </span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-xs text-foreground max-w-[240px]">
                                                        <div className="truncate" title={tx.description || tx.source}>
                                                            {tx.description || tx.source}
                                                        </div>
                                                        {tx.orderId && (
                                                            <span className="text-[10px] text-muted-foreground font-mono">
                                                                Ref Order #{tx.orderId}
                                                            </span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                                        {tx.type === "CREDIT" && tx.expires_at ? (
                                                            safeFormatDate(tx.expires_at)
                                                        ) : (
                                                            <span className="text-muted-foreground/60">—</span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-right font-semibold text-sm whitespace-nowrap">
                                                        <span className={tx.type === "CREDIT" ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"}>
                                                            {tx.type === "CREDIT" ? (
                                                                <TrendingUp className="inline w-3.5 h-3.5 mr-1" />
                                                            ) : (
                                                                <TrendingDown className="inline w-3.5 h-3.5 mr-1 text-muted-foreground" />
                                                            )}
                                                            {tx.type === "CREDIT" ? "+" : "−"}₹{Number(tx.amount).toLocaleString("en-IN")}
                                                        </span>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Payments due (approved quotations). The invoice is generated after payment. */}
                {dueQuotes.length > 0 && (
                    <Card className="border-amber-500/40 shadow-sm">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Wallet className="w-5 h-5 text-amber-600" />
                                Payment Due
                            </CardTitle>
                            <CardDescription>Approved quotations awaiting payment. Your GST invoice is issued as soon as you pay.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {dueQuotes.map(q => (
                                <div key={q.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border bg-muted/30">
                                    <div className="min-w-0">
                                        <div className="font-mono text-sm font-semibold">{q.quoteNumber}</div>
                                        <div className="text-xs text-muted-foreground truncate">
                                            {q.planName || "Cloud Storage"} · {q.kind === "PENDING_YEAR" ? `Year ${q.periodYear}` : `Renewal ${safeFormatDate(q.renewalDate || "")}`}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="font-semibold">₹{Number(q.totalAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                                        <Button
                                            size="sm"
                                            className="gap-1 h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                            onClick={() => openQuoteStep(q)}
                                        >
                                            <Wallet className="w-3 h-3" />
                                            Pay Now
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                )}

                {/* Invoices (Merged Unified Card) */}
                <Card className="border-border shadow-sm" id="transactions">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <ReceiptText className="w-5 h-5 text-primary" />
                            Transaction History & Invoices
                        </CardTitle>
                        <CardDescription>View your complete billing records, transaction status, and download official GST tax invoices</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {pageLoading ? (
                            <div className="flex justify-center py-8">
                                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                            </div>
                        ) : billingRecords.length === 0 ? (
                            <div className="flex flex-col items-center gap-2 py-10 text-center">
                                <FileText className="w-8 h-8 text-muted-foreground" />
                                <p className="text-sm text-muted-foreground">No invoices yet.</p>
                            </div>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Invoice #</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Plan</TableHead>
                                        <TableHead>Amount</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Transaction Ref</TableHead>
                                        <TableHead className="text-right">Invoice</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {billingRecords.map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell className="font-mono text-sm text-foreground">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span>{item.number}</span>
                                                    {item.isHistorical && (
                                                        <Badge variant="secondary" className="text-[10px] py-0 px-1.5 bg-muted text-muted-foreground">
                                                            Historical
                                                        </Badge>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground">
                                                {safeFormatDate(item.date)}
                                            </TableCell>
                                            <TableCell className="text-xs text-foreground max-w-[150px] truncate">
                                                {item.planName || "—"}
                                            </TableCell>
                                            <TableCell className="font-semibold text-sm">
                                                {item.amount != null
                                                    ? `₹${Number(item.amount).toLocaleString("en-IN")}`
                                                    : "—"}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="secondary" className={
                                                    item.status === "PAID" ? "bg-success/10 text-success" :
                                                    item.status === "CANCELLED" ? "bg-destructive/10 text-destructive" :
                                                    "bg-muted text-muted-foreground"
                                                }>
                                                    {item.status}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-xs font-mono text-muted-foreground truncate max-w-[120px]">
                                                {item.gatewayTxId || "—"}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {item.hasPdf && item.invoiceObj ? (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="gap-1 h-8 text-xs"
                                                        disabled={downloadingId === item.invoiceId}
                                                        onClick={() => handleDownloadInvoice(item.invoiceObj!)}
                                                    >
                                                        {downloadingId === item.invoiceId
                                                            ? <Loader2 className="w-3 h-3 animate-spin" />
                                                            : <Download className="w-3 h-3" />}
                                                        Invoice PDF
                                                    </Button>
                                                ) : item.status === "PAID" ? (
                                                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Paid</span>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">—</span>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>
            </div>
        </UserLayout>
    );
}
