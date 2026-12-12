import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
    Wallet, ArrowUpRight, ArrowDownLeft, Clock, ShieldCheck,
    Download, Pencil, Loader2, Building2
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
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import DistributorLayout from "@/components/distributor/DistributorLayout";
import { api } from "@/lib/api";

const pendingCredits: any[] = [];

export default function DistributorWallet() {
    const [withdrawAmt, setWithdrawAmt] = useState("");
    const [withdrawing, setWithdrawing] = useState(false);
    const [walletTx, setWalletTx] = useState<any[]>([]);
    const [balance, setBalance] = useState(0);

    // Bank Account details
    const [bankInfo, setBankInfo] = useState<{
        bankAccountHolder?: string;
        bankName?: string;
        bankAccountNumber?: string;
        bankIfscCode?: string;
        bankAccountType?: string;
        upiId?: string;
    } | null>(null);

    const [editBankOpen, setEditBankOpen] = useState(false);
    const [bankForm, setBankForm] = useState({
        bankAccountHolder: "",
        bankName: "",
        bankAccountNumber: "",
        bankAccountNumberConfirm: "",
        bankIfscCode: "",
        bankAccountType: "SAVINGS",
        upiId: "",
    });
    const [savingBank, setSavingBank] = useState(false);

    useEffect(() => {
        Promise.all([
            api.get("/distributor/dashboard"),
            api.get("/distributor/wallet")
        ])
            .then(([dash, wallet]) => {
                if (dash?.distributor) {
                    const d = dash.distributor;
                    setBalance(Number(d.walletBalance) || 0);
                    if (d.bankName || d.bankAccountNumber) {
                        setBankInfo({
                            bankAccountHolder: d.bankAccountHolder || "",
                            bankName: d.bankName || "",
                            bankAccountNumber: d.bankAccountNumber || "",
                            bankIfscCode: d.bankIfscCode || "",
                            bankAccountType: d.bankAccountType || "SAVINGS",
                            upiId: d.upiId || "",
                        });
                        setBankForm({
                            bankAccountHolder: d.bankAccountHolder || "",
                            bankName: d.bankName || "",
                            bankAccountNumber: d.bankAccountNumber || "",
                            bankAccountNumberConfirm: d.bankAccountNumber || "",
                            bankIfscCode: d.bankIfscCode || "",
                            bankAccountType: d.bankAccountType || "SAVINGS",
                            upiId: d.upiId || "",
                        });
                    }
                }
                const txs = wallet?.transactions ?? [];
                setWalletTx(Array.isArray(txs) ? txs : []);
            })
            .catch(console.error);
    }, []);

    const handleSaveBank = async () => {
        if (!bankForm.bankAccountHolder.trim() || !bankForm.bankName.trim() || !bankForm.bankAccountNumber.trim()) {
            toast.error("Please fill in Account Holder, Bank Name, and Account Number.");
            return;
        }
        if (bankForm.bankAccountNumber !== bankForm.bankAccountNumberConfirm) {
            toast.error("Account numbers do not match.");
            return;
        }
        const ifscPattern = /^[A-Z]{4}0[A-Z0-9]{6}$/;
        if (!ifscPattern.test(bankForm.bankIfscCode.toUpperCase().trim())) {
            toast.error("Invalid IFSC code format (e.g. HDFC0001234).");
            return;
        }

        setSavingBank(true);
        try {
            await api.patch("/distributor/settings", {
                bankAccountHolder: bankForm.bankAccountHolder.trim(),
                bankName: bankForm.bankName.trim(),
                bankAccountNumber: bankForm.bankAccountNumber.trim(),
                bankIfscCode: bankForm.bankIfscCode.toUpperCase().trim(),
                bankAccountType: bankForm.bankAccountType,
                upiId: bankForm.upiId.trim() || null,
            });
            setBankInfo({
                bankAccountHolder: bankForm.bankAccountHolder.trim(),
                bankName: bankForm.bankName.trim(),
                bankAccountNumber: bankForm.bankAccountNumber.trim(),
                bankIfscCode: bankForm.bankIfscCode.toUpperCase().trim(),
                bankAccountType: bankForm.bankAccountType,
                upiId: bankForm.upiId.trim() || undefined,
            });
            toast.success("Bank account updated successfully!");
            setEditBankOpen(false);
        } catch (e: any) {
            toast.error(e?.message || "Failed to update bank details.");
        } finally {
            setSavingBank(false);
        }
    };

    const handleWithdraw = () => {
        if (!bankInfo?.bankAccountNumber) {
            toast.error("Please configure your bank account before requesting withdrawal.");
            setEditBankOpen(true);
            return;
        }
        const amt = parseFloat(withdrawAmt);
        if (!amt || amt < 500) { toast.error("Minimum withdrawal is ₹500"); return; }
        if (amt > balance) { toast.error("Amount exceeds available balance"); return; }
        setWithdrawing(true);
        api.post("/distributor/request-payout", { amount: amt })
            .then((result: any) => {
                if (result.success) {
                    toast.success(`Withdrawal of ₹${amt.toLocaleString("en-IN")} initiated.`);
                    setWithdrawAmt("");
                    setBalance(prev => prev - amt);
                    setWalletTx([{
                        id: "NEW", desc: `Withdrawal Requested`, amount: -amt, type: "debit", date: new Date().toLocaleDateString("en-IN")
                    }, ...walletTx]);
                } else {
                    toast.error(result.error || "Failed");
                }
            })
            .catch(() => toast.error("Error making request"))
            .finally(() => setWithdrawing(false));
    };

    const txIcon = (type?: string, amt = 0) =>
        (type === "debit" || type === "PAYOUT" || amt < 0)
            ? <ArrowUpRight className="w-4 h-4 text-danger" />
            : <ArrowDownLeft className="w-4 h-4 text-success" />;

    const displayBankStr = bankInfo?.bankAccountNumber
        ? `${bankInfo.bankName || "Bank"} ****${bankInfo.bankAccountNumber.slice(-4)}`
        : "No bank account registered";

    return (
        <DistributorLayout>
            <div className="space-y-8">
                <div>
                    <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
                        <Wallet className="w-6 h-6 text-primary" /> My Wallet
                    </h1>
                    <p className="text-muted-foreground text-sm mt-1">Manage your commission wallet, redemptions, and payout requests.</p>
                </div>

                {/* Wallet Balance Hero */}
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                    className="relative rounded-2xl bg-gradient-to-br from-emerald-700 via-green-600 to-teal-700 p-8 text-white overflow-hidden shadow-lg">
                    <div className="absolute top-0 right-0 w-56 h-56 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2" />
                    <div className="relative z-10">
                        <p className="text-sm font-semibold text-green-100 mb-1">Available Balance</p>
                        <h2 className="text-5xl font-bold mb-1">₹{balance.toLocaleString()}</h2>
                        <div className="flex items-center gap-2 mt-4">
                            <ShieldCheck className="w-4 h-4 text-green-200" />
                            <span className="text-xs text-green-100">Wallet secured · All earnings are verified before release</span>
                        </div>
                    </div>
                </motion.div>

                {/* Pending Credits */}
                {pendingCredits.length > 0 && (
                    <Card className="border-warning/30 bg-warning/5">
                        <CardHeader>
                            <CardTitle className="text-warning flex items-center gap-2">
                                <Clock className="w-5 h-5" /> Pending Credits (Vesting)
                            </CardTitle>
                            <CardDescription>These credits will be released after the 30-day vesting period.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {pendingCredits.map(p => (
                                <div key={p.id} className="flex items-center justify-between py-2 border-b border-warning/20 last:border-0">
                                    <div>
                                        <p className="text-sm font-medium text-foreground">{p.source}</p>
                                        <p className="text-xs text-muted-foreground">Vests on: {p.vestDate}</p>
                                    </div>
                                    <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">{p.amount}</Badge>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Withdraw Card */}
                    <Card className="border-border lg:col-span-1 shadow-sm">
                        <CardHeader>
                            <CardTitle>Request Withdrawal</CardTitle>
                            <CardDescription>Min ₹500 · Processes in 2-3 business days</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {/* Bank Account Field with Configurable Pencil */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="bank" className="text-xs font-semibold">Bank Account</Label>
                                    <button
                                        type="button"
                                        onClick={() => setEditBankOpen(true)}
                                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
                                        title="Configure Bank Account"
                                    >
                                        <Pencil className="w-3.5 h-3.5" /> Edit Details
                                    </button>
                                </div>
                                <div className="relative flex items-center">
                                    <Input
                                        id="bank"
                                        value={displayBankStr}
                                        readOnly
                                        className="bg-surface-2 border-border text-foreground font-medium pr-10 cursor-pointer"
                                        onClick={() => setEditBankOpen(true)}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setEditBankOpen(true)}
                                        className="absolute right-2.5 p-1 rounded-md text-muted-foreground hover:text-primary hover:bg-surface-3 transition-colors"
                                        title="Configure Bank Account"
                                    >
                                        <Pencil className="w-4 h-4" />
                                    </button>
                                </div>
                                {bankInfo?.bankIfscCode && (
                                    <p className="text-[11px] text-muted-foreground">
                                        IFSC: <span className="font-mono text-foreground font-semibold">{bankInfo.bankIfscCode}</span>
                                        {bankInfo.bankAccountHolder ? <> · Holder: <span className="text-foreground">{bankInfo.bankAccountHolder}</span></> : null}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="amt" className="text-xs font-semibold">Amount (₹)</Label>
                                <Input
                                    id="amt"
                                    type="number"
                                    min={500}
                                    max={balance}
                                    placeholder="e.g. 2000"
                                    value={withdrawAmt}
                                    onChange={e => setWithdrawAmt(e.target.value)}
                                    className="bg-surface-2 border-border"
                                />
                                <p className="text-xs text-muted-foreground">Available: ₹{balance.toLocaleString()}</p>
                            </div>
                            <Button className="w-full bg-success hover:bg-success/90 text-white gap-2 font-medium" onClick={handleWithdraw} disabled={withdrawing}>
                                {withdrawing ? <><Loader2 className="w-4 h-4 animate-spin" /> Processing...</> : <><Download className="w-4 h-4" /> Withdraw</>}
                            </Button>
                        </CardContent>
                    </Card>

                    {/* Transaction History */}
                    <Card className="border-border lg:col-span-2 shadow-sm">
                        <CardHeader>
                            <CardTitle>Transaction History</CardTitle>
                            <CardDescription>All wallet movements</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0 max-h-80 overflow-y-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-surface-2 hover:bg-surface-2">
                                        <TableHead className="w-8"></TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead className="text-right">Amount</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {walletTx.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No transactions recorded</TableCell>
                                        </TableRow>
                                    ) : walletTx.map(tx => {
                                        const rawAmt = tx.amount;
                                        const numAmt = typeof rawAmt === "number" ? rawAmt : parseFloat(String(rawAmt || 0).replace(/[^0-9.-]/g, ""));
                                        const isDebit = tx.type === "debit" || tx.type === "PAYOUT" || numAmt < 0;
                                        const dateStr = tx.date || (tx.createdAt ? new Date(tx.createdAt).toLocaleDateString("en-IN") : "—");
                                        const descStr = tx.description || tx.desc || (isDebit ? "Payout / Withdrawal" : "Commission Credit");

                                        return (
                                            <TableRow key={tx.id} className="hover:bg-surface-2">
                                                <TableCell>{txIcon(tx.type, numAmt)}</TableCell>
                                                <TableCell>
                                                    <p className="text-sm text-foreground">{descStr}</p>
                                                    <p className="text-[10px] text-muted-foreground">{tx.id}</p>
                                                </TableCell>
                                                <TableCell className="text-muted-foreground text-xs">{dateStr}</TableCell>
                                                <TableCell className={`text-right font-semibold text-sm ${isDebit ? "text-danger" : "text-success"}`}>
                                                    {numAmt > 0 ? `+₹${numAmt.toLocaleString("en-IN")}` : `−₹${Math.abs(numAmt).toLocaleString("en-IN")}`}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Configure Bank Account Dialog */}
            <Dialog open={editBankOpen} onOpenChange={setEditBankOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Building2 className="w-5 h-5 text-primary" /> Configure Bank Account
                        </DialogTitle>
                        <DialogDescription>
                            Update your registered bank details for commission payouts and withdrawals.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3.5 py-2">
                        <div className="space-y-1">
                            <Label className="text-xs">Account Holder Name *</Label>
                            <Input
                                value={bankForm.bankAccountHolder}
                                onChange={e => setBankForm(f => ({ ...f, bankAccountHolder: e.target.value }))}
                                placeholder="As per bank passbook"
                                className="h-9 text-sm"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label className="text-xs">Bank Name *</Label>
                                <Input
                                    value={bankForm.bankName}
                                    onChange={e => setBankForm(f => ({ ...f, bankName: e.target.value }))}
                                    placeholder="e.g. HDFC, ICICI, SBI"
                                    className="h-9 text-sm"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Account Type</Label>
                                <Select
                                    value={bankForm.bankAccountType}
                                    onValueChange={val => setBankForm(f => ({ ...f, bankAccountType: val }))}
                                >
                                    <SelectTrigger className="h-9 text-sm">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="SAVINGS">Savings</SelectItem>
                                        <SelectItem value="CURRENT">Current</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Account Number *</Label>
                            <Input
                                value={bankForm.bankAccountNumber}
                                onChange={e => setBankForm(f => ({ ...f, bankAccountNumber: e.target.value.replace(/\D/g, "") }))}
                                placeholder="Enter account number"
                                className="h-9 text-sm font-mono"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Confirm Account Number *</Label>
                            <Input
                                value={bankForm.bankAccountNumberConfirm}
                                onChange={e => setBankForm(f => ({ ...f, bankAccountNumberConfirm: e.target.value.replace(/\D/g, "") }))}
                                placeholder="Re-enter account number"
                                className="h-9 text-sm font-mono"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label className="text-xs">IFSC Code *</Label>
                                <Input
                                    value={bankForm.bankIfscCode}
                                    onChange={e => setBankForm(f => ({ ...f, bankIfscCode: e.target.value.toUpperCase() }))}
                                    placeholder="e.g. HDFC0001234"
                                    maxLength={11}
                                    className="h-9 text-sm font-mono uppercase"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">UPI ID (Optional)</Label>
                                <Input
                                    value={bankForm.upiId}
                                    onChange={e => setBankForm(f => ({ ...f, upiId: e.target.value }))}
                                    placeholder="e.g. name@okhdfcbank"
                                    className="h-9 text-sm"
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" size="sm" onClick={() => setEditBankOpen(false)} disabled={savingBank}>
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            onClick={handleSaveBank}
                            disabled={savingBank}
                            className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                        >
                            {savingBank ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                            Save Bank Details
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </DistributorLayout>
    );
}
