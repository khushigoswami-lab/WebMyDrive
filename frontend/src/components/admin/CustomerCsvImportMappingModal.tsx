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
  Mail,
  Table2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { APP_DOMAIN } from "@/lib/api-config";
import {
  FieldDefinition,
  autoMapFields,
  getMappedCell,
  parseCsvDatePreview,
  parseCsvRows,
  readCsvFileText,
} from "@/lib/csvUtils";

export interface CustomerCsvImportMappingModalProps {
  open: boolean;
  file: File | null;
  importing?: boolean;
  onClose: () => void;
  onConfirm: (file: File, columnMap: Record<string, number>) => Promise<void>;
}

export const CUSTOMER_CSV_FIELD_DEFINITIONS: FieldDefinition[] = [
  {
    key: "email",
    label: "Customer Email",
    aliases: [
      "email",
      "username",
      "workspaceemail",
      "gsuitemail",
      "googlemailid",
      "invoiceemail",
      "useremail",
      "customeremail",
      "primaryemail",
      "mail",
    ],
    required: true,
    hint: "Required — workspace email or username",
  },
  {
    key: "firstName",
    label: "First Name",
    aliases: ["firstname", "fname", "first"],
  },
  {
    key: "lastName",
    label: "Last Name",
    aliases: ["lastname", "lname", "last"],
  },
  {
    key: "name",
    label: "Full Name",
    aliases: ["name", "fullname", "customername", "accountowner"],
  },
  {
    key: "recoveryEmail",
    label: "Recovery Email",
    aliases: ["recoveryemail", "personalemail", "backupemail", "alternativeemail"],
  },
  {
    key: "mobilePhone",
    label: "Mobile / Phone",
    aliases: [
      "mobilephone",
      "mobile",
      "phone",
      "recoveryphone",
      "contactnumber",
      "phonenumber",
    ],
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    aliases: ["whatsapp", "whatsappnumber"],
  },
  {
    key: "companyName",
    label: "Company Name",
    aliases: ["companyname", "company", "organization", "businessname"],
  },
  {
    key: "gstNumber",
    label: "GST Number",
    aliases: ["gstnumber", "gst", "gstin", "gstno"],
  },
  {
    key: "planName",
    label: "Plan Name",
    aliases: ["planname", "plan", "storageplan", "subscriptionplan"],
  },
  {
    key: "billingPeriod",
    label: "Billing Period",
    aliases: ["billingperiod", "billing", "period", "subscriptiontype"],
  },
  {
    key: "invoiceNumber",
    label: "Invoice Number",
    aliases: ["invoicenumber", "invoiceno", "invoice", "invnumber", "invno"],
  },
  {
    key: "baseAmount",
    label: "Base Amount",
    aliases: ["baseamount", "taxableamount", "base", "subtotal"],
  },
  {
    key: "gstAmount",
    label: "GST Amount",
    aliases: ["gstamount", "gst", "tax", "taxamount"],
  },
  {
    key: "totalAmount",
    label: "Total Amount",
    aliases: [
      "totalamount",
      "total",
      "amount",
      "lastpaymentamount",
      "paymentamount",
    ],
  },
  {
    key: "activationDate",
    label: "Activation Date",
    aliases: ["activationdate", "joindate", "startdate", "createdate"],
  },
  {
    key: "lastPaymentDate",
    label: "Last Payment Date",
    aliases: ["lastpaymentdate", "paymentdate", "lastpaid", "lastpaydate"],
  },
  {
    key: "renewalDate",
    label: "Renewal Date",
    aliases: [
      "renewaldate",
      "nextrenewal",
      "renewaldue",
      "nextrenewdate",
      "renewal",
      "expirydate",
    ],
    highlight: true,
    hint: "Sets workspace renewal due & invoice renewal date",
  },
  {
    key: "billingAddress",
    label: "Billing Address",
    aliases: ["billingaddress", "address", "streetaddress"],
  },
  {
    key: "city",
    label: "City",
    aliases: ["city", "billingcity"],
  },
  {
    key: "state",
    label: "State",
    aliases: ["state", "billingstate", "province"],
  },
  {
    key: "country",
    label: "Country",
    aliases: ["country", "billingcountry"],
  },
  {
    key: "zipCode",
    label: "Zip / Pin Code",
    aliases: ["zipcode", "pincode", "postalcode", "zip"],
  },
  {
    key: "status",
    label: "Status",
    aliases: ["status", "accountstatus"],
  },
  {
    key: "password",
    label: "Password",
    aliases: ["password", "custompassword", "initialpassword"],
  },
  {
    key: "notes",
    label: "Notes",
    aliases: ["notes", "note", "remarks", "comment"],
  },
  {
    key: "ou",
    label: "Org Unit (OU)",
    aliases: ["ou", "orgunit", "organizationalunit"],
  },
];

const DATE_FIELD_KEYS = new Set([
  "activationDate",
  "lastPaymentDate",
  "renewalDate",
]);

interface RowWarningSummary {
  missingEmailCount: number;
  invalidDateCount: number;
  rowIssues: Map<number, string[]>;
}

export default function CustomerCsvImportMappingModal({
  open,
  file,
  importing = false,
  onClose,
  onConfirm,
}: CustomerCsvImportMappingModalProps) {
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [columnMap, setColumnMap] = useState<Record<string, number>>({});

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

    readCsvFileText(file)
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
          setColumnMap(autoMapFields(parsed.headers, CUSTOMER_CSV_FIELD_DEFINITIONS));
          return;
        }

        setHeaders(parsed.headers);
        setRows(parsed.rows);
        setColumnMap(autoMapFields(parsed.headers, CUSTOMER_CSV_FIELD_DEFINITIONS));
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
  }, [open, file]);

  const previewRows = useMemo(() => rows.slice(0, 8), [rows]);

  const warnings: RowWarningSummary = useMemo(() => {
    let missingEmailCount = 0;
    let invalidDateCount = 0;
    const rowIssues = new Map<number, string[]>();

    rows.forEach((row, idx) => {
      const issues: string[] = [];
      const rawEmail = getMappedCell(row, columnMap, "email");
      if (!rawEmail) {
        missingEmailCount++;
        issues.push("Missing email");
      }

      for (const dateKey of DATE_FIELD_KEYS) {
        const rawDate = getMappedCell(row, columnMap, dateKey);
        if (rawDate && parseCsvDatePreview(rawDate).invalid) {
          invalidDateCount++;
          const label =
            dateKey === "renewalDate"
              ? "Renewal Date"
              : dateKey === "lastPaymentDate"
              ? "Last Payment Date"
              : "Activation Date";
          issues.push(`Invalid ${label}: "${rawDate}"`);
        }
      }

      if (issues.length > 0) {
        rowIssues.set(idx, issues);
      }
    });

    return { missingEmailCount, invalidDateCount, rowIssues };
  }, [rows, columnMap]);

  const mappedFieldCount = useMemo(
    () => Object.values(columnMap).filter((idx) => idx >= 0).length,
    [columnMap]
  );

  const emailMapped = (columnMap.email ?? -1) >= 0;

  const handleFieldChange = (fieldKey: string, value: string) => {
    const idx = Number(value);
    setColumnMap((prev) => ({
      ...prev,
      [fieldKey]: Number.isNaN(idx) ? -1 : idx,
    }));
  };

  const handleConfirmClick = async () => {
    if (!file || rows.length === 0 || importing || !emailMapped) return;
    await onConfirm(file, columnMap);
  };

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
                  Map Customer CSV Columns &amp; Preview Import
                </DialogTitle>
                <DialogDescription asChild>
                  <div className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-foreground font-medium">
                      {file?.name || "Selected CSV"}
                    </span>
                    <span>•</span>
                    <Badge variant="secondary" className="text-[11px] font-semibold">
                      {rows.length} {rows.length === 1 ? "row" : "rows"} detected
                    </Badge>
                    {headers.length > 0 && (
                      <Badge variant="outline" className="text-[11px] font-normal">
                        {mappedFieldCount} of {CUSTOMER_CSV_FIELD_DEFINITIONS.length} fields mapped
                      </Badge>
                    )}
                  </div>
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
              {/* Validation / Warning Banners */}
              {!emailMapped && (
                <div
                  role="alert"
                  className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 flex items-start gap-2.5 text-xs text-destructive"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold">Customer Email column is required</p>
                    <p className="mt-0.5">
                      Map the <strong>Customer Email</strong> field below to a CSV column before importing.
                    </p>
                  </div>
                </div>
              )}

              {(warnings.missingEmailCount > 0 || warnings.invalidDateCount > 0) && (
                <div
                  role="note"
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
                >
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">Row warnings detected in CSV</p>
                    <p className="text-amber-800/90 dark:text-amber-200/90">
                      {warnings.missingEmailCount > 0 && (
                        <span>
                          {warnings.missingEmailCount} row{warnings.missingEmailCount === 1 ? "" : "s"} missing email (will be skipped).{" "}
                        </span>
                      )}
                      {warnings.invalidDateCount > 0 && (
                        <span>
                          {warnings.invalidDateCount} unparseable date value{warnings.invalidDateCount === 1 ? "" : "s"} detected (expected YYYY-MM-DD, DD/MM/YYYY, DD/MM/YY, or DD-MMM-YY).
                        </span>
                      )}
                    </p>
                  </div>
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
                      Verify auto-matched customer columns or choose another CSV column / Skip.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setColumnMap(autoMapFields(headers, CUSTOMER_CSV_FIELD_DEFINITIONS))
                    }
                    className="h-7 px-2.5 text-xs text-primary hover:bg-primary/10"
                  >
                    Reset Auto-Map
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {CUSTOMER_CSV_FIELD_DEFINITIONS.map((field) => {
                    const mappedIdx = columnMap[field.key] ?? -1;
                    const sampleVal =
                      mappedIdx >= 0 && rows[0] ? (rows[0][mappedIdx] ?? "").trim() : "";
                    const isDateField = DATE_FIELD_KEYS.has(field.key);
                    const datePreview =
                      isDateField && sampleVal ? parseCsvDatePreview(sampleVal) : null;

                    return (
                      <div
                        key={field.key}
                        className={cn(
                          "rounded-lg border p-2.5 space-y-1.5 transition-colors",
                          field.required
                            ? mappedIdx >= 0
                              ? "border-primary/50 bg-primary/5 ring-1 ring-primary/20"
                              : "border-destructive/50 bg-destructive/10 ring-1 ring-destructive/20"
                            : field.highlight
                            ? "border-amber-500/50 bg-amber-500/10 ring-1 ring-amber-500/20"
                            : mappedIdx >= 0
                            ? "border-border bg-surface-1/60"
                            : "border-border/60 bg-muted/20"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            {field.required && (
                              <Mail className="w-3.5 h-3.5 text-primary shrink-0" />
                            )}
                            {field.highlight && (
                              <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span>{field.label}</span>
                          </Label>
                          {field.required ? (
                            <Badge
                              variant={mappedIdx >= 0 ? "default" : "destructive"}
                              className="text-[10px] h-4 px-1.5"
                            >
                              Required
                            </Badge>
                          ) : field.highlight ? (
                            <Badge className="text-[10px] h-4 px-1.5 bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40 hover:bg-amber-500/20">
                              Verify Date
                            </Badge>
                          ) : mappedIdx >= 0 ? (
                            <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              Mapped
                            </span>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">Skipped</span>
                          )}
                        </div>

                        <Select
                          value={String(mappedIdx)}
                          onValueChange={(val) => handleFieldChange(field.key, val)}
                        >
                          <SelectTrigger
                            aria-label={field.label}
                            className="h-8 text-xs bg-background"
                          >
                            <SelectValue placeholder="-- Skip / Not in CSV --" />
                          </SelectTrigger>
                          <SelectContent className="max-h-60">
                            <SelectItem value="-1" className="text-xs text-muted-foreground">
                              -- Skip / Not in CSV --
                            </SelectItem>
                            {headers.map((headerName, idx) => (
                              <SelectItem
                                key={`${idx}-${headerName}`}
                                value={String(idx)}
                                className="text-xs"
                              >
                                {headerName || `Column ${idx + 1}`} (Col {idx + 1})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <p className="text-[10.5px] text-muted-foreground truncate min-h-[14px]">
                          {sampleVal ? (
                            <>
                              Sample:{" "}
                              <span
                                className={cn(
                                  "font-mono",
                                  datePreview?.invalid
                                    ? "text-destructive font-semibold"
                                    : "text-foreground"
                                )}
                              >
                                {datePreview ? datePreview.display : sampleVal}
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
                        <th className="py-2 px-3 whitespace-nowrap">Resolved Email</th>
                        <th className="py-2 px-3 whitespace-nowrap">Customer Name</th>
                        <th className="py-2 px-3 whitespace-nowrap">Plan</th>
                        <th className="py-2 px-3 whitespace-nowrap">Invoice #</th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">Amount</th>
                        <th className="py-2 px-3 whitespace-nowrap bg-amber-500/10 text-amber-800 dark:text-amber-300">
                          Renewal Date
                        </th>
                        <th className="py-2 px-3 text-center whitespace-nowrap">Status</th>
                        <th className="py-2 px-3 whitespace-nowrap">Warnings</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {previewRows.map((row, rowIdx) => {
                        const rawEmail = getMappedCell(row, columnMap, "email");
                        const resolvedEmail = rawEmail
                          ? rawEmail.includes("@")
                            ? rawEmail.toLowerCase()
                            : `${rawEmail.toLowerCase()}@${APP_DOMAIN}`
                          : "—";

                        const firstName = getMappedCell(row, columnMap, "firstName");
                        const lastName = getMappedCell(row, columnMap, "lastName");
                        const fullName =
                          getMappedCell(row, columnMap, "name") ||
                          [firstName, lastName].filter(Boolean).join(" ") ||
                          getMappedCell(row, columnMap, "companyName") ||
                          "—";

                        const plan = getMappedCell(row, columnMap, "planName") || "—";
                        const invoiceNumber =
                          getMappedCell(row, columnMap, "invoiceNumber") || "Auto if paid";
                        const amount =
                          getMappedCell(row, columnMap, "totalAmount") ||
                          getMappedCell(row, columnMap, "baseAmount") ||
                          "—";

                        const renewalRaw = getMappedCell(row, columnMap, "renewalDate");
                        const renewalFmt = parseCsvDatePreview(renewalRaw);

                        const status = (
                          getMappedCell(row, columnMap, "status") || "ACTIVE"
                        ).toUpperCase();

                        const issues = warnings.rowIssues.get(rowIdx) ?? [];

                        return (
                          <tr
                            key={rowIdx}
                            className={cn(
                              "hover:bg-surface-2/40 transition-colors",
                              issues.length > 0 && "bg-amber-500/5"
                            )}
                          >
                            <td className="py-2 px-3 font-mono text-muted-foreground whitespace-nowrap">
                              {rowIdx + 1}
                            </td>
                            <td
                              className={cn(
                                "py-2 px-3 whitespace-nowrap max-w-[220px] truncate font-medium",
                                !rawEmail ? "text-destructive" : "text-foreground"
                              )}
                              title={resolvedEmail}
                            >
                              {resolvedEmail}
                            </td>
                            <td
                              className="py-2 px-3 whitespace-nowrap max-w-[180px] truncate text-foreground"
                              title={fullName}
                            >
                              {fullName}
                            </td>
                            <td
                              className="py-2 px-3 whitespace-nowrap max-w-[180px] truncate text-muted-foreground"
                              title={plan}
                            >
                              {plan}
                            </td>
                            <td className="py-2 px-3 font-mono text-foreground whitespace-nowrap">
                              {invoiceNumber}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-semibold whitespace-nowrap">
                              {amount}
                            </td>
                            <td
                              className={cn(
                                "py-2 px-3 whitespace-nowrap font-medium bg-amber-500/5",
                                renewalFmt.invalid
                                  ? "text-destructive"
                                  : "text-amber-900 dark:text-amber-200"
                              )}
                              title={
                                renewalRaw
                                  ? `Raw: ${renewalRaw}${renewalFmt.iso ? ` → ${renewalFmt.iso}` : ""}`
                                  : undefined
                              }
                            >
                              {renewalFmt.display}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              <Badge variant="outline" className="text-[10px] uppercase">
                                {status}
                              </Badge>
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {issues.length > 0 ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  {issues.join("; ")}
                                </span>
                              ) : (
                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                                  OK
                                </span>
                              )}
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
              ? `Ready to import ${rows.length} customer ${rows.length === 1 ? "row" : "rows"} with verified column mapping.`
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
              disabled={
                importing || parsing || Boolean(parseError) || rows.length === 0 || !emailMapped
              }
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
                  Import {rows.length} {rows.length === 1 ? "Customer" : "Customers"}
                </span>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
