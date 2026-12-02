import type { XlsxCellInput } from "@/lib/xlsxExport";

export type GapBasis = "invoice_date" | "renewal_date" | "either";

export interface InvoiceGapYearEntry {
  dateCount: number;
  dateInvoices: string[];
  renewalCount: number;
  renewalInvoices: string[];
}

export interface InvoiceGapUserRow {
  userId: number;
  name?: string | null;
  companyName?: string | null;
  email: string;
  displayEmail?: string | null;
  wsStatus?: string | null;
  currentRenewalDate?: string | null;
  totalInvoices: number;
  minInvoiceDate?: string | null;
  maxInvoiceDate?: string | null;
  minRenewalDate?: string | null;
  maxRenewalDate?: string | null;
  minInvoiceYear?: number | null;
  minRenewalYear?: number | null;
  years: Record<string, InvoiceGapYearEntry>;
}

export interface InvoiceGapsResponse {
  fromYear: number;
  toYear: number;
  years: number[];
  totalActiveWithInvoices: number;
  skippedZeroInvoiceUsers: number;
  users: InvoiceGapUserRow[];
}

export type YearCellKind = "exist" | "gap" | "not_exist";

export interface EvaluatedYearCell {
  year: number;
  kind: YearCellKind;
  count: number;
  invoiceNumbers: string[];
  label: string;
}

export interface EvaluatedGapUser {
  user: InvoiceGapUserRow;
  startYear: number | null;
  gapYears: number[];
  notExistYears: number[];
  existYears: number[];
  cells: EvaluatedYearCell[];
}

function uniqueStrings(list: string[]): string[] {
  return Array.from(new Set(list.filter(Boolean)));
}

export function getUserStartYearForBasis(user: InvoiceGapUserRow, basis: GapBasis): number | null {
  const years = Object.entries(user.years || {})
    .filter(([, entry]) => {
      if (!entry) return false;
      if (basis === "invoice_date") return entry.dateCount > 0;
      if (basis === "renewal_date") return entry.renewalCount > 0;
      return entry.dateCount > 0 || entry.renewalCount > 0;
    })
    .map(([yr]) => Number(yr))
    .filter((yr) => Number.isFinite(yr) && yr > 0);

  if (basis === "invoice_date" && user.minInvoiceYear) years.push(user.minInvoiceYear);
  if (basis === "renewal_date" && user.minRenewalYear) years.push(user.minRenewalYear);
  if (basis === "either") {
    if (user.minInvoiceYear) years.push(user.minInvoiceYear);
    if (user.minRenewalYear) years.push(user.minRenewalYear);
  }

  return years.length > 0 ? Math.min(...years) : null;
}

export function evaluateUserGaps(
  user: InvoiceGapUserRow,
  years: number[],
  basis: GapBasis
): EvaluatedGapUser {
  const startYear = getUserStartYearForBasis(user, basis);
  const gapYears: number[] = [];
  const notExistYears: number[] = [];
  const existYears: number[] = [];

  const cells: EvaluatedYearCell[] = years.map((yr) => {
    const entry = user.years?.[String(yr)];
    let count = 0;
    let invoiceNumbers: string[] = [];

    if (entry) {
      if (basis === "invoice_date") {
        count = entry.dateCount || 0;
        invoiceNumbers = entry.dateInvoices || [];
      } else if (basis === "renewal_date") {
        count = entry.renewalCount || 0;
        invoiceNumbers = entry.renewalInvoices || [];
      } else {
        invoiceNumbers = uniqueStrings([
          ...(entry.dateInvoices || []),
          ...(entry.renewalInvoices || []),
        ]);
        count = Math.max(entry.dateCount || 0, entry.renewalCount || 0, invoiceNumbers.length);
      }
    }

    if (count > 0) {
      existYears.push(yr);
      return {
        year: yr,
        kind: "exist",
        count,
        invoiceNumbers,
        label: count > 1 ? `Exist (${count})` : "Exist",
      };
    }

    if (startYear !== null && yr >= startYear) {
      gapYears.push(yr);
      return {
        year: yr,
        kind: "gap",
        count: 0,
        invoiceNumbers: [],
        label: "GAP",
      };
    }

    notExistYears.push(yr);
    return {
      year: yr,
      kind: "not_exist",
      count: 0,
      invoiceNumbers: [],
      label: "Not Exist",
    };
  });

  return {
    user,
    startYear,
    gapYears,
    notExistYears,
    existYears,
    cells,
  };
}

export function buildInvoiceGapsSingleSheetExport(
  evaluatedUsers: EvaluatedGapUser[],
  years: number[]
): { headers: string[]; rows: XlsxCellInput[][] } {
  const headers = [
    "User ID",
    "Name",
    "Company Name",
    "Email",
    "Workspace Status",
    "Start Year",
    "Total Invoices",
    "Current Renewal Date",
    "Gap Years Count",
    "Gap Years",
    ...years.map((y) => String(y)),
  ];

  const rows: XlsxCellInput[][] = evaluatedUsers.map((ev) => {
    const u = ev.user;
    const baseCols: XlsxCellInput[] = [
      { value: u.userId, style: "number" },
      { value: u.name || "", style: "default" },
      { value: u.companyName || "", style: "default" },
      { value: u.displayEmail || u.email || "", style: "default" },
      { value: u.wsStatus || "ACTIVE", style: "default" },
      { value: ev.startYear ?? "", style: ev.startYear ? "number" : "default" },
      { value: u.totalInvoices, style: "number" },
      { value: u.currentRenewalDate ? String(u.currentRenewalDate).slice(0, 10) : "", style: "default" },
      { value: ev.gapYears.length, style: ev.gapYears.length > 0 ? "gap" : "exist" },
      { value: ev.gapYears.join(", "), style: ev.gapYears.length > 0 ? "gap" : "default" },
    ];

    const yearCols: XlsxCellInput[] = ev.cells.map((cell) => {
      if (cell.kind === "exist") {
        return { value: cell.label, style: "exist" };
      }
      if (cell.kind === "gap") {
        return { value: "GAP", style: "gap" };
      }
      return { value: "Not Exist", style: "muted" };
    });

    return [...baseCols, ...yearCols];
  });

  return { headers, rows };
}
