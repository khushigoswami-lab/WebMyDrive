import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ReceiptText,
  Download,
  Loader2,
  Copy,
  Check,
  Search,
  ExternalLink,
  Calendar,
  CreditCard,
  Building2,
  FileText,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Plus,
  Upload,
  FileSpreadsheet,
  X,
  Paperclip,
  Trash2,
  Layers,
} from "lucide-react";
import { api, getApiUrl, getAuthToken } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import CsvImportMappingModal from "@/components/admin/CsvImportMappingModal";
import { usePermissions } from "@/contexts/PermissionsContext";
import { usePortalUiConfig } from "@/contexts/PortalUiConfigContext";
import { useUser } from "@/contexts/UserContext";

interface InvoiceRecord {
  id: number;
  orderId?: number | string | null;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string | null;
  paymentDate?: string | null;
  expiryDate?: string | null;
  renewalDate?: string | null;
  planName?: string | null;
  itemDetails?: string | null;
  baseAmount?: number | string | null;
  gstAmount?: number | string | null;
  totalAmount: number | string;
  discountPercent?: number | string | null;
  currency?: string | null;
  status: "PAID" | "PENDING" | "CANCELLED" | "VOID" | string;
  source?: string | null;
  notes?: string | null;
  createdAt?: string | null;
  hasPdf?: number | boolean;
  hasAttachment?: number | boolean;
  isDuplicate?: number | boolean;
}

interface UserTransactionsModalProps {
  open: boolean;
  user: {
    id: number;
    name?: string | null;
    email: string;
    organizationUnit?: string | null;
    planName?: string | null;
  } | null;
  onClose: () => void;
  onUpdated?: () => void;
}

function formatMoney(amount: number | string | null | undefined): string {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

const PAID_STATUSES = new Set(["PAID", "ACTIVE", "COMPLETED", "SUCCESS", "SETTLED"]);

function isPaidStatus(status?: string | null): boolean {
  return PAID_STATUSES.has((status || "").toUpperCase());
}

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

function compareInvoicesByRenewalDesc(a: InvoiceRecord, b: InvoiceRecord): number {
  const primaryDiff =
    dateTimestamp(b.renewalDate || b.invoiceDate || b.createdAt) -
    dateTimestamp(a.renewalDate || a.invoiceDate || a.createdAt);
  if (primaryDiff !== 0) return primaryDiff;
  const invDiff =
    dateTimestamp(b.invoiceDate || b.createdAt) - dateTimestamp(a.invoiceDate || a.createdAt);
  if (invDiff !== 0) return invDiff;
  return (b.id || 0) - (a.id || 0);
}

export default function UserTransactionsModal({
  open,
  user,
  onClose,
  onUpdated,
}: UserTransactionsModalProps) {
  const { user: currentUser } = useUser();
  const { can } = usePermissions();
  const { uiConfig } = usePortalUiConfig();
  const modalUi = uiConfig.transactionsModal;
  const canCreateInvoice = can("invoices", "create");
  const canEditInvoice = can("invoices", "edit");
  const canDeleteInvoice = can("invoices", "delete");
  const canAttachInvoice = canEditInvoice || Boolean(currentUser?.userRights?.canAttachInvoices);

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [accountCreatedAt, setAccountCreatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PAID">("ALL");
  const [renewalFilter, setRenewalFilter] = useState<string>("ALL");
  const [groupByRenewalYear, setGroupByRenewalYear] = useState<boolean>(
    Boolean(modalUi.defaultGroupByRenewal)
  );
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  useEffect(() => {
    setGroupByRenewalYear(Boolean(modalUi.defaultGroupByRenewal));
  }, [modalUi.defaultGroupByRenewal]);
  const [attachingId, setAttachingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<
    | { mode: "single"; invoice: InvoiceRecord }
    | { mode: "bulk"; invoices: InvoiceRecord[] }
    | null
  >(null);
  const [copiedNumber, setCopiedNumber] = useState<string | null>(null);

  // Per-row attachment upload ref
  const attachFileRef = useRef<HTMLInputElement | null>(null);
  const attachTargetIdRef = useRef<number | null>(null);

  // Manual Add Invoice Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [submittingInvoice, setSubmittingInvoice] = useState(false);
  const [addAttachmentFile, setAddAttachmentFile] = useState<File | null>(null);
  const addFileInputRef = useRef<HTMLInputElement | null>(null);
  const [newInvoice, setNewInvoice] = useState({
    invoiceNumber: "",
    invoiceDate: new Date().toISOString().slice(0, 10),
    renewalDate: "",
    planName: "",
    taxableAmount: "",
    gstPercent: "18",
    discountPercent: "",
    status: "PAID",
    notes: "",
  });

  const addTaxable = parseFloat(newInvoice.taxableAmount);
  const addGstPct = parseFloat(newInvoice.gstPercent);
  const addDiscPctRaw = parseFloat(newInvoice.discountPercent);
  const addDiscPct = !isNaN(addDiscPctRaw) ? Math.min(100, Math.max(0, addDiscPctRaw)) : 0;
  const addTaxableValid = !isNaN(addTaxable) && addTaxable > 0;
  const addGstPctValid = !isNaN(addGstPct) && addGstPct >= 0 && addGstPct <= 100;
  const addDiscAmount = addTaxableValid ? Math.round(addTaxable * (addDiscPct / 100) * 100) / 100 : 0;
  const addNetTaxable = addTaxableValid ? Math.max(0, Math.round((addTaxable - addDiscAmount) * 100) / 100) : 0;
  const addGstAmount = addTaxableValid && addGstPctValid ? Math.round(addNetTaxable * addGstPct) / 100 : 0;
  const addTotal = addTaxableValid ? Math.round((addNetTaxable + addGstAmount) * 100) / 100 : 0;

  // CSV Import State
  const csvFileRef = useRef<HTMLInputElement | null>(null);
  const [pendingCsvFile, setPendingCsvFile] = useState<File | null>(null);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvImportResult, setCsvImportResult] = useState<{
    success: boolean;
    totalRows?: number;
    imported: number;
    updated?: number;
    duplicates?: number;
    skipped: number;
    errors: string[];
    error?: string;
  } | null>(null);

  const openAddModal = () => {
    const year = new Date().getFullYear();
    const rand = Math.floor(1000 + Math.random() * 9000);
    setNewInvoice({
      invoiceNumber: `INV-${year}-${rand}`,
      invoiceDate: new Date().toISOString().slice(0, 10),
      renewalDate: "",
      planName: user?.planName || "Cloud Storage - 5 TB",
      taxableAmount: "",
      gstPercent: "18",
      discountPercent: "",
      status: "PAID",
      notes: "",
    });
    setAddAttachmentFile(null);
    if (addFileInputRef.current) {
      addFileInputRef.current.value = "";
    }
    setShowAddModal(true);
  };

  const handleAddInvoiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    if (!addTaxableValid) {
      toast.error("Please enter a valid taxable amount in INR.");
      return;
    }
    if (!addGstPctValid) {
      toast.error("GST (%) must be between 0 and 100.");
      return;
    }

    setSubmittingInvoice(true);
    try {
      const token = getAuthToken();
      const formData = new FormData();
      formData.append("userId", String(user.id));
      if (newInvoice.invoiceNumber.trim()) {
        formData.append("invoiceNumber", newInvoice.invoiceNumber.trim());
      }
      formData.append("invoiceDate", newInvoice.invoiceDate);
      if (newInvoice.renewalDate) {
        formData.append("renewalDate", newInvoice.renewalDate);
      }
      formData.append("planName", newInvoice.planName.trim() || "Cloud Storage");
      formData.append("baseAmount", String(addNetTaxable));
      formData.append("gstPercent", String(addGstPct));
      formData.append("gstAmount", String(addGstAmount));
      formData.append("totalAmount", String(addTotal));
      if (newInvoice.discountPercent !== "") {
        formData.append("discountPercent", newInvoice.discountPercent);
      }
      formData.append("status", newInvoice.status);
      if (newInvoice.notes.trim()) {
        formData.append("notes", newInvoice.notes.trim());
      }
      if (addAttachmentFile) {
        formData.append("attachment", addAttachmentFile);
      }

      const postInvoice = async (force: boolean) => {
        if (force) formData.set("forceAttach", "1");
        const r = await fetch(getApiUrl("/admin/invoices"), {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        const j = await r.json().catch(() => ({}));
        return { response: r, res: j };
      };
      let { response, res } = await postInvoice(false);
      if (response.status === 409 && res?.code === "ATTACHMENT_MISMATCH") {
        const proceed = window.confirm(`${res.error}.\n\nUpload anyway?`);
        if (!proceed) {
          toast.error(res.error);
          return;
        }
        ({ response, res } = await postInvoice(true));
      }
      if (response.ok && res && res.success) {
        toast.success(`Invoice ${res.invoice?.invoiceNumber || "created"} added successfully!`);
        setShowAddModal(false);
        setAddAttachmentFile(null);
        if (addFileInputRef.current) {
          addFileInputRef.current.value = "";
        }
        fetchInvoices();
        onUpdated?.();
      } else {
        toast.error(res?.error || "Failed to create invoice");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to create invoice");
    } finally {
      setSubmittingInvoice(false);
    }
  };

  const triggerAttachFile = (invoiceId: number) => {
    attachTargetIdRef.current = invoiceId;
    attachFileRef.current?.click();
  };

  const handleRowAttachUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = attachTargetIdRef.current;
    if (!file || !targetId) return;

    const formData = new FormData();
    formData.append("attachment", file);

    setAttachingId(targetId);
    try {
      const token = getAuthToken();
      const send = async (force: boolean) => {
        if (force) formData.set("forceAttach", "1");
        const r = await fetch(getApiUrl(`/admin/invoices/${targetId}/attachment`), {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        return { r, data: await r.json().catch(() => ({})) };
      };
      let { r: res, data } = await send(false);
      if (res.status === 409 && data?.code === "ATTACHMENT_MISMATCH") {
        if (!window.confirm(`${data.error}.\n\nUpload anyway?`)) {
          toast.error(data.error);
          return;
        }
        ({ r: res, data } = await send(true));
      }
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Failed to upload attachment");
      }
      toast.success("Attachment uploaded successfully");
      await fetchInvoices();
      onUpdated?.();
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload attachment");
    } finally {
      setAttachingId(null);
      attachTargetIdRef.current = null;
      if (attachFileRef.current) {
        attachFileRef.current.value = "";
      }
    }
  };

  const handleCsvFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (csvFileRef.current) {
      csvFileRef.current.value = "";
    }
    if (!file || !user?.id) return;
    setPendingCsvFile(file);
  };

  const handleConfirmCsvImport = async (
    file: File,
    columnMap: Record<string, number>,
    userMode: "target" | "csv"
  ) => {
    if (!user?.id) return;

    const formData = new FormData();
    formData.append("csvFile", file);
    formData.append("userId", String(user.id));
    formData.append("columnMap", JSON.stringify(columnMap));
    formData.append("userMode", userMode);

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
          if (skipped > 0) parts.push(`${skipped} skipped`);
          toast.success(`CSV import complete: ${parts.join(", ")}.`);
        } else if (skipped > 0) {
          toast.warning(`${skipped} row(s) skipped. See import summary below.`);
        } else {
          toast.info("No invoice rows were imported.");
        }
        setPendingCsvFile(null);
        await fetchInvoices();
        if (imported > 0 || updated > 0) {
          onUpdated?.();
        }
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

  const downloadSampleCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextYear = new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10);
    const fmt = (iso: string) => iso.split("-").reverse().join("-"); // DD-MM-YYYY
    const yr = new Date().getFullYear();
    const csvContent =
      "Email,Invoice Number,Invoice Date,Plan Name,Original Total Amount,Status,Notes,Renewal Date,Rate (Excl. Tax),Discount (%),Discount Amount,Amount (Excl. Tax),Tax Amount,Total (Incl. Tax),Quantity,Tax Rate (%)\n" +
      `${user?.email || "customer@example.com"},INV-${yr}-001,${fmt(today)},Cloud Storage - Premium,10620,PAID,Annual subscription,${fmt(nextYear)},"9,000.00",0,0,"9,000.00","1,620.00","10,620.00",1,18\n` +
      `${user?.email || "customer@example.com"},INV-${yr}-002,${fmt(today)},Cloud Storage - Enterprise,17700,PAID,Renewal payment,${fmt(nextYear)},"15,000.00",40,"6,000.00","9,000.00","1,620.00","10,620.00",1,18\n`;

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "webmydrive_invoices_sample.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Sample CSV template downloaded");
  };

  const fetchInvoices = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const res = await api.get(`/admin/invoices/user/${user.id}`);
      if (res && Array.isArray(res.invoices)) {
        setInvoices(res.invoices);
      } else {
        setInvoices([]);
      }
      setAccountCreatedAt(res?.user?.accountCreatedAt ?? null);
    } catch (err: any) {
      toast.error(err.message || "Failed to load user transactions");
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && user?.id) {
      setSearch("");
      setStatusFilter("ALL");
      setRenewalFilter("ALL");
      setAccountCreatedAt(null);
      setCsvImportResult(null);
      setPendingCsvFile(null);
      setShowAddModal(false);
      fetchInvoices();
    } else {
      setInvoices([]);
      setAccountCreatedAt(null);
      setRenewalFilter("ALL");
      setCsvImportResult(null);
      setPendingCsvFile(null);
      setShowAddModal(false);
    }
  }, [open, user?.id]);

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedNumber(text);
    toast.success(`Copied: ${text}`);
    setTimeout(() => setCopiedNumber(null), 2000);
  };

  const handleDownloadPdf = async (inv: InvoiceRecord) => {
    setDownloadingId(inv.id);
    try {
      const token = getAuthToken();
      const url = getApiUrl(`/invoices/download/${inv.id}`);
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || "Failed to download PDF invoice");
      }

      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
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
      a.download = filenameMatch?.[1] || `${cleanInvNum}${extFromMime}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success(`Downloaded ${inv.invoiceNumber || "Invoice"}`);
    } catch (err: any) {
      toast.error(err.message || "Could not download invoice attachment");
    } finally {
      setDownloadingId(null);
    }
  };

  const executeDeleteTarget = async (
    target:
      | { mode: "single"; invoice: InvoiceRecord }
      | { mode: "bulk"; invoices: InvoiceRecord[] }
  ) => {
    if (target.mode === "single") {
      const inv = target.invoice;
      const label = inv.invoiceNumber || `#${inv.id}`;
      setDeletingId(inv.id);
      try {
        await api.delete(`/admin/invoices/${inv.id}`);
        setInvoices((prev) => prev.filter((item) => item.id !== inv.id));
        toast.success(`Invoice ${label} deleted`);
        setDeleteConfirmTarget(null);
        onUpdated?.();
      } catch (err: any) {
        toast.error(err?.message || "Failed to delete invoice");
      } finally {
        setDeletingId(null);
      }
      return;
    }

    const targets = target.invoices;
    if (targets.length === 0 || bulkDeleting) {
      setDeleteConfirmTarget(null);
      return;
    }

    setBulkDeleting(true);
    let deletedCount = 0;
    const deletedIds = new Set<number>();
    const failedMessages: string[] = [];

    try {
      for (const inv of targets) {
        try {
          await api.delete(`/admin/invoices/${inv.id}`);
          deletedIds.add(inv.id);
          deletedCount++;
        } catch (err: any) {
          failedMessages.push(
            `${inv.invoiceNumber || `#${inv.id}`}: ${err?.message || "Failed"}`
          );
        }
      }

      if (deletedIds.size > 0) {
        setInvoices((prev) => prev.filter((item) => !deletedIds.has(item.id)));
        onUpdated?.();
      }

      if (failedMessages.length === 0) {
        toast.success(`Deleted ${deletedCount} invoice(s)`);
      } else if (deletedCount > 0) {
        toast.warning(
          `Deleted ${deletedCount} invoice(s), ${failedMessages.length} failed: ${failedMessages[0]}`
        );
      } else {
        toast.error(failedMessages[0] || "Failed to delete invoices");
      }
      setDeleteConfirmTarget(null);
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleDeleteInvoice = (inv: InvoiceRecord) => {
    const target = { mode: "single" as const, invoice: inv };
    if (modalUi.confirmBeforeDelete === false) {
      void executeDeleteTarget(target);
      return;
    }
    setDeleteConfirmTarget(target);
  };

  const handleDeleteFiltered = () => {
    if (filteredInvoices.length === 0 || bulkDeleting) return;
    const target = { mode: "bulk" as const, invoices: [...filteredInvoices] };
    if (modalUi.confirmBeforeDelete === false) {
      void executeDeleteTarget(target);
      return;
    }
    setDeleteConfirmTarget(target);
  };

  const executeConfirmedDelete = async () => {
    if (!deleteConfirmTarget) return;
    await executeDeleteTarget(deleteConfirmTarget);
  };

  // KPI Calculations
  const stats = useMemo(() => {
    const totalCount = invoices.length;
    let totalBilled = 0;
    let totalPaid = 0;
    let pendingCount = 0;
    let attachedCount = 0;
    let missingAttachCount = 0;

    invoices.forEach((inv) => {
      const amt = Number(inv.totalAmount) || 0;
      totalBilled += amt;
      const st = (inv.status || "").toUpperCase();
      if (isPaidStatus(st)) {
        totalPaid += amt;
      } else if (st === "PENDING" || st === "UNPAID") {
        pendingCount++;
      }
      if (Boolean(inv.hasAttachment)) {
        attachedCount++;
      } else if ((inv.source || "MANUAL").toUpperCase() !== "SYSTEM") {
        missingAttachCount++;
      }
    });

    return { totalCount, totalBilled, totalPaid, pendingCount, attachedCount, missingAttachCount };
  }, [invoices]);

  const duplicateInvoiceKeys = useMemo(() => {
    const counts = new Map<string, number>();
    invoices.forEach((inv) => {
      const num = (inv.invoiceNumber || "").trim().toLowerCase();
      if (!num) return;
      const key = `${num}::${getRenewalDateKey(inv.renewalDate)}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const dupSet = new Set<string>();
    counts.forEach((count, key) => {
      if (count > 1) dupSet.add(key);
    });
    return dupSet;
  }, [invoices]);

  const renewalYearMeta = useMemo(() => {
    const counts = new Map<string, number>();
    const yearsSet = new Set<string>();
    let hasNone = false;

    invoices.forEach((inv) => {
      const yr = extractRenewalYear(inv.renewalDate);
      if (yr) {
        yearsSet.add(yr);
        counts.set(yr, (counts.get(yr) || 0) + 1);
      } else {
        hasNone = true;
        counts.set("NONE", (counts.get("NONE") || 0) + 1);
      }
    });

    const years = Array.from(yearsSet).sort((a, b) => Number(b) - Number(a));
    return { years, hasNone, counts };
  }, [invoices]);

  // Filtered & Sorted List
  const filteredInvoices = useMemo(() => {
    return invoices
      .filter((inv) => {
        const q = search.trim().toLowerCase();
        const matchesSearch =
          !q ||
          (inv.invoiceNumber && inv.invoiceNumber.toLowerCase().includes(q)) ||
          (inv.planName && inv.planName.toLowerCase().includes(q)) ||
          (inv.itemDetails && inv.itemDetails.toLowerCase().includes(q)) ||
          (inv.notes && inv.notes.toLowerCase().includes(q));

        const st = (inv.status || "").toUpperCase();
        const matchesStatus = statusFilter === "PAID" ? isPaidStatus(st) : true;

        const yr = extractRenewalYear(inv.renewalDate);
        let matchesRenewal = true;
        if (renewalFilter === "NONE") {
          matchesRenewal = !yr;
        } else if (renewalFilter !== "ALL") {
          matchesRenewal = yr === renewalFilter;
        }

        return matchesSearch && matchesStatus && matchesRenewal;
      })
      .sort(compareInvoicesByRenewalDesc);
  }, [invoices, search, statusFilter, renewalFilter]);

  const groupedInvoices = useMemo(() => {
    const groups = new Map<string, InvoiceRecord[]>();
    filteredInvoices.forEach((inv) => {
      const key = extractRenewalYear(inv.renewalDate) || "NONE";
      const list = groups.get(key);
      if (list) list.push(inv);
      else groups.set(key, [inv]);
    });

    const orderedKeys = Array.from(groups.keys()).sort((a, b) => {
      if (a === "NONE") return 1;
      if (b === "NONE") return -1;
      return Number(b) - Number(a);
    });

    return orderedKeys.map((key) => {
      const items = groups.get(key) || [];
      const subtotal = items.reduce((sum, item) => sum + (Number(item.totalAmount) || 0), 0);
      return {
        yearKey: key,
        label: key === "NONE" ? "No Renewal Date" : `Renewal Year: ${key}`,
        items,
        subtotal,
      };
    });
  }, [filteredInvoices]);

  const createdDateInfo = useMemo(() => {
    if (!accountCreatedAt) return null;
    const d = new Date(accountCreatedAt);
    if (Number.isNaN(d.getTime())) return null;
    const createdYear = d.getFullYear();
    const currentYear = Math.max(2026, new Date().getFullYear());
    const expectedYears: number[] = [];
    if (createdYear <= currentYear) {
      for (let yr = createdYear; yr <= currentYear; yr++) {
        expectedYears.push(yr);
      }
    } else {
      expectedYears.push(createdYear);
    }
    const coveredYears = new Set<string>();
    invoices.forEach((inv) => {
      const invYr = extractRenewalYear(inv.invoiceDate);
      const renYr = extractRenewalYear(inv.renewalDate);
      if (invYr) coveredYears.add(invYr);
      if (renYr) coveredYears.add(renYr);
      if (!invYr && !renYr) {
        const createdYr = extractRenewalYear(inv.createdAt);
        if (createdYr) coveredYears.add(createdYr);
      }
    });
    const missingYears = expectedYears.filter((yr) => !coveredYears.has(String(yr)));
    const expectedCount = expectedYears.length;
    const formatted = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    return { formatted, createdYear, currentYear, expectedCount, missingYears };
  }, [accountCreatedAt, invoices]);

  if (!user) return null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => !v && !showAddModal && !pendingCsvFile && !deleteConfirmTarget && onClose()}
      >
        <DialogContent className="max-w-6xl w-[95vw] max-h-[90vh] flex flex-col p-0 overflow-hidden bg-card border-border shadow-2xl">
          {/* Header */}
          <DialogHeader className="p-6 pb-4 border-b border-border bg-surface-2/30 shrink-0">
            <div className="flex items-start justify-between gap-4 pr-8">
              <div>
                <DialogTitle className="text-xl font-bold flex items-center gap-2.5 text-foreground font-display">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <ReceiptText className="w-5 h-5" />
                  </div>
                  <span>Transaction & Invoice History</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-foreground">{user.name || "User"}</span>
                  <span>•</span>
                  <span className="font-mono text-primary">{user.email}</span>
                  {user.planName && (
                    <>
                      <span>•</span>
                      <span className="px-2 py-0.5 rounded-full bg-surface-3 text-[11px] font-medium text-foreground">
                        {user.planName}
                      </span>
                    </>
                  )}
                  {createdDateInfo && (
                    <>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                        <Calendar className="w-3 h-3" />
                        Created: {createdDateInfo.formatted}
                      </span>
                    </>
                  )}
                </DialogDescription>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={fetchInvoices}
                disabled={loading}
                className="gap-1.5 text-xs h-8 shrink-0"
                title="Refresh transaction history"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin text-primary")} />
                <span>Refresh</span>
              </Button>
            </div>

            {/* Quick KPI Cards */}
            {modalUi.showKpiCards !== false && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                <div className="p-3 rounded-xl bg-surface-1 border border-border/70 shadow-2xs">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                    Total Invoices
                  </span>
                  <p className="text-lg font-black text-foreground font-display mt-0.5">
                    {stats.totalCount}
                  </p>
                  {createdDateInfo && (
                    <div className="mt-0.5 space-y-0.5">
                      <p className={cn(
                        "text-[11px] font-medium",
                        stats.totalCount > createdDateInfo.expectedCount
                          ? "text-amber-600 dark:text-amber-400"
                          : createdDateInfo.missingYears.length === 0 && stats.totalCount === createdDateInfo.expectedCount
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-muted-foreground"
                      )}>
                        Yearly ({createdDateInfo.createdYear}–{createdDateInfo.currentYear}): {createdDateInfo.expectedCount} expected
                        {stats.totalCount > createdDateInfo.expectedCount ? ` (+${stats.totalCount - createdDateInfo.expectedCount} extra)` : ""}
                      </p>
                      {createdDateInfo.missingYears.length > 0 && (
                        <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          Missing ({createdDateInfo.missingYears.length}): {createdDateInfo.missingYears.join(", ")}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-surface-1 border border-border/70 shadow-2xs">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                    Total Billed
                  </span>
                  <p className="text-lg font-black text-foreground font-display mt-0.5">
                    {formatMoney(stats.totalBilled)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 shadow-2xs">
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
                    Total Paid
                  </span>
                  <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-display mt-0.5">
                    {formatMoney(stats.totalPaid)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-surface-1 border border-border/70 shadow-2xs">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                    Attachments
                  </span>
                  <p className="text-lg font-black text-foreground font-display mt-0.5">
                    {stats.attachedCount} Attached
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {stats.missingAttachCount} missing
                  </p>
                </div>
              </div>
            )}
          </DialogHeader>

          {/* Toolbar: Search + Filter Tabs + Action Buttons */}
          <div className="p-4 px-6 border-b border-border bg-surface-1/40 flex flex-col gap-3 shrink-0">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="relative w-full sm:max-w-xs">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search invoice #, plan..."
                    className="h-8 pl-8 text-xs bg-surface-2/60 border-border"
                  />
                </div>

                <div className="hidden sm:flex items-center gap-1 p-0.5 bg-surface-2 rounded-lg border border-border/70 shrink-0">
                  {(
                    [
                      { id: "ALL", label: "All" },
                      { id: "PAID", label: "Paid" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={cn(
                        "px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
                        statusFilter === tab.id
                          ? "bg-card text-foreground shadow-xs border border-border/60"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Buttons: Delete All/Filtered + Sample CSV + Upload CSV + Add Invoice */}
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {canAttachInvoice && (
                  <input
                    type="file"
                    ref={attachFileRef}
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={handleRowAttachUpload}
                  />
                )}
                {canCreateInvoice && (
                  <input
                    type="file"
                    ref={csvFileRef}
                    accept=".csv,text/csv,application/vnd.ms-excel"
                    className="hidden"
                    onChange={handleCsvFileSelect}
                  />
                )}

                {canDeleteInvoice && filteredInvoices.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={bulkDeleting || loading || deletingId !== null}
                    onClick={handleDeleteFiltered}
                    className="h-8 px-2.5 text-xs gap-1.5 border-destructive/40 text-destructive hover:bg-destructive hover:text-destructive-foreground hover:border-destructive cursor-pointer"
                    title={
                      filteredInvoices.length === invoices.length
                        ? `Delete all ${filteredInvoices.length} shown invoice(s)`
                        : `Delete ${filteredInvoices.length} filtered invoice(s)`
                    }
                  >
                    {bulkDeleting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {filteredInvoices.length === invoices.length
                        ? `Delete All (${filteredInvoices.length})`
                        : `Delete Filtered (${filteredInvoices.length})`}
                    </span>
                  </Button>
                )}

                {canCreateInvoice && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={downloadSampleCsv}
                      className="h-8 px-2.5 text-xs gap-1.5 border-border hover:bg-surface-2 text-muted-foreground hover:text-foreground"
                      title="Download CSV Template with sample format"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="hidden sm:inline">Sample CSV</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingCsv}
                      onClick={() => csvFileRef.current?.click()}
                      className="h-8 px-2.5 text-xs gap-1.5 border-border hover:bg-surface-2 text-foreground"
                      title="Upload CSV of invoices for this user"
                    >
                      {uploadingCsv ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      )}
                      <span>Upload CSV</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      onClick={openAddModal}
                      className="h-8 px-3 text-xs gap-1.5 bg-primary text-white hover:bg-primary/90 shadow-2xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Invoice</span>
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Renewal Year Categorization Bar */}
            {invoices.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1 mr-1">
                    <Calendar className="w-3 h-3" />
                    Renewal Year:
                  </span>
                  <button
                    type="button"
                    onClick={() => setRenewalFilter("ALL")}
                    className={cn(
                      "px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer whitespace-nowrap",
                      renewalFilter === "ALL"
                        ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                        : "bg-surface-2/80 text-muted-foreground border-border/70 hover:text-foreground hover:bg-surface-2"
                    )}
                  >
                    All ({invoices.length})
                  </button>
                  {renewalYearMeta.years.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setRenewalFilter(yr)}
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer whitespace-nowrap",
                        renewalFilter === yr
                          ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                          : "bg-surface-2/80 text-muted-foreground border-border/70 hover:text-foreground hover:bg-surface-2"
                      )}
                    >
                      {yr} ({renewalYearMeta.counts.get(yr) || 0})
                    </button>
                  ))}
                  {renewalYearMeta.hasNone && (
                    <button
                      type="button"
                      onClick={() => setRenewalFilter("NONE")}
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer whitespace-nowrap",
                        renewalFilter === "NONE"
                          ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                          : "bg-surface-2/80 text-muted-foreground border-border/70 hover:text-foreground hover:bg-surface-2"
                      )}
                    >
                      No Renewal Date ({renewalYearMeta.counts.get("NONE") || 0})
                    </button>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setGroupByRenewalYear((prev) => !prev)}
                  aria-pressed={groupByRenewalYear}
                  className={cn(
                    "h-7 px-2.5 text-[11px] gap-1.5 shrink-0 cursor-pointer",
                    groupByRenewalYear
                      ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
                      : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Layers className="w-3 h-3" />
                  <span>Group by Renewal Year</span>
                </Button>
              </div>
            )}
          </div>

          {/* Table Content */}
          <div className="flex-1 overflow-y-auto p-6 min-h-[260px] space-y-4">
            {csvImportResult && (
              <div
                role="alert"
                className={cn(
                  "rounded-xl border p-3.5 text-xs shadow-2xs",
                  !csvImportResult.success
                    ? "border-destructive/50 bg-destructive/10 text-destructive"
                    : csvImportResult.skipped > 0 || csvImportResult.errors.length > 0
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                )}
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
                    <div className="space-y-1 min-w-0 flex-1">
                      <p className="font-semibold text-xs leading-tight">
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
                        <ul className="mt-2 max-h-36 overflow-y-auto space-y-1 rounded-lg border border-current/15 bg-background/60 p-2 font-mono text-[11px] list-disc list-inside">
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
            {loading ? (
              <div className="flex flex-col items-center justify-center h-48 gap-3 text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <p className="text-xs font-medium">Fetching transaction ledger & invoices…</p>
              </div>
            ) : filteredInvoices.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-center p-6 rounded-2xl border border-dashed border-border bg-surface-2/30">
                <div className="w-12 h-12 rounded-2xl bg-surface-3 flex items-center justify-center text-muted-foreground mb-3">
                  <FileText className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-foreground">No Transactions Found</h4>
                <p className="text-xs text-muted-foreground max-w-sm mt-1">
                  {search || statusFilter !== "ALL" || renewalFilter !== "ALL"
                    ? "No invoices match your current search or filters."
                    : "No billing transactions or invoices have been recorded for this user yet."}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-border overflow-x-auto bg-surface-1 shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-surface-2/70 text-muted-foreground font-semibold">
                      <th className="py-2.5 px-3 whitespace-nowrap">Invoice #</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Date</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Renewal Date</th>
                      <th className="py-2.5 px-3">Plan / Description</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Taxable</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">GST (18%)</th>
                      <th className="py-2.5 px-3 text-right font-bold text-foreground whitespace-nowrap">Total Paid</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap">Status</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(() => {
                      const renderInvoiceRow = (inv: InvoiceRecord) => {
                        const st = (inv.status || "").toUpperCase();
                        const isPaid = isPaidStatus(st);
                        const isPending = st === "PENDING" || st === "UNPAID";
                        const isVoid = st === "CANCELLED" || st === "VOID";
                        const invNumNorm = (inv.invoiceNumber || "").trim().toLowerCase();
                        const invDupKey = `${invNumNorm}::${getRenewalDateKey(inv.renewalDate)}`;
                        const showDuplicateBadge =
                          Boolean(inv.isDuplicate) ||
                          (Boolean(invNumNorm) && duplicateInvoiceKeys.has(invDupKey));

                        return (
                          <tr
                            key={inv.id}
                            className="hover:bg-surface-2/40 transition-colors group"
                          >
                            {/* Invoice # */}
                            <td className="py-2.5 px-3 font-mono font-bold text-foreground whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span>{inv.invoiceNumber || `#${inv.id}`}</span>
                                {showDuplicateBadge && (
                                  <span
                                    title="Duplicate entry (shared Invoice Number & Renewal Date)"
                                    className="inline-flex items-center justify-center shrink-0 rounded px-1 py-0 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                  >
                                    D
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleCopy(inv.invoiceNumber || String(inv.id))}
                                  className="text-muted-foreground hover:text-foreground transition-colors p-1"
                                  title="Copy Invoice Number"
                                >
                                  {copiedNumber === (inv.invoiceNumber || String(inv.id)) ? (
                                    <Check className="w-3 h-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                  )}
                                </button>
                              </div>
                              {inv.source && (
                                <span className="text-[10px] uppercase font-mono font-normal text-muted-foreground">
                                  {inv.source}
                                </span>
                              )}
                            </td>

                            {/* Date */}
                            <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap">
                              <div>{formatDate(inv.invoiceDate || inv.createdAt)}</div>
                              {inv.paymentDate && inv.paymentDate !== inv.invoiceDate && (
                                <span className="text-[10px] text-muted-foreground/80 block">
                                  Paid {formatDate(inv.paymentDate)}
                                </span>
                              )}
                            </td>

                            {/* Renewal Date */}
                            <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap">
                              {formatDate(inv.renewalDate)}
                            </td>

                            {/* Plan Name */}
                            <td className="py-2.5 px-3 max-w-[200px]">
                              <p className="font-semibold text-foreground truncate">
                                {inv.planName || "Cloud Storage"}
                              </p>
                              {inv.itemDetails && inv.itemDetails !== inv.planName && (
                                <p className="text-[11px] text-muted-foreground truncate" title={inv.itemDetails}>
                                  {inv.itemDetails}
                                </p>
                              )}
                            </td>

                            {/* Base Amount */}
                            <td className="py-2.5 px-3 text-right font-mono text-muted-foreground whitespace-nowrap">
                              {inv.baseAmount ? formatMoney(inv.baseAmount) : "—"}
                            </td>

                            {/* GST Amount */}
                            <td className="py-2.5 px-3 text-right font-mono text-muted-foreground whitespace-nowrap">
                              {inv.gstAmount ? formatMoney(inv.gstAmount) : "—"}
                            </td>

                            {/* Total Amount */}
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-foreground text-sm whitespace-nowrap">
                              <div>{formatMoney(inv.totalAmount)}</div>
                              {inv.discountPercent != null && Number(inv.discountPercent) > 0 && (
                                <div className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                  Disc: {Number(inv.discountPercent)}%
                                </div>
                              )}
                            </td>

                            {/* Status Badge */}
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={cn(
                                  "inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider border",
                                  isPaid
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                                    : isPending
                                      ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25"
                                      : isVoid
                                        ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25"
                                        : "bg-surface-3 text-muted-foreground border-border"
                                )}
                              >
                                {inv.status || "UNKNOWN"}
                              </span>
                            </td>

                            {/* Actions */}
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              {(() => {
                                const isManual = (inv.source || "").toUpperCase() !== "SYSTEM";
                                const hasAttachment = Boolean(inv.hasAttachment);
                                const isRowDownloading = downloadingId === inv.id;
                                const isRowAttaching = attachingId === inv.id;
                                const isRowDeleting = deletingId === inv.id;
                                const rowBusy = isRowDownloading || isRowAttaching || isRowDeleting || bulkDeleting;

                                const deleteBtn = canDeleteInvoice ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleDeleteInvoice(inv)}
                                    disabled={rowBusy}
                                    className="h-7 w-7 p-0 border-border text-destructive hover:bg-destructive hover:text-destructive-foreground hover:border-destructive transition-all cursor-pointer"
                                    title={`Delete invoice ${inv.invoiceNumber || `#${inv.id}`}`}
                                    aria-label={`Delete invoice ${inv.invoiceNumber || `#${inv.id}`}`}
                                  >
                                    {isRowDeleting ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-3 h-3" />
                                    )}
                                  </Button>
                                ) : null;

                                if (!isManual) {
                                  return (
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => handleDownloadPdf(inv)}
                                        disabled={rowBusy}
                                        className="h-7 px-2.5 text-xs gap-1.5 border-border hover:bg-primary hover:text-white transition-all cursor-pointer"
                                        title="Download official GST tax invoice PDF"
                                      >
                                        {isRowDownloading ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Download className="w-3 h-3" />
                                        )}
                                        <span>PDF</span>
                                      </Button>
                                      {deleteBtn}
                                    </div>
                                  );
                                }

                                if (!hasAttachment) {
                                  if (!canAttachInvoice && !deleteBtn) {
                                    return <span className="text-[11px] text-muted-foreground/50">—</span>;
                                  }
                                  return (
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      {canAttachInvoice && (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => triggerAttachFile(inv.id)}
                                          disabled={rowBusy}
                                          className="h-7 px-2.5 text-xs gap-1.5 border-border hover:bg-primary hover:text-white transition-all cursor-pointer"
                                          title="Attach PDF or receipt image"
                                        >
                                          {isRowAttaching ? (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          ) : (
                                            <Paperclip className="w-3 h-3" />
                                          )}
                                          <span>Attach</span>
                                        </Button>
                                      )}
                                      {deleteBtn}
                                    </div>
                                  );
                                }

                                return (
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleDownloadPdf(inv)}
                                      disabled={rowBusy}
                                      className="h-7 px-2.5 text-xs gap-1.5 border-border hover:bg-primary hover:text-white transition-all cursor-pointer"
                                      title="Download invoice attachment"
                                    >
                                      {isRowDownloading ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Download className="w-3 h-3" />
                                      )}
                                      <span>Attachment</span>
                                    </Button>
                                    {canAttachInvoice && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => triggerAttachFile(inv.id)}
                                        disabled={rowBusy}
                                        className="h-7 w-7 p-0 border-border hover:bg-surface-2 transition-all cursor-pointer"
                                        title="Replace attachment"
                                        aria-label="Replace attachment"
                                      >
                                        {isRowAttaching ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Paperclip className="w-3 h-3" />
                                        )}
                                      </Button>
                                    )}
                                    {deleteBtn}
                                  </div>
                                );
                              })()}
                            </td>
                          </tr>
                        );
                      };

                      if (!groupByRenewalYear) {
                        return filteredInvoices.map(renderInvoiceRow);
                      }

                      return groupedInvoices.map((group) => (
                        <React.Fragment key={group.yearKey}>
                          <tr className="bg-surface-2/85 border-y border-border/80">
                            <td colSpan={9} className="py-2 px-3 whitespace-nowrap">
                              <div className="flex items-center justify-between gap-4">
                                <div className="inline-flex items-center gap-2">
                                  <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                                  <span className="text-xs font-bold text-foreground">
                                    {group.label}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10.5px] font-semibold">
                                    {group.items.length} {group.items.length === 1 ? "invoice" : "invoices"}
                                  </span>
                                </div>
                                <span className="text-xs font-mono font-bold text-foreground">
                                  Subtotal: {formatMoney(group.subtotal)}
                                </span>
                              </div>
                            </td>
                          </tr>
                          {group.items.map(renderInvoiceRow)}
                        </React.Fragment>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 px-6 border-t border-border bg-surface-2/40 flex items-center justify-between shrink-0">
            <p className="text-xs text-muted-foreground">
              Official GST tax invoices aligned with Zoho Books.
            </p>
            <Button variant="default" size="sm" onClick={onClose} className="px-5 text-xs h-8">
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Manual Add Invoice Dialog */}
      <Dialog open={showAddModal} onOpenChange={(v) => !v && !submittingInvoice && setShowAddModal(false)}>
        <DialogContent className="max-w-md bg-card border-border shadow-2xl p-0 overflow-hidden">
          <DialogHeader className="p-5 pb-4 border-b border-border bg-surface-2/40">
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-foreground">
              <Plus className="w-4 h-4 text-primary" />
              <span>Add Transaction / Invoice</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Create a record for <span className="font-semibold text-foreground">{user?.email}</span>
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddInvoiceSubmit} className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-foreground">Invoice Number</Label>
                <Input
                  value={newInvoice.invoiceNumber}
                  onChange={(e) => setNewInvoice({ ...newInvoice, invoiceNumber: e.target.value })}
                  placeholder="e.g. INV-2026-1001"
                  className="h-8 text-xs font-mono mt-1"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-foreground">Invoice Date</Label>
                <Input
                  type="date"
                  value={newInvoice.invoiceDate}
                  onChange={(e) => setNewInvoice({ ...newInvoice, invoiceDate: e.target.value })}
                  className="h-8 text-xs mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-foreground">Plan / Description</Label>
                <Input
                  value={newInvoice.planName}
                  onChange={(e) => setNewInvoice({ ...newInvoice, planName: e.target.value })}
                  placeholder="e.g. Cloud Storage - 5 TB"
                  className="h-8 text-xs mt-1"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-foreground">
                  Renewal Date <span className="text-muted-foreground font-normal">(Optional)</span>
                </Label>
                <Input
                  type="date"
                  value={newInvoice.renewalDate}
                  onChange={(e) => setNewInvoice({ ...newInvoice, renewalDate: e.target.value })}
                  className="h-8 text-xs mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-foreground">Taxable Amount (₹ INR) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={newInvoice.taxableAmount}
                  onChange={(e) => setNewInvoice({ ...newInvoice, taxableAmount: e.target.value })}
                  placeholder="e.g. 4200"
                  required
                  className="h-8 text-xs font-mono mt-1 font-bold"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-foreground">GST (%) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={newInvoice.gstPercent}
                  onChange={(e) => setNewInvoice({ ...newInvoice, gstPercent: e.target.value })}
                  placeholder="18"
                  required
                  className="h-8 text-xs font-mono mt-1"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-foreground">Discount (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={newInvoice.discountPercent}
                  onChange={(e) => setNewInvoice({ ...newInvoice, discountPercent: e.target.value })}
                  placeholder="0"
                  className="h-8 text-xs font-mono mt-1"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-foreground">Status</Label>
                <select
                  value={newInvoice.status}
                  onChange={(e) => setNewInvoice({ ...newInvoice, status: e.target.value })}
                  className="w-full h-8 px-2 rounded-md border border-input bg-background text-xs font-semibold mt-1 focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="PAID">PAID</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
            </div>

            {/* GST Auto Split Preview */}
            {addTaxableValid && (
              <div className="p-2.5 rounded-lg bg-surface-2 border border-border/80 text-[11px] space-y-1">
                {addDiscPct > 0 && (
                  <>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Gross Amount:</span>
                      <span className="font-mono">₹{addTaxable.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>Discount ({addDiscPct}%):</span>
                      <span className="font-mono">-₹{addDiscAmount.toFixed(2)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-muted-foreground">
                  <span>Taxable Base:</span>
                  <span className="font-mono">
                    ₹{addNetTaxable.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>GST ({addGstPctValid ? addGstPct : 0}%):</span>
                  <span className="font-mono">
                    ₹{addGstAmount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-foreground pt-1 border-t border-border/60">
                  <span>Total Amount:</span>
                  <span className="font-mono text-primary">₹{addTotal.toFixed(2)}</span>
                </div>
              </div>
            )}

            <div>
              <Label className="text-xs font-semibold text-foreground">Notes / Reference (Optional)</Label>
              <Input
                value={newInvoice.notes}
                onChange={(e) => setNewInvoice({ ...newInvoice, notes: e.target.value })}
                placeholder="e.g. Manual payment via NEFT / UTR ref"
                className="h-8 text-xs mt-1"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-foreground">
                Attachment (PDF / Image) <span className="text-muted-foreground font-normal">(Optional)</span>
              </Label>
              <div className="flex items-center gap-2 mt-1">
                <input
                  ref={addFileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setAddAttachmentFile(e.target.files?.[0] || null)}
                  className="text-xs w-full file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-primary/10 file:text-primary hover:file:bg-primary/20 hover:file:cursor-pointer"
                />
                {addAttachmentFile && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setAddAttachmentFile(null);
                      if (addFileInputRef.current) {
                        addFileInputRef.current.value = "";
                      }
                    }}
                    className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 shrink-0"
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>

            <DialogFooter className="pt-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submittingInvoice}
                onClick={() => setShowAddModal(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submittingInvoice}
                className="h-8 text-xs gap-1.5 bg-primary text-white font-semibold"
              >
                {submittingInvoice ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <span>Create Invoice</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Delete Invoice Warning Dialog */}
      <AlertDialog
        open={Boolean(deleteConfirmTarget)}
        onOpenChange={(v) => {
          if (!v && deletingId === null && !bulkDeleting) {
            setDeleteConfirmTarget(null);
          }
        }}
      >
        <AlertDialogContent className="bg-card border-border max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-foreground">
              <div className="w-8 h-8 rounded-lg bg-destructive/10 border border-destructive/25 flex items-center justify-center text-destructive shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <span>
                {deleteConfirmTarget?.mode === "bulk"
                  ? `Are you sure you want to delete ${deleteConfirmTarget.invoices.length} invoice(s)?`
                  : "Are you sure you want to delete this invoice?"}
              </span>
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-xs text-muted-foreground pt-1">
                {deleteConfirmTarget?.mode === "bulk" ? (
                  <p>
                    You are about to permanently delete{" "}
                    <strong className="text-foreground">
                      {deleteConfirmTarget.invoices.length} shown invoice(s)
                    </strong>{" "}
                    for{" "}
                    <strong className="text-foreground">
                      {user?.email || user?.name || "this user"}
                    </strong>
                    .
                  </p>
                ) : (
                  <p>
                    You are about to permanently delete invoice{" "}
                    <strong className="font-mono text-foreground">
                      {deleteConfirmTarget?.invoice.invoiceNumber ||
                        `#${deleteConfirmTarget?.invoice.id}`}
                    </strong>{" "}
                    for{" "}
                    <strong className="text-foreground">
                      {user?.email || user?.name || "this user"}
                    </strong>
                    .
                  </p>
                )}
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-amber-800 dark:text-amber-300 font-medium">
                  ⚠️ Warning: This will permanently remove the invoice record(s) and any attached PDF/receipt file(s). This action cannot be undone.
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingId !== null || bulkDeleting}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingId !== null || bulkDeleting}
              onClick={(e) => {
                e.preventDefault();
                void executeConfirmedDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 gap-1.5"
            >
              {(deletingId !== null || bulkDeleting) && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>
                {deleteConfirmTarget?.mode === "bulk"
                  ? `Yes, Delete All (${deleteConfirmTarget.invoices.length})`
                  : "Yes, Delete Invoice"}
              </span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CsvImportMappingModal
        open={Boolean(pendingCsvFile)}
        file={pendingCsvFile}
        targetUser={user}
        importing={uploadingCsv}
        onClose={() => !uploadingCsv && setPendingCsvFile(null)}
        onConfirm={handleConfirmCsvImport}
      />
    </>
  );
}
