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
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
  }, [fetchGaps, refreshSignal]);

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
                    Active Users Included
                  </p>
                  <h3 className="text-2xl font-bold text-foreground mt-1">{summary.totalIncluded}</h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Of {summary.totalAllAccounts} total ({summary.zeroInvoiceCount} with 0 inv)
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
                    {viewFilter === "only_gaps" ? "Click to show all users" : "Click to filter gap users"}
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
                    {summary.zeroUserCount} users{summary.zeroAdminCount > 0 ? ` + ${summary.zeroAdminCount} admins` : ""}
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
                  Complete / Gap Years
                </p>
                <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  {summary.usersComplete}
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {summary.totalGapYears} gap yrs · {years[0]}–{years[years.length - 1]}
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

                <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewFilter("with_invoices")}
                    className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${viewFilter === "with_invoices"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    With Invoices ({summary.totalIncluded})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewFilter("only_gaps")}
                    className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${viewFilter === "only_gaps"
                        ? "bg-destructive text-destructive-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    Only Gaps ({summary.usersWithGaps})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewFilter("no_invoices")}
                    className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${viewFilter === "no_invoices"
                        ? "bg-amber-600 text-white shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    Invoices Not Made ({summary.zeroInvoiceCount})
                  </button>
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
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onCreateGapInvoice?.(
                                        {
                                          id: u.userId,
                                          name: u.companyName || u.name,
                                          email: u.email,
                                        },
                                        cell.year,
                                        u.createdAt
                                      )
                                    }
                                    className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[10px] font-bold bg-destructive/15 text-destructive border border-destructive/40 whitespace-nowrap cursor-pointer hover:bg-destructive/25 transition-colors"
                                  >
                                    GAP
                                  </button>
                                </TooltipTrigger>
                                <TooltipPrimitive.Portal>
                                  <TooltipContent className="max-w-xs text-xs z-[100]">
                                    <div className="font-semibold">
                                      Missing {cell.year} Invoice
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">
                                      Click to create invoice for {cell.year}
                                      {ev.startYear ? ` (account active since ${ev.startYear})` : ""}
                                    </div>
                                  </TooltipContent>
                                </TooltipPrimitive.Portal>
                              </Tooltip>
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
    </TooltipProvider>
  );
}
