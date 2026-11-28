import React, { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  FileSpreadsheet,
  Loader2,
  Sparkles,
  Table2,
  UserCheck,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface CsvImportMappingTargetUser {
  id: number;
  name?: string | null;
  email: string;
}

export interface CsvImportMappingModalProps {
  open: boolean;
  file: File | null;
  targetUser?: CsvImportMappingTargetUser | null;
  importing?: boolean;
  onClose: () => void;
  onConfirm: (
    file: File,
    columnMap: Record<string, number>,
    userMode: "target" | "csv"
  ) => Promise<void>;
}

interface FieldDefinition {
  key: string;
  label: string;
  aliases: string[];
  highlight?: boolean;
  hint?: string;
}

const FIELD_DEFINITIONS: FieldDefinition[] = [
  {
    key: "email",
    label: "Customer Email",
    aliases: [
      "email",
      "useremail",
      "customeremail",
      "displayemail",
      "billingemail",
      "clientemail",
      "mail",
    ],
  },
  {
    key: "customerName",
    label: "Customer Name",
    aliases: [
      "customername",
      "companyname",
      "company",
      "clientname",
      "client",
      "name",
      "account",
      "organization",
      "username",
    ],
  },
  {
    key: "invoiceNumber",
    label: "Invoice Number",
    aliases: [
      "invoicenumber",
      "invoiceno",
      "invoice",
      "invnumber",
      "invno",
      "number",
      "invoiceref",
      "reference",
    ],
  },
  {
    key: "invoiceDate",
    label: "Invoice Date",
    aliases: ["invoicedate", "date", "createdat", "billdate"],
  },
  {
    key: "renewalDate",
    label: "Renewal Date",
    aliases: [
      "renewaldate",
      "renewal",
      "nextrenewal",
      "nextrenewaldate",
      "expirydate",
      "duedate",
    ],
    highlight: true,
    hint: "Differentiates multi-year renewals on the same invoice #",
  },
  {
    key: "planName",
    label: "Plan / Description",
    aliases: [
      "planname",
      "plan",
      "item",
      "itemname",
      "product",
      "service",
      "itemdetails",
      "description",
    ],
  },
  {
    key: "itemDetails",
    label: "Item Details",
    aliases: ["itemdetails", "description", "details", "particulars"],
  },
  {
    key: "totalAmount",
    label: "Total Amount",
    aliases: [
      "totalamount",
      "total",
      "amount",
      "price",
      "grandtotal",
      "invoiceamount",
    ],
  },
  {
    key: "baseAmount",
    label: "Taxable Base",
    aliases: ["baseamount", "taxableamount", "base", "subtotal"],
  },
  {
    key: "gstAmount",
    label: "GST Amount",
    aliases: ["gstamount", "gst", "tax", "taxamount"],
  },
  {
    key: "status",
    label: "Status",
    aliases: ["status", "paymentstatus", "state"],
  },
  {
    key: "notes",
    label: "Notes",
    aliases: ["notes", "note", "remarks", "comment", "memo"],
  },
];

const MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function normalizeHeaderKey(header: string): string {
  return header.replace(/[^a-zA-Z0-9]/g, "").trim().toLowerCase();
}

function detectDelimiter(text: string): string {
  const lines = text.split("\n");
  for (const probeLine of lines) {
    if (probeLine.trim() !== "" && /[a-zA-Z0-9]/.test(probeLine)) {
      let commaCount = 0;
      let semiCount = 0;
      let tabCount = 0;
      let inQuotes = false;

      for (let i = 0; i < probeLine.length; i++) {
        const ch = probeLine[i];
        if (ch === '"') {
          if (inQuotes && probeLine[i + 1] === '"') {
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (!inQuotes) {
          if (ch === ",") commaCount++;
          else if (ch === ";") semiCount++;
          else if (ch === "\t") tabCount++;
        }
      }

      if (semiCount > commaCount && semiCount >= tabCount) return ";";
      if (tabCount > commaCount && tabCount > semiCount) return "\t";
      return ",";
    }
  }
  return ",";
}

function parseCsvRows(rawText: string): { headers: string[]; rows: string[][] } {
  let content = rawText;
  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }
  content = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  const delimiter = detectDelimiter(content);
  const allRows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];

    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = "";
    } else if (ch === "\n") {
      currentRow.push(currentCell);
      allRows.push(currentRow);
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    allRows.push(currentRow);
  }

  const nonEmptyRows = allRows.filter((row) =>
    row.some((cell) => cell.trim() !== "")
  );

  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = nonEmptyRows[0].map((h) => h.trim());
  const rows = nonEmptyRows.slice(1);
  return { headers, rows };
}

function buildAutoColumnMap(headers: string[]): Record<string, number> {
  const headerMap: Record<string, number> = {};
  headers.forEach((col, idx) => {
    const key = normalizeHeaderKey(col);
    if (key !== "" && headerMap[key] === undefined) {
      headerMap[key] = idx;
    }
  });

  const autoMap: Record<string, number> = {};
  for (const field of FIELD_DEFINITIONS) {
    let matchedIdx = -1;
    for (const alias of field.aliases) {
      if (headerMap[alias] !== undefined) {
        matchedIdx = headerMap[alias];
        break;
      }
    }
    autoMap[field.key] = matchedIdx;
  }
  return autoMap;
}

function formatParsedDate(
  year: number,
  monthIdx: number,
  day: number
): { iso: string; display: string } | null {
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }
  const d = new Date(Date.UTC(year, monthIdx, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== monthIdx ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  const mm = String(monthIdx + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return {
    iso: `${year}-${mm}-${dd}`,
    display: `${dd} ${MONTH_LABELS[monthIdx]} ${year}`,
  };
}

function expandTwoDigitYear(yy: number): number {
  return yy < 70 ? 2000 + yy : 1900 + yy;
}

function formatPreviewDate(raw: string): { display: string; iso?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { display: "—" };

  // YYYY-MM-DD or YYYY/MM/DD
  let m = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\s.*)?$/);
  if (m) {
    const parsed = formatParsedDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (parsed) return parsed;
  }

  // DD-MMM-YY / DD-MMM-YYYY / DD MMM YY / DD MMM YYYY
  m = trimmed.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2}|\d{4})$/);
  if (m) {
    const monthIdx = MONTHS[m[2].toLowerCase()];
    if (monthIdx !== undefined) {
      const yearNum = m[3].length === 2 ? expandTwoDigitYear(Number(m[3])) : Number(m[3]);
      const parsed = formatParsedDate(yearNum, monthIdx, Number(m[1]));
      if (parsed) return parsed;
    }
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY or 2-digit year equivalents
  m = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) {
    let first = Number(m[1]);
    let second = Number(m[2]);
    const yearNum = m[3].length === 2 ? expandTwoDigitYear(Number(m[3])) : Number(m[3]);
    if (second > 12 && first <= 12) {
      [first, second] = [second, first];
    }
    const parsed = formatParsedDate(yearNum, second - 1, first);
    if (parsed) return parsed;
  }

  return { display: trimmed };
}

function getMappedCell(
  row: string[],
  columnMap: Record<string, number>,
  fieldKey: string
): string {
  const idx = columnMap[fieldKey];
  if (idx === undefined || idx < 0 || idx >= row.length) return "";
  return (row[idx] ?? "").trim();
}

export default function CsvImportMappingModal({
  open,
  file,
  targetUser,
  importing = false,
  onClose,
  onConfirm,
}: CsvImportMappingModalProps) {
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [columnMap, setColumnMap] = useState<Record<string, number>>({});
  const [userMode, setUserMode] = useState<"target" | "csv">("target");

  useEffect(() => {
    if (!open || !file) {
      setHeaders([]);
      setRows([]);
      setColumnMap({});
      setParseError(null);
      setParsing(false);
      return;
    }

    let cancelled = false;
    setParsing(true);
    setParseError(null);

    file
      .text()
      .then((text) => {
        if (cancelled) return;
        const parsed = parseCsvRows(text);
        if (parsed.headers.length === 0) {
          setParseError("CSV file is empty or missing a header row.");
          setHeaders([]);
          setRows([]);
          setColumnMap({});
          return;
        }
        if (parsed.rows.length === 0) {
          setParseError("CSV header was detected, but no data rows were found.");
          setHeaders(parsed.headers);
          setRows([]);
          setColumnMap(buildAutoColumnMap(parsed.headers));
          return;
        }

        const autoMap = buildAutoColumnMap(parsed.headers);
        setHeaders(parsed.headers);
        setRows(parsed.rows);
        setColumnMap(autoMap);

        if (targetUser) {
          const emailIdx = autoMap.email ?? -1;
          const distinctEmails = new Set(
            emailIdx >= 0
              ? parsed.rows
                  .map((r) => (r[emailIdx] ?? "").trim().toLowerCase())
                  .filter(Boolean)
              : []
          );
          const targetEmailLower = (targetUser.email || "").trim().toLowerCase();
          const hasDifferentEmail =
            emailIdx >= 0 &&
            distinctEmails.size >= 1 &&
            Array.from(distinctEmails).some((em) => em !== targetEmailLower);
          setUserMode(hasDifferentEmail ? "csv" : "target");
        } else {
          setUserMode("csv");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setParseError(err?.message || "Failed to read CSV file.");
        }
      })
      .finally(() => {
        if (!cancelled) setParsing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, file, targetUser?.id, targetUser?.email]);

  const { distinctCsvEmails, mismatchedCsvEmails } = useMemo(() => {
    const emailIdx = columnMap.email ?? -1;
    if (emailIdx < 0) {
      return { distinctCsvEmails: 0, mismatchedCsvEmails: [] as string[] };
    }
    const set = new Set(
      rows
        .map((r) => (r[emailIdx] ?? "").trim().toLowerCase())
        .filter(Boolean)
    );
    const targetEmailLower = (targetUser?.email || "").trim().toLowerCase();
    const mismatched = targetUser
      ? Array.from(set).filter((em) => em !== targetEmailLower)
      : [];
    return { distinctCsvEmails: set.size, mismatchedCsvEmails: mismatched };
  }, [rows, columnMap.email, targetUser]);

  const previewRows = useMemo(() => rows.slice(0, 6), [rows]);

  const duplicateRowKeys = useMemo(() => {
    const counts = new Map<string, number>();
    const placeholders = new Set(["", "-", "--", "N/A", "NA", "NONE", "NIL", "NULL", ".", "0"]);

    const getRowKey = (row: string[]): string | null => {
      const invNum = getMappedCell(row, columnMap, "invoiceNumber");
      if (placeholders.has(invNum.toUpperCase())) return null;
      const userScope =
        targetUser && userMode === "target"
          ? `target:${targetUser.id}`
          : (
              getMappedCell(row, columnMap, "email") ||
              getMappedCell(row, columnMap, "customerName") ||
              ""
            )
              .trim()
              .toLowerCase();
      const renewalRaw = getMappedCell(row, columnMap, "renewalDate");
      const renewalKey = formatPreviewDate(renewalRaw).iso || renewalRaw.trim().toLowerCase();
      return `${userScope}|${invNum.toLowerCase()}|${renewalKey}`;
    };

    for (const row of rows) {
      const key = getRowKey(row);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }

    const dupSet = new Set<string>();
    counts.forEach((count, key) => {
      if (count > 1) dupSet.add(key);
    });
    return { dupSet, getRowKey };
  }, [rows, columnMap, targetUser, userMode]);

  const mappedFieldCount = useMemo(
    () => Object.values(columnMap).filter((idx) => idx >= 0).length,
    [columnMap]
  );

  const handleFieldChange = (fieldKey: string, value: string) => {
    const idx = Number(value);
    setColumnMap((prev) => ({
      ...prev,
      [fieldKey]: Number.isNaN(idx) ? -1 : idx,
    }));
  };

  const handleConfirmClick = async () => {
    if (!file || rows.length === 0 || importing) return;
    await onConfirm(file, columnMap, targetUser ? userMode : "csv");
  };

  const targetDisplayName = targetUser?.name || targetUser?.email || "Selected User";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !importing && onClose()}>
      <DialogContent className="max-w-5xl w-[95vw] max-h-[90vh] flex flex-col p-0 overflow-hidden bg-card border-border shadow-2xl">
        {/* Header */}
        <DialogHeader className="p-5 px-6 border-b border-border bg-surface-2/40 shrink-0">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-foreground">
                  Map CSV Columns & Preview Import
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-foreground font-medium">
                    {file?.name || "Selected CSV"}
                  </span>
                  <span>•</span>
                  <Badge variant="secondary" className="text-[11px] font-semibold">
                    {rows.length} {rows.length === 1 ? "row" : "rows"} detected
                  </Badge>
                  {headers.length > 0 && (
                    <Badge variant="outline" className="text-[11px] font-normal">
                      {mappedFieldCount} of {FIELD_DEFINITIONS.length} fields mapped
                    </Badge>
                  )}
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {parsing ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <p className="text-xs font-medium">Parsing CSV headers and preview rows…</p>
            </div>
          ) : parseError ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 flex items-start gap-3 text-xs text-destructive">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-sm">Could not parse CSV</p>
                <p className="mt-1">{parseError}</p>
              </div>
            </div>
          ) : (
            <>
              {/* User Mode Selector (only when opened for a specific targetUser) */}
              {targetUser && (
                <div className="rounded-xl border border-border bg-surface-2/30 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Customer Assignment Mode
                    </Label>
                    {distinctCsvEmails > 1 && (
                      <Badge
                        variant="outline"
                        className="text-[10.5px] border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        {distinctCsvEmails} distinct emails detected in CSV
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setUserMode("target")}
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg border p-3 text-left transition-all cursor-pointer",
                        userMode === "target"
                          ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                          : "border-border bg-background hover:bg-surface-2/60"
                      )}
                    >
                      <UserCheck
                        className={cn(
                          "w-4 h-4 mt-0.5 shrink-0",
                          userMode === "target" ? "text-primary" : "text-muted-foreground"
                        )}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground leading-snug">
                          Assign all rows to {targetDisplayName}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                          {targetUser.email}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUserMode("csv")}
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg border p-3 text-left transition-all cursor-pointer",
                        userMode === "csv"
                          ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                          : "border-border bg-background hover:bg-surface-2/60"
                      )}
                    >
                      <Users
                        className={cn(
                          "w-4 h-4 mt-0.5 shrink-0",
                          userMode === "csv" ? "text-primary" : "text-muted-foreground"
                        )}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground leading-snug">
                          Match each row from CSV Email/Customer column
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Falls back to {targetDisplayName} only if row has no email/name
                        </p>
                      </div>
                    </button>
                  </div>

                  {mismatchedCsvEmails.length > 0 && (
                    <div
                      role="note"
                      className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-semibold">
                          CSV email{mismatchedCsvEmails.length > 1 ? "s" : ""} differ from{" "}
                          <span className="font-mono">{targetUser.email}</span> (
                          <span className="font-mono">
                            {mismatchedCsvEmails.slice(0, 3).join(", ")}
                            {mismatchedCsvEmails.length > 3
                              ? `, +${mismatchedCsvEmails.length - 3} more`
                              : ""}
                          </span>
                          ).
                        </p>
                        <p className="text-amber-800/90 dark:text-amber-200/90">
                          <strong>Match each row from CSV</strong> routes each row to its CSV email account;{" "}
                          <strong>Assign all rows to {targetDisplayName}</strong> puts every row into{" "}
                          <span className="font-mono">{targetUser.email}</span>.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Column Mapping Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Column Mapping
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Verify auto-matched columns or choose another CSV column / Ignore.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setColumnMap(buildAutoColumnMap(headers))}
                    className="h-7 px-2.5 text-xs text-primary hover:bg-primary/10"
                  >
                    Reset Auto-Map
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {FIELD_DEFINITIONS.map((field) => {
                    const mappedIdx = columnMap[field.key] ?? -1;
                    const sampleVal =
                      mappedIdx >= 0 && rows[0] ? (rows[0][mappedIdx] ?? "").trim() : "";

                    return (
                      <div
                        key={field.key}
                        className={cn(
                          "rounded-lg border p-2.5 space-y-1.5 transition-colors",
                          field.highlight
                            ? "border-amber-500/50 bg-amber-500/10 ring-1 ring-amber-500/20"
                            : mappedIdx >= 0
                            ? "border-border bg-surface-1/60"
                            : "border-border/60 bg-muted/20"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            {field.highlight && (
                              <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span>{field.label}</span>
                          </Label>
                          {field.highlight ? (
                            <Badge className="text-[10px] h-4 px-1.5 bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40 hover:bg-amber-500/20">
                              Verify Date
                            </Badge>
                          ) : mappedIdx >= 0 ? (
                            <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              Mapped
                            </span>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">Ignored</span>
                          )}
                        </div>

                        <Select
                          value={String(mappedIdx)}
                          onValueChange={(val) => handleFieldChange(field.key, val)}
                        >
                          <SelectTrigger className="h-8 text-xs bg-background">
                            <SelectValue placeholder="Ignore column" />
                          </SelectTrigger>
                          <SelectContent className="max-h-60">
                            <SelectItem value="-1" className="text-xs text-muted-foreground">
                              — Ignore (Do not import) —
                            </SelectItem>
                            {headers.map((headerName, idx) => (
                              <SelectItem key={`${idx}-${headerName}`} value={String(idx)} className="text-xs">
                                {headerName || `Column ${idx + 1}`} (Col {idx + 1})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <p className="text-[10.5px] text-muted-foreground truncate min-h-[14px]">
                          {sampleVal ? (
                            <>
                              Sample:{" "}
                              <span className="font-mono text-foreground">
                                {field.key === "invoiceDate" || field.key === "renewalDate"
                                  ? formatPreviewDate(sampleVal).display
                                  : sampleVal}
                              </span>
                            </>
                          ) : field.hint ? (
                            field.hint
                          ) : (
                            "No sample value in row 1"
                          )}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Live Preview Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Table2 className="w-4 h-4 text-primary" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Live Preview (First {previewRows.length} of {rows.length} rows)
                    </h3>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    Scroll horizontally to inspect all columns
                  </span>
                </div>

                <div className="rounded-xl border border-border overflow-x-auto bg-surface-1 shadow-2xs">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-surface-2/70 text-muted-foreground font-semibold">
                        <th className="py-2 px-3 whitespace-nowrap">#</th>
                        <th className="py-2 px-3 whitespace-nowrap">Email</th>
                        <th className="py-2 px-3 whitespace-nowrap">Invoice #</th>
                        <th className="py-2 px-3 whitespace-nowrap">Invoice Date</th>
                        <th className="py-2 px-3 whitespace-nowrap bg-amber-500/10 text-amber-800 dark:text-amber-300">
                          Renewal Date
                        </th>
                        <th className="py-2 px-3 whitespace-nowrap">Plan</th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">Total</th>
                        <th className="py-2 px-3 text-center whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {previewRows.map((row, rowIdx) => {
                        const csvEmail = getMappedCell(row, columnMap, "email");
                        const csvCustomer = getMappedCell(row, columnMap, "customerName");
                        const displayEmail =
                          targetUser && userMode === "target"
                            ? targetUser.email
                            : csvEmail || csvCustomer || (targetUser ? `${targetUser.email} (fallback)` : "—");

                        const invNum = getMappedCell(row, columnMap, "invoiceNumber") || "Auto-generated";
                        const dupKey = duplicateRowKeys.getRowKey(row);
                        const isDupInv = Boolean(dupKey && duplicateRowKeys.dupSet.has(dupKey));
                        const invDateRaw = getMappedCell(row, columnMap, "invoiceDate");
                        const renewalRaw = getMappedCell(row, columnMap, "renewalDate");
                        const invDateFmt = formatPreviewDate(invDateRaw);
                        const renewalFmt = formatPreviewDate(renewalRaw);

                        const plan =
                          getMappedCell(row, columnMap, "planName") ||
                          getMappedCell(row, columnMap, "itemDetails") ||
                          "Cloud Storage";
                        const total =
                          getMappedCell(row, columnMap, "totalAmount") ||
                          getMappedCell(row, columnMap, "baseAmount") ||
                          "—";
                        const status = (getMappedCell(row, columnMap, "status") || "PAID").toUpperCase();

                        return (
                          <tr key={rowIdx} className="hover:bg-surface-2/40 transition-colors">
                            <td className="py-2 px-3 font-mono text-muted-foreground whitespace-nowrap">
                              {rowIdx + 1}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap max-w-[200px] truncate" title={displayEmail}>
                              {displayEmail}
                            </td>
                            <td className="py-2 px-3 font-mono font-medium text-foreground whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span>{invNum}</span>
                                {isDupInv && (
                                  <span
                                    title="Duplicate entry (same Invoice # & Renewal Date) — will still be imported"
                                    className="inline-flex items-center justify-center rounded px-1 py-0 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                  >
                                    D
                                  </span>
                                )}
                              </div>
                            </td>
                            <td
                              className="py-2 px-3 whitespace-nowrap text-muted-foreground"
                              title={invDateRaw ? `Raw: ${invDateRaw}${invDateFmt.iso ? ` → ${invDateFmt.iso}` : ""}` : undefined}
                            >
                              {invDateFmt.display}
                            </td>
                            <td
                              className="py-2 px-3 whitespace-nowrap font-medium bg-amber-500/5 text-amber-900 dark:text-amber-200"
                              title={renewalRaw ? `Raw: ${renewalRaw}${renewalFmt.iso ? ` → ${renewalFmt.iso}` : ""}` : undefined}
                            >
                              {renewalFmt.display}
                            </td>
                            <td className="py-2 px-3 max-w-[200px] truncate" title={plan}>
                              {plan}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-semibold whitespace-nowrap">
                              {total}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              <Badge variant="outline" className="text-[10px] uppercase">
                                {status}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <DialogFooter className="p-4 px-6 border-t border-border bg-surface-2/40 flex items-center justify-between gap-2 shrink-0">
          <p className="text-xs text-muted-foreground hidden sm:block">
            {rows.length > 0
              ? `Ready to import ${rows.length} ${rows.length === 1 ? "row" : "rows"} with verified column mapping.`
              : "Select a valid CSV file with at least one data row."}
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={importing}
              onClick={onClose}
              className="h-8 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={importing || parsing || Boolean(parseError) || rows.length === 0}
              onClick={handleConfirmClick}
              className="h-8 text-xs gap-1.5 bg-primary text-primary-foreground font-semibold"
            >
              {importing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Importing…</span>
                </>
              ) : (
                <span>
                  Import {rows.length} {rows.length === 1 ? "Row" : "Rows"}
                </span>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
