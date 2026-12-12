import type { XlsxCellInput } from "@/lib/xlsxExport";

export type GapBasis = "invoice_date" | "renewal_date" | "either";

export interface InvoiceGapYearEntry {
  dateCount: number;
  dateInvoices: string[];
  renewalCount: number;
  renewalInvoices: string[];
  coveredCount?: number;
  coveredInvoices?: string[];
}

export interface InvoiceGapUserRow {
  userId: number;
  name?: string | null;
  companyName?: string | null;
  email: string;
  displayEmail?: string | null;
  role?: string | null;
  createdAt?: string | null;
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
  zeroInvoiceUsers?: InvoiceGapUserRow[];
}

export type YearCellKind = "exist" | "covered" | "gap" | "not_exist";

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
  gapMonths: number;
  gapDisplay: string;
  notExistYears: number[];
  existYears: number[];
  cells: EvaluatedYearCell[];
}

export function computeGapMonths(
  user: Pick<InvoiceGapUserRow, "maxRenewalDate" | "maxInvoiceDate" | "currentRenewalDate">,
  referenceToday: Date = new Date()
): number {
  const raw = user.maxRenewalDate || user.maxInvoiceDate || user.currentRenewalDate || null;
  if (!raw) return 0;
  const datePart = String(raw).slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!m) return 0;

  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const target = new Date(Date.UTC(y, mo - 1, d));
  const todayUtc = new Date(
    Date.UTC(referenceToday.getUTCFullYear(), referenceToday.getUTCMonth(), referenceToday.getUTCDate())
  );
  if (target >= todayUtc) return 0;

  let months = (todayUtc.getUTCFullYear() - y) * 12 + (todayUtc.getUTCMonth() + 1 - mo);
  if (todayUtc.getUTCDate() < d) {
    months = Math.max(0, months - 1);
  }
  return Math.max(0, months);
}

export function formatGapSummary(gapYearCount: number, gapMonths: number): string {
  if (gapYearCount === 0 && gapMonths === 0) return "0";
  const monthText = `${gapMonths} ${gapMonths === 1 ? "month" : "months"}`;
  if (gapYearCount === 0) return `0 (${monthText})`;
  return `${gapYearCount} ${gapYearCount === 1 ? "yr" : "yrs"} (${monthText})`;
}

function uniqueStrings(list: string[]): string[] {
  return Array.from(new Set(list.filter(Boolean)));
}

function extractYear(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const m = /^(\d{4})/.exec(String(dateStr).trim());
  if (!m) return null;
  const yr = Number(m[1]);
  return Number.isFinite(yr) && yr > 0 ? yr : null;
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

  // Anchor on Google Workspace creation year when the account was created in 2021+
  // (e.g. created in 2025 -> 2020-2024 are Not Exist, 2025+ must have an invoice or flag GAP).
  const createdYear = extractYear(user.createdAt);
  if (createdYear !== null && createdYear >= 2021) {
    years.push(createdYear);
  }

  return years.length > 0 ? Math.min(...years) : null;
}

export function evaluateUserGaps(
  user: InvoiceGapUserRow,
  years: number[],
  basis: GapBasis,
  referenceToday: Date = new Date()
): EvaluatedGapUser {
  const createdYear = extractYear(user.createdAt);
  if ((user.totalInvoices || 0) === 0) {
    const isAdmin = String(user.role || "USER").toUpperCase() === "ADMIN";
    const startYear = !isAdmin && createdYear !== null ? Math.max(2021, createdYear) : null;
    const gapMonths = isAdmin ? 0 : computeGapMonths(user, referenceToday);
    const gapYears: number[] = [];
    const notExistYears: number[] = [];
    const cells: EvaluatedYearCell[] = years.map((yr) => {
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
        label: isAdmin ? "Admin" : "Not Created",
      };
    });
    return {
      user,
      startYear,
      gapYears,
      gapMonths,
      gapDisplay: isAdmin
        ? "Admin"
        : gapMonths > 0
          ? `0 Inv (${gapMonths} ${gapMonths === 1 ? "month" : "months"})`
          : "0 Inv",
      notExistYears,
      existYears: [],
      cells,
    };
  }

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

    const coveredCount = entry?.coveredCount || 0;
    if (coveredCount > 0) {
      existYears.push(yr);
      return {
        year: yr,
        kind: "covered",
        count: coveredCount,
        invoiceNumbers: entry?.coveredInvoices || [],
        label: "Covered",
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
      label: "Not Created",
    };
  });

  const gapMonths = computeGapMonths(user, referenceToday);
  const gapDisplay = formatGapSummary(gapYears.length, gapMonths);

  return {
    user,
    startYear,
    gapYears,
    gapMonths,
    gapDisplay,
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
    "Role",
    "Name",
    "Company Name",
    "Email",
    "Created Date",
    "Workspace Status",
    "Start Year",
    "Total Invoices",
    "Current Renewal Date",
    "Gap Years Count",
    "Gap Months",
    "Gap Summary",
    "Gap Years",
    ...years.map((y) => String(y)),
  ];

  const rows: XlsxCellInput[][] = evaluatedUsers.map((ev) => {
    const u = ev.user;
    const baseCols: XlsxCellInput[] = [
      { value: u.userId, style: "number" },
      { value: (u.role || "USER").toUpperCase(), style: "default" },
      { value: u.name || "", style: "default" },
      { value: u.companyName || "", style: "default" },
      { value: u.displayEmail || u.email || "", style: "default" },
      { value: u.createdAt ? String(u.createdAt).slice(0, 10) : "", style: "default" },
      { value: u.wsStatus || "ACTIVE", style: "default" },
      { value: ev.startYear ?? "", style: ev.startYear ? "number" : "default" },
      { value: u.totalInvoices, style: "number" },
      { value: u.currentRenewalDate ? String(u.currentRenewalDate).slice(0, 10) : "", style: "default" },
      { value: ev.gapYears.length, style: ev.gapYears.length > 0 ? "gap" : "exist" },
      { value: ev.gapMonths, style: ev.gapMonths > 0 ? "gap" : "exist" },
      { value: ev.gapDisplay, style: ev.gapYears.length > 0 || ev.gapMonths > 0 ? "gap" : "exist" },
      { value: ev.gapYears.join(", "), style: ev.gapYears.length > 0 ? "gap" : "default" },
    ];

    const yearCols: XlsxCellInput[] = ev.cells.map((cell) => {
      if (cell.kind === "exist" || cell.kind === "covered") {
        return { value: cell.label, style: "exist" };
      }
      if (cell.kind === "gap") {
        return { value: "GAP", style: "gap" };
      }
      return { value: cell.label || "Not Created", style: "muted" };
    });

    return [...baseCols, ...yearCols];
  });

  return { headers, rows };
}
