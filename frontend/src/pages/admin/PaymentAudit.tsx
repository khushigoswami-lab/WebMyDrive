import { useState, useEffect } from "react";
import { CheckCircle2, XCircle, Clock, RefreshCw, Send, Loader2, FileText, Search, X, Layers, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface AuditRow {
  orderId: number;
  userId: number;
  userName: string | null;
  userEmail: string;
  planName: string;
  amount: number;
  paidAt: string;
  paymentId: string | null;
  creatorStatus: string;
  creatorRecordId: string | null;
  salesEntryId: number | null;
  salesEntryNumber: string | null;
  salesEntryStatus: "CREATED" | "INVOICED" | null;
  invoiceNumber: string | null;
  workspaceStatus: string | null;
  googleEmail: string | null;
  googleStatus: "provisioned" | "pending" | "unknown";
}

interface InvoicePreview {
  invoiceId: string;
  invoiceNumber: string;
  pdfBase64: string;
  customerEmail: string;
  customerName: string;
  planName: string;
  orderId: number;
  salesEntryNumber?: string;
  creatorRecordId?: string;
  isTest?: boolean;
}

const googleBadge = {
  provisioned: { label: "Provisioned", cls: "bg-success/10 text-success border-success/30", icon: CheckCircle2 },
  pending:     { label: "Pending",     cls: "bg-warning/10 text-warning border-warning/30", icon: Clock },
  unknown:     { label: "Not Provisioned", cls: "bg-danger/10 text-danger border-danger/30", icon: XCircle },
};

const creatorBadge: Record<string, { label: string; cls: string; icon: typeof CheckCircle2 }> = {
  synced:    { label: "Synced", cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20", icon: CheckCircle2 },
  simulated: { label: "Local Only", cls: "bg-amber-500/10 text-amber-600 border-amber-500/20", icon: Clock },
  pending:   { label: "Pending", cls: "bg-amber-500/10 text-amber-600 border-amber-500/20", icon: Clock },
  failed:    { label: "Failed", cls: "bg-danger/10 text-danger border-danger/30", icon: XCircle },
};

function InvoicePreviewModal({ preview, onSend, onCancel, sending }: {
  preview: InvoicePreview;
  onSend: () => void;
  onCancel: () => void;
  sending: boolean;
}) {
  const hasPdf = Boolean(preview.pdfBase64 && preview.pdfBase64.length > 32);
  const pdfUrl = hasPdf ? `data:application/pdf;base64,${preview.pdfBase64}` : "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">Invoice Preview</h2>
              {preview.isTest && (
                <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/30 text-[10px] gap-1">
                  <Sparkles className="w-2.5 h-2.5" /> Test Mode
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {preview.invoiceNumber} · {preview.customerName} · {preview.customerEmail}
              {preview.salesEntryNumber && ` · Sales Entry: ${preview.salesEntryNumber}`}
            </p>
          </div>
          <button onClick={onCancel} disabled={sending} className="p-1.5 rounded-lg hover:bg-surface-2 text-muted-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* PDF viewer */}
        <div className="flex-1 overflow-hidden bg-surface-2 min-h-0">
          {hasPdf ? (
            <iframe
              src={pdfUrl}
              className="w-full h-full border-0"
              style={{ minHeight: "500px" }}
              title="Invoice Preview"
            />
          ) : (
            <div className="flex items-center justify-center h-full min-h-[500px] text-sm text-muted-foreground p-8 text-center">
              Invoice PDF could not be loaded. Try again or open the invoice directly in Zoho Books.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-border shrink-0 bg-card">
          <p className="text-xs text-muted-foreground">
            {preview.isTest
              ? "Test draft generated locally (Zoho Books sync disabled). Confirm to mark as Invoiced."
              : `Zoho Books invoice. Sending will email it to ${preview.customerEmail}.`}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onCancel} disabled={sending}>
              Discard Draft
            </Button>
            <Button size="sm" onClick={onSend} disabled={sending} className="gap-1.5">
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {preview.isTest ? "Confirm & Mark Invoiced" : "Send to Customer"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PaymentAuditPage({ embedded = false }: { embedded?: boolean }) {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [retrying, setRetrying] = useState<number | null>(null);
  const [creatingSalesEntry, setCreatingSalesEntry] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState<number | null>(null);
  const [preview, setPreview] = useState<InvoicePreview | null>(null);
  const [sending, setSending] = useState(false);

  const fetchAudit = () => {
    setLoading(true);
    api.get("/admin/payment-audit")
      .then(data => setRows(Array.isArray(data) ? data : []))
      .catch(() => toast.error("Failed to load payment audit"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchAudit();
  }, []);

  const filtered = rows.filter(r => {
    if (!search.trim()) return true;
    const q = search.toLowerCase().trim();
    return (
      r.userEmail.toLowerCase().includes(q) ||
      (r.userName ?? "").toLowerCase().includes(q) ||
      r.planName.toLowerCase().includes(q) ||
      String(r.orderId).includes(q) ||
      String(r.userId).includes(q) ||
      String(r.amount).includes(q) ||
      (r.paymentId ?? "").toLowerCase().includes(q) ||
      (r.salesEntryNumber ?? "").toLowerCase().includes(q) ||
      (r.salesEntryStatus ?? "").toLowerCase().includes(q) ||
      (r.creatorRecordId ?? "").toLowerCase().includes(q) ||
      (r.creatorStatus ?? "").toLowerCase().includes(q) ||
      (r.invoiceNumber ?? "").toLowerCase().includes(q) ||
      (r.googleEmail ?? "").toLowerCase().includes(q) ||
      (r.googleStatus ?? "").toLowerCase().includes(q) ||
      (r.workspaceStatus ?? "").toLowerCase().includes(q) ||
      (r.paidAt ?? "").toLowerCase().includes(q)
    );
  });

  const handleRetryGoogle = async (row: AuditRow) => {
    const confirmed = window.confirm(
      `This will create a Google Workspace account for ${row.userEmail}.\n\nA welcome email will be sent to the user.\n\nAre you sure?`
    );
    if (!confirmed) return;

    setRetrying(row.orderId);
    try {
      await api.post(`/admin/users/${row.userId}/provision-google`, {});
      toast.success(`Google account provisioned for ${row.userEmail}`);
      setRows(prev => prev.map(r =>
        r.orderId === row.orderId ? { ...r, googleStatus: "provisioned" } : r
      ));
    } catch (e: any) {
      toast.error(e?.message ?? "Provisioning failed");
    } finally {
      setRetrying(null);
    }
  };

  const handleCreateSalesEntry = async (row: AuditRow) => {
    setCreatingSalesEntry(row.orderId);
    try {
      const res: any = await api.post(`/admin/orders/${row.orderId}/create-sales-entry`, {});
      toast.success(res?.message ?? "Sales entry created in Creator");
      if (res?.salesEntry) {
        const creatorId = res.salesEntry.creatorRecordId ?? r.creatorRecordId;
        const creatorStatus = /^ZC-\d+$/.test(creatorId ?? "")
          ? "simulated"
          : creatorId
            ? "synced"
            : "pending";
        setRows(prev => prev.map(r =>
          r.orderId === row.orderId
            ? {
                ...r,
                salesEntryId: res.salesEntry.id,
                salesEntryNumber: res.salesEntry.entryNumber,
                salesEntryStatus: res.salesEntry.status,
                creatorRecordId: creatorId,
                creatorStatus,
              }
            : r
        ));
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to create sales entry");
    } finally {
      setCreatingSalesEntry(null);
    }
  };

  const handlePreviewInvoice = async (row: AuditRow) => {
    if (!row.salesEntryNumber) {
      toast.error("Please create a Sales Entry first before previewing the invoice.");
      return;
    }

    setPreviewing(row.orderId);
    try {
      const res = await api.post(`/admin/orders/${row.orderId}/preview-bill`, {});
      if (!res?.pdfBase64) {
        toast.error("Invoice preview PDF was empty. Showing fallback if available.");
      }
      setPreview({ ...res, orderId: row.orderId });
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to generate invoice preview");
    } finally {
      setPreviewing(null);
    }
  };

  const handleSendInvoice = async () => {
    if (!preview) return;
    setSending(true);
    try {
      await api.post(`/admin/invoices/${preview.invoiceId}/send-draft`, {
        customerEmail: preview.customerEmail,
        customerName:  preview.customerName,
        planName:      preview.planName,
        orderId:       preview.orderId,
        invoiceNumber: preview.invoiceNumber,
      });
      toast.success(`Invoice ${preview.invoiceNumber} recorded successfully`);
      setRows(prev => prev.map(r =>
        r.orderId === preview.orderId
          ? { ...r, invoiceNumber: preview.invoiceNumber, salesEntryStatus: "INVOICED" }
          : r
      ));
      setPreview(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to process invoice");
    } finally {
      setSending(false);
    }
  };

  const handleDiscardDraft = async () => {
    if (!preview) return;
    setSending(true);
    try {
      await api.post(`/admin/invoices/${preview.invoiceId}/void-draft`, {});
    } catch {
      // best-effort
    } finally {
      setSending(false);
      setPreview(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      {preview && (
        <InvoicePreviewModal
          preview={preview}
          onSend={handleSendInvoice}
          onCancel={handleDiscardDraft}
          sending={sending}
        />
      )}

      <div className={embedded ? "space-y-5" : "p-6 space-y-5"}>
        {/* Header */}
        {!embedded && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">Payment Audit</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Order reconciliation pipeline: Order Payment → Zoho Creator → Sales Entries → Tax Invoice
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={fetchAudit} className="gap-1.5 self-start sm:self-auto">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
          </div>
        )}

        {/* Search */}
        <div className="flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              className="pl-9 h-9 text-sm"
              placeholder="Search on any basis: order, user, payment ID, amount, status, invoice…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          {embedded && (
            <Button variant="outline" size="sm" onClick={fetchAudit} className="gap-1.5 h-9">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
          )}
        </div>

        {/* Summary badges */}
        <div className="flex gap-3 flex-wrap text-sm">
          <span className="px-3 py-1 rounded-full bg-surface-2 border border-border text-muted-foreground font-medium">
            {rows.length} orders
          </span>
          <span className="px-3 py-1 rounded-full bg-success/10 border border-success/20 text-success font-medium">
            {rows.filter(r => r.googleStatus === "provisioned").length} Google ✓
          </span>
          <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 font-medium">
            {rows.filter(r => r.creatorStatus === "synced").length} Creator Synced
          </span>
          <span className="px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 font-medium">
            {rows.filter(r => !!r.salesEntryNumber).length} Sales Entries
          </span>
          <span className="px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary font-medium">
            {rows.filter(r => !!r.invoiceNumber).length} Invoices
          </span>
        </div>

        {/* Table */}
        <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-surface-2 border-b border-border text-left text-muted-foreground">
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold">Paid At</th>
                  <th className="px-4 py-3 font-semibold">Google</th>
                  <th className="px-4 py-3 font-semibold">Zoho Creator</th>
                  <th className="px-4 py-3 font-semibold">Sales Entry</th>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-12 text-muted-foreground">No matching orders</td>
                  </tr>
                ) : filtered.map(row => {
                  const rawGStatus = String(row.googleStatus || "unknown").toLowerCase();
                  const gCfg = (googleBadge as any)[rawGStatus] || googleBadge.unknown;
                  const GIcon = gCfg.icon;
                  const isRetrying = retrying === row.orderId;
                  const isCreatingSE = creatingSalesEntry === row.orderId;
                  const isPreviewing = previewing === row.orderId;

                  return (
                    <tr key={row.orderId} className="hover:bg-surface-2/50 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-foreground font-semibold">WMD-{String(row.orderId).padStart(4, "0")}</span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground truncate max-w-[130px]">{row.userName ?? row.userEmail}</p>
                        <p className="text-xs text-muted-foreground truncate max-w-[130px]">{row.userEmail}</p>
                      </td>
                      <td className="px-4 py-3 text-foreground">{row.planName}</td>
                      <td className="px-4 py-3 text-right font-semibold text-foreground">
                        ₹{(Number(row.amount) || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                        {row.paidAt ? String(row.paidAt).slice(0, 16).replace("T", " ") : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className={cn("gap-1 text-xs", gCfg.cls)}>
                          <GIcon className="w-3 h-3" />
                          {gCfg.label}
                        </Badge>
                        {row.googleEmail && row.googleEmail !== "PENDING" && (
                          <p className="text-[10px] text-muted-foreground mt-0.5 truncate max-w-[120px]">{row.googleEmail}</p>
                        )}
                      </td>

                      {/* Step 1: Zoho Creator */}
                      <td className="px-4 py-3">
                        {(() => {
                          const cCfg = creatorBadge[row.creatorStatus] ?? creatorBadge.pending;
                          const CIcon = cCfg.icon;
                          return (
                            <div className="space-y-0.5">
                              <Badge variant="outline" className={cn("gap-1 text-[11px] font-medium", cCfg.cls)}>
                                <CIcon className="w-3 h-3" />
                                {cCfg.label}
                              </Badge>
                              {row.creatorRecordId && (
                                <p className="text-[10px] font-mono text-muted-foreground">{row.creatorRecordId}</p>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Step 2: Sales Entry (Inside Creator) */}
                      <td className="px-4 py-3">
                        {row.salesEntryNumber ? (
                          <div className="space-y-0.5">
                            <Badge
                              variant="outline"
                              className={cn(
                                "gap-1 text-[11px] font-mono",
                                row.salesEntryStatus === "INVOICED"
                                  ? "bg-primary/10 text-primary border-primary/20"
                                  : "bg-blue-500/10 text-blue-600 border-blue-500/20"
                              )}
                            >
                              {row.salesEntryNumber}
                            </Badge>
                            <p className="text-[10px] text-muted-foreground uppercase font-semibold">
                              {row.salesEntryStatus === "INVOICED" ? "Invoiced" : "Created"}
                            </p>
                          </div>
                        ) : (
                          <Badge variant="outline" className="gap-1 text-[11px] bg-amber-500/10 text-amber-600 border-amber-500/20">
                            <Clock className="w-3 h-3" />
                            Pending
                          </Badge>
                        )}
                      </td>

                      {/* Step 3: Invoice # */}
                      <td className="px-4 py-3">
                        {row.invoiceNumber ? (
                          <span className="font-mono text-xs text-foreground font-semibold px-2 py-0.5 bg-surface-2 rounded border border-border">
                            {row.invoiceNumber}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {row.googleStatus !== "provisioned" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs gap-1"
                              disabled={isRetrying}
                              onClick={() => handleRetryGoogle(row)}
                            >
                              {isRetrying
                                ? <Loader2 className="w-3 h-3 animate-spin" />
                                : <RefreshCw className="w-3 h-3" />}
                              Google
                            </Button>
                          )}

                          {!row.salesEntryNumber && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs gap-1 border-blue-500/30 text-blue-600 hover:bg-blue-500/10"
                              disabled={isCreatingSE}
                              onClick={() => handleCreateSalesEntry(row)}
                            >
                              {isCreatingSE ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Layers className="w-3 h-3" />
                              )}
                              + Sales Entry
                            </Button>
                          )}

                          <Button
                            size="sm"
                            variant={row.invoiceNumber ? "outline" : "default"}
                            className={cn(
                              "h-7 px-2 text-xs gap-1",
                              !row.salesEntryNumber && "opacity-50 cursor-not-allowed"
                            )}
                            disabled={isPreviewing || !row.salesEntryNumber}
                            title={!row.salesEntryNumber ? "Create Sales Entry in Creator first" : "Generate / View Invoice"}
                            onClick={() => handlePreviewInvoice(row)}
                          >
                            {isPreviewing
                              ? <Loader2 className="w-3 h-3 animate-spin" />
                              : <FileText className="w-3 h-3" />}
                            {row.invoiceNumber ? "View Bill" : "Invoice"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
