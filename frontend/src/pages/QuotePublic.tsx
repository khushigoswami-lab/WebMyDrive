import { useEffect, useState, useCallback } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, AlertTriangle, Wallet, Download } from "lucide-react";

/**
 * Single-page customer Review & Pay experience (no login required):
 *   /pay/:token (and /quote/:token) → review invoice breakdown → Pay ₹X (UPI QR / Card / NetBanking)
 *   → instant GST Invoice PDF download once paid.
 */

const BASE_URL = import.meta.env.BASE_URL ?? "/";

async function pub(method: "GET" | "POST", path: string, body?: unknown, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}api/public/quotations${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  } catch (e: any) {
    if (e?.name === "AbortError") {
      throw new Error("Loading timed out. Please refresh and try again.");
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

interface QuoteItem {
  planName?: string | null;
  description: string;
  periodYear: number | null;
  nextRenewalDate?: string | null;
  quantity: number | string | null;
  rate: number | string | null;
  discountPercent: number | string | null;
  discountAmount: number | string | null;
  baseAmount: number | string;
  gstPercent: number | string;
  gstAmount: number | string;
  totalAmount: number | string;
}

interface QuoteView {
  quoteNumber: string;
  invoiceNumber?: string | null;
  status: "APPROVED" | "ACCEPTED" | "PAID";
  kind: string;
  periodYear: number | null;
  renewalDate: string | null;
  nextRenewalDate?: string | null;
  customer: string;
  email: string;
  customerDetails?: {
    name?: string;
    contactName?: string;
    address?: string;
    gstNumber?: string;
    email?: string;
    phone?: string;
    fields?: {
      name?: string;
      companyName?: string;
      email?: string;
      phone?: string;
      gstNumber?: string;
      address?: string;
      city?: string;
      state?: string;
      zipCode?: string;
      country?: string;
    };
  } | null;
  nextRenewalPricing?: {
    storageUsed: number;
    storageLabel: string;
    planName: string;
    capacityLabel: string;
    baseAmount: number;
    totalAmount: number;
  } | null;
  planName: string;
  quantity: number | string | null;
  rate: number | string | null;
  discountPercent: number | string | null;
  discountAmount: number | string | null;
  baseAmount: number | string;
  gstPercent: number | string;
  gstAmount: number | string;
  totalAmount: number | string;
  createdAt?: string;
  expiresAt?: string | null;
  items: QuoteItem[];
}

const inr = (v: number | string | null | undefined) =>
  `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
    document.body.appendChild(script);
  });
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatIndianDate(raw?: string | null): string {
  if (!raw) return "";
  const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(raw).slice(0, 10);
  const mon = MONTHS_SHORT[Number(m[2]) - 1];
  return mon ? `${m[3]} ${mon} ${m[1]}` : `${m[3]}/${m[2]}/${m[1]}`;
}

export default function QuotePublic() {
  const { token = "" } = useParams();

  const [q, setQ] = useState<QuoteView | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editingBilling, setEditingBilling] = useState(false);
  const [savingBilling, setSavingBilling] = useState(false);
  const [billingForm, setBillingForm] = useState({
    name: "",
    companyName: "",
    email: "",
    phone: "",
    gstNumber: "",
    address: "",
    city: "",
    state: "",
    zipCode: "",
    country: "India",
  });

  const load = useCallback(async () => {
    try {
      setQ(await pub("GET", `/${token}`));
      setError("");
    } catch (e: any) {
      setError(e.message || "This link is invalid or has expired.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const openBillingEditor = () => {
    const f = q?.customerDetails?.fields;
    setBillingForm({
      name: f?.name || q?.customerDetails?.name || q?.customer || "",
      companyName: f?.companyName || "",
      email: f?.email || q?.customerDetails?.email || q?.email || "",
      phone: f?.phone || q?.customerDetails?.phone || "",
      gstNumber: f?.gstNumber || q?.customerDetails?.gstNumber || "",
      address: f?.address || "",
      city: f?.city || "",
      state: f?.state || "",
      zipCode: f?.zipCode || "",
      country: f?.country || "India",
    });
    setEditingBilling(true);
  };

  const saveBillingDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billingForm.name.trim() && !billingForm.companyName.trim()) {
      toast.error("Please enter a billing name.");
      return;
    }
    setSavingBilling(true);
    try {
      const updated = await pub("POST", `/${token}/billing-details`, billingForm);
      setQ(updated);
      setEditingBilling(false);
      toast.success("Billing details saved.");
    } catch (err: any) {
      toast.error(err?.message || "Could not save billing details.");
    } finally {
      setSavingBilling(false);
    }
  };

  const pay = async () => {
    setBusy(true);
    try {
      const s = await pub("POST", `/${token}/pay-session`);
      if (s.account_id === "mock_account") {
        toast.success("Payment successful");
        await load();
        return;
      }
      if (!(await loadZohoPayScript())) throw new Error("Could not load the payment gateway.");

      const zpay = new (window as any).ZPayments({
        account_id: s.account_id,
        domain: "IN",
        otherOptions: { api_key: s.api_key },
      });

      let paid = false;
      const poll = setInterval(async () => {
        try {
          const st = await pub("GET", `/${token}/pay-status`);
          if (st.paid) {
            paid = true;
            clearInterval(poll);
          }
        } catch {
          /* still pending */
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

      if (paid || result?.status === "success" || result?.status === "succeeded") {
        for (let i = 0; i < 12; i++) {
          const st = await pub("GET", `/${token}/pay-status`).catch(() => null);
          if (st?.paid) break;
          await new Promise((r) => setTimeout(r, 1500));
        }
        await load();
      } else {
        // Fallback check in case UPI/QR completed right before widget closed
        const st = await pub("GET", `/${token}/pay-status`).catch(() => null);
        if (st?.paid) {
          await load();
        } else if (result?.status !== "widget_closed" && result?.status !== "cancelled") {
          toast.error("Payment not completed");
        }
      }
    } catch (e: any) {
      toast.error(e.message || "Could not start payment");
    } finally {
      setBusy(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="relative min-h-screen bg-slate-50/50 dark:bg-slate-950 flex items-start justify-center p-4 sm:p-8 overflow-hidden">
      {/* Brand Hero Background Image Layer */}
      <div className="fixed inset-0 pointer-events-none select-none z-0 overflow-hidden">
        <img
          src={`${BASE_URL}hero_background.png`}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-bottom opacity-85 dark:opacity-15"
          loading="eager"
        />
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-tr from-blue-500/15 via-sky-400/20 to-indigo-500/15 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-10 w-96 h-96 bg-rose-400/15 rounded-full blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f020_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f020_1px,transparent_1px)] bg-[size:4rem_4rem]" />
      </div>
      <div className="relative z-10 w-full max-w-5xl bg-background/95 backdrop-blur-sm border border-border rounded-2xl shadow-lg overflow-hidden">
        <div className="bg-primary text-primary-foreground px-6 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <img
              src={`${BASE_URL}Logo-2.png`}
              alt="WebMyDrive"
              className="h-11 w-11 object-contain rounded-lg bg-white p-1 shadow-sm shrink-0"
            />
            <div className="font-semibold text-base sm:text-lg">WebMyDrive - Renewal Payment</div>
          </div>
          {q?.status === "PAID" && (
            <span className="text-xs font-semibold bg-emerald-500 text-white px-2.5 py-0.5 rounded-full">
              PAID
            </span>
          )}
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );

  if (loading) {
    return shell(
      <div className="py-10 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (error || !q) {
    return shell(
      <div className="py-8 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 mx-auto text-amber-500" />
        <p className="font-medium">{error || "This link is invalid or has expired."}</p>
        <p className="text-sm text-muted-foreground">
          Please contact support@webmydrive.com to request a fresh payment link.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => { setLoading(true); setError(""); load(); }}>
          Retry
        </Button>
      </div>
    );
  }

  const period =
    q.kind === "PENDING_YEAR"
      ? `Renewal for year ${q.periodYear}`
      : `Renewal${q.renewalDate ? ` due ${formatIndianDate(q.renewalDate)}` : ""}`;

  const items: QuoteItem[] = q.items?.length
    ? q.items
    : [
        {
          planName: q.planName,
          description: period,
          periodYear: q.periodYear,
          quantity: q.quantity,
          rate: q.rate,
          discountPercent: q.discountPercent,
          discountAmount: q.discountAmount,
          baseAmount: q.baseAmount,
          gstPercent: q.gstPercent,
          gstAmount: q.gstAmount,
          totalAmount: q.totalAmount,
        },
      ];

  const gstTotal = Number(q.gstAmount || 0);
  const half = Math.round((gstTotal / 2) * 100) / 100;
  const discTotal = items.reduce((sum, i) => sum + Number(i.discountAmount || 0), 0);
  const expires = q.expiresAt && q.status !== "PAID" ? new Date(q.expiresAt.replace(" ", "T") + "Z") : null;

  const details = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="text-sm max-w-sm">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Issued by</div>
          <div className="font-semibold">TechnoDoc Solutions</div>
          <div className="text-xs text-muted-foreground">
            233, 2nd Floor, Platinum Plaza, Off Judges Bungalow Road, Ahmedabad, Gujarat, 380054, India
          </div>
          <div className="text-xs text-muted-foreground">GSTIN: 24BBKPS5538M1Z0</div>
          <div className="text-xs text-muted-foreground">accounts@technodoc.in · webmydrive.com</div>
        </div>
        <div className="text-sm sm:text-right max-w-sm">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Billed to</div>
          <div className="font-semibold">{q.customerDetails?.name || q.customer}</div>
          {q.customerDetails?.contactName &&
            q.customerDetails.contactName.toLowerCase() !==
              (q.customerDetails?.name || q.customer || "").toLowerCase() && (
              <div className="text-xs text-muted-foreground">{q.customerDetails.contactName}</div>
            )}
          {q.customerDetails?.address && (
            <div className="text-xs text-muted-foreground">{q.customerDetails.address}</div>
          )}
          {q.customerDetails?.gstNumber && (
            <div className="text-xs font-medium text-foreground">GSTIN: {q.customerDetails.gstNumber}</div>
          )}
          <div className="text-xs text-muted-foreground">
            {q.customerDetails?.email || q.email}
            {q.customerDetails?.phone ? ` · ${q.customerDetails.phone}` : ""}
          </div>
          {q.status !== "PAID" && !editingBilling && (
            <button
              type="button"
              onClick={openBillingEditor}
              className="mt-1.5 inline-flex items-center text-xs font-medium text-primary hover:underline"
            >
              Edit Billing Details
            </button>
          )}
        </div>
      </div>

      {q.status !== "PAID" && editingBilling && (
        <form
          onSubmit={saveBillingDetails}
          className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm">Update Billing Details</span>
            <button
              type="button"
              onClick={() => setEditingBilling(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-muted-foreground mb-1">Customer / Billing Name *</label>
              <input
                type="text"
                required
                value={billingForm.name}
                onChange={(e) => setBillingForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
                placeholder="e.g. Viral Shah"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1">Company Name (optional)</label>
              <input
                type="text"
                value={billingForm.companyName}
                onChange={(e) => setBillingForm((p) => ({ ...p, companyName: e.target.value }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
                placeholder="Optional"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1">Billing Email</label>
              <input
                type="email"
                value={billingForm.email}
                onChange={(e) => setBillingForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1">Phone</label>
              <input
                type="text"
                value={billingForm.phone}
                onChange={(e) => setBillingForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1">GSTIN (optional)</label>
              <input
                type="text"
                value={billingForm.gstNumber}
                onChange={(e) => setBillingForm((p) => ({ ...p, gstNumber: e.target.value.toUpperCase() }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
                placeholder="15-digit GSTIN"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1">Street Address</label>
              <input
                type="text"
                value={billingForm.address}
                onChange={(e) => setBillingForm((p) => ({ ...p, address: e.target.value }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1">City</label>
              <input
                type="text"
                value={billingForm.city}
                onChange={(e) => setBillingForm((p) => ({ ...p, city: e.target.value }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1">State</label>
              <input
                type="text"
                value={billingForm.state}
                onChange={(e) => setBillingForm((p) => ({ ...p, state: e.target.value }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1">PIN / Zip Code</label>
              <input
                type="text"
                value={billingForm.zipCode}
                onChange={(e) => setBillingForm((p) => ({ ...p, zipCode: e.target.value }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1">Country</label>
              <input
                type="text"
                value={billingForm.country}
                onChange={(e) => setBillingForm((p) => ({ ...p, country: e.target.value }))}
                className="w-full rounded border border-border bg-background px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditingBilling(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={savingBilling}>
              {savingBilling ? "Saving..." : "Save Billing Details"}
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-4 py-2 text-sm">
        {q.invoiceNumber ? (
          <div>
            <span className="text-muted-foreground">Invoice No: </span>
            <span className="font-mono font-semibold">{q.invoiceNumber}</span>
          </div>
        ) : (
          <div>
            <span className="text-muted-foreground">Items: </span>
            <span className="font-semibold">
              {items.length}{" "}
              {items.some((i) => i.periodYear == null)
                ? items.length === 1
                  ? "item"
                  : "items"
                : items.length === 1
                ? "year"
                : "years"}
            </span>
          </div>
        )}
        <div>
          <span className="text-muted-foreground">Date: </span>
          {formatIndianDate(q.createdAt)}
        </div>
        {(q.nextRenewalDate || q.renewalDate) && (
          <div>
            <span className="text-muted-foreground">Next Renewal: </span>
            <span className="font-medium">{formatIndianDate(q.nextRenewalDate || q.renewalDate)}</span>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-[11px]">
          <thead className="bg-primary text-primary-foreground">
            <tr>
              <th className="text-left px-1.5 py-2 font-semibold">#</th>
              <th className="text-left px-1.5 py-2 font-semibold">Item &amp; Description</th>
              <th className="text-right px-1.5 py-2 font-semibold">Qty</th>
              <th className="text-right px-1.5 py-2 font-semibold whitespace-nowrap">Rate</th>
              <th className="text-right px-1.5 py-2 font-semibold whitespace-nowrap">Discount</th>
              <th className="text-right px-1.5 py-2 font-semibold whitespace-nowrap">Taxable</th>
              <th className="text-right px-1.5 py-2 font-semibold whitespace-nowrap">GST %</th>
              <th className="text-right px-1.5 py-2 font-semibold whitespace-nowrap">GST</th>
              <th className="text-right px-1.5 py-2 font-semibold whitespace-nowrap">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((it, idx) => (
              <tr key={idx} className="align-top">
                <td className="px-1.5 py-2 text-muted-foreground">{idx + 1}</td>
                <td className="px-1.5 py-2 min-w-[150px]">
                  <div className="font-medium">{it.planName || q.planName}</div>
                  {it.description && (
                    <div className="text-muted-foreground space-y-0.5">
                      {it.description
                        .replace(/\s*\(([^)]+)\)\s*$/, "\n$1")
                        .split(/\s*·\s*|\n/)
                        .filter(Boolean)
                        .map((part, pIdx) => (
                          <div key={pIdx}>{part}</div>
                        ))}
                    </div>
                  )}
                  {it.nextRenewalDate && (
                    <div className="text-muted-foreground">
                      Next Renewal: <span className="font-medium text-foreground">{formatIndianDate(it.nextRenewalDate)}</span>
                    </div>
                  )}
                </td>
                <td className="px-1.5 py-2 text-right">{Number(it.quantity || 1)}</td>
                <td className="px-1.5 py-2 text-right whitespace-nowrap">
                  {it.rate != null ? inr(it.rate) : inr(Number(it.baseAmount) + Number(it.discountAmount || 0))}
                </td>
                <td className="px-1.5 py-2 text-right whitespace-nowrap">
                  {Number(it.discountPercent) > 0 ? `${Number(it.discountPercent)}%` : "—"}
                  {Number(it.discountAmount) > 0 && (
                    <div className="text-muted-foreground">− {inr(it.discountAmount)}</div>
                  )}
                </td>
                <td className="px-1.5 py-2 text-right whitespace-nowrap">{inr(it.baseAmount)}</td>
                <td className="px-1.5 py-2 text-right">{Number(it.gstPercent)}%</td>
                <td className="px-1.5 py-2 text-right whitespace-nowrap">{inr(it.gstAmount)}</td>
                <td className="px-1.5 py-2 text-right whitespace-nowrap font-medium">{inr(it.totalAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ml-auto w-full sm:w-72 text-sm rounded-lg border border-border divide-y divide-border">
        {discTotal > 0 && (
          <div className="flex justify-between px-3 py-1.5">
            <span className="text-muted-foreground">Total discount</span>
            <span>− {inr(discTotal)}</span>
          </div>
        )}
        <div className="flex justify-between px-3 py-1.5">
          <span className="text-muted-foreground">Taxable amount</span>
          <span>{inr(q.baseAmount)}</span>
        </div>
        <div className="flex justify-between px-3 py-1.5">
          <span className="text-muted-foreground">CGST ({Number(q.gstPercent) / 2}%)</span>
          <span>{inr(half)}</span>
        </div>
        <div className="flex justify-between px-3 py-1.5">
          <span className="text-muted-foreground">SGST ({Number(q.gstPercent) / 2}%)</span>
          <span>{inr(gstTotal - half)}</span>
        </div>
        <div className="flex justify-between px-3 py-2 font-semibold bg-primary text-primary-foreground rounded-b-lg">
          <span>Total</span>
          <span>{inr(q.totalAmount)}</span>
        </div>
      </div>

      {q.nextRenewalPricing && q.nextRenewalPricing.baseAmount > 0 && (() => {
        const pName = (q.nextRenewalPricing.planName || "").toLowerCase();
        const cap = (q.nextRenewalPricing.capacityLabel || "").toLowerCase();
        let discountPct: number | null = null;
        if (!pName.includes("enterprise plus")) {
          if (pName.includes("enterprise") || cap.includes("100 tb")) {
            discountPct = 40;
          } else if (pName.includes("premium") || cap.includes("50 tb")) {
            discountPct = 40;
          } else if (pName.includes("pro") || cap.includes("5 tb")) {
            discountPct = 20;
          } else if (pName.includes("basic") || cap.includes("500 gb")) {
            discountPct = 10;
          }
        }
        return (
          <div className="text-xs text-slate-700 dark:text-slate-200 bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 rounded-md px-3.5 py-2.5">
            <span className="font-semibold text-blue-900 dark:text-blue-200">Next Renewal Pricing:</span>{" "}
            Based on your current storage usage (<strong>{q.nextRenewalPricing.storageLabel}</strong>), you fall under{" "}
            <strong>
              {q.nextRenewalPricing.planName} ({q.nextRenewalPricing.capacityLabel})
              {discountPct !== null ? ` (${discountPct}% Discount)` : ""}
            </strong>{" "}
            - your next renewal payable will be{" "}
            <strong>
              ₹{Number(q.nextRenewalPricing.baseAmount).toLocaleString("en-IN", { maximumFractionDigits: 0 })} + GST/yr
            </strong>{" "}
            ({inr(q.nextRenewalPricing.totalAmount)} incl. GST) as per current website pricing.
          </div>
        );
      })()}

      {expires && (
        <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded-md px-3 py-2">
          This payment link expires on{" "}
          {expires.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          })}
          .
        </div>
      )}
    </div>
  );

  if (q.status === "PAID") {
    return shell(
      <div className="space-y-5">
        {details}
        <div className="rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>
              Payment received — thank you!{q.invoiceNumber ? ` Invoice ${q.invoiceNumber} is ready.` : ""}
            </span>
          </div>
          <a
            href={`${BASE_URL}api/public/quotations/${token}/invoice-pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Download GST Invoice PDF
          </a>
        </div>
      </div>
    );
  }

  return shell(
    <div className="space-y-4">
      {details}
      <Button
        className="w-full gap-2 h-11 text-sm bg-emerald-600 hover:bg-emerald-700 text-white"
        disabled={busy}
        onClick={pay}
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
        Pay {inr(q.totalAmount)} via UPI / Card / NetBanking
      </Button>
      <p className="text-xs text-center text-muted-foreground">
        By clicking Pay, you confirm the renewal details above. Payments are processed securely by Zoho Payments.
      </p>
    </div>
  );
}
