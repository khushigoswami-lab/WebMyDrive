import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Loader2,
  Download,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Users as UsersIcon,
  CalendarRange,
  Copy,
  ExternalLink,
  Plus,
  Trash2,
  MessageSquare,
  Mail,
  Send,
  Unlock,
  Clock,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { api } from "@/lib/api";
import { downloadSingleSheetXlsx } from "@/lib/xlsxExport";
import {
  type GapBasis,
  type InvoiceGapsResponse,
  type InvoiceGapUserRow,
  evaluateUserGaps,
  buildInvoiceGapsSingleSheetExport,
} from "@/lib/invoiceGaps";

interface InvoiceGapsPanelProps {
  onSelectUser?: (user: { id: number; name?: string | null; email: string }) => void;
  onCreateGapInvoice?: (
    user: { id: number; name?: string | null; email: string },
    year: number,
    createdAt?: string | null
  ) => void;
  refreshSignal?: number;
}

const BASIS_OPTIONS: Array<{ value: GapBasis; label: string; hint: string }> = [
  {
    value: "renewal_date",
    label: "Renewal Cycle",
    hint: "Marks year Y paid only if covered until Y+1 (so a 2025 renewalDate means 2025 is a GAP unless renewed to 2026+)",
  },
  {
    value: "either",
    label: "Invoice or Renewal",
    hint: "Marks Exist if an invoice matches by either invoiceDate OR paid renewal cycle in that year",
  },
  {
    value: "invoice_date",
    label: "Invoice Date",
    hint: "Checks strictly whether an invoice was dated (invoiceDate) in that year",
  },
];

interface GapQuote {
  id: number;
  quoteNumber: string;
  userId: number;
  periodYear: number;
  years?: number[];
  planName?: string | null;
  totalAmount: number | string;
  status: "PENDING_APPROVAL" | "APPROVED" | "ACCEPTED" | "PAID" | "REJECTED";
  invoiceId?: number | null;
  invoiceNumber?: string | null;
  invoiceStatus?: string | null;
  quoteLink?: string | null;
  paymentLink?: string | null;
  expiresAt?: string | null;
  expired?: boolean;
  followupCount?: number;
  lastFollowedUpAt?: string | null;
  storageUsed?: number | null;
  storageLimit?: number | null;
  customer?: string | null;
  email?: string | null;
  phone?: string | null;
  recoveryPhone?: string | null;
  items?: Array<{ planName?: string | null; description?: string | null; periodYear?: number | null }>;
}

export interface FollowupQuoteTarget {
  id: number;
  quoteNumber: string;
  userId: number;
  customerName: string;
  email?: string | null;
  phone?: string | null;
  recoveryPhone?: string | null;
  planName?: string | null;
  years?: number[];
  periodYear?: number | null;
  totalAmount: number | string;
  paymentLink?: string | null;
  quoteLink?: string | null;
  followupCount?: number;
  lastFollowedUpAt?: string | null;
  storageUsed?: number | null;
  storageLimit?: number | null;
  items?: Array<{ planName?: string | null; description?: string | null; periodYear?: number | null }>;
}

export interface FollowupPlanOption {
  id?: number;
  name: string;
  storageGB?: number | string | null;
  price?: number | string | null;
  priceINR?: number | string | null;
  priceYearlyINR?: number | string | null;
}

interface QuoteLineItemDraft {
  key: string;
  periodYear: number | null;
  planName: string;
  activationDate: string;
  renewalDate: string;
  description: string;
  quantity: string;
  rate: string;
  discountPercent: string;
  discountAmount: string;
  gstPercent: string;
}

type ExpiryPreset = "never" | "24" | "168" | "720" | "custom_hours" | "custom_date";

function getDefault30thDateLocal(): string {
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  if (now.getDate() > 30) {
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  const lastDay = new Date(y, m, 0).getDate();
  const d = Math.min(30, lastDay);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T23:59`;
}

const inr = (v: number | string) =>
  `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function formatStorageLabel(storageGB?: number | string | null): string {
  const gb = Number(storageGB || 0);
  if (!Number.isFinite(gb) || gb <= 0) return "";
  if (gb >= 1000) {
    const divisor = gb % 1024 === 0 ? 1024 : 1000;
    const tb = gb / divisor;
    return `${Number(tb.toFixed(2)).toString()}TB`;
  }
  return `${Math.round(gb)}GB`;
}

function formatPlanNameWithStorage(planName: string, storageGB?: number | string | null): string {
  const clean = planName.trim();
  if (!clean) return "";
  const label = formatStorageLabel(storageGB);
  if (!label) return clean;
  if (/\b\d+(?:\.\d+)?\s*(?:GB|TB)\s*$/i.test(clean)) return clean;
  return `${clean} - ${label}`;
}

export function formatExpiryLabel(expiresAt?: string | null, expired?: boolean): string {
  if (expired) return "Expired";
  if (!expiresAt) return "No expiry";
  return `Exp ${String(expiresAt).slice(0, 16).replace("T", " ")}`;
}

function normalizeWhatsAppPhone(raw?: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function formatStorageBytes(bytes?: number | null): string {
  const b = Number(bytes ?? 0);
  if (!Number.isFinite(b) || b <= 0) return "0 GB";
  const gb = b / (1024 * 1024 * 1024);
  if (gb >= 1024) {
    return `${(gb / 1024).toFixed(2)} TB`;
  }
  if (gb >= 1) {
    return `${gb.toFixed(2)} GB`;
  }
  const mb = b / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

function buildDefaultFollowupMessage(target: FollowupQuoteTarget, plans?: FollowupPlanOption[]): string {
  const link = target.paymentLink || target.quoteLink || "";
  const yearsText = target.years?.length
    ? target.years.join(", ")
    : target.periodYear
    ? String(target.periodYear)
    : "";
  const itemsText = target.items?.length
    ? target.items
        .map((it) => `${it.planName || target.planName || "Renewal"}${it.periodYear ? ` (${it.periodYear})` : ""}`)
        .join(", ")
    : yearsText
    ? `${target.planName || "Cloud Storage"} (${yearsText})`
    : target.planName || "Renewal";

  const currentYear = new Date().getFullYear();
  const todayYmd = new Date().toISOString().slice(0, 10);
  const dueYmd = target.renewalDate ? String(target.renewalDate).slice(0, 10) : "";
  const isPreviouslyFollowedUp = Number(target.followupCount || 0) > 0;

  let leadLine = "Your renewal payment link is ready. You can complete your payment using the link below.";
  if (!isPreviouslyFollowedUp) {
    if (dueYmd) {
      leadLine =
        dueYmd < todayYmd
          ? "This is a reminder that your renewal payment is pending. Please complete your payment at your earliest convenience."
          : "Your renewal payment is due. You can complete your payment using the link below.";
    } else if (target.years?.length || target.periodYear) {
      const maxYr = target.years?.length ? Math.max(...target.years) : Number(target.periodYear);
      leadLine =
        maxYr < currentYear
          ? "This is a reminder that your renewal payment is pending. Please complete your payment at your earliest convenience."
          : "Your renewal payment is due. You can complete your payment using the link below.";
    }
  }

  const hasStorage = target.storageUsed !== null && target.storageUsed !== undefined;
  const storageBytes = Number(target.storageUsed ?? 0);
  const usedGB = storageBytes / (1024 * 1024 * 1024);
  const storageLine = hasStorage ? `Current Storage Used: ${formatStorageBytes(storageBytes)}\n` : "";

  const sortedPlans = (plans || [])
    .filter((p) => p && p.name)
    .slice()
    .sort((a, b) => Number(a.storageGB ?? 0) - Number(b.storageGB ?? 0));
  const tierPlans = sortedPlans.filter((p) => Number(p.storageGB ?? 0) > 0).slice(0, 5);
  const matchingPlan =
    hasStorage && tierPlans.length > 0
      ? tierPlans.find((p) => usedGB <= Number(p.storageGB ?? 0)) || tierPlans[tierPlans.length - 1]
      : null;

  const allYears = [
    ...(target.years || []),
    ...(target.periodYear ? [Number(target.periodYear)] : []),
    ...((target.items || []).map((it) => Number(it.periodYear)).filter((y) => Number.isFinite(y) && y > 0)),
  ].filter((y) => Number.isFinite(y) && y > 0);
  const maxGapYear = allYears.length > 0 ? Math.max(...allYears) : null;
  const fmtPlanPrice = (v: number) =>
    `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  const untilPricingNote = maxGapYear
    ? ` (previous pricing up to ${maxGapYear})`
    : ` (previous pricing)`;

  let nextPaymentSection =
    `Next Renewal Pricing:\n` +
    `From your next renewal onward, pricing will follow our current website plan based on your storage usage.`;
  if (matchingPlan) {
    const gb = Number(matchingPlan.storageGB ?? 0);
    const cap = gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`;
    const amt = Number(matchingPlan.priceYearlyINR ?? matchingPlan.priceINR ?? matchingPlan.price ?? 0);
    const inclGst = Math.round(amt * 1.18 * 100) / 100;
    const priceTxt =
      amt > 0
        ? ` — your next renewal will be ${fmtPlanPrice(amt)} + GST/yr (${inr(inclGst)} incl. GST)`
        : "";
    nextPaymentSection =
      `Next Renewal Pricing:\n` +
      `Based on your current storage (${formatStorageBytes(storageBytes)}), you fall under ${matchingPlan.name} (${cap})${priceTxt} as per current website pricing.`;
  }

  return (
    `Hi ${target.customerName || "Customer"},\n\n` +
    `${leadLine}\n\n` +
    `Service / Plan: ${itemsText}\n` +
    storageLine +
    `Payment Amount: ${inr(target.totalAmount)}${untilPricingNote}\n` +
    (link ? `Pay Now: ${link}\n\n` : "\n") +
    `${nextPaymentSection}\n\n` +
    `If you need any assistance, please reply or contact our support team.`
  );
}

export function QuotationFollowupModal({
  target,
  open,
  onOpenChange,
  onLogged,
  plans,
}: {
  target: FollowupQuoteTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogged: (quoteId: number, followupCount: number, lastFollowedUpAt: string | null) => void;
  plans?: FollowupPlanOption[];
}) {
  const [message, setMessage] = useState("");
  const [logging, setLogging] = useState(false);
  const [awaitingCopyChannel, setAwaitingCopyChannel] = useState(false);

  useEffect(() => {
    if (open && target) {
      setMessage(buildDefaultFollowupMessage(target, plans));
      setAwaitingCopyChannel(false);
    }
  }, [open, target, plans]);

  if (!target) return null;

  const logFollowup = async (channel: "whatsapp" | "email") => {
    setLogging(true);
    try {
      const res = await api.post(`/admin/quotations/${target.id}/followup`, {
        channel,
        message,
      });
      const nextCount =
        typeof res?.followupCount === "number"
          ? res.followupCount
          : Number(target.followupCount || 0) + 1;
      const nextAt = res?.lastFollowedUpAt ?? new Date().toISOString().slice(0, 19).replace("T", " ");
      onLogged(target.id, nextCount, nextAt);
      setAwaitingCopyChannel(false);
      toast.success(`Logged ${channel === "whatsapp" ? "WhatsApp" : "Email"} follow-up (Total: ${nextCount})`);
    } catch (e: any) {
      toast.error(e?.message || "Failed to log follow-up");
    } finally {
      setLogging(false);
    }
  };

  const handleWhatsApp = async () => {
    const phone = normalizeWhatsAppPhone(target.recoveryPhone || target.phone);
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    await logFollowup("whatsapp");
  };

  const handleEmail = async () => {
    const subject = `Payment Link for ${target.quoteNumber} (${inr(target.totalAmount)}) — WebMyDrive`;
    const mailto = `mailto:${encodeURIComponent(target.email || "")}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(message)}`;
    window.open(mailto, "_self");
    await logFollowup("email");
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Message copied! Select channel below to log follow-up.");
    } catch {
      window.prompt("Copy this message:", message);
    }
    setAwaitingCopyChannel(true);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center justify-between gap-2 pr-6">
            <span>Follow-up / Message Draft</span>
            <Badge variant="secondary" className="text-[11px] font-mono">
              Follow-ups: {Number(target.followupCount || 0)}
            </Badge>
          </DialogTitle>
          <div className="text-xs text-muted-foreground space-y-0.5">
            <div>
              {target.customerName} · <span className="font-mono">{target.quoteNumber}</span> ·{" "}
              <span className="font-semibold text-foreground">{inr(target.totalAmount)}</span>
            </div>
            {(target.recoveryPhone || target.phone || target.email) && (
              <div className="text-[11px]">
                {target.email ? `Email: ${target.email}` : ""}
                {target.email && (target.recoveryPhone || target.phone) ? " · " : ""}
                {target.recoveryPhone || target.phone ? `Phone: ${target.recoveryPhone || target.phone}` : ""}
              </div>
            )}
            {target.lastFollowedUpAt && (
              <div className="text-[11px] text-muted-foreground">
                Last followed up: {String(target.lastFollowedUpAt).slice(0, 16).replace("T", " ")}
              </div>
            )}
            {(target.paymentLink || target.quoteLink) && (
              <div className="pt-1 flex items-center gap-1.5 text-[11px]">
                <span className="text-muted-foreground shrink-0">Payment Link:</span>
                <a
                  href={target.paymentLink || target.quoteLink || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-primary underline truncate"
                >
                  {target.paymentLink || target.quoteLink}
                </a>
              </div>
            )}
          </div>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="text-xs">Editable Message</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={8}
              className="mt-1 text-xs font-sans"
            />
          </div>

          {awaitingCopyChannel && (
            <div className="rounded-md border border-primary/40 bg-primary/5 p-3 space-y-2">
              <div className="text-xs font-medium text-foreground">
                Was this for WhatsApp or Email?
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={logging}
                  onClick={() => logFollowup("whatsapp")}
                  className="h-7 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {logging ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                  WhatsApp
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={logging}
                  onClick={() => logFollowup("email")}
                  className="h-7 text-xs gap-1.5"
                >
                  {logging ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mail className="w-3 h-3" />}
                  Email
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={logging}
                  onClick={() => setAwaitingCopyChannel(false)}
                  className="h-7 text-xs ml-auto"
                >
                  Dismiss
                </Button>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <Button type="button" variant="outline" size="sm" onClick={handleCopy} disabled={logging} className="gap-1.5">
            <Copy className="w-3.5 h-3.5" />
            Copy
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleEmail}
              disabled={logging}
              className="gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              Email (mailto:)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleWhatsApp}
              disabled={logging}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Send className="w-3.5 h-3.5" />
              WhatsApp (wa.me)
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function computeLineItemTotals(it: QuoteLineItemDraft) {
  const qty = Math.max(1, parseFloat(it.quantity) || 1);
  const rate = Math.max(0, parseFloat(it.rate) || 0);
  const gross = Math.round(qty * rate * 100) / 100;
  const rawDiscAmt = parseFloat(it.discountAmount);
  const rawDiscPct = Math.min(100, Math.max(0, parseFloat(it.discountPercent) || 0));
  const discountAmount =
    it.discountAmount !== "" && !isNaN(rawDiscAmt)
      ? Math.min(gross, Math.max(0, Math.round(rawDiscAmt * 100) / 100))
      : Math.round(gross * (rawDiscPct / 100) * 100) / 100;
  const discountPercent = gross > 0 ? Math.round((discountAmount / gross) * 10000) / 100 : rawDiscPct;
  const baseAmount = Math.round((gross - discountAmount) * 100) / 100;
  const gstPercent = Math.min(100, Math.max(0, parseFloat(it.gstPercent) || 0));
  const gstAmount = Math.round(baseAmount * (gstPercent / 100) * 100) / 100;
  const totalAmount = Math.round((baseAmount + gstAmount) * 100) / 100;
  return {
    qty,
    rate,
    gross,
    discountAmount,
    discountPercent,
    baseAmount,
    gstPercent,
    gstAmount,
    totalAmount,
  };
}

export default function InvoiceGapsPanel({
  onSelectUser,
  onCreateGapInvoice,
  refreshSignal,
}: InvoiceGapsPanelProps) {
  const [data, setData] = useState<InvoiceGapsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [basis, setBasis] = useState<GapBasis>("renewal_date");
  const [viewFilter, setViewFilter] = useState<"with_invoices" | "only_gaps" | "no_invoices">("with_invoices");
  const [quotes, setQuotes] = useState<Record<string, GapQuote>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Review & Generate Payment Link modal state
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    userId: number;
    years: number[];
    availableGapYears: number[];
    customer: string;
    email: string;
    anchorMonthDay?: string | null;
    defaultTemplate?: {
      planName: string;
      rate: string;
      discountPercent: string;
      discountAmount: string;
      gstPercent: string;
    };
    isPromoSuspicious: boolean;
    lastInvoice?: {
      invoiceNumber: string;
      invoiceDate: string;
      renewalDate?: string | null;
      planName?: string | null;
      baseAmount?: number | string | null;
      gstAmount?: number | string | null;
      totalAmount: number;
      discountPercent: number;
    } | null;
    zohoBooksCustomerId?: string | null;
    linkedZohoContact?: {
      name?: string;
      address?: string;
      gstNumber?: string;
      email?: string;
      phone?: string;
    } | null;
  } | null>(null);
  const [zohoSearchQuery, setZohoSearchQuery] = useState("");
  const [zohoSearching, setZohoSearching] = useState(false);
  const [zohoLinking, setZohoLinking] = useState(false);
  const [editingLastPlan, setEditingLastPlan] = useState(false);
  const [lastPlanDraft, setLastPlanDraft] = useState("");
  const [lastPlanCustomMode, setLastPlanCustomMode] = useState(false);

  const applyLastPlanChange = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    setReviewTarget((prev) =>
      prev && prev.lastInvoice
        ? {
            ...prev,
            lastInvoice: { ...prev.lastInvoice, planName: clean },
            defaultTemplate: prev.defaultTemplate
              ? { ...prev.defaultTemplate, planName: clean }
              : prev.defaultTemplate,
          }
        : prev
    );
    setLineItems((prev) => prev.map((it) => ({ ...it, planName: clean })));
    setEditingLastPlan(false);
    setLastPlanCustomMode(false);
  };
  const [zohoResults, setZohoResults] = useState<
    Array<{
      contact_id: string;
      contact_name: string;
      company_name?: string;
      email?: string;
      phone?: string;
      gst_no?: string;
    }>
  >([]);
  const [lineItems, setLineItems] = useState<QuoteLineItemDraft[]>([]);
  const [availablePlans, setAvailablePlans] = useState<
    Array<{ id: number; name: string; storageGB?: number; price?: number; priceINR?: number; priceYearlyINR?: number; isActive?: boolean | number }>
  >([]);
  const [invoiceMode, setInvoiceMode] = useState<"combined" | "separate">("combined");
  const [expiryPreset, setExpiryPreset] = useState<ExpiryPreset>("custom_date");
  const [customExpiryHours, setCustomExpiryHours] = useState("48");
  const [customExpiryDate, setCustomExpiryDate] = useState(() => getDefault30thDateLocal());
  const [followupTarget, setFollowupTarget] = useState<FollowupQuoteTarget | null>(null);
  const [followupOpen, setFollowupOpen] = useState(false);

  const quoteKey = (userId: number, year: number) => `${userId}-${year}`;

  useEffect(() => {
    api
      .get("/admin/plans")
      .then((res) => {
        const list = Array.isArray(res?.plans) ? res.plans : Array.isArray(res) ? res : [];
        setAvailablePlans(
          list.filter((p: any) => p && p.name && p.isActive !== 0 && p.isActive !== false)
        );
      })
      .catch(() => {
        /* manual plan entry remains available */
      });
  }, []);

  const loadQuotes = useCallback(async () => {
    try {
      const res = await api.get("/admin/quotations", { kind: "PENDING_YEAR", status: "ALL" });
      const map: Record<string, GapQuote> = {};
      for (const q of (res?.quotations || []) as GapQuote[]) {
        if (q.status === "REJECTED" || q.status === "PENDING_APPROVAL") continue;
        const yrs = Array.isArray(q.years) && q.years.length > 0 ? q.years : [Number(q.periodYear)];
        for (const y of yrs) {
          map[quoteKey(Number(q.userId), Number(y))] = q;
        }
      }
      setQuotes(map);
    } catch {
      /* quotes are optional UI sugar — gaps still render */
    }
  }, []);

  const getGapPeriodDates = (year: number, anchorMonthDay?: string | null) => {
    const mdMatch = (anchorMonthDay || "").match(/^(\d{2})-(\d{2})$/);
    const now = new Date();
    const month = mdMatch ? Number(mdMatch[1]) - 1 : now.getMonth();
    const day = mdMatch ? Number(mdMatch[2]) : now.getDate();
    const toYmd = (yr: number) => {
      const clampedDay = month === 1 && day === 29 && !(yr % 4 === 0 && (yr % 100 !== 0 || yr % 400 === 0)) ? 28 : day;
      return `${yr}-${String(month + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
    };
    return {
      activationDate: toYmd(year),
      renewalDate: toYmd(year + 1),
    };
  };

  const getDefaultManualDates = () => {
    const now = new Date();
    const toYmd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const nextYr = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
    return { activationDate: toYmd(now), renewalDate: toYmd(nextYr) };
  };

  const formatDateRangeDesc = (email: string, activationDate?: string, renewalDate?: string) => {
    if (!activationDate || !renewalDate) return email || "";
    const fmt = (ymd: string) => {
      const [y, m, d] = ymd.split("-").map(Number);
      if (!y || !m || !d) return ymd;
      return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    };
    const range = `${fmt(activationDate)} – ${fmt(renewalDate)}`;
    return email ? `${email} · ${range}` : range;
  };

  const formatGapPeriodDesc = (email: string, year: number, anchorMonthDay?: string | null) => {
    const { activationDate, renewalDate } = getGapPeriodDates(year, anchorMonthDay);
    return formatDateRangeDesc(email, activationDate, renewalDate);
  };

  const openReviewModal = async (
    userId: number,
    yearsToQuote: number[],
    label: string,
    availableGapYears?: number[]
  ) => {
    const sorted = [...yearsToQuote].sort((a, b) => a - b);
    const avail = [...(availableGapYears && availableGapYears.length > 0 ? availableGapYears : sorted)].sort(
      (a, b) => a - b
    );
    setReviewOpen(true);
    setReviewLoading(true);
    setEditingLastPlan(false);
    setLastPlanDraft("");
    setLastPlanCustomMode(false);
    setReviewTarget({
      userId,
      years: sorted,
      availableGapYears: avail,
      customer: label,
      email: "",
      anchorMonthDay: null,
      isPromoSuspicious: false,
      lastInvoice: null,
    });
    try {
      const res = await api.post("/admin/invoices/gaps/quote/preview", { userId, years: sorted });
      const p = res?.preview;
      if (p) {
        const anchorMd: string | null =
          p.anchorMonthDay ||
          (p.lastInvoice?.invoiceDate ? String(p.lastInvoice.invoiceDate).slice(5, 10) : null);
        const rateNum = Number(p.rate ?? 0);
        const discPctNum = Number(p.discountPercent ?? 0);
        const discAmtNum = Math.round(rateNum * (discPctNum / 100) * 100) / 100;
        const plan = p.planName || "Cloud Storage";
        const gst = String(p.gstPercent ?? 18);
        const tpl = {
          planName: plan,
          rate: String(p.rate ?? ""),
          discountPercent: String(discPctNum),
          discountAmount: String(discAmtNum),
          gstPercent: gst,
        };
        setReviewTarget({
          userId,
          years: sorted,
          availableGapYears: avail,
          customer: p.customer || label,
          email: p.email || "",
          anchorMonthDay: anchorMd,
          defaultTemplate: tpl,
          isPromoSuspicious: !!p.isPromoSuspicious,
          lastInvoice: p.lastInvoice || null,
          zohoBooksCustomerId: p.zohoBooksCustomerId || null,
          linkedZohoContact: p.linkedZohoContact || null,
        });
        setZohoSearchQuery("");
        setZohoResults([]);
        setLineItems(
          sorted.map((y) => {
            const dates = getGapPeriodDates(y, anchorMd);
            return {
              key: `yr-${y}-${Date.now()}`,
              periodYear: y,
              planName: tpl.planName,
              activationDate: dates.activationDate,
              renewalDate: dates.renewalDate,
              description: formatDateRangeDesc(p.email || "", dates.activationDate, dates.renewalDate),
              quantity: "1",
              rate: tpl.rate,
              discountPercent: tpl.discountPercent,
              discountAmount: tpl.discountAmount,
              gstPercent: tpl.gstPercent,
            };
          })
        );
        setExpiryPreset("custom_date");
        setInvoiceMode("combined");
        setCustomExpiryHours("48");
        setCustomExpiryDate(getDefault30thDateLocal());
      }
    } catch (e: any) {
      toast.error(e?.message || "Could not load customer pricing");
      setReviewOpen(false);
    } finally {
      setReviewLoading(false);
    }
  };

  const buildExpiryPayload = () => {
    if (expiryPreset === "never") {
      return { expiresInHours: null, expiresAt: null };
    }
    if (expiryPreset === "24" || expiryPreset === "168" || expiryPreset === "720") {
      return { expiresInHours: Number(expiryPreset) };
    }
    if (expiryPreset === "custom_hours") {
      const hrs = Math.max(1, parseInt(customExpiryHours, 10) || 24);
      return { expiresInHours: hrs };
    }
    if (expiryPreset === "custom_date" && customExpiryDate) {
      return { expiresAt: new Date(customExpiryDate).toISOString().slice(0, 19).replace("T", " ") };
    }
    return { expiresInHours: null, expiresAt: null };
  };

  const updateLineItem = (key: string, patch: Partial<QuoteLineItemDraft>) => {
    setLineItems((prev) =>
      prev.map((it) => {
        if (it.key !== key) return it;
        const next = { ...it, ...patch };
        if (("activationDate" in patch || "renewalDate" in patch) && !("description" in patch)) {
          const email = reviewTarget?.email || "";
          const prevAuto = formatDateRangeDesc(email, it.activationDate, it.renewalDate);
          if (!it.description.trim() || it.description === prevAuto || it.description === email) {
            next.description = formatDateRangeDesc(email, next.activationDate, next.renewalDate) || email;
          }
        }
        const qty = Math.max(1, parseFloat(next.quantity) || 1);
        const rate = Math.max(0, parseFloat(next.rate) || 0);
        const gross = Math.round(qty * rate * 100) / 100;

        if ("discountAmount" in patch && !("discountPercent" in patch)) {
          const amt = Math.min(gross, Math.max(0, parseFloat(next.discountAmount) || 0));
          next.discountPercent = gross > 0 ? String(Math.round((amt / gross) * 10000) / 100) : "0";
        } else if ("discountPercent" in patch || "rate" in patch || "quantity" in patch) {
          const pct = Math.min(100, Math.max(0, parseFloat(next.discountPercent) || 0));
          next.discountAmount = String(Math.round(gross * (pct / 100) * 100) / 100);
        }
        return next;
      })
    );
  };

  const addManualLineItem = () => {
    const dates = getDefaultManualDates();
    const email = reviewTarget?.email || "";
    setLineItems((prev) => [
      ...prev,
      {
        key: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        periodYear: null,
        planName: "",
        activationDate: dates.activationDate,
        renewalDate: dates.renewalDate,
        description: formatDateRangeDesc(email, dates.activationDate, dates.renewalDate) || email,
        quantity: "1",
        rate: "",
        discountPercent: "0",
        discountAmount: "0",
        gstPercent: "18",
      },
    ]);
  };

  const searchZohoContacts = async () => {
    const q = zohoSearchQuery.trim();
    if (q.length < 2) {
      toast.error("Enter at least 2 characters to search Zoho Books");
      return;
    }
    setZohoSearching(true);
    try {
      const res = await api.get("/admin/zoho/contacts", { q });
      const list = Array.isArray(res?.contacts) ? res.contacts : [];
      setZohoResults(list);
      if (list.length === 0) {
        toast.info("No matching Zoho Books customers found");
      }
    } catch (e: any) {
      toast.error(e?.message || "Zoho search failed");
    } finally {
      setZohoSearching(false);
    }
  };

  const linkZohoContact = async (booksCustomerId: string | null) => {
    if (!reviewTarget) return;
    setZohoLinking(true);
    try {
      const res = await api.post(`/admin/users/${reviewTarget.userId}/zoho-contact`, {
        booksCustomerId,
      });
      setReviewTarget((prev) =>
        prev
          ? {
              ...prev,
              zohoBooksCustomerId: res?.zohoBooksCustomerId || null,
              linkedZohoContact: res?.contact || null,
            }
          : prev
      );
      setZohoResults([]);
      setZohoSearchQuery("");
      toast.success(booksCustomerId ? "Zoho customer linked" : "Zoho customer unlinked");
    } catch (e: any) {
      toast.error(e?.message || "Could not update Zoho link");
    } finally {
      setZohoLinking(false);
    }
  };

  const toggleModalGapYear = (year: number) => {
    if (!reviewTarget) return;
    const exists = lineItems.some((it) => it.periodYear === year);
    if (exists) {
      if (lineItems.length <= 1) {
        toast.error("Keep at least one line item");
        return;
      }
      setLineItems((prev) => prev.filter((it) => it.periodYear !== year));
      return;
    }
    const tpl = reviewTarget.defaultTemplate || {
      planName: "Cloud Storage",
      rate: "",
      discountPercent: "0",
      discountAmount: "0",
      gstPercent: "18",
    };
    const dates = getGapPeriodDates(year, reviewTarget.anchorMonthDay);
    const newItem: QuoteLineItemDraft = {
      key: `yr-${year}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      periodYear: year,
      planName: tpl.planName,
      activationDate: dates.activationDate,
      renewalDate: dates.renewalDate,
      description: formatDateRangeDesc(reviewTarget.email, dates.activationDate, dates.renewalDate),
      quantity: "1",
      rate: tpl.rate,
      discountPercent: tpl.discountPercent,
      discountAmount: tpl.discountAmount,
      gstPercent: tpl.gstPercent,
    };
    setLineItems((prev) => {
      const yrItems = [...prev.filter((it) => it.periodYear !== null), newItem].sort(
        (a, b) => Number(a.periodYear) - Number(b.periodYear)
      );
      const manualItems = prev.filter((it) => it.periodYear === null);
      return [...yrItems, ...manualItems];
    });
  };

  const selectAllModalGapYears = () => {
    if (!reviewTarget) return;
    const tpl = reviewTarget.defaultTemplate || {
      planName: "Cloud Storage",
      rate: "",
      discountPercent: "0",
      discountAmount: "0",
      gstPercent: "18",
    };
    setLineItems((prev) => {
      const existingByYear = new Map<number, QuoteLineItemDraft>();
      for (const it of prev) {
        if (it.periodYear !== null) existingByYear.set(it.periodYear, it);
      }
      const yrItems = reviewTarget.availableGapYears.map((y) => {
        const existing = existingByYear.get(y);
        if (existing) return existing;
        const dates = getGapPeriodDates(y, reviewTarget.anchorMonthDay);
        return {
          key: `yr-${y}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          periodYear: y,
          planName: tpl.planName,
          activationDate: dates.activationDate,
          renewalDate: dates.renewalDate,
          description: formatDateRangeDesc(reviewTarget.email, dates.activationDate, dates.renewalDate),
          quantity: "1",
          rate: tpl.rate,
          discountPercent: tpl.discountPercent,
          discountAmount: tpl.discountAmount,
          gstPercent: tpl.gstPercent,
        };
      });
      const manualItems = prev.filter((it) => it.periodYear === null);
      return [...yrItems, ...manualItems];
    });
  };

  const removeLineItem = (key: string) => {
    setLineItems((prev) => (prev.length <= 1 ? prev : prev.filter((it) => it.key !== key)));
  };

  const submitReviewAndGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || lineItems.length === 0) return;

    for (let i = 0; i < lineItems.length; i++) {
      const it = lineItems[i];
      if (!it.planName.trim()) {
        toast.error(`Line item #${i + 1}: enter an item/plan name`);
        return;
      }
      const rateNum = parseFloat(it.rate);
      if (isNaN(rateNum) || rateNum <= 0) {
        toast.error(`Line item #${i + 1}: enter a valid rate (excl. tax)`);
        return;
      }
      if (it.activationDate && it.renewalDate && it.renewalDate < it.activationDate) {
        toast.error(`Line item #${i + 1}: Next Renewal Date cannot be before Activation Date`);
        return;
      }
    }

    setReviewSubmitting(true);
    try {
      const expiryPayload = buildExpiryPayload();
      const activeYears = lineItems
        .map((it) => it.periodYear)
        .filter((y): y is number => y !== null);
      const res = await api.post("/admin/invoices/gaps/quote", {
        userId: reviewTarget.userId,
        years: activeYears,
        items: lineItems.map((it) => {
          const calc = computeLineItemTotals(it);
          return {
            planName: it.planName.trim(),
            activationDate: it.activationDate || null,
            renewalDate: it.renewalDate || null,
            description:
              it.description.trim() ||
              (it.activationDate && it.renewalDate
                ? formatDateRangeDesc(reviewTarget.email, it.activationDate, it.renewalDate)
                : it.periodYear
                  ? formatGapPeriodDesc(reviewTarget.email, it.periodYear, reviewTarget.anchorMonthDay)
                  : reviewTarget.email || it.planName.trim()),
            periodYear: it.periodYear,
            quantity: calc.qty,
            rate: calc.rate,
            discountPercent: calc.discountPercent,
            discountAmount: calc.discountAmount,
            gstPercent: calc.gstPercent,
          };
        }),
        autoApprove: true,
        invoiceMode: lineItems.length > 1 ? invoiceMode : "combined",
        ...expiryPayload,
      });
      const link = res?.quotation?.paymentLink;
      if (link) {
        await copyText(link, "Payment link generated & copied!");
      } else {
        toast.success("Payment link generated");
      }
      setReviewOpen(false);
      await loadQuotes();
    } catch (err: any) {
      toast.error(err?.message || "Could not generate payment link");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const resendQuote = async (q: GapQuote) => {
    const key = quoteKey(Number(q.userId), Number(q.periodYear));
    setBusyKey(key);
    try {
      const res = await api.post(`/admin/quotations/${q.id}/resend`, {
        expiresInHours: null,
        expiresAt: null,
      });
      const link = res?.paymentLink || res?.quoteLink;
      if (link) {
        await copyText(link, "New payment link copied!");
      } else {
        toast.success("New payment link generated");
      }
      await loadQuotes();
    } catch (e: any) {
      toast.error(e?.message || "Could not resend link");
    } finally {
      setBusyKey(null);
    }
  };

  const unlockQuoteExpiry = async (q: GapQuote) => {
    const key = quoteKey(Number(q.userId), Number(q.periodYear));
    setBusyKey(key);
    try {
      await api.post(`/admin/quotations/${q.id}/expiry`, {
        expiresInHours: null,
        expiresAt: null,
      });
      toast.success("Payment link unlocked (no expiry)");
      await loadQuotes();
    } catch (e: any) {
      toast.error(e?.message || "Could not unlock link");
    } finally {
      setBusyKey(null);
    }
  };

  const openFollowupModal = (
    q: GapQuote,
    userRow?: { name?: string | null; companyName?: string | null; email?: string | null; phone?: string | null; recoveryPhone?: string | null }
  ) => {
    setFollowupTarget({
      id: q.id,
      quoteNumber: q.quoteNumber,
      userId: q.userId,
      customerName: q.customer || userRow?.companyName || userRow?.name || userRow?.email || `Customer #${q.userId}`,
      email: q.email || userRow?.email || null,
      phone: q.phone || userRow?.phone || null,
      recoveryPhone: q.recoveryPhone || userRow?.recoveryPhone || null,
      planName: q.planName || null,
      years: q.years,
      periodYear: q.periodYear,
      totalAmount: q.totalAmount,
      paymentLink: q.paymentLink,
      quoteLink: q.quoteLink,
      followupCount: q.followupCount ?? 0,
      lastFollowedUpAt: q.lastFollowedUpAt ?? null,
      storageUsed: q.storageUsed ?? null,
      storageLimit: q.storageLimit ?? null,
      items: q.items,
    });
    setFollowupOpen(true);
  };

  const handleFollowupLogged = (quoteId: number, followupCount: number, lastFollowedUpAt: string | null) => {
    setQuotes((prev) => {
      const next: Record<string, GapQuote> = {};
      for (const [k, v] of Object.entries(prev)) {
        next[k] = v.id === quoteId ? { ...v, followupCount, lastFollowedUpAt } : v;
      }
      return next;
    });
    setFollowupTarget((prev) =>
      prev && prev.id === quoteId ? { ...prev, followupCount, lastFollowedUpAt } : prev
    );
  };

  const copyText = async (text: string, okMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(okMsg);
    } catch {
      window.prompt("Copy this link:", text);
    }
  };

  /** Copies the link and opens it in a new tab (user gesture, so no popup blocking). */
  const openAndCopy = async (link: string | null | undefined, okMsg: string) => {
    if (!link) return;
    window.open(link, "_blank", "noopener");
    await copyText(link, okMsg);
  };

  const resetQuoteToGap = async (q: GapQuote) => {
    if (!window.confirm(`Cancel ${q.quoteNumber} (${inr(q.totalAmount)}) and reset back to GAP?`)) return;
    setBusyKey(quoteKey(Number(q.userId), Number(q.periodYear)));
    try {
      await api.post(`/admin/quotations/${q.id}/reject`, {});
      toast.success(`${q.quoteNumber} cancelled — reset to GAP`);
      await loadQuotes();
    } catch (e: any) {
      toast.error(e?.message || "Could not cancel quotation");
    } finally {
      setBusyKey(null);
    }
  };

  const recordPayment = async (q: GapQuote, label: string) => {
    if (!window.confirm(`Record payment of ${inr(q.totalAmount)} for ${label} — ${q.periodYear}?\n\nUse this only if the customer paid outside the portal. The invoice will be generated.`)) return;
    setBusyKey(quoteKey(Number(q.userId), Number(q.periodYear)));
    try {
      await api.post(`/admin/quotations/${q.id}/record-payment`, {});
      toast.success("Payment recorded — invoice generated");
      await Promise.all([loadQuotes(), fetchGaps()]);
    } catch (e: any) {
      toast.error(e?.message || "Could not record payment");
    } finally {
      setBusyKey(null);
    }
  };

  const fetchGaps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/invoices/gaps", { fromYear: "2020" });
      setData(res);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load invoice gaps");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGaps();
    loadQuotes();
  }, [fetchGaps, loadQuotes, refreshSignal]);

  const years = useMemo(() => {
    if (data?.years?.length) return data.years;
    return Array.from({ length: 7 }, (_, idx) => 2020 + idx);
  }, [data]);

  const evaluatedAll = useMemo(() => {
    if (!data?.users) return [];
    return data.users.map((u: InvoiceGapUserRow) => evaluateUserGaps(u, years, basis));
  }, [data, years, basis]);

  const evaluatedZero = useMemo(() => {
    if (!data?.zeroInvoiceUsers) return [];
    return data.zeroInvoiceUsers.map((u: InvoiceGapUserRow) => evaluateUserGaps(u, years, basis));
  }, [data, years, basis]);

  const summary = useMemo(() => {
    let usersWithGaps = 0;
    let totalGapYears = 0;
    for (const ev of evaluatedAll) {
      if (ev.gapYears.length > 0) {
        usersWithGaps++;
        totalGapYears += ev.gapYears.length;
      }
    }
    const zeroAdminCount = (data?.zeroInvoiceUsers || []).filter(
      (u) => String(u.role || "USER").toUpperCase() === "ADMIN"
    ).length;
    const zeroTotal = data?.zeroInvoiceUsers?.length ?? data?.skippedZeroInvoiceUsers ?? 0;
    return {
      totalIncluded: evaluatedAll.length,
      usersWithGaps,
      usersComplete: Math.max(0, evaluatedAll.length - usersWithGaps),
      totalGapYears,
      zeroInvoiceCount: zeroTotal,
      zeroAdminCount,
      zeroUserCount: Math.max(0, zeroTotal - zeroAdminCount),
      totalAllAccounts: evaluatedAll.length + zeroTotal,
    };
  }, [evaluatedAll, data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sourceList = viewFilter === "no_invoices" ? evaluatedZero : evaluatedAll;
    return sourceList.filter((ev) => {
      if (viewFilter === "only_gaps" && ev.gapYears.length === 0) return false;
      if (!q) return true;
      const u = ev.user;
      return (
        String(u.userId).includes(q) ||
        (u.name || "").toLowerCase().includes(q) ||
        (u.companyName || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.displayEmail || "").toLowerCase().includes(q) ||
        ev.gapYears.some((y) => String(y).includes(q))
      );
    });
  }, [evaluatedAll, evaluatedZero, viewFilter, search]);

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      toast.error("No rows to export");
      return;
    }
    const { headers, rows } = buildInvoiceGapsSingleSheetExport(filtered, years);
    const prefix = viewFilter === "no_invoices" ? "invoices_not_made" : "invoice_gaps";
    const filename = `${prefix}_${years[0]}_${years[years.length - 1]}.xlsx`;
    downloadSingleSheetXlsx(filename, `Invoice_Gaps_${years[0]}_${years[years.length - 1]}`, headers, rows);
    toast.success(`Exported ${filtered.length} accounts to 1-tab Excel (${filename})`);
  };

  const activeBasisMeta = BASIS_OPTIONS.find((b) => b.value === basis) || BASIS_OPTIONS[0];

  return (
    <TooltipProvider delayDuration={100}>
      <div className="space-y-4">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setViewFilter("with_invoices")}
            aria-pressed={viewFilter === "with_invoices"}
            className="text-left cursor-pointer focus:outline-none"
          >
            <Card
              className={`border-border/60 shadow-sm transition-all ${viewFilter === "with_invoices"
                  ? "ring-2 ring-primary border-primary/60 bg-primary/5"
                  : "bg-card/60 hover:border-primary/40"
                }`}
            >
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Users With Invoices
                  </p>
                  <h3 className="text-2xl font-bold text-foreground mt-1">{summary.totalIncluded}</h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Of {summary.totalAllAccounts} active ({summary.zeroInvoiceCount} with 0 inv)
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <UsersIcon className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </button>

          <button
            type="button"
            onClick={() => setViewFilter((prev) => (prev === "only_gaps" ? "with_invoices" : "only_gaps"))}
            aria-pressed={viewFilter === "only_gaps"}
            className="text-left cursor-pointer focus:outline-none"
          >
            <Card
              className={`border-border/60 shadow-sm transition-all ${viewFilter === "only_gaps"
                  ? "ring-2 ring-destructive border-destructive/60 bg-destructive/10"
                  : "bg-card/60 hover:border-destructive/40 hover:bg-destructive/5"
                }`}
            >
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <span>Users With Gaps</span>
                    {viewFilter === "only_gaps" && (
                      <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                        Filtered
                      </Badge>
                    )}
                  </div>
                  <h3 className="text-2xl font-bold text-destructive mt-1">{summary.usersWithGaps}</h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {viewFilter === "only_gaps"
                      ? "Click to show all users"
                      : `${summary.usersWithGaps} of ${summary.totalIncluded} · ${summary.totalGapYears} gap yrs`}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-destructive/10 flex items-center justify-center text-destructive shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </button>

          <button
            type="button"
            onClick={() => setViewFilter((prev) => (prev === "no_invoices" ? "with_invoices" : "no_invoices"))}
            aria-pressed={viewFilter === "no_invoices"}
            className="text-left cursor-pointer focus:outline-none"
          >
            <Card
              className={`border-border/60 shadow-sm transition-all ${viewFilter === "no_invoices"
                  ? "ring-2 ring-amber-500 border-amber-500/60 bg-amber-500/10"
                  : "bg-card/60 hover:border-amber-500/40 hover:bg-amber-500/5"
                }`}
            >
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <span>Invoices Not Made</span>
                    {viewFilter === "no_invoices" && (
                      <Badge className="text-[10px] px-1.5 py-0 bg-amber-600 text-white">
                        Filtered
                      </Badge>
                    )}
                  </div>
                  <h3 className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                    {summary.zeroInvoiceCount}
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {summary.zeroUserCount} GWS users{summary.zeroAdminCount > 0 ? ` + ${summary.zeroAdminCount} admins` : ""} (0 inv)
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <CalendarRange className="w-5 h-5" />
                </div>
              </CardContent>
            </Card>
          </button>

          <Card className="border-border/60 bg-card/60 shadow-sm">
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  All Years Complete
                </p>
                <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  {summary.usersComplete}
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  0 gaps · {years[0]}–{years[years.length - 1]}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Controls & Basis Selector */}
        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by ID, name, company, email, or gap year..."
                  className="pl-9 h-9 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                  {BASIS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setBasis(opt.value)}
                      title={opt.hint}
                      className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${basis === opt.value
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs gap-1.5"
                  onClick={fetchGaps}
                  disabled={loading}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </Button>

                <Button
                  type="button"
                  size="sm"
                  className="h-9 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={handleExportExcel}
                  disabled={loading || filtered.length === 0}
                >
                  <Download className="w-3.5 h-3.5" />
                  Export 1-Tab Excel (.xlsx)
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
              <span>{activeBasisMeta.hint} · Active users with ≥1 invoice only (0-invoice users skipped).</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-500/30 border border-emerald-500/60" />
                  Exist / Covered (Multi-Yr)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-destructive/25 border border-destructive/60" />
                  GAP (since start)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-muted border border-border" />
                  Not Created (before account start)
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Matrix Table */}
        <Card className="border-border/60 shadow-sm overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="sticky left-0 z-10 bg-muted/95 backdrop-blur min-w-[240px] border-r border-border/60">
                      Active Customer ({filtered.length})
                    </TableHead>
                    <TableHead className="text-center whitespace-nowrap">Created Date</TableHead>
                    <TableHead className="text-center whitespace-nowrap">Start</TableHead>
                    <TableHead className="text-center whitespace-nowrap">Total Inv</TableHead>
                    <TableHead className="text-center whitespace-nowrap">Gaps</TableHead>
                    {years.map((yr) => (
                      <TableHead key={yr} className="text-center min-w-[78px] font-mono text-xs">
                        {yr}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={5 + years.length} className="text-center py-12">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                        <p className="text-xs text-muted-foreground mt-2">
                          Scanning active users and {years[0]}–{years[years.length - 1]} invoices...
                        </p>
                      </TableCell>
                    </TableRow>
                  ) : filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5 + years.length} className="text-center py-12 text-sm text-muted-foreground">
                        No active users match the current filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtered.map((ev) => {
                      const u = ev.user;
                      const displayName = u.companyName || u.name || u.email;
                      return (
                        <TableRow key={u.userId} className="hover:bg-muted/20">
                          <TableCell className="sticky left-0 z-10 bg-background/95 backdrop-blur border-r border-border/60 py-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                onSelectUser?.({
                                  id: u.userId,
                                  name: u.companyName || u.name,
                                  email: u.email,
                                })
                              }
                              className="text-left group cursor-pointer max-w-[230px]"
                              title="Click to view this user's invoices"
                            >
                              <div className="font-medium text-xs text-foreground group-hover:text-primary truncate flex items-center gap-1.5">
                                <span className="font-mono text-[10px] text-muted-foreground shrink-0">#{u.userId}</span>
                                {String(u.role || "").toUpperCase() === "ADMIN" && (
                                  <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4 shrink-0">
                                    ADMIN
                                  </Badge>
                                )}
                                <span className="truncate">{displayName}</span>
                              </div>
                              <div className="text-[11px] text-muted-foreground truncate">
                                {u.displayEmail || u.email}
                              </div>
                            </button>
                            {(() => {
                              const userQuotesMap = new Map<number, GapQuote>();
                              for (const yr of years) {
                                const q = quotes[quoteKey(u.userId, yr)];
                                if (q && q.status !== "REJECTED") {
                                  userQuotesMap.set(q.id, q);
                                }
                              }
                              const userQuotes = Array.from(userQuotesMap.values());
                              if (userQuotes.length === 0) return null;
                              const latestQ =
                                userQuotes.find((q) => q.status !== "PAID") || userQuotes[0];
                              const totalFollowups = userQuotes.reduce(
                                (sum, q) => sum + Number(q.followupCount || 0),
                                0
                              );
                              const lastAt = userQuotes
                                .map((q) => q.lastFollowedUpAt)
                                .filter(Boolean)
                                .sort()
                                .pop();
                              return (
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] px-1.5 py-0 h-4 font-mono"
                                    title={
                                      lastAt
                                        ? `Last followed up: ${String(lastAt).slice(0, 16).replace("T", " ")}`
                                        : "No follow-ups logged yet"
                                    }
                                  >
                                    Follow-ups: {totalFollowups}
                                  </Badge>
                                  {lastAt && (
                                    <span className="text-[10px] text-muted-foreground">
                                      {String(lastAt).slice(0, 10)}
                                    </span>
                                  )}
                                  {latestQ.status !== "PAID" && (
                                    <button
                                      type="button"
                                      onClick={() => openFollowupModal(latestQ, u as any)}
                                      title={`Draft follow-up message for ${latestQ.quoteNumber}`}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border border-border bg-muted/50 hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer"
                                    >
                                      <MessageSquare className="w-2.5 h-2.5" />
                                      Follow-up
                                    </button>
                                  )}
                                </div>
                              );
                            })()}
                            {(() => {
                              const unquotedGapYears = ev.cells
                                .filter((c) => c.kind === "gap" && !quotes[quoteKey(u.userId, c.year)])
                                .map((c) => c.year);
                              if (unquotedGapYears.length < 2) return null;
                              return (
                                <div className="mt-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openReviewModal(u.userId, unquotedGapYears, displayName, unquotedGapYears)
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer"
                                    title={`Create 1 combined quote for ${unquotedGapYears.join(", ")}`}
                                  >
                                    Quote All ({unquotedGapYears.length} yrs)
                                  </button>
                                </div>
                              );
                            })()}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs text-muted-foreground whitespace-nowrap">
                            {u.createdAt ? String(u.createdAt).slice(0, 10) : "—"}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs text-muted-foreground">
                            {ev.startYear ?? "—"}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs font-semibold">
                            {u.totalInvoices}
                          </TableCell>
                          <TableCell className="text-center whitespace-nowrap">
                            {ev.gapYears.length > 0 ? (
                              <Badge variant="destructive" className="text-[10px] font-mono">
                                {ev.gapDisplay}
                              </Badge>
                            ) : ev.gapMonths > 0 ? (
                              <Badge
                                variant="outline"
                                className="text-[10px] font-mono border-amber-500/40 text-amber-700 dark:text-amber-300 bg-amber-500/10"
                              >
                                {ev.gapDisplay}
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[10px] font-mono border-emerald-500/40 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10"
                              >
                                0
                              </Badge>
                            )}
                          </TableCell>
                          {ev.cells.map((cell) => (
                            <TableCell key={cell.year} className="text-center px-1.5 py-2">
                              {cell.kind === "exist" ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSelectUser?.({
                                          id: u.userId,
                                          name: u.companyName || u.name,
                                          email: u.email,
                                        })
                                      }
                                      className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap cursor-pointer hover:bg-emerald-500/25 transition-colors"
                                    >
                                      {cell.label}
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent className="max-w-xs text-xs">
                                    <div className="font-semibold mb-0.5">
                                      {cell.year} — {cell.count} {cell.count === 1 ? "Invoice" : "Invoices"}
                                    </div>
                                    <div className="font-mono text-[11px] text-muted-foreground">
                                      {cell.invoiceNumbers.length > 0
                                        ? cell.invoiceNumbers.join(", ")
                                        : `${cell.count} invoice(s)`}
                                    </div>
                                  </TooltipContent>
                                  <TooltipPrimitive.Portal>
                                    <TooltipContent className="max-w-xs text-xs z-[100]">
                                      <div className="font-semibold mb-0.5">
                                        {cell.year} — {cell.count} {cell.count === 1 ? "Invoice" : "Invoices"}
                                      </div>
                                      <div className="font-mono text-[11px] text-muted-foreground">
                                        {cell.invoiceNumbers.length > 0
                                          ? cell.invoiceNumbers.join(", ")
                                          : `${cell.count} invoice(s)`}
                                      </div>
                                    </TooltipContent>
                                  </TooltipPrimitive.Portal>
                                </Tooltip>
                              ) : cell.kind === "covered" ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[10px] font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 whitespace-nowrap cursor-help">
                                      {cell.label}
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipPrimitive.Portal>
                                    <TooltipContent className="max-w-xs text-xs z-[100]">
                                      {cell.invoiceNumbers.length > 0
                                        ? `Covered by: ${cell.invoiceNumbers.join(", ")}`
                                        : "Covered by multi-year / active renewal"}
                                    </TooltipContent>
                                  </TooltipPrimitive.Portal>
                                </Tooltip>
                            ) : cell.kind === "gap" ? (
                              (() => {
                                const label = u.companyName || u.name || u.email;
                                const q = quotes[quoteKey(u.userId, cell.year)];
                                const busy = busyKey === quoteKey(u.userId, cell.year);
                                const base = "inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60";
                                if (!q) {
                                  const unquotedGapYears = ev.cells
                                    .filter((c) => c.kind === "gap" && !quotes[quoteKey(u.userId, c.year)])
                                    .map((c) => c.year);
                                  return (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => openReviewModal(u.userId, [cell.year], label, unquotedGapYears)}
                                      title={`Review & generate payment link for ${cell.year}`}
                                      className={`${base} bg-destructive/15 text-destructive border-destructive/40 hover:bg-destructive/25`}
                                    >
                                      {busy ? "…" : "GAP"}
                                    </button>
                                  );
                                }
                                if (q.status === "PAID") {
                                  return (
                                    <span className={`${base} bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 cursor-default`}>
                                      Paid
                                    </span>
                                  );
                                }
                                if (q.expired) {
                                  return (
                                    <div className="inline-flex flex-col items-center gap-0.5">
                                      <span className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => resendQuote(q)}
                                          title={`${q.quoteNumber} link expired. Click to generate & copy a fresh link`}
                                          className={`${base} bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40 hover:bg-amber-500/25`}
                                        >
                                          {busy ? "…" : "Expired · Resend"}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => unlockQuoteExpiry(q)}
                                          title="Unlock link (remove expiry)"
                                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary hover:underline px-1"
                                        >
                                          <Unlock className="w-2.5 h-2.5" />
                                          Unlock
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => openFollowupModal(q, u as any)}
                                          title={`Follow-ups: ${Number(q.followupCount || 0)} — Open message draft`}
                                          className="text-muted-foreground hover:text-primary px-0.5"
                                        >
                                          <MessageSquare className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => recordPayment(q, label)}
                                          title="Mark paid offline (generates GST invoice)"
                                          className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline px-1"
                                        >
                                          Paid?
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => resetQuoteToGap(q)}
                                          title={`Cancel ${q.quoteNumber} and reset back to GAP`}
                                          className="text-xs leading-none text-muted-foreground hover:text-destructive px-1 cursor-pointer"
                                        >
                                          ×
                                        </button>
                                      </span>
                                    </div>
                                  );
                                }
                                // APPROVED or ACCEPTED: active payment link ready
                                const activeLink = q.paymentLink || q.quoteLink;
                                return (
                                  <div className="inline-flex flex-col items-center gap-0.5">
                                    <span className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => copyText(activeLink || "", `Payment link copied (${inr(q.totalAmount)})`)}
                                        title={`${q.quoteNumber} (${inr(q.totalAmount)}) · ${formatExpiryLabel(q.expiresAt, q.expired)} — click to copy payment link`}
                                        className={`${base} bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40 hover:bg-sky-500/25`}
                                      >
                                        <Copy className="w-2.5 h-2.5" />
                                        Copy link
                                      </button>
                                      {activeLink && (
                                        <a
                                          href={activeLink}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          title="Open payment page in new tab"
                                          className="text-muted-foreground hover:text-primary"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => openFollowupModal(q, u as any)}
                                        title={`Follow-ups: ${Number(q.followupCount || 0)}${q.lastFollowedUpAt ? ` · Last: ${String(q.lastFollowedUpAt).slice(0, 10)}` : ""} — Open message draft`}
                                        className="text-muted-foreground hover:text-primary px-0.5"
                                      >
                                        <MessageSquare className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => recordPayment(q, label)}
                                        title="Record offline payment (generates GST invoice)"
                                        className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline px-1"
                                      >
                                        {busy ? "…" : "Paid?"}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => resetQuoteToGap(q)}
                                        title={`Cancel ${q.quoteNumber} and reset back to GAP`}
                                        className="text-xs leading-none text-muted-foreground hover:text-destructive px-1 cursor-pointer"
                                      >
                                        ×
                                      </button>
                                    </span>
                                    <span className="text-[9px] text-muted-foreground inline-flex items-center gap-1">
                                      <Clock className="w-2.5 h-2.5" />
                                      {formatExpiryLabel(q.expiresAt, q.expired)}
                                    </span>
                                  </div>
                                );
                              })()
                            ) : (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] text-muted-foreground/80 bg-muted/60 border border-border/50 whitespace-nowrap cursor-help">
                                    {cell.label}
                                  </span>
                                </TooltipTrigger>
                                <TooltipPrimitive.Portal>
                                  <TooltipContent className="max-w-xs text-xs z-[100]">
                                    {ev.startYear
                                      ? `Account was not created yet in ${cell.year} (started in ${ev.startYear})`
                                      : `Account was not created yet in ${cell.year}`}
                                  </TooltipContent>
                                </TooltipPrimitive.Portal>
                              </Tooltip>
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      </div>

      {/* Review & Generate Payment Link Modal */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">
              Review &amp; Generate Payment Link
              {reviewTarget && (
                <span className="block text-xs font-normal text-muted-foreground mt-0.5">
                  {reviewTarget.customer} · Year(s):{" "}
                  {lineItems
                    .map((it) => it.periodYear)
                    .filter((y): y is number => y !== null)
                    .join(", ") || "Custom"}
                </span>
              )}
            </DialogTitle>
          </DialogHeader>

          {reviewLoading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
            </div>
          ) : (
            <form onSubmit={submitReviewAndGenerate} className="space-y-4">
              {reviewTarget && (
                <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  {reviewTarget.lastInvoice ? (
                    <>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[10px]">
                          Last Invoice
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                          {reviewTarget.lastInvoice.invoiceNumber || "—"}
                        </span>
                        <span className="text-muted-foreground">
                          Date:{" "}
                          <span className="font-mono text-foreground">
                            {reviewTarget.lastInvoice.invoiceDate ? String(reviewTarget.lastInvoice.invoiceDate).slice(0, 10) : "—"}
                          </span>
                        </span>
                        {reviewTarget.lastInvoice.renewalDate && (
                          <span className="text-muted-foreground">
                            Renewal:{" "}
                            <span className="font-mono text-foreground">
                              {String(reviewTarget.lastInvoice.renewalDate).slice(0, 10)}
                            </span>
                          </span>
                        )}
                        {reviewTarget.lastInvoice.planName && (
                          <span className="text-muted-foreground inline-flex items-center gap-1 flex-wrap">
                            Plan:{" "}
                            {editingLastPlan ? (
                              <span className="inline-flex items-center gap-1 flex-wrap">
                                <Select
                                  value={
                                    lastPlanCustomMode
                                      ? "__custom__"
                                      : availablePlans.find(
                                          (p) =>
                                            p.name === lastPlanDraft ||
                                            formatPlanNameWithStorage(p.name, p.storageGB) === lastPlanDraft
                                        )?.name ?? "__custom__"
                                  }
                                  onValueChange={(val) => {
                                    if (val === "__custom__") {
                                      setLastPlanCustomMode(true);
                                      return;
                                    }
                                    const chosen = availablePlans.find((p) => p.name === val);
                                    const displayPlan = chosen
                                      ? formatPlanNameWithStorage(chosen.name, chosen.storageGB)
                                      : val;
                                    setLastPlanDraft(displayPlan);
                                    applyLastPlanChange(displayPlan);
                                  }}
                                >
                                  <SelectTrigger className="h-6 text-[11px] w-56 px-2">
                                    <SelectValue placeholder="Select WebMyDrive plan" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {availablePlans.map((p) => (
                                      <SelectItem key={p.id} value={p.name}>
                                        {formatPlanNameWithStorage(p.name, p.storageGB)}
                                      </SelectItem>
                                    ))}
                                    <SelectItem value="__custom__">Custom / Manual</SelectItem>
                                  </SelectContent>
                                </Select>
                                {(lastPlanCustomMode ||
                                  !availablePlans.some(
                                    (p) =>
                                      p.name === lastPlanDraft ||
                                      formatPlanNameWithStorage(p.name, p.storageGB) === lastPlanDraft
                                  )) && (
                                  <>
                                    <Input
                                      value={lastPlanDraft}
                                      onChange={(e) => setLastPlanDraft(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          applyLastPlanChange(lastPlanDraft);
                                        } else if (e.key === "Escape") {
                                          setEditingLastPlan(false);
                                          setLastPlanCustomMode(false);
                                        }
                                      }}
                                      placeholder="Custom plan name"
                                      className="h-6 text-[11px] px-1.5 w-44"
                                      autoFocus
                                    />
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-6 px-2 text-[10px]"
                                      onClick={() => applyLastPlanChange(lastPlanDraft)}
                                    >
                                      Apply
                                    </Button>
                                  </>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 px-1.5 text-[10px]"
                                  onClick={() => {
                                    setEditingLastPlan(false);
                                    setLastPlanCustomMode(false);
                                  }}
                                >
                                  Cancel
                                </Button>
                              </span>
                            ) : (
                              <>
                                <span className="font-medium text-foreground">
                                  {reviewTarget.lastInvoice.planName}
                                </span>
                                <button
                                  type="button"
                                  title="Select or customize plan"
                                  onClick={() => {
                                    setLastPlanDraft(reviewTarget.lastInvoice?.planName || "");
                                    setLastPlanCustomMode(false);
                                    setEditingLastPlan(true);
                                  }}
                                  className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 font-mono">
                        {Number(reviewTarget.lastInvoice.discountPercent || 0) > 0 && (
                          <span className="text-muted-foreground">
                            Disc: <strong className="text-foreground">{Number(reviewTarget.lastInvoice.discountPercent)}%</strong>
                          </span>
                        )}
                        <span className="text-muted-foreground">
                          Total: <strong className="text-primary">{inr(Number(reviewTarget.lastInvoice.totalAmount || 0))}</strong>
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                      <span className="text-muted-foreground">
                        <span className="font-semibold uppercase tracking-wider text-[10px] mr-2">Last Invoice:</span>
                        No previous invoice found — priced at ₹3,000 or ₹4,500 total (incl. GST).
                      </span>
                      <div className="flex items-center gap-1.5">
                        {[3000, 4500].map((targetTotal) => {
                          const firstGst = Number(lineItems[0]?.gstPercent ?? 18) || 18;
                          const targetRate = (Math.round((targetTotal / (1 + firstGst / 100)) * 100) / 100).toFixed(2);
                          const isActive =
                            lineItems.length > 0 &&
                            lineItems.every((it) => {
                              const g = Number(it.gstPercent || 18) || 18;
                              const expected = Math.round((targetTotal / (1 + g / 100)) * 100) / 100;
                              return (
                                Math.abs(Number(it.rate || 0) - expected) < 0.05 &&
                                Number(it.discountPercent || 0) === 0
                              );
                            });
                          return (
                            <Button
                              key={targetTotal}
                              type="button"
                              size="sm"
                              variant={isActive ? "default" : "outline"}
                              className="h-6 px-2 text-[11px] font-mono"
                              onClick={() => {
                                setLineItems((prev) =>
                                  prev.map((it) => {
                                    const g = Number(it.gstPercent || 18) || 18;
                                    const r = (Math.round((targetTotal / (1 + g / 100)) * 100) / 100).toFixed(2);
                                    return {
                                      ...it,
                                      rate: r,
                                      discountPercent: "0",
                                      discountAmount: "0",
                                    };
                                  })
                                );
                                setReviewTarget((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        defaultTemplate: {
                                          planName: prev.defaultTemplate?.planName || "Cloud Storage",
                                          rate: targetRate,
                                          discountPercent: "0",
                                          discountAmount: "0",
                                          gstPercent: prev.defaultTemplate?.gstPercent || "18",
                                        },
                                      }
                                    : prev
                                );
                              }}
                            >
                              {inr(targetTotal)}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
              {reviewTarget && (
                <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-[11px] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[10px]">
                        Zoho Customer
                      </span>
                      {reviewTarget.zohoBooksCustomerId ? (
                        <span className="text-foreground font-medium">
                          {reviewTarget.linkedZohoContact?.name || `ID: ${reviewTarget.zohoBooksCustomerId}`}
                          {reviewTarget.linkedZohoContact?.gstNumber
                            ? ` · GSTIN: ${reviewTarget.linkedZohoContact.gstNumber}`
                            : ""}
                          {reviewTarget.linkedZohoContact?.email
                            ? ` · ${reviewTarget.linkedZohoContact.email}`
                            : ""}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Not linked (will auto-match by GSTIN / email / phone / name)
                        </span>
                      )}
                    </div>
                    {reviewTarget.zohoBooksCustomerId && (
                      <button
                        type="button"
                        disabled={zohoLinking}
                        onClick={() => linkZohoContact(null)}
                        className="text-[10px] text-destructive hover:underline cursor-pointer"
                      >
                        Unlink
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={zohoSearchQuery}
                      onChange={(e) => setZohoSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          searchZohoContacts();
                        }
                      }}
                      placeholder="Search existing Zoho customer (name, GSTIN, email, phone)..."
                      className="h-7 text-xs flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={zohoSearching}
                      onClick={searchZohoContacts}
                      className="h-7 px-2.5 text-xs"
                    >
                      {zohoSearching ? "Searching..." : "Search Zoho"}
                    </Button>
                  </div>
                  {zohoResults.length > 0 && (
                    <div className="max-h-36 overflow-y-auto rounded border border-border bg-background divide-y divide-border">
                      {zohoResults.map((c) => (
                        <div
                          key={c.contact_id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 hover:bg-muted/40"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-foreground truncate">
                              {c.contact_name || c.company_name}
                            </div>
                            <div className="text-[10px] text-muted-foreground truncate">
                              {[
                                c.gst_no ? `GSTIN: ${c.gst_no}` : "",
                                c.email || "",
                                c.phone || "",
                              ]
                                .filter(Boolean)
                                .join(" · ") || `Contact ID: ${c.contact_id}`}
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            disabled={zohoLinking}
                            onClick={() => linkZohoContact(c.contact_id)}
                            className="h-6 px-2 text-[10px] shrink-0"
                          >
                            Link
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {reviewTarget && reviewTarget.availableGapYears.length > 1 && (
                <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground mr-1">
                      Gap Years:
                    </span>
                    {reviewTarget.availableGapYears.map((yr) => {
                      const active = lineItems.some((it) => it.periodYear === yr);
                      return (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => toggleModalGapYear(yr)}
                          className={`px-2 py-0.5 rounded text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                            active
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-muted-foreground border-border hover:text-foreground"
                          }`}
                        >
                          {active ? `✓ ${yr}` : `+ ${yr}`}
                        </button>
                      );
                    })}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={selectAllModalGapYears}
                    className="h-6 px-2 text-[11px]"
                  >
                    Select All ({reviewTarget.availableGapYears.length})
                  </Button>
                </div>
              )}
              {reviewTarget?.isPromoSuspicious && (
                <div className="rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 px-3 py-2 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Last invoice ({reviewTarget.lastInvoice?.invoiceNumber}) had a{" "}
                    {reviewTarget.lastInvoice?.discountPercent}% discount (₹{reviewTarget.lastInvoice?.totalAmount}).
                    Verify Rate &amp; Discount below before generating the link.
                  </span>
                </div>
              )}

              {/* Editable Line Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Line Items ({lineItems.length})
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addManualLineItem}
                    className="h-7 text-xs gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Item
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {lineItems.map((it, idx) => {
                    const calc = computeLineItemTotals(it);
                    return (
                      <div
                        key={it.key}
                        className="rounded-lg border border-border bg-muted/20 p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-medium">
                            <span className="font-mono text-muted-foreground">#{idx + 1}</span>
                            {it.periodYear ? (
                              <Badge variant="secondary" className="text-[10px] font-mono">
                                Year {it.periodYear}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px]">
                                Manual Item
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-semibold text-primary">
                              {inr(calc.totalAmount)}
                            </span>
                            {lineItems.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removeLineItem(it.key)}
                                className="h-6 w-6 p-0 text-destructive/70 hover:text-destructive"
                                title="Remove line item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <Label className="text-[11px]">Select Plan (WebMyDrive)</Label>
                            <Select
                              value={
                                availablePlans.find(
                                  (p) =>
                                    p.name === it.planName ||
                                    formatPlanNameWithStorage(p.name, p.storageGB) === it.planName
                                )?.name ?? "__custom__"
                              }
                              onValueChange={(val) => {
                                if (val === "__custom__") {
                                  if (
                                    availablePlans.some(
                                      (p) =>
                                        p.name === it.planName ||
                                        formatPlanNameWithStorage(p.name, p.storageGB) === it.planName
                                    )
                                  ) {
                                    updateLineItem(it.key, { planName: "" });
                                  }
                                  return;
                                }
                                const chosen = availablePlans.find((p) => p.name === val);
                                const baseYearly = Number(
                                  chosen?.priceYearlyINR || chosen?.priceINR || chosen?.price || 0
                                );
                                const displayPlan = chosen
                                  ? formatPlanNameWithStorage(chosen.name, chosen.storageGB)
                                  : val;
                                const patch: Partial<QuoteLineItemDraft> = { planName: displayPlan };
                                if (baseYearly > 0) {
                                  patch.rate = String(baseYearly);
                                  patch.discountPercent = "0";
                                  patch.discountAmount = "0";
                                }
                                updateLineItem(it.key, patch);
                              }}
                            >
                              <SelectTrigger className="h-8 text-xs mt-1 focus:ring-1 focus:ring-offset-0 text-left">
                                <SelectValue placeholder="Choose plan or custom" />
                              </SelectTrigger>
                              <SelectContent>
                                {availablePlans.map((p) => {
                                  const yrPrice = Number(
                                    p.priceYearlyINR || p.priceINR || p.price || 0
                                  );
                                  const displayPlan = formatPlanNameWithStorage(p.name, p.storageGB);
                                  return (
                                    <SelectItem key={p.id} value={p.name}>
                                      {displayPlan}
                                      {yrPrice > 0 ? ` (${inr(yrPrice)}/yr + GST)` : ""}
                                    </SelectItem>
                                  );
                                })}
                                <SelectItem value="__custom__">Custom / Manual</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label className="text-[11px]">Item / Plan Name *</Label>
                            <div className="relative mt-1">
                              <Input
                                id={`plan-input-${it.key}`}
                                value={it.planName}
                                onChange={(e) => updateLineItem(it.key, { planName: e.target.value })}
                                placeholder="e.g. Cloud Storage - Premium - 50TB"
                                className="h-8 text-xs pr-7"
                                required
                              />
                              <button
                                type="button"
                                title="Edit plan / storage name"
                                onClick={() => {
                                  const el = document.getElementById(`plan-input-${it.key}`) as HTMLInputElement | null;
                                  el?.focus();
                                  el?.select();
                                }}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <div>
                            <Label className="text-[11px]">Description</Label>
                            <Input
                              value={it.description}
                              onChange={(e) => updateLineItem(it.key, { description: e.target.value })}
                              placeholder={
                                it.periodYear
                                  ? formatGapPeriodDesc(reviewTarget?.email || "", it.periodYear, reviewTarget?.anchorMonthDay)
                                  : reviewTarget?.email || "Customer email / description"
                              }
                              className="h-8 text-xs mt-1"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <Label className="text-[11px]">Activation Date (Start)</Label>
                            <Input
                              type="date"
                              value={it.activationDate}
                              onChange={(e) => updateLineItem(it.key, { activationDate: e.target.value })}
                              className="h-8 text-xs font-mono mt-1"
                            />
                          </div>
                          <div>
                            <Label className="text-[11px]">Next Renewal Date (End)</Label>
                            <Input
                              type="date"
                              value={it.renewalDate}
                              onChange={(e) => updateLineItem(it.key, { renewalDate: e.target.value })}
                              className="h-8 text-xs font-mono mt-1"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          <div>
                            <Label className="text-[11px]">Qty</Label>
                            <Input
                              type="number"
                              step="1"
                              min="1"
                              value={it.quantity}
                              onChange={(e) => updateLineItem(it.key, { quantity: e.target.value })}
                              className="h-8 text-xs font-mono mt-1"
                              required
                            />
                          </div>
                          <div>
                            <Label className="text-[11px]">Rate (Excl. Tax) *</Label>
                            <Input
                              type="number"
                              step="0.01"
                              min="1"
                              value={it.rate}
                              onChange={(e) => updateLineItem(it.key, { rate: e.target.value })}
                              className="h-8 text-xs font-mono mt-1"
                              required
                            />
                          </div>
                          <div>
                            <Label className="text-[11px]">Disc (%)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              max="100"
                              value={it.discountPercent}
                              onChange={(e) => updateLineItem(it.key, { discountPercent: e.target.value })}
                              className="h-8 text-xs font-mono mt-1"
                            />
                          </div>
                          <div>
                            <Label className="text-[11px]">Disc (₹)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              value={it.discountAmount}
                              onChange={(e) => updateLineItem(it.key, { discountAmount: e.target.value })}
                              className="h-8 text-xs font-mono mt-1"
                            />
                          </div>
                          <div>
                            <Label className="text-[11px]">GST (%)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              min="0"
                              max="100"
                              value={it.gstPercent}
                              onChange={(e) => updateLineItem(it.key, { gstPercent: e.target.value })}
                              className="h-8 text-xs font-mono mt-1"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-4 text-[11px] text-muted-foreground pt-1 border-t border-border/40">
                          <span>Taxable: <strong className="font-mono text-foreground">{inr(calc.baseAmount)}</strong></span>
                          <span>GST ({calc.gstPercent}%): <strong className="font-mono text-foreground">{inr(calc.gstAmount)}</strong></span>
                          <span>Line Total: <strong className="font-mono text-primary">{inr(calc.totalAmount)}</strong></span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Invoice Mode (Combined vs Separate) when multiple items */}
              {lineItems.length > 1 && (
                <div className="rounded-lg border border-border bg-muted/20 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <Label className="text-xs font-semibold">Invoice Generation on Payment</Label>
                    <p className="text-[11px] text-muted-foreground">
                      Customer pays once via this link. Choose 1 combined invoice or 1 separate invoice per item/year.
                    </p>
                  </div>
                  <div className="inline-flex rounded-md border border-border bg-background p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInvoiceMode("combined")}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                        invoiceMode === "combined"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Combined (1 Invoice)
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvoiceMode("separate")}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                        invoiceMode === "separate"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Separate ({lineItems.length} Invoices)
                    </button>
                  </div>
                </div>
              )}

              {/* Payment Link Expiry Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3">
                <div>
                  <Label className="text-xs">Payment Link Expiry</Label>
                  <Select value={expiryPreset} onValueChange={(v) => setExpiryPreset(v as ExpiryPreset)}>
                    <SelectTrigger className="h-8 text-xs mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="never">Never expires</SelectItem>
                      <SelectItem value="24">24 hours</SelectItem>
                      <SelectItem value="168">7 days</SelectItem>
                      <SelectItem value="720">30 days</SelectItem>
                      <SelectItem value="custom_hours">Custom hours</SelectItem>
                      <SelectItem value="custom_date">Custom date &amp; time</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {expiryPreset === "custom_hours" && (
                  <div>
                    <Label className="text-xs">Expiry Hours</Label>
                    <Input
                      type="number"
                      min="1"
                      value={customExpiryHours}
                      onChange={(e) => setCustomExpiryHours(e.target.value)}
                      className="h-8 text-xs font-mono mt-1"
                      required
                    />
                  </div>
                )}
                {expiryPreset === "custom_date" && (
                  <div>
                    <Label className="text-xs">Expires At</Label>
                    <Input
                      type="datetime-local"
                      value={customExpiryDate}
                      onChange={(e) => setCustomExpiryDate(e.target.value)}
                      className="h-8 text-xs mt-1"
                      required
                    />
                  </div>
                )}
              </div>

              {/* Grand Totals */}
              {(() => {
                const totals = lineItems.reduce(
                  (acc, it) => {
                    const c = computeLineItemTotals(it);
                    acc.subtotal += c.gross;
                    acc.discount += c.discountAmount;
                    acc.base += c.baseAmount;
                    acc.gst += c.gstAmount;
                    acc.total += c.totalAmount;
                    return acc;
                  },
                  { subtotal: 0, discount: 0, base: 0, gst: 0, total: 0 }
                );
                return (
                  <div className="rounded-md bg-muted/40 border border-border p-3 text-xs space-y-1">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Subtotal:</span>
                      <span className="font-mono">{inr(totals.subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Discount:</span>
                      <span className="font-mono">− {inr(totals.discount)}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Taxable Amount:</span>
                      <span className="font-mono">{inr(totals.base)}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>GST:</span>
                      <span className="font-mono">{inr(totals.gst)}</span>
                    </div>
                    <div className="flex justify-between font-semibold pt-1 border-t border-border/60 text-sm">
                      <span>Grand Total ({lineItems.length} {lineItems.length === 1 ? "item" : "items"}):</span>
                      <span className="font-mono text-primary">{inr(totals.total)}</span>
                    </div>
                  </div>
                );
              })()}

              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setReviewOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={reviewSubmitting}>
                  {reviewSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                  Generate &amp; Copy Link
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <QuotationFollowupModal
        target={followupTarget}
        open={followupOpen}
        onOpenChange={setFollowupOpen}
        onLogged={handleFollowupLogged}
        plans={availablePlans}
      />
    </TooltipProvider>
  );
}
