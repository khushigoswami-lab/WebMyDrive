import { Fragment, useState, useEffect, useRef, useMemo } from "react";
import {
    Loader2,
    Plus,
    Pencil,
    Trash2,
    FileText,
    Download,
    Search,
    X,
    Receipt,
    CheckCircle2,
    RefreshCw,
    Cloud,
    FolderPlus,
    Upload,
    AlertCircle,
    AlertTriangle,
    Paperclip,
    Calendar,
    CalendarRange,
    Layers,
    MessageSquare,
    Copy,
    ExternalLink,
    Unlock,
    Clock,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, getApiUrl, getAuthToken } from "@/lib/api";
import { safeFormatDate } from "@/lib/utils";
import { APP_DOMAIN } from "@/lib/api-config";
import CsvImportMappingModal from "@/components/admin/CsvImportMappingModal";
import UserTransactionsModal from "@/components/admin/UserTransactionsModal";
import InvoiceGapsPanel, {
    QuotationFollowupModal,
    type FollowupQuoteTarget,
    formatExpiryLabel,
} from "@/components/admin/InvoiceGapsPanel";
import { usePermissions } from "@/contexts/PermissionsContext";
import { usePortalUiConfig } from "@/contexts/PortalUiConfigContext";
import { useUser } from "@/contexts/UserContext";

interface Invoice {
    id: number;
    userId: number;
    orderId?: number;
    invoiceNumber: string;
    invoiceDate: string;
    dueDate?: string;
    paymentDate?: string;
    expiryDate?: string;
    renewalDate?: string;
    planName?: string;
    itemDetails?: string;
    baseAmount?: number;
    gstAmount?: number;
    totalAmount?: number;
    discountPercent?: number | null;
    currency: string;
    status: string;
    source: string;
    notes?: string;
    hasPdf: number;
    hasAttachment?: number | boolean;
    isDuplicate?: number | boolean;
    createdAt: string;
    userName?: string;
    userEmail?: string;
}

interface UserResult {
    id: number;
    name?: string;
    firstName?: string;
    lastName?: string;
    email: string;
}

interface KpiStats {
    totalCount: number;
    totalAmount: number;
    paidAmount: number;
    paidCount?: number;
    nonPaidCount?: number;
    nonPaidAmount?: number;
    zohoCount: number;
    manualCount: number;
    attachedCount: number;
    missingAttachmentCount: number;
    pre2021Count?: number;
    noRenewalCount?: number;
    earliestInvoiceDate?: string | null;
}

interface CsvImportResult {
    success: boolean;
    totalRows?: number;
    imported: number;
    updated?: number;
    duplicates?: number;
    skipped: number;
    errors: string[];
    error?: string;
}

interface AdminQuotationRow {
    id: number;
    quoteNumber: string;
    userId: number;
    periodYear?: number | null;
    years?: number[];
    customer?: string | null;
    email?: string | null;
    phone?: string | null;
    recoveryPhone?: string | null;
    planName?: string | null;
    totalAmount: number | string;
    status: string;
    invoiceId?: number | null;
    invoiceNumber?: string | null;
    quoteLink?: string | null;
    paymentLink?: string | null;
    expiresAt?: string | null;
    expired?: boolean;
    followupCount?: number;
    lastFollowedUpAt?: string | null;
    createdAt?: string | null;
    items?: Array<{ planName?: string | null; description?: string | null; periodYear?: number | null }>;
}

const emptyForm = {
    userId: "",
    invoiceNumber: "",
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: "",
    paymentDate: new Date().toISOString().slice(0, 10),
    expiryDate: "",
    renewalDate: "",
    planName: "",
    itemDetails: "",
    baseAmount: "",
    gstAmount: "",
    totalAmount: "",
    discountPercent: "",
    currency: "INR",
    status: "PAID",
    notes: "",
};

function getRenewalDateKey(val?: string | null): string {
    const trimmed = (val || "").trim();
    if (!trimmed) return "";
    return /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.slice(0, 10) : trimmed;
}

function extractRenewalYear(dateStr?: string | null): string | null {
    const trimmed = (dateStr || "").trim();
    if (!trimmed) return null;
    const isoMatch = trimmed.match(/^(\d{4})-\d{2}-\d{2}/);
    if (isoMatch) return isoMatch[1];
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
        const yr = parsed.getFullYear();
        if (yr >= 1900 && yr <= 2100) return String(yr);
    }
    return null;
}

function dateTimestamp(val?: string | null): number {
    if (!val) return 0;
    const clean = val.includes(" ") && !val.includes("T") ? val.replace(" ", "T") : val;
    const t = Date.parse(clean);
    return Number.isNaN(t) ? 0 : t;
}

function compareInvoicesByRenewalDesc(a: Invoice, b: Invoice): number {
    const primaryDiff =
        dateTimestamp(b.renewalDate || b.invoiceDate || b.createdAt) -
        dateTimestamp(a.renewalDate || a.invoiceDate || a.createdAt);
    if (primaryDiff !== 0) return primaryDiff;
    const invDiff =
        dateTimestamp(b.invoiceDate || b.createdAt) - dateTimestamp(a.invoiceDate || a.createdAt);
    if (invDiff !== 0) return invDiff;
    return (b.id || 0) - (a.id || 0);
}

export default function AdminInvoices() {
    const { user } = useUser();
    const { can } = usePermissions();
    const { uiConfig } = usePortalUiConfig();
    const invUi = uiConfig.invoices;
    const canCreateInvoice = can("invoices", "create");
    const canEditInvoice = can("invoices", "edit");
    const canDeleteInvoice = can("invoices", "delete");
    const canAttachInvoice = canEditInvoice || Boolean(user?.userRights?.canAttachInvoices);
    const isSuperOrWebAdmin = ["SUPERADMIN", "ADMIN"].includes(String(user?.role || "").toUpperCase());
    const showActionsCol = canEditInvoice || canDeleteInvoice;

    // Master data
    const [activeTab, setActiveTab] = useState<"invoices" | "gaps">(() => {
        if (typeof window === "undefined") return "invoices";
        const t = new URLSearchParams(window.location.search).get("tab");
        if (t === "gaps") return "gaps";
        return "invoices";
    });
    const [gapsRefreshKey, setGapsRefreshKey] = useState(0);
    const [quotationsList, setQuotationsList] = useState<AdminQuotationRow[]>([]);
    const [followupTarget, setFollowupTarget] = useState<FollowupQuoteTarget | null>(null);
    const [followupOpen, setFollowupOpen] = useState(false);
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [loading, setLoading] = useState(true);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const limit = 25;

    // Filters
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [sourceFilter, setSourceFilter] = useState("ALL");
    const [renewalYearFilter, setRenewalYearFilter] = useState(() => {
        if (typeof window === "undefined") return "ALL";
        const ry = new URLSearchParams(window.location.search).get("renewalYear");
        return ry ? ry.toUpperCase() : "ALL";
    });
    const [availableRenewalYears, setAvailableRenewalYears] = useState<string[]>([]);
    const [groupByRenewalYear, setGroupByRenewalYear] = useState<boolean>(Boolean(invUi.defaultGroupByRenewal));
    const [journalDate, setJournalDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
    const [postingJournal, setPostingJournal] = useState(false);
    const [autoJournalEnabled, setAutoJournalEnabled] = useState<boolean>(true);
    const [togglingJournal, setTogglingJournal] = useState(false);

    useEffect(() => {
        if (!isSuperOrWebAdmin) return;
        let active = true;
        api.get("/admin/zoho/daily-journal/status")
            .then((res: any) => {
                if (active && typeof res?.enabled === "boolean") {
                    setAutoJournalEnabled(res.enabled);
                }
            })
            .catch(() => {});
        return () => { active = false; };
    }, [isSuperOrWebAdmin]);

    const handleToggleAutoJournal = async () => {
        const next = !autoJournalEnabled;
        setTogglingJournal(true);
        try {
            const res: any = await api.put("/admin/zoho/daily-journal/status", { enabled: next });
            const confirmed = typeof res?.enabled === "boolean" ? res.enabled : next;
            setAutoJournalEnabled(confirmed);
            toast.success(`Daily Zoho Journal automation turned ${confirmed ? "ON" : "OFF"}`);
        } catch (e: any) {
            toast.error(e?.message || "Failed to update daily journal setting");
        } finally {
            setTogglingJournal(false);
        }
    };

    const handlePostDailyJournal = async () => {
        setPostingJournal(true);
        try {
            const res = await api.post("/admin/zoho/daily-journal", { date: journalDate });
            if (res?.status === "created") {
                toast.success(`Posted Zoho Journal "${res.reference}" (₹${Number(res.total || 0).toFixed(2)}, ${res.count || 0} payments)`);
            } else if (res?.reason === "already_exists") {
                toast.info(`Journal "${res.reference}" already exists in Zoho Books.`);
            } else if (res?.reason === "zero_total") {
                toast.info(`No Zoho Payments Clearing receipts found for ${journalDate}.`);
            } else {
                toast.success("Daily journal check completed.");
            }
        } catch (e: any) {
            toast.error(e?.message || "Failed to post daily journal");
        } finally {
            setPostingJournal(false);
        }
    };
    const [selectedFilterUser, setSelectedFilterUser] = useState<UserResult | null>(null);

    useEffect(() => {
        setGroupByRenewalYear(Boolean(invUi.defaultGroupByRenewal));
    }, [invUi.defaultGroupByRenewal]);

    // Stats
    const [stats, setStats] = useState<KpiStats>({
        totalCount: 0,
        totalAmount: 0,
        paidAmount: 0,
        zohoCount: 0,
        manualCount: 0,
        attachedCount: 0,
        missingAttachmentCount: 0,
        pre2021Count: 0,
        noRenewalCount: 0,
        earliestInvoiceDate: null,
    });

    // Modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
    const [form, setForm] = useState({ ...emptyForm });
    const [pdfFile, setPdfFile] = useState<File | null>(null);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);
    const [transactionsModalUser, setTransactionsModalUser] = useState<{
        id: number;
        name?: string | null;
        email: string;
    } | null>(null);
    const [downloadingId, setDownloadingId] = useState<number | null>(null);
    const [attachingId, setAttachingId] = useState<number | null>(null);

    // Modal user picker
    const [modalUserQuery, setModalUserQuery] = useState("");
    const [modalUserSearching, setModalUserSearching] = useState(false);
    const [modalUserResults, setModalUserResults] = useState<UserResult[]>([]);
    const [modalSelectedUser, setModalSelectedUser] = useState<UserResult | null>(null);
    const [amountsDirty, setAmountsDirty] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const rowAttachInputRef = useRef<HTMLInputElement>(null);
    const rowAttachTargetIdRef = useRef<number | null>(null);
    const csvFileRef = useRef<HTMLInputElement>(null);
    const [pendingCsvFile, setPendingCsvFile] = useState<File | null>(null);
    const [uploadingCsv, setUploadingCsv] = useState(false);
    const [csvImportResult, setCsvImportResult] = useState<CsvImportResult | null>(null);

    const triggerRowAttach = (invoiceId: number) => {
        rowAttachTargetIdRef.current = invoiceId;
        rowAttachInputRef.current?.click();
    };

    const handleRowAttachUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        const targetId = rowAttachTargetIdRef.current;
        if (!file || !targetId) return;

        const formData = new FormData();
        formData.append("attachment", file);

        setAttachingId(targetId);
        try {
            const token = getAuthToken();
            const res = await fetch(getApiUrl(`/admin/invoices/${targetId}/attachment`), {
                method: "POST",
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: formData,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.success) {
                throw new Error(data?.error || "Failed to upload attachment");
            }
            toast.success("Attachment uploaded successfully");
            await fetchInvoices();
        } catch (err: any) {
            toast.error(err?.message || "Failed to upload attachment");
        } finally {
            setAttachingId(null);
            rowAttachTargetIdRef.current = null;
            if (rowAttachInputRef.current) {
                rowAttachInputRef.current.value = "";
            }
        }
    };

    const handleCsvFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (csvFileRef.current) {
            csvFileRef.current.value = "";
        }
        if (!file) return;
        setPendingCsvFile(file);
    };

    const handleConfirmCsvImport = async (
        file: File,
        columnMap: Record<string, number>,
        userMode: "target" | "csv"
    ) => {
        const formData = new FormData();
        formData.append("csvFile", file);
        formData.append("columnMap", JSON.stringify(columnMap));
        formData.append("userMode", userMode);
        if (selectedFilterUser?.id) {
            formData.append("fallbackUserId", String(selectedFilterUser.id));
        }

        setUploadingCsv(true);
        setCsvImportResult(null);
        try {
            const token = getAuthToken();
            const res = await fetch(getApiUrl("/admin/invoices/import-csv"), {
                method: "POST",
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: formData,
            });
            const data = await res.json().catch(() => ({}));
            const totalRows =
                data?.totalRows != null && !Number.isNaN(Number(data.totalRows))
                    ? Number(data.totalRows)
                    : undefined;
            const imported = Number(data?.imported) || 0;
            const updated = Number(data?.updated) || 0;
            const duplicates = Number(data?.duplicates) || 0;
            const skipped = Number(data?.skipped) || 0;
            const errors: string[] = Array.isArray(data?.errors) ? data.errors.map(String) : [];

            if (res.ok && data?.success) {
                setCsvImportResult({
                    success: true,
                    totalRows,
                    imported,
                    updated,
                    duplicates,
                    skipped,
                    errors,
                });
                if (imported > 0 || updated > 0) {
                    const parts: string[] = [];
                    if (imported > 0) parts.push(`${imported} imported`);
                    if (updated > 0) parts.push(`${updated} updated`);
                    if (duplicates > 0) parts.push(`${duplicates} duplicate(s) marked [D]`);
                    toast.success(`CSV import complete: ${parts.join(", ")}.`);
                }
                if (skipped > 0) {
                    toast.warning(`${skipped} row(s) skipped. Check the import summary for details.`);
                }
                if (imported === 0 && updated === 0 && skipped === 0) {
                    toast.info("No invoice rows were imported.");
                }
                setPendingCsvFile(null);
                await fetchInvoices();
            } else {
                const errorMessage = data?.error || `Failed to import CSV invoices (HTTP ${res.status})`;
                setCsvImportResult({
                    success: false,
                    totalRows,
                    imported,
                    updated,
                    duplicates,
                    skipped,
                    errors,
                    error: errorMessage,
                });
                toast.error(errorMessage);
                setPendingCsvFile(null);
            }
        } catch (err: any) {
            const errorMessage = err?.message || "Network error while uploading CSV";
            setCsvImportResult({
                success: false,
                imported: 0,
                updated: 0,
                duplicates: 0,
                skipped: 0,
                errors: [],
                error: errorMessage,
            });
            toast.error(errorMessage);
            setPendingCsvFile(null);
        } finally {
            setUploadingCsv(false);
        }
    };

    const [exportingCsv, setExportingCsv] = useState(false);

    const escapeCsvCell = (val: string | number | null | undefined): string => {
        const s = val == null ? "" : String(val);
        if (/[",\n\r]/.test(s)) {
            return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
    };

    const handleExportCsv = async () => {
        setExportingCsv(true);
        try {
            let exportRows: Invoice[] = [];
            if (selectedFilterUser) {
                exportRows = displayedInvoices;
            } else {
                const params: Record<string, any> = { export: "1" };
                if (searchQuery.trim()) params.search = searchQuery.trim();
                if (statusFilter !== "ALL") params.status = statusFilter;
                if (sourceFilter !== "ALL") params.source = sourceFilter;
                if (renewalYearFilter !== "ALL") params.renewalYear = renewalYearFilter;
                const data = await api.get("/admin/invoices", params);
                exportRows = data.invoices || [];
            }

            if (exportRows.length === 0) {
                toast.error("No invoices match the current filter to export");
                return;
            }

            const header = "Email,Invoice Number,Invoice Date,Plan Name,Total Amount,Status,Notes,Renewal Date,Discount (%)";
            const lines = exportRows.map((inv) => [
                escapeCsvCell(inv.userEmail || selectedFilterUser?.email || ""),
                escapeCsvCell(inv.invoiceNumber || ""),
                escapeCsvCell(inv.invoiceDate ? inv.invoiceDate.slice(0, 10) : ""),
                escapeCsvCell(inv.planName || ""),
                escapeCsvCell(inv.totalAmount != null ? Number(inv.totalAmount).toFixed(2) : "0.00"),
                escapeCsvCell(inv.status || "PAID"),
                escapeCsvCell(inv.notes || ""),
                escapeCsvCell(inv.renewalDate ? inv.renewalDate.slice(0, 10) : ""),
                escapeCsvCell(inv.discountPercent != null ? Number(inv.discountPercent) : 0),
            ].join(","));

            const csvContent = [header, ...lines].join("\n") + "\n";
            const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.setAttribute("href", url);
            const suffix = sourceFilter !== "ALL" ? `_${sourceFilter.toLowerCase()}` : "";
            link.setAttribute("download", `webmydrive_invoices${suffix}_${new Date().toISOString().slice(0, 10)}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            toast.success(`Exported ${exportRows.length} invoice(s) to CSV`);
        } catch (err: any) {
            toast.error(err?.message || "Failed to export CSV");
        } finally {
            setExportingCsv(false);
        }
    };

    const downloadSampleCsv = () => {
        const today = new Date().toISOString().slice(0, 10);
        const nextYear = new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10);
        const csvContent =
            "Email,Invoice Number,Invoice Date,Plan Name,Total Amount,Status,Notes,Renewal Date,Discount (%)\n" +
            `customer@webmydrive.com,INV-2026-001,${today},Cloud Storage - Basic,3000.00,PAID,Annual subscription,${nextYear},0\n` +
            `viral@webmydrive.com,INV-2026-002,${today},Cloud Storage - Professional,5000.00,PAID,Initial purchase,${nextYear},15\n`;

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", "webmydrive_invoices_sample.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success("Sample CSV template downloaded");
    };

    // Load master invoice list
    const fetchInvoices = async () => {
        setLoading(true);
        try {
            if (selectedFilterUser) {
                // If filtered by specific user
                const data = await api.get(`/admin/invoices/user/${selectedFilterUser.id}`);
                const respUser = data.user;
                const list: Invoice[] = (data.invoices || []).map((inv: Invoice) => ({
                    ...inv,
                    userId: inv.userId ?? respUser?.id ?? selectedFilterUser.id,
                    userName: inv.userName ?? respUser?.name ?? selectedFilterUser.name ?? undefined,
                    userEmail: inv.userEmail ?? respUser?.email ?? selectedFilterUser.email ?? undefined,
                }));
                setInvoices(list);
                setTotal(list.length);
                setStats({
                    totalCount: list.length,
                    totalAmount: list.reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0),
                    paidAmount: list
                        .filter((inv) => ["PAID", "ACTIVE", "COMPLETED", "SUCCESS", "SETTLED"].includes((inv.status || "").toUpperCase()))
                        .reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0),
                    paidCount: list.filter((inv) => (inv.status || "").toUpperCase() === "PAID").length,
                    nonPaidCount: list.filter((inv) => (inv.status || "").toUpperCase() !== "PAID").length,
                    nonPaidAmount: list
                        .filter((inv) => (inv.status || "").toUpperCase() !== "PAID")
                        .reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0),
                    zohoCount: list.filter((inv) => (inv.source || "").toUpperCase() === "SYSTEM").length,
                    manualCount: list.filter((inv) => (inv.source || "").toUpperCase() !== "SYSTEM").length,
                    attachedCount: list.filter((inv) => Boolean(inv.hasAttachment)).length,
                    missingAttachmentCount: list.filter((inv) => !inv.hasAttachment).length,
                    pre2021Count: list.filter((inv) => {
                        const invYr = extractRenewalYear(inv.invoiceDate);
                        const renYr = extractRenewalYear(inv.renewalDate);
                        return (invYr !== null && Number(invYr) < 2021) || (renYr !== null && Number(renYr) < 2021);
                    }).length,
                    noRenewalCount: list.filter((inv) => !extractRenewalYear(inv.renewalDate)).length,
                });
            } else {
                // Master list
                const params: Record<string, any> = {
                    page,
                    limit,
                };
                if (searchQuery.trim()) params.search = searchQuery.trim();
                if (statusFilter !== "ALL") params.status = statusFilter;
                if (sourceFilter !== "ALL") params.source = sourceFilter;
                if (renewalYearFilter !== "ALL") params.renewalYear = renewalYearFilter;

                const data = await api.get("/admin/invoices", params);
                const list: Invoice[] = data.invoices || [];
                setInvoices(list);
                setTotal(data.total || 0);
                if (Array.isArray(data.renewalYears)) {
                    setAvailableRenewalYears(data.renewalYears.map(String));
                }
                if (data.stats) {
                    const fallbackAttached = list.filter((inv) => Boolean(inv.hasAttachment)).length;
                    const fallbackMissing = list.filter((inv) => !inv.hasAttachment).length;
                    setStats({
                        ...data.stats,
                        attachedCount: data.stats.attachedCount ?? fallbackAttached,
                        missingAttachmentCount: data.stats.missingAttachmentCount ?? fallbackMissing,
                    });
                }
            }
        } catch (err: any) {
            toast.error(err?.message || "Failed to load invoices");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchInvoices();
    }, [page, statusFilter, sourceFilter, renewalYearFilter, selectedFilterUser]);

    const fetchQuotations = async () => {
        try {
            const res = await api.get("/admin/quotations", { status: "ALL" });
            setQuotationsList(Array.isArray(res?.quotations) ? res.quotations : []);
        } catch {
            /* quotations optional in invoices view */
        }
    };

    useEffect(() => {
        fetchQuotations();
    }, [gapsRefreshKey]);

    const { quotationByInvoiceId, latestQuotationByUserId } = useMemo(() => {
        const byInv: Record<number, AdminQuotationRow> = {};
        const byUser: Record<number, AdminQuotationRow> = {};
        for (const q of quotationsList) {
            if (q.invoiceId) {
                byInv[Number(q.invoiceId)] = q;
            }
            const uid = Number(q.userId);
            if (!byUser[uid] || (byUser[uid].status === "PAID" && q.status !== "PAID")) {
                byUser[uid] = q;
            }
        }
        return { quotationByInvoiceId: byInv, latestQuotationByUserId: byUser };
    }, [quotationsList]);

    const openQuotationFollowup = (q: AdminQuotationRow) => {
        setFollowupTarget({
            id: q.id,
            quoteNumber: q.quoteNumber,
            userId: q.userId,
            customerName: q.customer || q.email || `Customer #${q.userId}`,
            email: q.email,
            phone: q.phone,
            recoveryPhone: q.recoveryPhone,
            planName: q.planName,
            years: q.years,
            periodYear: q.periodYear,
            totalAmount: q.totalAmount,
            paymentLink: q.paymentLink,
            quoteLink: q.quoteLink,
            followupCount: q.followupCount ?? 0,
            lastFollowedUpAt: q.lastFollowedUpAt ?? null,
            items: q.items,
        });
        setFollowupOpen(true);
    };

    const handleFollowupLogged = (quoteId: number, followupCount: number, lastFollowedUpAt: string | null) => {
        setQuotationsList((prev) =>
            prev.map((q) => (q.id === quoteId ? { ...q, followupCount, lastFollowedUpAt } : q))
        );
        setFollowupTarget((prev) =>
            prev && prev.id === quoteId ? { ...prev, followupCount, lastFollowedUpAt } : prev
        );
    };

    const handleSearchSubmit = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        setPage(1);
        fetchInvoices();
    };

    // User lookup inside "+ New Invoice" modal
    const searchModalUsers = async () => {
        const trimmed = modalUserQuery.trim();
        if (!trimmed) return;
        const q = trimmed.includes("@")
            ? trimmed
            : (trimmed.toLowerCase().replace(/[^a-z0-9._-]/g, "") + "@" + APP_DOMAIN);
        setModalUserSearching(true);
        try {
            const data = await api.get("/admin/users", { search: q, limit: 5 });
            let users: UserResult[] = data.users || [];
            if (users.length === 0 && !trimmed.includes("@")) {
                const fallbackData = await api.get("/admin/users", { search: trimmed, limit: 5 });
                users = fallbackData.users || [];
            }
            setModalUserResults(users);
            if (users.length === 0) {
                toast.error("No users found matching that query");
            }
        } catch {
            toast.error("User search failed");
        } finally {
            setModalUserSearching(false);
        }
    };

    const computeDiscountedAmounts = (baseVal: string, discountVal: string) => {
        const base = parseFloat(baseVal);
        if (isNaN(base) || base < 0) return null;
        const discRaw = parseFloat(discountVal);
        const disc = !isNaN(discRaw) ? Math.min(100, Math.max(0, discRaw)) : 0;
        const netTaxable = Math.round(base * (1 - disc / 100) * 100) / 100;
        const gst = Math.round(netTaxable * 0.18 * 100) / 100;
        const total = Math.round((netTaxable + gst) * 100) / 100;
        return { base, disc, netTaxable, gst, total };
    };

    // Calculate amounts on base amount or discount change
    const handleBaseAmountChange = (val: string) => {
        setAmountsDirty(true);
        const calc = computeDiscountedAmounts(val, form.discountPercent);
        if (calc) {
            setForm(prev => ({
                ...prev,
                baseAmount: val,
                gstAmount: String(calc.gst),
                totalAmount: String(calc.total),
            }));
        } else {
            setForm(prev => ({ ...prev, baseAmount: val }));
        }
    };

    const handleDiscountChange = (val: string) => {
        setAmountsDirty(true);
        const calc = computeDiscountedAmounts(form.baseAmount, val);
        if (calc) {
            setForm(prev => ({
                ...prev,
                discountPercent: val,
                gstAmount: String(calc.gst),
                totalAmount: String(calc.total),
            }));
        } else {
            setForm(prev => ({ ...prev, discountPercent: val }));
        }
    };

    const openCreate = (
        preselectedUser?: UserResult | null,
        prefill?: { invoiceDate?: string; renewalDate?: string; notes?: string }
    ) => {
        setEditingInvoice(null);
        setForm({
            ...emptyForm,
            invoiceDate: prefill?.invoiceDate ?? emptyForm.invoiceDate,
            renewalDate: prefill?.renewalDate ?? emptyForm.renewalDate,
            notes: prefill?.notes ?? emptyForm.notes,
        });
        setPdfFile(null);
        setAmountsDirty(false);
        const userToSelect = preselectedUser || selectedFilterUser;
        setModalSelectedUser(userToSelect || null);
        setModalUserQuery("");
        setModalUserResults([]);
        setModalOpen(true);
    };

    const handleCreateGapInvoice = (
        user: { id: number; name?: string | null; email: string },
        gapYear: number,
        createdAt?: string | null
    ) => {
        const mmdd = createdAt && /^\d{4}-(\d{2}-\d{2})/.test(createdAt)
            ? createdAt.slice(5, 10)
            : "01-01";
        openCreate(user, {
            invoiceDate: `${gapYear}-${mmdd}`,
            renewalDate: `${gapYear + 1}-${mmdd}`,
            notes: `Created for ${gapYear} billing cycle`,
        });
    };

    const openEdit = (inv: Invoice) => {
        setEditingInvoice(inv);
        setModalSelectedUser({
            id: inv.userId,
            name: inv.userName,
            email: inv.userEmail || "",
        });
        setForm({
            userId: String(inv.userId),
            invoiceNumber: inv.invoiceNumber || "",
            invoiceDate: inv.invoiceDate?.slice(0, 10) || "",
            dueDate: inv.dueDate?.slice(0, 10) || "",
            paymentDate: inv.paymentDate?.slice(0, 10) || "",
            expiryDate: inv.expiryDate?.slice(0, 10) || "",
            renewalDate: inv.renewalDate?.slice(0, 10) || "",
            planName: inv.planName || "",
            itemDetails: inv.itemDetails || "",
            baseAmount: inv.baseAmount != null ? String(inv.baseAmount) : "",
            gstAmount: inv.gstAmount != null ? String(inv.gstAmount) : "",
            totalAmount: inv.totalAmount != null ? String(inv.totalAmount) : "",
            discountPercent: inv.discountPercent != null ? String(inv.discountPercent) : "",
            currency: inv.currency || "INR",
            status: inv.status || "PAID",
            notes: inv.notes || "",
        });
        setPdfFile(null);
        setAmountsDirty(false);
        setModalOpen(true);
    };

    const handleSave = async () => {
        if (!modalSelectedUser && !editingInvoice) {
            return toast.error("Please select a user for this invoice");
        }
        if (!form.invoiceNumber.trim()) return toast.error("Invoice number is required");
        if (!form.invoiceDate) return toast.error("Invoice date is required");

        const targetUserId = modalSelectedUser?.id || editingInvoice?.userId;
        if (!targetUserId) return toast.error("User is required");

        setSaving(true);
        const token = getAuthToken();

        try {
            const fd = new FormData();
            fd.append("userId", String(targetUserId));
            fd.append("invoiceNumber", form.invoiceNumber.trim());
            fd.append("invoiceDate", form.invoiceDate);
            if (form.dueDate) fd.append("dueDate", form.dueDate);
            if (form.paymentDate) fd.append("paymentDate", form.paymentDate);
            if (form.expiryDate) fd.append("expiryDate", form.expiryDate);
            if (form.renewalDate) fd.append("renewalDate", form.renewalDate);
            if (form.planName) fd.append("planName", form.planName);
            if (form.itemDetails) fd.append("itemDetails", form.itemDetails);
            const calcOnSave = amountsDirty
                ? computeDiscountedAmounts(form.baseAmount, form.discountPercent)
                : null;
            const effectiveBaseAmount =
                calcOnSave && calcOnSave.disc > 0
                    ? String(calcOnSave.netTaxable)
                    : form.baseAmount;
            if (effectiveBaseAmount) fd.append("baseAmount", effectiveBaseAmount);
            if (form.gstAmount) fd.append("gstAmount", form.gstAmount);
            if (form.totalAmount) fd.append("totalAmount", form.totalAmount);
            if (form.discountPercent !== "") fd.append("discountPercent", form.discountPercent);
            if (form.currency) fd.append("currency", form.currency);
            if (form.status) fd.append("status", form.status);
            if (form.notes) fd.append("notes", form.notes);
            if (pdfFile) fd.append("pdfFile", pdfFile);

            const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
            let res: Response;
            if (editingInvoice) {
                res = await fetch(getApiUrl(`/admin/invoices/${editingInvoice.id}`), {
                    method: "POST",
                    headers: authHeaders,
                    body: fd,
                });
            } else {
                res = await fetch(getApiUrl("/admin/invoices"), {
                    method: "POST",
                    headers: authHeaders,
                    body: fd,
                });
            }

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to save invoice");

            toast.success(editingInvoice ? "Invoice updated" : "Invoice created successfully");
            setModalOpen(false);
            await fetchInvoices();
            setGapsRefreshKey((k) => k + 1);
        } catch (e: any) {
            toast.error(e?.message || "Failed to save invoice");
        } finally {
            setSaving(false);
        }
    };

    const performDeleteInvoice = async (inv: Invoice) => {
        setDeletingId(inv.id);
        try {
            await api.delete(`/admin/invoices/${inv.id}`);
            toast.success("Invoice deleted");
            setInvoices(prev => prev.filter(i => i.id !== inv.id));
            setTotal(prev => Math.max(0, prev - 1));
            setDeleteTarget(null);
            await fetchInvoices();
        } catch {
            toast.error("Failed to delete invoice");
        } finally {
            setDeletingId(null);
        }
    };

    const handleDelete = (inv: Invoice) => {
        if (invUi.confirmBeforeDelete === false) {
            void performDeleteInvoice(inv);
            return;
        }
        setDeleteTarget(inv);
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        await performDeleteInvoice(deleteTarget);
    };

    const handleDownload = async (inv: Invoice) => {
        setDownloadingId(inv.id);
        try {
            const token = getAuthToken();
            const res = await fetch(getApiUrl(`/invoices/download/${inv.id}`), {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || "Download failed");
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            const disposition = res.headers.get("content-disposition") || "";
            const filenameMatch = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
            const contentType = (res.headers.get("content-type") || "").toLowerCase();
            const extFromMime = contentType.includes("image/png")
                ? ".png"
                : contentType.includes("image/jpeg")
                ? ".jpg"
                : contentType.includes("image/webp")
                ? ".webp"
                : ".pdf";
            const cleanInvNum = (inv.invoiceNumber || `invoice_${inv.id}`).replace(/[^A-Za-z0-9_\-]/g, "_");
            a.download = filenameMatch?.[1] || `Invoice_${cleanInvNum}${extFromMime}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            toast.success("Download started");
        } catch (e: any) {
            toast.error(e?.message || "Could not download attachment");
        } finally {
            setDownloadingId(null);
        }
    };

    const duplicateInvoiceKeys = useMemo(() => {
        const counts = new Map<string, number>();
        invoices.forEach((inv) => {
            const num = (inv.invoiceNumber || "").trim().toLowerCase();
            if (!num) return;
            const key = `${inv.userId}::${num}::${getRenewalDateKey(inv.renewalDate)}`;
            counts.set(key, (counts.get(key) || 0) + 1);
        });
        const dupSet = new Set<string>();
        counts.forEach((count, key) => {
            if (count > 1) dupSet.add(key);
        });
        return dupSet;
    }, [invoices]);

    const renewalYearOptions = useMemo(() => {
        const yearSet = new Set<string>();
        if (!selectedFilterUser) {
            availableRenewalYears.forEach((yr) => {
                if (/^\d{4}$/.test(yr)) yearSet.add(yr);
            });
        }
        invoices.forEach((inv) => {
            const yr = extractRenewalYear(inv.renewalDate);
            if (yr) yearSet.add(yr);
        });
        if (/^\d{4}$/.test(renewalYearFilter)) {
            yearSet.add(renewalYearFilter);
        }
        return Array.from(yearSet).sort((a, b) => Number(b) - Number(a));
    }, [availableRenewalYears, invoices, selectedFilterUser, renewalYearFilter]);

    const displayedInvoices = useMemo(() => {
        const list = selectedFilterUser
            ? invoices.filter((inv) => {
                  const yr = extractRenewalYear(inv.renewalDate);
                  if (renewalYearFilter === "NONE") return !yr;
                  if (renewalYearFilter === "PRE_2021") {
                      const invYr = extractRenewalYear(inv.invoiceDate);
                      return (invYr !== null && Number(invYr) < 2021) || (yr !== null && Number(yr) < 2021);
                  }
                  if (renewalYearFilter !== "ALL") return yr === renewalYearFilter;
                  return true;
              })
            : invoices;
        return [...list].sort(compareInvoicesByRenewalDesc);
    }, [invoices, selectedFilterUser, renewalYearFilter]);

    const groupedDisplayedInvoices = useMemo(() => {
        const groups = new Map<string, Invoice[]>();
        displayedInvoices.forEach((inv) => {
            const key = extractRenewalYear(inv.renewalDate) || "NONE";
            const bucket = groups.get(key);
            if (bucket) bucket.push(inv);
            else groups.set(key, [inv]);
        });
        const keys = Array.from(groups.keys()).sort((a, b) => {
            if (a === "NONE") return 1;
            if (b === "NONE") return -1;
            return Number(b) - Number(a);
        });
        return keys.map((key) => {
            const items = groups.get(key) || [];
            const subtotal = items.reduce((sum, item) => sum + (Number(item.totalAmount) || 0), 0);
            return {
                yearKey: key,
                label: key === "NONE" ? "No Renewal Date" : `Renewal Year: ${key}`,
                items,
                subtotal,
            };
        });
    }, [displayedInvoices]);

    const f = (key: keyof typeof emptyForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm(prev => ({ ...prev, [key]: e.target.value }));

    const formatINR = (amount?: number) => {
        if (amount == null) return "₹0.00";
        return "₹" + Number(amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    return (
        <div className="p-6 space-y-6">
            {/* Top Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        Invoices
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Manage customer invoices, Zoho Books billing synchronization, and manual attachments
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {canAttachInvoice && (
                        <input
                            type="file"
                            ref={rowAttachInputRef}
                            accept=".pdf,.png,.jpg,.jpeg,.webp"
                            className="hidden"
                            onChange={handleRowAttachUpload}
                        />
                    )}
                    {canCreateInvoice && (
                        <input
                            type="file"
                            ref={csvFileRef}
                            accept=".csv"
                            className="hidden"
                            onChange={handleCsvFileSelect}
                        />
                    )}
                    <Button onClick={() => fetchInvoices()} variant="outline" size="sm" className="gap-1">
                        <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>
                    <Button
                        onClick={handleExportCsv}
                        disabled={exportingCsv}
                        variant="outline"
                        size="sm"
                        className="gap-1 text-xs"
                        title="Export currently filtered invoices in Upload CSV format"
                    >
                        {exportingCsv ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                            <Download className="w-3.5 h-3.5" />
                        )}
                        Export CSV
                    </Button>
                    {isSuperOrWebAdmin && (
                        <div className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5">
                            <input
                                type="date"
                                value={journalDate}
                                onChange={(e) => setJournalDate(e.target.value)}
                                className="bg-transparent text-xs outline-none"
                                title="Sale date for Zoho Books daily journal"
                            />
                            <Button
                                onClick={handlePostDailyJournal}
                                disabled={postingJournal || !journalDate}
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs gap-1 text-primary hover:bg-primary/10"
                                title="Post daily Zoho Books journal (Dr Zoho Payments Sales - Unapplied, Cr Zoho Payments Clearing)"
                            >
                                {postingJournal ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                Post Journal
                            </Button>
                            <Button
                                onClick={handleToggleAutoJournal}
                                disabled={togglingJournal}
                                variant="ghost"
                                size="sm"
                                className={`h-7 px-2 text-xs gap-1 font-medium ${
                                    autoJournalEnabled
                                        ? "bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25"
                                        : "bg-rose-500/15 text-rose-600 hover:bg-rose-500/25"
                                }`}
                                title="Turn automatic daily Zoho Books journal cron ON or OFF"
                            >
                                {togglingJournal ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <span
                                        className={`inline-block w-2 h-2 rounded-full ${
                                            autoJournalEnabled ? "bg-emerald-500" : "bg-rose-500"
                                        }`}
                                    />
                                )}
                                Auto: {autoJournalEnabled ? "ON" : "OFF"}
                            </Button>
                        </div>
                    )}
                    {canCreateInvoice && (
                        <>
                            <Button
                                onClick={downloadSampleCsv}
                                variant="outline"
                                size="sm"
                                className="gap-1 text-xs"
                                title="Download CSV template format"
                            >
                                <Download className="w-3.5 h-3.5" />
                                Sample CSV
                            </Button>
                            <Button
                                disabled={uploadingCsv}
                                onClick={() => csvFileRef.current?.click()}
                                variant="outline"
                                size="sm"
                                className="gap-1 border-primary/30 text-primary hover:bg-primary/10"
                                title="Upload CSV to update invoices"
                            >
                                {uploadingCsv ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <Upload className="w-4 h-4" />
                                )}
                                Upload CSV
                            </Button>
                            <Button onClick={() => openCreate()} size="sm" className="gap-1 bg-primary text-primary-foreground">
                                <Plus className="w-4 h-4" />
                                Create Invoice
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {/* Mode Switcher */}
            <div className="flex flex-wrap items-center gap-2 border-b border-border/60 pb-3">
                <button
                    type="button"
                    onClick={() => setActiveTab("invoices")}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        activeTab === "invoices"
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-card text-muted-foreground border-border hover:text-foreground"
                    }`}
                >
                    <Receipt className="w-3.5 h-3.5" />
                    All Invoices
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab("gaps")}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        activeTab === "gaps"
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-card text-muted-foreground border-border hover:text-foreground"
                    }`}
                >
                    <CalendarRange className="w-3.5 h-3.5" />
                    Invoice Gaps (2020–2026)
                </button>
            </div>

            {activeTab === "gaps" ? (
                <InvoiceGapsPanel
                    refreshSignal={gapsRefreshKey}
                    onSelectUser={(user) => {
                        setSelectedFilterUser(user);
                        setActiveTab("invoices");
                        setPage(1);
                    }}
                    onCreateGapInvoice={handleCreateGapInvoice}
                />
            ) : (
            <>
            {/* CSV Import Summary / Error Alert */}
            {csvImportResult && (
                <div
                    role="alert"
                    className={`rounded-lg border p-4 text-xs shadow-sm ${
                        !csvImportResult.success
                            ? "border-destructive/50 bg-destructive/10 text-destructive"
                            : csvImportResult.skipped > 0 || csvImportResult.errors.length > 0
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                            : "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                    }`}
                >
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            {!csvImportResult.success ? (
                                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            ) : csvImportResult.skipped > 0 || csvImportResult.errors.length > 0 ? (
                                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                            ) : (
                                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            )}
                            <div className="space-y-1.5 min-w-0 flex-1">
                                <p className="font-semibold text-sm leading-tight">
                                    {!csvImportResult.success
                                        ? "CSV Import Failed"
                                        : csvImportResult.skipped > 0 || csvImportResult.errors.length > 0
                                        ? "CSV Import Completed with Skipped Rows"
                                        : "CSV Import Completed"}
                                </p>
                                {csvImportResult.error ? (
                                    <p>{csvImportResult.error}</p>
                                ) : (
                                    <p>
                                        {csvImportResult.totalRows !== undefined ? (
                                            <>
                                                Detected <span className="font-semibold">{csvImportResult.totalRows}</span> row(s):{" "}
                                                <span className="font-semibold">{csvImportResult.imported}</span> imported
                                                {(csvImportResult.duplicates ?? 0) > 0 && (
                                                    <>
                                                        {" "}(<span className="font-semibold">{csvImportResult.duplicates}</span> duplicate(s) marked [D])
                                                    </>
                                                )}
                                                ,{" "}
                                                {(csvImportResult.updated ?? 0) > 0 && (
                                                    <>
                                                        <span className="font-semibold">{csvImportResult.updated}</span> updated,{" "}
                                                    </>
                                                )}
                                                <span className="font-semibold">{csvImportResult.skipped}</span> skipped.
                                            </>
                                        ) : (
                                            <>
                                                Imported <span className="font-semibold">{csvImportResult.imported}</span>{" "}
                                                invoice(s)
                                                {(csvImportResult.duplicates ?? 0) > 0 && (
                                                    <>
                                                        {" "}(<span className="font-semibold">{csvImportResult.duplicates}</span> duplicate(s) marked [D])
                                                    </>
                                                )}
                                                {(csvImportResult.updated ?? 0) > 0 && (
                                                    <>
                                                        , updated <span className="font-semibold">{csvImportResult.updated}</span>
                                                    </>
                                                )}
                                                , skipped{" "}
                                                <span className="font-semibold">{csvImportResult.skipped}</span> row(s).
                                            </>
                                        )}
                                    </p>
                                )}
                                {csvImportResult.errors.length > 0 && (
                                    <ul className="mt-2 max-h-40 overflow-y-auto space-y-1 rounded-md border border-current/15 bg-background/60 p-2.5 font-mono text-[11px] list-disc list-inside">
                                        {csvImportResult.errors.map((errMsg, idx) => (
                                            <li key={idx} className="break-words">
                                                {errMsg}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setCsvImportResult(null)}
                            aria-label="Dismiss CSV import summary"
                            className="h-6 w-6 p-0 shrink-0 hover:bg-background/50"
                        >
                            <X className="w-3.5 h-3.5" />
                        </Button>
                    </div>
                </div>
            )}

            {/* KPI Cards */}
            {invUi.showKpiCards !== false && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <Card className="border-border/60 bg-card/60 shadow-sm">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Invoiced</p>
                            <h3 className="text-2xl font-bold text-foreground mt-1">{formatINR(stats.totalAmount)}</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">{stats.totalCount} invoices total</p>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                            <Receipt className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-border/60 bg-card/60 shadow-sm">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Paid Amount</p>
                            <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                                {formatINR(stats.paidAmount)}
                            </h3>
                            <p className="text-xs text-emerald-600/80 dark:text-emerald-400/80 mt-0.5 flex items-center gap-1 flex-wrap">
                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                                <span>{stats.paidCount ?? 0} paid</span>
                                {(stats.nonPaidCount ?? 0) > 0 && (
                                    <span className="text-muted-foreground">
                                        · {stats.nonPaidCount} non-paid ({formatINR(stats.nonPaidAmount ?? 0)})
                                    </span>
                                )}
                            </p>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-border/60 bg-card/60 shadow-sm">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Zoho Synced</p>
                            <h3 className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">{stats.zohoCount}</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">Automated Gateway Invoices</p>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
                            <Cloud className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-border/60 bg-card/60 shadow-sm">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Manual Invoices</p>
                            <h3 className="text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1">{stats.manualCount}</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">Offline & Historical Attachments</p>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400">
                            <FolderPlus className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-border/60 bg-card/60 shadow-sm">
                    <CardContent className="p-4 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Attachments</p>
                            <h3 className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{stats.attachedCount}</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {stats.missingAttachmentCount} missing attachment · {stats.totalCount} total invoices
                            </p>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400">
                            <Paperclip className="w-5 h-5" />
                        </div>
                    </CardContent>
                </Card>
            </div>
            )}

            {/* Filter & Search Bar */}
            <Card className="border-border/60 shadow-sm">
                <CardContent className="p-4 space-y-3">
                    <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                        {/* Search */}
                        <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2 max-w-lg">
                            <div className="relative flex-1">
                                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    type="text"
                                    placeholder="Search on any basis: invoice #, customer, email, plan, amount, notes, items..."
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="pl-9 h-9 text-sm"
                                />
                            </div>
                            <Button type="submit" size="sm" variant="secondary" className="h-9 px-3">
                                Search
                            </Button>
                        </form>

                        {/* Status & Source dropdown filters */}
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="w-36">
                                <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                                    <SelectTrigger className="h-9 text-xs">
                                        <SelectValue placeholder="All" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="ALL">All</SelectItem>
                                        <SelectItem value="PAID">Paid</SelectItem>
                                        <SelectItem value="SUSPENDED">Suspended</SelectItem>
                                        <SelectItem value="UNPAID">Unpaid</SelectItem>
                                        <SelectItem value="NA">NA</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="w-36">
                                <Select value={sourceFilter} onValueChange={v => { setSourceFilter(v); setPage(1); }}>
                                    <SelectTrigger className="h-9 text-xs">
                                        <SelectValue placeholder="All Sources" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="ALL">All Sources</SelectItem>
                                        <SelectItem value="SYSTEM">Zoho Books</SelectItem>
                                        <SelectItem value="MANUAL">Manual</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="w-40">
                                <Select value={renewalYearFilter} onValueChange={v => { setRenewalYearFilter(v); setPage(1); }}>
                                    <SelectTrigger className="h-9 text-xs">
                                        <SelectValue placeholder="All Renewal Years" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="ALL">All Renewal Years</SelectItem>
                                        {renewalYearOptions.map((yr) => (
                                            <SelectItem key={yr} value={yr}>
                                                Renewal {yr}
                                            </SelectItem>
                                        ))}
                                        <SelectItem value="PRE_2021">Before 2021 (&lt; 2021)</SelectItem>
                                        <SelectItem value="NONE">No Renewal Date</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setGroupByRenewalYear(prev => !prev)}
                                aria-pressed={groupByRenewalYear}
                                className={`h-9 text-xs gap-1.5 ${
                                    groupByRenewalYear
                                        ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
                                        : "text-muted-foreground hover:text-foreground"
                                }`}
                            >
                                <Layers className="w-3.5 h-3.5" />
                                <span>Group by Renewal Year</span>
                            </Button>

                            {(searchQuery || statusFilter !== "ALL" || sourceFilter !== "ALL" || renewalYearFilter !== "ALL" || selectedFilterUser) && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                        setSearchQuery("");
                                        setStatusFilter("ALL");
                                        setSourceFilter("ALL");
                                        setRenewalYearFilter("ALL");
                                        setSelectedFilterUser(null);
                                        setPage(1);
                                    }}
                                    className="h-9 text-xs text-muted-foreground hover:text-foreground gap-1"
                                >
                                    <X className="w-3.5 h-3.5" />
                                    Reset
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Pre-2021 & No-Renewal Scope Summary */}
                    {!selectedFilterUser && stats.totalCount > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/50 text-[11px]">
                            <span className="font-semibold text-muted-foreground">Invoice Scope:</span>
                            <button
                                type="button"
                                onClick={() => {
                                    setRenewalYearFilter(prev => prev === "PRE_2021" ? "ALL" : "PRE_2021");
                                    setPage(1);
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                                    renewalYearFilter === "PRE_2021"
                                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 font-semibold"
                                        : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                                }`}
                                title="Invoices dated or renewing before 2021 (legacy pre-2021 invoices are not in Zoho Books)"
                            >
                                <span>Before 2021: <strong>{stats.pre2021Count ?? 0}</strong></span>
                                {(stats.pre2021Count ?? 0) === 0 && (
                                    <span className="opacity-75">
                                        ({stats.earliestInvoiceDate ? `earliest ${stats.earliestInvoiceDate}` : "2021+ only"})
                                    </span>
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setRenewalYearFilter(prev => prev === "NONE" ? "ALL" : "NONE");
                                    setPage(1);
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                                    renewalYearFilter === "NONE"
                                        ? "bg-primary/15 text-primary border-primary/40 font-semibold"
                                        : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                                }`}
                                title="Click to filter invoices with no Renewal Date set"
                            >
                                <span>No Renewal Date: <strong>{stats.noRenewalCount ?? 0}</strong></span>
                            </button>
                        </div>
                    )}

                    {/* Active user filter pill if applicable */}
                    {selectedFilterUser && (
                        <div className="flex items-center gap-2 pt-1 border-t border-border/40 text-xs">
                            <span className="text-muted-foreground">Filtering by user:</span>
                            <Badge variant="secondary" className="gap-1 pr-1 font-normal">
                                {selectedFilterUser.name || selectedFilterUser.email}
                                <button
                                    onClick={() => setSelectedFilterUser(null)}
                                    className="hover:bg-muted-foreground/20 rounded p-0.5"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </Badge>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Invoices Master Table */}
            <Card className="border-border/60 shadow-sm">
                <CardHeader className="p-4 pb-0 flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-base font-semibold">
                            {selectedFilterUser ? `Invoices for ${selectedFilterUser.name || selectedFilterUser.email}` : "All Invoices"}
                        </CardTitle>
                        <CardDescription className="text-xs">
                            {(() => {
                                const visibleTotal = selectedFilterUser ? displayedInvoices.length : total;
                                return `Showing ${displayedInvoices.length} of ${visibleTotal} invoice${visibleTotal !== 1 ? "s" : ""}`;
                            })()}
                        </CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="p-0 mt-3">
                    <Table>
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                <TableHead className="w-[140px]">Invoice #</TableHead>
                                <TableHead>Customer</TableHead>
                                <TableHead>Plan & Details</TableHead>
                                <TableHead>Amount</TableHead>
                                <TableHead>Invoice Date</TableHead>
                                <TableHead className="whitespace-nowrap">Renewal Date</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Source</TableHead>
                                <TableHead className="text-center whitespace-nowrap w-[120px]">Attachment</TableHead>
                                {showActionsCol && <TableHead className="text-right w-[100px]">Actions</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={showActionsCol ? 10 : 9} className="text-center py-12">
                                        <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                                            <Loader2 className="w-6 h-6 animate-spin text-primary" />
                                            <span className="text-xs">Loading invoices...</span>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : displayedInvoices.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={showActionsCol ? 10 : 9} className="text-center py-12">
                                        <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                                            <FileText className="w-10 h-10 stroke-1 text-muted-foreground/50" />
                                            <p className="text-sm font-medium">
                                                {renewalYearFilter === "PRE_2021"
                                                    ? "No invoices before 2021"
                                                    : renewalYearFilter === "NONE"
                                                    ? "No invoices without a renewal date"
                                                    : "No invoices found"}
                                            </p>
                                            <p className="text-xs max-w-md">
                                                {renewalYearFilter === "PRE_2021"
                                                    ? `There are 0 invoices dated or renewing before 2021 in the database${stats.earliestInvoiceDate ? ` (earliest invoice: ${stats.earliestInvoiceDate})` : ""}. Pre-2021 legacy accounts will not receive synced Zoho invoices.`
                                                    : searchQuery || statusFilter !== "ALL" || sourceFilter !== "ALL" || renewalYearFilter !== "ALL"
                                                    ? "Try clearing your filters or searching with a different keyword."
                                                    : canCreateInvoice
                                                    ? "Click \"Create Invoice\" to attach an invoice to a customer."
                                                    : "No invoices have been recorded yet."}
                                            </p>
                                            {canCreateInvoice && (
                                                <Button onClick={() => openCreate()} size="sm" variant="outline" className="mt-2 text-xs">
                                                    <Plus className="w-3.5 h-3.5 mr-1" />
                                                    Create First Invoice
                                                </Button>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : (() => {
                                const renderInvoiceRow = (inv: Invoice) => {
                                    const invNumNorm = (inv.invoiceNumber || "").trim().toLowerCase();
                                    const invDupKey = `${inv.userId}::${invNumNorm}::${getRenewalDateKey(inv.renewalDate)}`;
                                    const showDuplicateBadge =
                                        Boolean(inv.isDuplicate) ||
                                        (Boolean(invNumNorm) && duplicateInvoiceKeys.has(invDupKey));
                                    const renewalYear = extractRenewalYear(inv.renewalDate);

                                    return (
                                        <TableRow key={inv.id} className="hover:bg-muted/40 transition-colors">
                                            {/* Invoice # */}
                                            <TableCell className="font-mono font-medium text-xs text-foreground">
                                                <div className="flex items-center gap-1.5">
                                                    <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                                                    <span className="truncate">{inv.invoiceNumber}</span>
                                                    {showDuplicateBadge && (
                                                        <span
                                                            title="Duplicate entry (shared Invoice Number & Renewal Date)"
                                                            className="inline-flex items-center justify-center shrink-0 rounded px-1 py-0 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                                        >
                                                            D
                                                        </span>
                                                    )}
                                                </div>
                                            </TableCell>

                                            {/* Customer */}
                                            <TableCell>
                                                {inv.userId > 0 && invUi.customerClickOpensModal !== false ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setTransactionsModalUser({
                                                                id: inv.userId,
                                                                name: inv.userName || null,
                                                                email: inv.userEmail || `User ID: ${inv.userId}`,
                                                            })
                                                        }
                                                        title="Click to view all transactions & invoices for this account"
                                                        className="flex items-center gap-2 min-w-[140px] text-left group/cust cursor-pointer focus:outline-none"
                                                    >
                                                        <div className="w-7 h-7 rounded-full bg-primary/10 group-hover/cust:bg-primary/20 transition-colors flex items-center justify-center text-primary font-bold text-xs shrink-0">
                                                            {(inv.userName || inv.userEmail)?.[0]?.toUpperCase() || "U"}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-xs font-semibold text-primary group-hover/cust:underline truncate">
                                                                {inv.userName || (inv.userId != null ? `Customer #${inv.userId}` : "Unknown Customer")}
                                                            </p>
                                                            <p className="text-[11px] text-primary/80 group-hover/cust:text-primary group-hover/cust:underline truncate font-mono">
                                                                {inv.userEmail || (inv.userId != null ? `User ID: ${inv.userId}` : "—")}
                                                            </p>
                                                        </div>
                                                    </button>
                                                ) : (
                                                    <div className="flex items-center gap-2 min-w-[140px]">
                                                        <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs shrink-0">
                                                            {(inv.userName || inv.userEmail)?.[0]?.toUpperCase() || "U"}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-xs font-medium text-foreground truncate">
                                                                {inv.userName || (inv.userId != null ? `Customer #${inv.userId}` : "Unknown Customer")}
                                                            </p>
                                                            <p className="text-[11px] text-muted-foreground truncate">
                                                                {inv.userEmail || (inv.userId != null ? `User ID: ${inv.userId}` : "—")}
                                                            </p>
                                                        </div>
                                                    </div>
                                                )}
                                            </TableCell>

                                            {/* Plan & Details */}
                                            <TableCell>
                                                <div className="text-xs">
                                                    <span className="font-medium text-foreground">{inv.planName || "—"}</span>
                                                    {inv.itemDetails && (
                                                        <p className="text-[11px] text-muted-foreground truncate max-w-[180px]">
                                                            {inv.itemDetails}
                                                        </p>
                                                    )}
                                                </div>
                                            </TableCell>

                                            {/* Amount */}
                                            <TableCell>
                                                <div className="text-xs">
                                                    <span className="font-semibold text-foreground">{formatINR(inv.totalAmount)}</span>
                                                    {inv.gstAmount != null && inv.gstAmount > 0 && (
                                                        <p className="text-[10px] text-muted-foreground">
                                                            GST: {formatINR(inv.gstAmount)}
                                                        </p>
                                                    )}
                                                    {inv.discountPercent != null && Number(inv.discountPercent) > 0 && (
                                                        <p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                                            Disc: {Number(inv.discountPercent)}%
                                                        </p>
                                                    )}
                                                </div>
                                            </TableCell>

                                            {/* Invoice Date */}
                                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                                {safeFormatDate(inv.invoiceDate)}
                                            </TableCell>

                                            {/* Renewal Date */}
                                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <span>{safeFormatDate(inv.renewalDate)}</span>
                                                    {renewalYear && (
                                                        <span className="inline-flex items-center rounded px-1.5 py-0 text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                                                            RY {renewalYear}
                                                        </span>
                                                    )}
                                                </div>
                                            </TableCell>

                                            {/* Status */}
                                            <TableCell>
                                                <div className="flex flex-col items-start gap-1">
                                                    <Badge
                                                        variant="outline"
                                                        className={`text-[11px] font-medium uppercase ${
                                                            inv.status === "PAID"
                                                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800"
                                                                : inv.status === "PENDING"
                                                                ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800"
                                                                : "bg-muted text-muted-foreground"
                                                        }`}
                                                    >
                                                        {inv.status}
                                                    </Badge>
                                                    {(() => {
                                                        const linkedQ =
                                                            quotationByInvoiceId[inv.id] ||
                                                            latestQuotationByUserId[inv.userId];
                                                        if (!linkedQ) return null;
                                                        return (
                                                            <div className="flex flex-wrap items-center gap-1">
                                                                <Badge
                                                                    variant="secondary"
                                                                    className="text-[10px] px-1.5 py-0 h-4 font-mono"
                                                                    title={
                                                                        linkedQ.lastFollowedUpAt
                                                                            ? `Last followed up: ${String(linkedQ.lastFollowedUpAt).slice(0, 16).replace("T", " ")}`
                                                                            : undefined
                                                                    }
                                                                >
                                                                    Follow-ups: {Number(linkedQ.followupCount || 0)}
                                                                </Badge>
                                                                {linkedQ.lastFollowedUpAt && (
                                                                    <span className="text-[10px] text-muted-foreground">
                                                                        {String(linkedQ.lastFollowedUpAt).slice(0, 10)}
                                                                    </span>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openQuotationFollowup(linkedQ)}
                                                                    title={`Follow-up draft for ${linkedQ.quoteNumber}`}
                                                                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-primary hover:underline cursor-pointer"
                                                                >
                                                                    <MessageSquare className="w-2.5 h-2.5" />
                                                                    Draft
                                                                </button>
                                                            </div>
                                                        );
                                                    })()}
                                                </div>
                                            </TableCell>

                                            {/* Source */}
                                            <TableCell>
                                                <Badge
                                                    variant="secondary"
                                                    className="text-[10px] font-medium tracking-wide uppercase"
                                                >
                                                    {inv.source === "SYSTEM" ? "Zoho Books" : "Manual"}
                                                </Badge>
                                            </TableCell>

                                            {/* Attachment / PDF */}
                                            <TableCell className="text-center whitespace-nowrap">
                                                {(() => {
                                                    const isManual = (inv.source || "").toUpperCase() !== "SYSTEM";
                                                    const hasAttachment = Boolean(inv.hasAttachment);
                                                    const isRowDownloading = downloadingId === inv.id;
                                                    const isRowAttaching = attachingId === inv.id;

                                                    if (!isManual) {
                                                        return inv.hasPdf ? (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-7 px-2 text-xs gap-1 text-primary hover:text-primary hover:bg-primary/10"
                                                                title="Download Invoice PDF"
                                                                disabled={isRowDownloading}
                                                                onClick={() => handleDownload(inv)}
                                                            >
                                                                {isRowDownloading ? (
                                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                ) : (
                                                                    <Download className="w-3.5 h-3.5" />
                                                                )}
                                                                <span>PDF</span>
                                                            </Button>
                                                        ) : (
                                                            <span className="text-[11px] text-muted-foreground/50">—</span>
                                                        );
                                                    }

                                                    if (!hasAttachment) {
                                                        return canAttachInvoice ? (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-7 px-2.5 text-xs gap-1 border-border hover:bg-primary hover:text-primary-foreground"
                                                                title="Attach PDF or receipt image"
                                                                disabled={isRowAttaching}
                                                                onClick={() => triggerRowAttach(inv.id)}
                                                            >
                                                                {isRowAttaching ? (
                                                                    <Loader2 className="w-3 h-3 animate-spin" />
                                                                ) : (
                                                                    <Paperclip className="w-3 h-3" />
                                                                )}
                                                                <span>Attach</span>
                                                            </Button>
                                                        ) : (
                                                            <span className="text-[11px] text-muted-foreground/50">—</span>
                                                        );
                                                    }

                                                    return (
                                                        <div className="inline-flex items-center justify-center gap-1">
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-7 w-7 p-0 text-primary hover:text-primary hover:bg-primary/10"
                                                                title="Download Attachment"
                                                                aria-label="Download Attachment"
                                                                disabled={isRowDownloading || isRowAttaching}
                                                                onClick={() => handleDownload(inv)}
                                                            >
                                                                {isRowDownloading ? (
                                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                ) : (
                                                                    <Download className="w-3.5 h-3.5" />
                                                                )}
                                                            </Button>
                                                            {canAttachInvoice && (
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground hover:bg-muted"
                                                                    title="Replace Attachment"
                                                                    aria-label="Replace Attachment"
                                                                    disabled={isRowAttaching}
                                                                    onClick={() => triggerRowAttach(inv.id)}
                                                                >
                                                                    {isRowAttaching ? (
                                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                    ) : (
                                                                        <Paperclip className="w-3.5 h-3.5" />
                                                                    )}
                                                                </Button>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </TableCell>

                                            {/* Actions */}
                                            {showActionsCol && (
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        {canEditInvoice && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                                                title="Edit Metadata"
                                                                onClick={() => openEdit(inv)}
                                                            >
                                                                <Pencil className="w-3.5 h-3.5" />
                                                            </Button>
                                                        )}
                                                        {canDeleteInvoice && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                className="h-7 w-7 p-0 text-destructive/70 hover:text-destructive hover:bg-destructive/10"
                                                                title="Delete Invoice"
                                                                disabled={deletingId === inv.id}
                                                                onClick={() => handleDelete(inv)}
                                                            >
                                                                {deletingId === inv.id ? (
                                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                ) : (
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                )}
                                                            </Button>
                                                        )}
                                                    </div>
                                                </TableCell>
                                            )}
                                        </TableRow>
                                    );
                                };

                                if (!groupByRenewalYear) {
                                    return displayedInvoices.map(renderInvoiceRow);
                                }

                                return groupedDisplayedInvoices.map((group) => (
                                    <Fragment key={group.yearKey}>
                                        <TableRow className="bg-muted/50 hover:bg-muted/50 border-y border-border/80">
                                            <TableCell colSpan={showActionsCol ? 10 : 9} className="py-2 px-4 whitespace-nowrap">
                                                <div className="flex items-center justify-between gap-4">
                                                    <div className="inline-flex items-center gap-2">
                                                        <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                                                        <span className="text-xs font-semibold text-foreground">
                                                            {group.label}
                                                        </span>
                                                        <Badge variant="secondary" className="text-[10px] font-semibold">
                                                            {group.items.length} {group.items.length === 1 ? "invoice" : "invoices"}
                                                        </Badge>
                                                    </div>
                                                    <span className="text-xs font-mono font-semibold text-foreground">
                                                        Subtotal: {formatINR(group.subtotal)}
                                                    </span>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                        {group.items.map(renderInvoiceRow)}
                                    </Fragment>
                                ));
                            })()}
                        </TableBody>
                    </Table>

                    {/* Pagination */}
                    {total > limit && (
                        <div className="flex items-center justify-between px-4 py-3 border-t border-border/50 text-xs">
                            <span className="text-muted-foreground">
                                Page {page} of {Math.ceil(total / limit)}
                            </span>
                            <div className="flex gap-1">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page <= 1}
                                    onClick={() => setPage(p => Math.max(1, p - 1))}
                                    className="h-7 text-xs"
                                >
                                    Previous
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={page >= Math.ceil(total / limit)}
                                    onClick={() => setPage(p => p + 1)}
                                    className="h-7 text-xs"
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
            </>
            )}

            {/* Create / Edit Invoice Dialog */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-semibold flex items-center gap-2">
                            <Receipt className="w-5 h-5 text-primary" />
                            {editingInvoice ? `Edit Invoice: ${editingInvoice.invoiceNumber}` : "Create New Invoice"}
                        </DialogTitle>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        {/* User Picker (only editable when creating) */}
                        {!editingInvoice ? (
                            <div className="space-y-2 p-3 rounded-lg bg-muted/40 border border-border/60">
                                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                    Target Customer <span className="text-destructive">*</span>
                                </Label>

                                {modalSelectedUser ? (
                                    <div className="flex items-center justify-between p-2 rounded-md bg-background border border-border">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xs">
                                                {((modalSelectedUser.name || modalSelectedUser.email || "U")[0] || "U").toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="text-xs font-medium text-foreground">
                                                    {modalSelectedUser.name || modalSelectedUser.email}
                                                </p>
                                                <p className="text-[11px] text-muted-foreground">{modalSelectedUser.email}</p>
                                            </div>
                                        </div>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setModalSelectedUser(null)}
                                            className="h-7 text-xs text-muted-foreground hover:text-foreground"
                                        >
                                            Change
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        <div className="flex gap-2">
                                            <Input
                                                placeholder={`Username or email (e.g. khushi or user@${APP_DOMAIN})`}
                                                value={modalUserQuery}
                                                onChange={e => setModalUserQuery(e.target.value)}
                                                onKeyDown={e => e.key === "Enter" && (e.preventDefault(), searchModalUsers())}
                                                className="h-8 text-xs"
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                onClick={searchModalUsers}
                                                disabled={modalUserSearching || !modalUserQuery.trim()}
                                                className="h-8 text-xs px-3"
                                            >
                                                {modalUserSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Lookup"}
                                            </Button>
                                        </div>

                                        {modalUserResults.length > 0 && (
                                            <div className="border border-border/80 rounded-md divide-y divide-border/60 bg-background max-h-36 overflow-y-auto">
                                                {modalUserResults.map(u => (
                                                    <div
                                                        key={u.id}
                                                        onClick={() => {
                                                            setModalSelectedUser(u);
                                                            setModalUserResults([]);
                                                        }}
                                                        className="p-2 flex items-center justify-between hover:bg-muted/50 cursor-pointer transition-colors"
                                                    >
                                                        <div>
                                                            <p className="text-xs font-medium text-foreground">{u.name || u.email}</p>
                                                            <p className="text-[11px] text-muted-foreground">{u.email}</p>
                                                        </div>
                                                        <Button size="sm" variant="ghost" className="h-6 text-xs text-primary">
                                                            Select
                                                        </Button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="p-2.5 rounded-md bg-muted/30 border border-border/40 flex items-center justify-between">
                                <div>
                                    <span className="text-[11px] text-muted-foreground block">Customer:</span>
                                    <span className="text-xs font-medium text-foreground">
                                        {modalSelectedUser?.name || modalSelectedUser?.email || "User #" + editingInvoice.userId}
                                    </span>
                                </div>
                                <Badge variant="outline" className="text-[10px]">ID: {editingInvoice.userId}</Badge>
                            </div>
                        )}

                        {/* Invoice Essentials */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label className="text-xs">Invoice Number <span className="text-destructive">*</span></Label>
                                <Input
                                    placeholder="e.g. INV-2026-001"
                                    value={form.invoiceNumber}
                                    onChange={f("invoiceNumber")}
                                    className="h-8 text-xs"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs">Invoice Date <span className="text-destructive">*</span></Label>
                                <Input
                                    type="date"
                                    value={form.invoiceDate}
                                    onChange={f("invoiceDate")}
                                    className="h-8 text-xs"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs">Plan Name</Label>
                                <Input
                                    placeholder="e.g. Standard 1 TB (Yearly)"
                                    value={form.planName}
                                    onChange={f("planName")}
                                    className="h-8 text-xs"
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs">Status</Label>
                                <Select value={form.status} onValueChange={v => setForm(p => ({ ...p, status: v }))}>
                                    <SelectTrigger className="h-8 text-xs">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="PAID">PAID</SelectItem>
                                        <SelectItem value="VOID">VOID / CANCELLED</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Financial Amounts with Auto GST & Discount */}
                        <div className="space-y-2 p-3 rounded-lg bg-muted/20 border border-border/40">
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                <div className="space-y-1">
                                    <Label className="text-xs">Base Amount (₹)</Label>
                                    <Input
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={form.baseAmount}
                                        onChange={e => handleBaseAmountChange(e.target.value)}
                                        className="h-8 text-xs"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs">GST Amount 18% (₹)</Label>
                                    <Input
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={form.gstAmount}
                                        onChange={e => {
                                            setAmountsDirty(false);
                                            f("gstAmount")(e);
                                        }}
                                        className="h-8 text-xs"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs font-semibold">Total Amount (₹)</Label>
                                    <Input
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={form.totalAmount}
                                        onChange={e => {
                                            setAmountsDirty(false);
                                            f("totalAmount")(e);
                                        }}
                                        className="h-8 text-xs font-semibold"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <Label className="text-xs">Discount (%)</Label>
                                    <Input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        max="100"
                                        placeholder="0"
                                        value={form.discountPercent}
                                        onChange={e => handleDiscountChange(e.target.value)}
                                        className="h-8 text-xs"
                                    />
                                </div>
                            </div>
                            {(() => {
                                if (!amountsDirty) return null;
                                const preview = computeDiscountedAmounts(form.baseAmount, form.discountPercent);
                                if (!preview || preview.disc <= 0) return null;
                                return (
                                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                                        After {preview.disc}% discount: Taxable ₹{preview.netTaxable.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + 18% GST ₹{preview.gst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} = Total ₹{preview.total.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </p>
                                );
                            })()}
                        </div>

                        {/* Dates */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                                <Label className="text-xs">Payment Date</Label>
                                <Input
                                    type="date"
                                    value={form.paymentDate}
                                    onChange={f("paymentDate")}
                                    className="h-8 text-xs"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Due Date</Label>
                                <Input
                                    type="date"
                                    value={form.dueDate}
                                    onChange={f("dueDate")}
                                    className="h-8 text-xs"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Renewal / Expiry Date</Label>
                                <Input
                                    type="date"
                                    value={form.renewalDate}
                                    onChange={f("renewalDate")}
                                    className="h-8 text-xs"
                                />
                            </div>
                        </div>

                        {/* Details & Notes */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label className="text-xs">Item Details / Line Item</Label>
                                <Textarea
                                    placeholder="Specific details shown on bill"
                                    rows={2}
                                    value={form.itemDetails}
                                    onChange={f("itemDetails")}
                                    className="text-xs resize-none"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Internal Notes</Label>
                                <Textarea
                                    placeholder="Admin notes or payment reference"
                                    rows={2}
                                    value={form.notes}
                                    onChange={f("notes")}
                                    className="text-xs resize-none"
                                />
                            </div>
                        </div>

                        {/* Attachment Upload (PDF / Image) */}
                        <div className="space-y-1 pt-1">
                            <Label className="text-xs">
                                Attachment (PDF / Image) <span className="text-muted-foreground font-normal">(Max 10 MB)</span>
                            </Label>
                            <div className="flex items-center gap-2">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                                    onChange={e => setPdfFile(e.target.files?.[0] || null)}
                                    className="text-xs file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-primary file:text-primary-foreground hover:file:cursor-pointer"
                                />
                                {pdfFile && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setPdfFile(null);
                                            if (fileInputRef.current) fileInputRef.current.value = "";
                                        }}
                                        className="h-7 text-xs text-destructive hover:bg-destructive/10"
                                    >
                                        Remove
                                    </Button>
                                )}
                            </div>
                            {editingInvoice && Boolean(editingInvoice.hasAttachment) && !pdfFile && (
                                <p className="text-[11px] text-muted-foreground">
                                    Current invoice has an attachment. Uploading a new file will replace it.
                                </p>
                            )}
                        </div>
                    </div>

                    <DialogFooter className="gap-2 sm:gap-0 mt-3">
                        <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="button" size="sm" onClick={handleSave} disabled={saving} className="gap-1">
                            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {editingInvoice ? "Save Changes" : "Create Invoice"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <AlertDialog
                open={Boolean(deleteTarget)}
                onOpenChange={(open) => {
                    if (!open && deletingId === null) {
                        setDeleteTarget(null);
                    }
                }}
            >
                <AlertDialogContent className="bg-card border-border max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2 text-foreground">
                            <div className="w-8 h-8 rounded-lg bg-destructive/10 border border-destructive/25 flex items-center justify-center text-destructive shrink-0">
                                <AlertTriangle className="w-4 h-4" />
                            </div>
                            <span>Are you sure you want to delete this invoice?</span>
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-3 text-xs text-muted-foreground pt-1">
                                <p>
                                    You are about to permanently delete invoice{" "}
                                    <strong className="font-mono text-foreground">
                                        {deleteTarget?.invoiceNumber || `#${deleteTarget?.id}`}
                                    </strong>
                                    {deleteTarget?.userEmail ? (
                                        <>
                                            {" "}for{" "}
                                            <strong className="text-foreground">{deleteTarget.userEmail}</strong>
                                        </>
                                    ) : null}
                                    .
                                </p>
                                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-amber-800 dark:text-amber-300 font-medium">
                                    ⚠️ Warning: This will permanently remove the invoice record and any attached PDF/receipt file. This action cannot be undone.
                                </div>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deletingId !== null}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={deletingId !== null}
                            onClick={(e) => {
                                e.preventDefault();
                                void handleConfirmDelete();
                            }}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90 gap-1.5"
                        >
                            {deletingId !== null && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>Yes, Delete Invoice</span>
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <UserTransactionsModal
                open={Boolean(transactionsModalUser)}
                user={transactionsModalUser}
                onClose={() => setTransactionsModalUser(null)}
                onUpdated={() => {
                    void fetchInvoices();
                }}
            />

            <CsvImportMappingModal
                open={Boolean(pendingCsvFile)}
                file={pendingCsvFile}
                importing={uploadingCsv}
                onClose={() => !uploadingCsv && setPendingCsvFile(null)}
                onConfirm={handleConfirmCsvImport}
            />

            <QuotationFollowupModal
                target={followupTarget}
                open={followupOpen}
                onOpenChange={setFollowupOpen}
                onLogged={handleFollowupLogged}
            />
        </div>
    );
}
