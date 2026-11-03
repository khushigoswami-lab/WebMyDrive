import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
    CreditCard, CheckCircle, Clock, XCircle, Building, Banknote,
    Upload, FileText, Info, Edit3, CheckCheck, Loader2, AlertCircle
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle,
    DialogDescription, DialogFooter
} from "@/components/ui/dialog";
import DistributorLayout from "@/components/distributor/DistributorLayout";
import { toast } from "sonner";
import { api, getApiUrl } from "@/lib/api";

const statusConfig: Record<string, { label: string; icon: any; cls: string; bg: string }> = {
    completed: { label: "Completed", icon: CheckCircle, cls: "text-success", bg: "bg-success/10 text-success border-success/30" },
    approved:  { label: "Approved",  icon: CheckCircle, cls: "text-success", bg: "bg-success/10 text-success border-success/30" },
    paid:      { label: "Paid",      icon: CheckCircle, cls: "text-success", bg: "bg-success/10 text-success border-success/30" },
    pending:   { label: "Pending",   icon: Clock, cls: "text-warning", bg: "bg-warning/10 text-warning border-warning/30" },
    rejected:  { label: "Rejected",  icon: XCircle, cls: "text-danger", bg: "bg-danger/10 text-danger border-danger/30" },
    failed:    { label: "Failed",    icon: XCircle, cls: "text-danger", bg: "bg-danger/10 text-danger border-danger/30" },
};

type BankDetails = {
    bankAccountHolder: string;
    bankName: string;
    bankAccountNumber: string;
    bankIfscCode: string;
    bankAccountType: "SAVINGS" | "CURRENT";
    upiId: string;
};

export default function DistributorPayouts() {
    const [showForm, setShowForm] = useState(false);
    const [amount, setAmount] = useState("");
    const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [payouts, setPayouts] = useState<any[]>([]);
    const [availableBalance, setAvailableBalance] = useState(0);
    const [payoutConfig, setPayoutConfig] = useState<{ tdsEnabled: boolean; tdsRate: number; minPayoutAmount: number }>(
        { tdsEnabled: false, tdsRate: 10, minPayoutAmount: 5000 }
    );

    // Bank Account state
    const [bankInfo, setBankInfo] = useState<BankDetails | null>(null);
    const [showBankModal, setShowBankModal] = useState(false);
    const [bankForm, setBankForm] = useState<BankDetails & { confirmAccountNumber: string }>({
        bankAccountHolder: "",
        bankName: "",
        bankAccountNumber: "",
        confirmAccountNumber: "",
        bankIfscCode: "",
        bankAccountType: "SAVINGS",
        upiId: "",
    });
    const [savingBank, setSavingBank] = useState(false);

    const invoiceInputRef = useRef<HTMLInputElement>(null);

    const loadData = () => {
        Promise.all([
            api.get("/distributor/dashboard"),
            api.get("/distributor/payouts")
        ])
            .then(([dash, payData]) => {
                if (dash?.distributor) {
                    setAvailableBalance(Number(dash.distributor.walletBalance) || 0);
                    const d = dash.distributor;
                    if (d.bankName || d.bankAccountNumber || d.bankAccountHolder) {
                        const bData: BankDetails = {
                            bankAccountHolder: d.bankAccountHolder || "",
                            bankName: d.bankName || "",
                            bankAccountNumber: d.bankAccountNumber || "",
                            bankIfscCode: d.bankIfscCode || "",
                            bankAccountType: d.bankAccountType === "CURRENT" ? "CURRENT" : "SAVINGS",
                            upiId: d.upiId || "",
                        };
                        setBankInfo(bData);
                        setBankForm({ ...bData, confirmAccountNumber: bData.bankAccountNumber });
                    }
                }
                if (dash?.payoutConfig) setPayoutConfig(dash.payoutConfig);
                const rawList = payData?.payouts ?? [];
                setPayouts(Array.isArray(rawList) ? rawList : []);
            })
            .catch(console.error);
    };

    useEffect(() => {
        loadData();
    }, []);

    const minPayout = payoutConfig.minPayoutAmount ?? 5000;

    const handleOpenBankModal = () => {
        if (bankInfo) {
            setBankForm({
                ...bankInfo,
                confirmAccountNumber: bankInfo.bankAccountNumber,
            });
        }
        setShowBankModal(true);
    };

    const handleSaveBankDetails = async (e: React.FormEvent) => {
        e.preventDefault();
        const holder = bankForm.bankAccountHolder.trim();
        const bName = bankForm.bankName.trim();
        const accNum = bankForm.bankAccountNumber.trim();
        const confAcc = bankForm.confirmAccountNumber.trim();
        const ifsc = bankForm.bankIfscCode.trim().toUpperCase();

        if (!holder) { toast.error("Account holder name is required."); return; }
        if (!bName) { toast.error("Bank name is required."); return; }
        if (!accNum) { toast.error("Account number is required."); return; }
        if (accNum !== confAcc) { toast.error("Account numbers do not match."); return; }
        if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
            toast.error("Please enter a valid 11-digit IFSC code (e.g. HDFC0001234).");
            return;
        }

        setSavingBank(true);
        try {
            await api.post("/distributor/settings", {
                bankAccountHolder: holder,
                bankName: bName,
                bankAccountNumber: accNum,
                bankIfscCode: ifsc,
                bankAccountType: bankForm.bankAccountType,
                upiId: bankForm.upiId.trim() || null,
            });

            const updated: BankDetails = {
                bankAccountHolder: holder,
                bankName: bName,
                bankAccountNumber: accNum,
                bankIfscCode: ifsc,
                bankAccountType: bankForm.bankAccountType,
                upiId: bankForm.upiId.trim(),
            };
            setBankInfo(updated);
            setShowBankModal(false);
            toast.success("Bank account updated successfully!");
        } catch (err: any) {
            toast.error(err.message || "Failed to update bank account details.");
        } finally {
            setSavingBank(false);
        }
    };

    const handleRequest = async () => {
        const amt = parseFloat(amount);
        if (!amt || amt < minPayout) { toast.error(`Minimum payout is ₹${minPayout.toLocaleString()}`); return; }
        if (amt > availableBalance) { toast.error(`Exceeds available balance of ₹${availableBalance.toLocaleString()}`); return; }
        if (!bankInfo || !bankInfo.bankAccountNumber) {
            toast.error("Please add and register your bank account details before requesting a payout.");
            setShowBankModal(true);
            return;
        }
        if (!invoiceFile) { toast.error("Please upload your invoice PDF."); return; }
        if (invoiceFile.size > 5 * 1024 * 1024) { toast.error("Invoice must be 5 MB or less."); return; }

        setSubmitting(true);
        try {
            const fd = new FormData();
            fd.append("amount", String(amt));
            fd.append("invoiceFile", invoiceFile);
            const token = localStorage.getItem("token") || "";
            const res = await fetch(getApiUrl("/distributor/request-payout"), {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: fd,
            });
            const result = await res.json();
            if (result.success) {
                toast.success(`Payout request for ₹${amt.toLocaleString()} submitted!`);
                setShowForm(false);
                setAmount("");
                setInvoiceFile(null);
                setAvailableBalance(prev => prev - amt);
                setPayouts(prev => [{
                    id: `PAY-NEW`,
                    date: new Date().toLocaleDateString(),
                    amount: `₹${amt.toLocaleString()}`,
                    method: "Bank Transfer",
                    status: "pending",
                    utrNumber: null
                }, ...prev]);
            } else {
                toast.error(result.error || "Payout failed");
            }
        } catch {
            toast.error("Error submitting request");
        } finally {
            setSubmitting(false);
        }
    };

    const tdsAmount = payoutConfig.tdsEnabled ? Math.round(parseFloat(amount || "0") * payoutConfig.tdsRate / 100) : 0;
    const netAmount = parseFloat(amount || "0") - tdsAmount;

    const totalPaid = payouts
        .filter(p => ["completed", "approved", "paid"].includes(String(p?.status || "").toLowerCase()))
        .reduce((s, p) => {
            const rawAmt = p?.amount;
            const val = typeof rawAmt === "number" ? rawAmt : parseFloat(String(rawAmt || 0).replace(/[^0-9.-]/g, ""));
            return s + (isNaN(val) ? 0 : Math.abs(val));
        }, 0);

    return (
        <DistributorLayout>
            <div className="space-y-8">
                <div className="flex items-center justify-between flex-wrap gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
                            <CreditCard className="w-6 h-6 text-primary" /> Payouts & Banking
                        </h1>
                        <p className="text-muted-foreground text-sm mt-1">
                            Your payout history, registered bank account, and withdrawal requests.
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button variant="outline" className="gap-2" onClick={handleOpenBankModal}>
                            <Building className="w-4 h-4 text-primary" />
                            {bankInfo ? "Change Bank Account" : "Add Bank Account"}
                        </Button>
                        <Button className="bg-primary hover:bg-primary/90 gap-2" onClick={() => setShowForm(v => !v)}>
                            <Banknote className="w-4 h-4" /> Request Payout
                        </Button>
                    </div>
                </div>

                {/* Registered Bank Account Banner Card */}
                <Card className="border-border shadow-sm bg-gradient-to-r from-card to-surface-2">
                    <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
                        <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                                <Building className="w-4 h-4" />
                            </div>
                            <div>
                                <CardTitle className="text-base">Registered Payout Bank Account</CardTitle>
                                <CardDescription className="text-xs">
                                    Approved commissions and withdrawals are credited directly to this account.
                                </CardDescription>
                            </div>
                        </div>
                        <Button size="sm" variant="outline" className="gap-1.5 shrink-0" onClick={handleOpenBankModal}>
                            <Edit3 className="w-3.5 h-3.5 text-primary" />
                            {bankInfo ? "Change Account" : "Setup Account"}
                        </Button>
                    </CardHeader>
                    <CardContent>
                        {bankInfo && bankInfo.bankAccountNumber ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
                                <div className="p-3 rounded-lg bg-surface-2 border border-border">
                                    <p className="text-[10px] uppercase font-semibold text-muted-foreground">Account Holder</p>
                                    <p className="text-sm font-bold text-foreground mt-0.5 truncate">{bankInfo.bankAccountHolder || "—"}</p>
                                </div>
                                <div className="p-3 rounded-lg bg-surface-2 border border-border">
                                    <p className="text-[10px] uppercase font-semibold text-muted-foreground">Bank Name</p>
                                    <p className="text-sm font-bold text-foreground mt-0.5 truncate">{bankInfo.bankName || "—"}</p>
                                </div>
                                <div className="p-3 rounded-lg bg-surface-2 border border-border">
                                    <p className="text-[10px] uppercase font-semibold text-muted-foreground">Account Number</p>
                                    <p className="text-sm font-mono font-bold text-foreground mt-0.5">
                                        •••• {bankInfo.bankAccountNumber.slice(-4)}
                                    </p>
                                </div>
                                <div className="p-3 rounded-lg bg-surface-2 border border-border">
                                    <p className="text-[10px] uppercase font-semibold text-muted-foreground">IFSC Code</p>
                                    <p className="text-sm font-mono font-bold text-primary mt-0.5">{bankInfo.bankIfscCode || "—"}</p>
                                </div>
                                <div className="p-3 rounded-lg bg-surface-2 border border-border">
                                    <p className="text-[10px] uppercase font-semibold text-muted-foreground">Account Type</p>
                                    <p className="text-sm font-bold text-foreground mt-0.5 capitalize">{bankInfo.bankAccountType || "Savings"}</p>
                                </div>
                                <div className="p-3 rounded-lg bg-surface-2 border border-border">
                                    <p className="text-[10px] uppercase font-semibold text-muted-foreground">UPI ID</p>
                                    <p className="text-sm font-mono font-bold text-foreground mt-0.5 truncate">{bankInfo.upiId || "Not set"}</p>
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400">
                                <div className="flex items-center gap-3">
                                    <AlertCircle className="w-5 h-5 shrink-0" />
                                    <div>
                                        <p className="text-sm font-semibold">No bank account linked</p>
                                        <p className="text-xs opacity-90">Please link your bank account to enable direct payout transfers.</p>
                                    </div>
                                </div>
                                <Button size="sm" className="bg-amber-600 hover:bg-amber-700 text-white" onClick={handleOpenBankModal}>
                                    Link Bank Account
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Stats */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {[
                        { label: "Total Paid Out", value: `₹${totalPaid.toLocaleString()}`, icon: CheckCircle, color: "text-success", bg: "bg-success/10" },
                        { label: "Available to Request", value: `₹${availableBalance.toLocaleString()}`, icon: Clock, color: "text-warning", bg: "bg-warning/10" },
                        { label: "Min Payout Threshold", value: `₹${minPayout.toLocaleString()}`, icon: CreditCard, color: "text-primary", bg: "bg-primary/10" },
                    ].map((s, i) => (
                        <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
                            <Card className="border-border">
                                <CardContent className="p-5 flex items-center gap-4">
                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${s.bg}`}>
                                        <s.icon className={`w-5 h-5 ${s.color}`} />
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted-foreground">{s.label}</p>
                                        <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                                    </div>
                                </CardContent>
                            </Card>
                        </motion.div>
                    ))}
                </div>

                {/* Request Form (collapsible) */}
                {showForm && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}>
                        <Card className="border-primary/30 bg-primary/5">
                            <CardHeader>
                                <CardTitle>New Payout Request</CardTitle>
                                <CardDescription>
                                    Minimum ₹{minPayout.toLocaleString()} · Processes within 2–3 business days to your registered bank account.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label>Payout Bank Account</Label>
                                            <button
                                                type="button"
                                                onClick={handleOpenBankModal}
                                                className="text-xs text-primary hover:underline font-semibold"
                                            >
                                                Change Account
                                            </button>
                                        </div>
                                        <div className="flex items-center justify-between h-10 px-3 rounded-md border border-border bg-surface-2 text-sm text-foreground">
                                            <div className="flex items-center gap-2 truncate">
                                                <Building className="w-4 h-4 text-primary shrink-0" />
                                                <span className="truncate">
                                                    {bankInfo?.bankName ? `${bankInfo.bankName} (****${(bankInfo.bankAccountNumber || "").slice(-4)})` : "No bank account on file"}
                                                </span>
                                            </div>
                                            {bankInfo?.bankIfscCode && (
                                                <span className="text-xs font-mono text-muted-foreground shrink-0">{bankInfo.bankIfscCode}</span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="payamt">Amount (₹)</Label>
                                        <Input
                                            id="payamt"
                                            type="number"
                                            min={minPayout}
                                            max={availableBalance}
                                            placeholder={`e.g. ${minPayout}`}
                                            value={amount}
                                            onChange={e => setAmount(e.target.value)}
                                            className="bg-surface-2 border-border"
                                        />
                                        <p className="text-xs text-muted-foreground">Available: ₹{availableBalance.toLocaleString()}</p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Invoice (PDF, required)</Label>
                                        <label className="flex h-10 items-center gap-2 rounded-md border border-dashed border-border px-3 text-sm text-muted-foreground cursor-pointer hover:border-primary hover:text-primary transition-colors bg-surface-2">
                                            {invoiceFile ? <FileText className="w-4 h-4 shrink-0 text-primary" /> : <Upload className="w-4 h-4 shrink-0" />}
                                            <span className="truncate">{invoiceFile ? invoiceFile.name : "Upload invoice PDF"}</span>
                                            <input
                                                ref={invoiceInputRef}
                                                type="file"
                                                accept="application/pdf"
                                                className="hidden"
                                                onChange={e => setInvoiceFile(e.target.files?.[0] ?? null)}
                                            />
                                        </label>
                                    </div>
                                </div>

                                {/* TDS Breakdown */}
                                {payoutConfig.tdsEnabled && parseFloat(amount) > 0 && (
                                    <div className="flex items-start gap-2 p-3 rounded-lg bg-warning/10 border border-warning/30 text-sm">
                                        <Info className="w-4 h-4 text-warning mt-0.5 shrink-0" />
                                        <div className="space-y-1">
                                            <p className="font-semibold text-foreground">TDS Deduction (Sec 194J — {payoutConfig.tdsRate}%)</p>
                                            <p className="text-muted-foreground">Gross: ₹{parseFloat(amount).toLocaleString()} &nbsp;–&nbsp; TDS: ₹{tdsAmount.toLocaleString()} &nbsp;=&nbsp; <span className="font-bold text-foreground">Net: ₹{netAmount.toLocaleString()}</span></p>
                                        </div>
                                    </div>
                                )}

                                <div className="flex gap-2 justify-end">
                                    <Button variant="outline" onClick={() => { setShowForm(false); setInvoiceFile(null); }}>Cancel</Button>
                                    <Button className="bg-success hover:bg-success/90 text-white gap-2" onClick={handleRequest} disabled={submitting}>
                                        {submitting ? "Submitting..." : "Confirm Request"}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                )}

                {/* Payout History */}
                <Card className="border-border">
                    <CardHeader>
                        <CardTitle>Payout History</CardTitle>
                        <CardDescription>All previous payout transactions</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-surface-2 hover:bg-surface-2">
                                    <TableHead>Payout ID</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Method</TableHead>
                                    <TableHead>UTR / Ref</TableHead>
                                    <TableHead>Amount</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {payouts.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">No payout records found</TableCell>
                                    </TableRow>
                                ) : payouts.map(p => {
                                    const cfg = statusConfig[p.status?.toLowerCase()] ?? statusConfig.pending;
                                    const Icon = cfg.icon;
                                    return (
                                        <TableRow key={p.id} className="hover:bg-muted/30">
                                            <TableCell className="font-mono text-xs font-semibold">{p.id}</TableCell>
                                            <TableCell className="text-sm">{p.date}</TableCell>
                                            <TableCell className="text-sm">{p.method}</TableCell>
                                            <TableCell className="font-mono text-xs">{p.utrNumber || "—"}</TableCell>
                                            <TableCell className="text-sm font-semibold">{p.amount}</TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={`gap-1 ${cfg.bg}`}>
                                                    <Icon className="w-3 h-3" />
                                                    {cfg.label}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                {p.invoiceUrl && (
                                                    <Button size="sm" variant="ghost" className="gap-1 text-xs" asChild>
                                                        <a href={p.invoiceUrl} download>
                                                            <FileText className="w-3.5 h-3.5" /> Invoice
                                                        </a>
                                                    </Button>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            {/* Change / Update Bank Account Dialog */}
            <Dialog open={showBankModal} onOpenChange={setShowBankModal}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <div className="flex items-center gap-2">
                            <Building className="w-5 h-5 text-primary" />
                            <DialogTitle>
                                {bankInfo?.bankAccountNumber ? "Change Payout Bank Account" : "Add Payout Bank Account"}
                            </DialogTitle>
                        </div>
                        <DialogDescription>
                            Enter your registered Indian bank account details for direct commission withdrawals.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSaveBankDetails} className="space-y-4 pt-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="holderName">Account Holder Name *</Label>
                            <Input
                                id="holderName"
                                placeholder="e.g. Rahul Sharma or Company Pvt Ltd"
                                value={bankForm.bankAccountHolder}
                                onChange={e => setBankForm(prev => ({ ...prev, bankAccountHolder: e.target.value }))}
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="bName">Bank Name *</Label>
                            <Input
                                id="bName"
                                placeholder="e.g. HDFC Bank, ICICI Bank, SBI"
                                value={bankForm.bankName}
                                onChange={e => setBankForm(prev => ({ ...prev, bankName: e.target.value }))}
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="accNo">Account Number *</Label>
                            <Input
                                id="accNo"
                                type="password"
                                placeholder="Enter bank account number"
                                value={bankForm.bankAccountNumber}
                                onChange={e => setBankForm(prev => ({ ...prev, bankAccountNumber: e.target.value }))}
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="confAccNo">Confirm Account Number *</Label>
                            <Input
                                id="confAccNo"
                                placeholder="Re-enter bank account number"
                                value={bankForm.confirmAccountNumber}
                                onChange={e => setBankForm(prev => ({ ...prev, confirmAccountNumber: e.target.value }))}
                                required
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="ifsc">IFSC Code *</Label>
                                <Input
                                    id="ifsc"
                                    placeholder="e.g. HDFC0001234"
                                    value={bankForm.bankIfscCode}
                                    onChange={e => setBankForm(prev => ({ ...prev, bankIfscCode: e.target.value.toUpperCase() }))}
                                    maxLength={11}
                                    className="font-mono uppercase"
                                    required
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="accType">Account Type</Label>
                                <select
                                    id="accType"
                                    value={bankForm.bankAccountType}
                                    onChange={e => setBankForm(prev => ({ ...prev, bankAccountType: e.target.value as any }))}
                                    className="w-full h-10 px-3 rounded-md border border-border bg-background text-sm font-medium focus:ring-1 focus:ring-primary"
                                >
                                    <option value="SAVINGS">Savings</option>
                                    <option value="CURRENT">Current</option>
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="upi">UPI ID (Optional)</Label>
                            <Input
                                id="upi"
                                placeholder="e.g. mobile@upi or name@okhdfcbank"
                                value={bankForm.upiId}
                                onChange={e => setBankForm(prev => ({ ...prev, upiId: e.target.value }))}
                            />
                        </div>

                        <DialogFooter className="pt-3">
                            <Button type="button" variant="outline" onClick={() => setShowBankModal(false)} disabled={savingBank}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={savingBank} className="gap-2">
                                {savingBank ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}
                                Save Bank Account
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </DistributorLayout>
    );
}
