import { useState, useEffect, useMemo } from "react";
import { Loader2, Plus, Trash2, Tag, Copy, Check, Search, X, Clock, CheckCircle2, AlertCircle, Ban } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { safeFormatDate } from "@/lib/utils";

interface Voucher {
    id: number;
    code: string;
    value: number;
    status: "ACTIVE" | "USED" | "EXPIRED" | "INACTIVE";
    description: string;
    expires_at: string | null;
    createdAt: string;
    usedByName?: string;
    usedByEmail?: string;
    used_at?: string;
    createdByName?: string;
}

interface VoucherCounts {
    total: number;
    active: number;
    used: number;
    expired: number;
    inactive: number;
}

export default function AdminVouchers() {
    const [vouchers, setVouchers] = useState<Voucher[]>([]);
    const [counts, setCounts] = useState<VoucherCounts>({ total: 0, active: 0, used: 0, expired: 0, inactive: 0 });
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("ALL");
    const [createOpen, setCreateOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [copiedCode, setCopiedCode] = useState<string | null>(null);

    const [form, setForm] = useState({
        value: "",
        count: "1",
        description: "",
        expiresAt: "",
    });

    const fetchVouchers = async (status = statusFilter) => {
        setLoading(true);
        try {
            const queryParams = new URLSearchParams();
            if (status && status !== "ALL") queryParams.set("status", status);
            const endpoint = `/admin/vouchers${queryParams.toString() ? `?${queryParams.toString()}` : ""}`;
            const data = await api.get(endpoint);
            setVouchers(data.vouchers || []);
            if (data.counts) {
                setCounts(data.counts);
            }
        } catch { /* non-fatal */ }
        finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchVouchers(statusFilter);
    }, [statusFilter]);

    const filteredVouchers = useMemo(() => {
        if (!search.trim()) return vouchers;
        const q = search.toLowerCase().trim();
        return vouchers.filter(v =>
            v.code.toLowerCase().includes(q) ||
            String(v.value).includes(q) ||
            v.status.toLowerCase().includes(q) ||
            (v.description ?? "").toLowerCase().includes(q) ||
            (v.usedByName ?? "").toLowerCase().includes(q) ||
            (v.usedByEmail ?? "").toLowerCase().includes(q) ||
            (v.createdByName ?? "").toLowerCase().includes(q) ||
            String(v.id).includes(q) ||
            (v.expires_at ?? "").toLowerCase().includes(q) ||
            (v.createdAt ?? "").toLowerCase().includes(q)
        );
    }, [vouchers, search]);

    const handleCreate = async () => {
        if (!form.value || isNaN(Number(form.value)) || Number(form.value) <= 0) {
            return toast.error("Enter a valid value > 0");
        }
        setCreating(true);
        try {
            const res = await api.post("/admin/vouchers", {
                value: Number(form.value),
                count: Number(form.count) || 1,
                description: form.description,
                expiresAt: form.expiresAt || null,
            });
            toast.success(`${res.count} voucher(s) created`);
            setCreateOpen(false);
            setForm({ value: "", count: "1", description: "", expiresAt: "" });
            await fetchVouchers(statusFilter);
        } catch (e: any) {
            toast.error(e?.message || "Failed to create vouchers");
        } finally {
            setCreating(false);
        }
    };

    const handleDeactivate = async (id: number, code: string) => {
        if (!confirm(`Deactivate voucher ${code}?`)) return;
        try {
            await api.delete(`/admin/vouchers/${id}`);
            toast.success("Voucher deactivated");
            await fetchVouchers(statusFilter);
        } catch (e: any) {
            toast.error(e?.message || "Failed to deactivate voucher");
        }
    };

    const copyCode = (code: string) => {
        navigator.clipboard.writeText(code);
        setCopiedCode(code);
        setTimeout(() => setCopiedCode(null), 2000);
    };

    const statusBadge = (status: Voucher["status"]) => {
        switch (status) {
            case "ACTIVE":
                return (
                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 gap-1 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        ACTIVE
                    </Badge>
                );
            case "USED":
                return (
                    <Badge variant="outline" className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700 gap-1 text-[11px] font-semibold">
                        <Check className="w-3 h-3 text-slate-500" />
                        REDEEMED
                    </Badge>
                );
            case "EXPIRED":
                return (
                    <Badge variant="outline" className="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800 gap-1 text-[11px] font-semibold">
                        <Clock className="w-3 h-3 text-amber-600" />
                        EXPIRED
                    </Badge>
                );
            case "INACTIVE":
                return (
                    <Badge variant="outline" className="bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200 dark:border-rose-800 gap-1 text-[11px] font-semibold">
                        <Ban className="w-3 h-3 text-rose-600" />
                        INACTIVE
                    </Badge>
                );
            default:
                return <Badge variant="secondary">{status}</Badge>;
        }
    };

    const filterTabs = [
        { key: "ALL", label: "All Vouchers", count: counts.total },
        { key: "ACTIVE", label: "Active", count: counts.active },
        { key: "USED", label: "Redeemed", count: counts.used },
        { key: "EXPIRED", label: "Expired", count: counts.expired },
        { key: "INACTIVE", label: "Inactive", count: counts.inactive },
    ];

    return (
        <div className="p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">Vouchers</h1>
                    <p className="text-xs text-muted-foreground mt-0.5">Generate, track, and manage promotional campaign voucher codes</p>
                </div>
                <Button onClick={() => setCreateOpen(true)} className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground">
                    <Plus className="w-4 h-4" />
                    Create Vouchers
                </Button>
            </div>

            {/* Quick Status Insight Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div
                    onClick={() => setStatusFilter("ALL")}
                    className={`cursor-pointer p-4 rounded-xl border transition-all ${
                        statusFilter === "ALL" ? "bg-primary/5 border-primary shadow-xs ring-1 ring-primary/20" : "bg-card border-border hover:border-slate-300"
                    }`}
                >
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Created</p>
                    <p className="text-2xl font-extrabold text-foreground mt-1">{counts.total}</p>
                </div>
                <div
                    onClick={() => setStatusFilter("ACTIVE")}
                    className={`cursor-pointer p-4 rounded-xl border transition-all ${
                        statusFilter === "ACTIVE" ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-500 shadow-xs ring-1 ring-emerald-500/20" : "bg-card border-border hover:border-slate-300"
                    }`}
                >
                    <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        Active
                    </p>
                    <p className="text-2xl font-extrabold text-foreground mt-1">{counts.active}</p>
                </div>
                <div
                    onClick={() => setStatusFilter("USED")}
                    className={`cursor-pointer p-4 rounded-xl border transition-all ${
                        statusFilter === "USED" ? "bg-slate-100 dark:bg-slate-800 border-slate-500 shadow-xs ring-1 ring-slate-500/20" : "bg-card border-border hover:border-slate-300"
                    }`}
                >
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-slate-500" />
                        Redeemed
                    </p>
                    <p className="text-2xl font-extrabold text-foreground mt-1">{counts.used}</p>
                </div>
                <div
                    onClick={() => setStatusFilter("EXPIRED")}
                    className={`cursor-pointer p-4 rounded-xl border transition-all ${
                        statusFilter === "EXPIRED" ? "bg-amber-50/50 dark:bg-amber-950/20 border-amber-500 shadow-xs ring-1 ring-amber-500/20" : "bg-card border-border hover:border-slate-300"
                    }`}
                >
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                        Expired
                    </p>
                    <p className="text-2xl font-extrabold text-foreground mt-1">{counts.expired}</p>
                </div>
            </div>

            <Card>
                <CardHeader className="pb-3 border-b border-border">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                            <Tag className="w-5 h-5 text-primary" />
                            <div>
                                <CardTitle className="text-lg">Voucher Directory</CardTitle>
                                <CardDescription className="text-xs">
                                    Browse active, redeemed, and expired campaign vouchers
                                </CardDescription>
                            </div>
                        </div>

                        {/* Search Input */}
                        <div className="relative w-full sm:w-80">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <Input
                                placeholder="Search by code, user, value, description..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="pl-9 pr-8 h-9 text-xs"
                            />
                            {search && (
                                <button
                                    onClick={() => setSearch("")}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                    aria-label="Clear search"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Filter Tabs */}
                    <div className="flex items-center gap-1.5 pt-3 overflow-x-auto">
                        {filterTabs.map(tab => (
                            <button
                                key={tab.key}
                                onClick={() => setStatusFilter(tab.key)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                                    statusFilter === tab.key
                                        ? "bg-primary text-primary-foreground shadow-2xs"
                                        : "bg-surface-2 text-muted-foreground hover:text-foreground hover:bg-muted"
                                }`}
                            >
                                {tab.label}
                                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                    statusFilter === tab.key ? "bg-white/20 text-white" : "bg-muted-foreground/15 text-muted-foreground"
                                }`}>
                                    {tab.count}
                                </span>
                            </button>
                        ))}
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {loading ? (
                        <div className="flex justify-center py-16">
                            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : filteredVouchers.length === 0 ? (
                        <div className="text-center py-16 px-4">
                            <AlertCircle className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
                            <p className="text-sm font-semibold text-foreground">
                                {search ? "No vouchers match your search criteria" : `No ${statusFilter.toLowerCase()} vouchers found`}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                                {search ? "Try searching with a different voucher code, email, or value." : "Create new vouchers to get started with promotional campaigns."}
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-surface-2/60">
                                    <TableRow>
                                        <TableHead className="w-[200px]">Code</TableHead>
                                        <TableHead>Value</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Expiry Date</TableHead>
                                        <TableHead>Redeemed By</TableHead>
                                        <TableHead>Created</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredVouchers.map(v => (
                                        <TableRow key={v.id} className="hover:bg-muted/30">
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono text-sm font-bold text-foreground tracking-wide">{v.code}</span>
                                                    <button
                                                        onClick={() => copyCode(v.code)}
                                                        className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded hover:bg-muted"
                                                        title="Copy Code"
                                                    >
                                                        {copiedCode === v.code ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                                                    </button>
                                                </div>
                                                {v.description && <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[240px]">{v.description}</p>}
                                            </TableCell>
                                            <TableCell className="font-bold text-foreground">
                                                ₹{Number(v.value).toLocaleString("en-IN")}
                                            </TableCell>
                                            <TableCell>
                                                {statusBadge(v.status)}
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                                {v.expires_at ? (
                                                    <span className={v.status === "EXPIRED" ? "text-amber-600 dark:text-amber-400 font-medium" : ""}>
                                                        {safeFormatDate(v.expires_at)}
                                                    </span>
                                                ) : (
                                                    <span className="text-muted-foreground/60">No expiry</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground">
                                                {v.usedByName || v.usedByEmail ? (
                                                    <div>
                                                        <span className="font-medium text-foreground">{v.usedByName || "User"}</span>
                                                        {v.usedByEmail && <span className="block text-muted-foreground/80">{v.usedByEmail}</span>}
                                                        {v.used_at && <span className="block text-[11px] text-muted-foreground/60">{safeFormatDate(v.used_at)}</span>}
                                                    </div>
                                                ) : (
                                                    <span className="text-muted-foreground/50">—</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                                {safeFormatDate(v.createdAt)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {v.status === "ACTIVE" ? (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => handleDeactivate(v.id, v.code)}
                                                        className="h-8 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                                                        title="Deactivate Voucher"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5 mr-1" />
                                                        Deactivate
                                                    </Button>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground/40">—</span>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Create Dialog */}
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Create Vouchers</DialogTitle>
                        <DialogDescription>Generate one or more single-use voucher codes for promotional campaigns or customer credits.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 mt-2">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <Label>Value (₹)</Label>
                                <Input
                                    type="number"
                                    placeholder="e.g. 500"
                                    value={form.value}
                                    onChange={e => setForm(f => ({ ...f, value: e.target.value }))}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Quantity</Label>
                                <Input
                                    type="number"
                                    min={1}
                                    max={500}
                                    placeholder="1"
                                    value={form.count}
                                    onChange={e => setForm(f => ({ ...f, count: e.target.value }))}
                                />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label>Campaign / Description (optional)</Label>
                            <Input
                                placeholder="e.g. Diwali Campaign 2026"
                                value={form.description}
                                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Expiry Date (optional)</Label>
                            <Input
                                type="date"
                                value={form.expiresAt}
                                onChange={e => setForm(f => ({ ...f, expiresAt: e.target.value }))}
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                            <Button onClick={handleCreate} disabled={creating}>
                                {creating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                                Generate Vouchers
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
