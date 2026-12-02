import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import {
  evaluateUserGaps,
  buildInvoiceGapsSingleSheetExport,
  type InvoiceGapUserRow,
  type InvoiceGapsResponse,
} from "@/lib/invoiceGaps";
import { buildSingleSheetXlsxBytes } from "@/lib/xlsxExport";
import InvoiceGapsPanel from "@/components/admin/InvoiceGapsPanel";
import { api } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

const YEARS = Array.from({ length: 7 }, (_, i) => 2020 + i);

const SAMPLE_GAP_USER: InvoiceGapUserRow = {
  userId: 170,
  name: "Adarsh Photography",
  companyName: "Adarsh Studio",
  email: "adarsh@example.com",
  wsStatus: "ACTIVE",
  currentRenewalDate: "2025-08-24",
  totalInvoices: 3,
  minInvoiceYear: 2022,
  minRenewalYear: 2023,
  years: {
    "2022": { dateCount: 1, dateInvoices: ["INV-22"], renewalCount: 0, renewalInvoices: [] },
    "2023": { dateCount: 0, dateInvoices: [], renewalCount: 1, renewalInvoices: ["INV-22"] },
    "2024": { dateCount: 2, dateInvoices: ["INV-24A", "INV-24B"], renewalCount: 1, renewalInvoices: ["INV-24A"] },
    "2025": { dateCount: 0, dateInvoices: [], renewalCount: 1, renewalInvoices: ["INV-24B"] },
  },
};

const COMPLETE_USER: InvoiceGapUserRow = {
  userId: 256,
  name: "Aksh Brahmbhatt",
  companyName: null,
  email: "aksh@example.com",
  wsStatus: "ACTIVE",
  currentRenewalDate: "2027-02-13",
  totalInvoices: 7,
  minInvoiceYear: 2021,
  minRenewalYear: 2021,
  years: {
    "2021": { dateCount: 1, dateInvoices: ["INV-21"], renewalCount: 1, renewalInvoices: ["INV-21"] },
    "2022": { dateCount: 1, dateInvoices: ["INV-22"], renewalCount: 1, renewalInvoices: ["INV-22"] },
    "2023": { dateCount: 0, dateInvoices: [], renewalCount: 1, renewalInvoices: ["INV-23"] },
    "2024": { dateCount: 1, dateInvoices: ["INV-24"], renewalCount: 1, renewalInvoices: ["INV-24"] },
    "2025": { dateCount: 2, dateInvoices: ["INV-25A", "INV-25B"], renewalCount: 1, renewalInvoices: ["INV-25A"] },
    "2026": { dateCount: 1, dateInvoices: ["INV-26"], renewalCount: 1, renewalInvoices: ["INV-26"] },
  },
};

const MULTI_YEAR_USER: InvoiceGapUserRow = {
  userId: 249,
  name: "Micronics Technologies",
  companyName: "Micronics Technologies",
  email: "micronics@example.com",
  wsStatus: "ACTIVE",
  currentRenewalDate: "2026-05-18",
  maxRenewalDate: "2026-05-18",
  maxInvoiceDate: "2024-06-04",
  totalInvoices: 1,
  minInvoiceYear: 2024,
  minRenewalYear: 2026,
  years: {
    "2024": { dateCount: 1, dateInvoices: ["2024-2025/000082"], renewalCount: 0, renewalInvoices: [] },
    "2025": { dateCount: 0, dateInvoices: [], renewalCount: 0, renewalInvoices: [], coveredCount: 1, coveredInvoices: ["2024-2025/000082"] },
    "2026": { dateCount: 0, dateInvoices: [], renewalCount: 1, renewalInvoices: ["2024-2025/000082"] },
  },
};

describe("invoiceGaps utility & single-tab XLSX export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("classifies Exist, Covered (multi-year), GAP, and Not Exist properly and computes gap months", () => {
    const refToday = new Date(Date.UTC(2026, 11, 2)); // 2026-12-02
    const evEither = evaluateUserGaps(SAMPLE_GAP_USER, YEARS, "either", refToday);
    expect(evEither.startYear).toBe(2022);
    expect(evEither.notExistYears).toEqual([2020, 2021]);
    expect(evEither.existYears).toEqual([2022, 2023, 2024, 2025]);
    expect(evEither.gapYears).toEqual([2026]);
    expect(evEither.gapMonths).toBe(15);
    expect(evEither.gapDisplay).toBe("1 yr (15 months)");

    const evComplete = evaluateUserGaps(COMPLETE_USER, YEARS, "either", refToday);
    expect(evComplete.gapYears).toEqual([]);
    expect(evComplete.gapMonths).toBe(0);
    expect(evComplete.gapDisplay).toBe("0");

    const evMultiYear = evaluateUserGaps(MULTI_YEAR_USER, YEARS, "either", refToday);
    expect(evMultiYear.gapYears).toEqual([]);
    expect(evMultiYear.cells.find((c) => c.year === 2025)?.kind).toBe("covered");
    expect(evMultiYear.cells.find((c) => c.year === 2025)?.label).toBe("Covered");
    expect(evMultiYear.gapMonths).toBe(6);
    expect(evMultiYear.gapDisplay).toBe("0 (6 months)");

    const evDateOnly = evaluateUserGaps(COMPLETE_USER, YEARS, "invoice_date", refToday);
    expect(evDateOnly.gapYears).toEqual([2023]);
  });

  it("builds a valid single-tab binary OOXML .xlsx file", () => {
    const evaluated = [SAMPLE_GAP_USER, COMPLETE_USER].map((u) =>
      evaluateUserGaps(u, YEARS, "either")
    );
    const { headers, rows } = buildInvoiceGapsSingleSheetExport(evaluated, YEARS);
    expect(headers).not.toContain("2015");
    expect(headers).not.toContain("2019");
    expect(headers).toContain("2020");
    expect(headers).toContain("2026");

    const bytes = buildSingleSheetXlsxBytes("Invoice_Gaps_2020_2026", headers, rows);
    // ZIP magic bytes PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain("xl/worksheets/sheet1.xml");
    expect(decoded).not.toContain("xl/worksheets/sheet2.xml");
    expect(decoded).toContain("Invoice_Gaps_2020_2026");
    expect(decoded).toContain("Adarsh Studio");
    expect(decoded).toContain(">GAP<");
    expect(decoded).toContain(">Not Exist<");
  });

  it("renders InvoiceGapsPanel showing 2020-2026 columns, gap filters, and 0-invoice IDs filter", async () => {
    const zeroUser: InvoiceGapUserRow = {
      userId: 301,
      name: "No Invoice Client",
      companyName: "Zero Inv Co",
      email: "zero@example.com",
      wsStatus: "ACTIVE",
      currentRenewalDate: "2020-05-01",
      totalInvoices: 0,
      years: {},
    };
    const payload: InvoiceGapsResponse = {
      fromYear: 2020,
      toYear: 2026,
      years: YEARS,
      totalActiveWithInvoices: 2,
      skippedZeroInvoiceUsers: 1,
      users: [SAMPLE_GAP_USER, COMPLETE_USER],
      zeroInvoiceUsers: [zeroUser],
    };
    vi.mocked(api.get).mockResolvedValueOnce(payload);

    render(<InvoiceGapsPanel />);

    await waitFor(() => {
      expect(screen.getByText("Adarsh Studio")).toBeInTheDocument();
    });
    expect(screen.getByText("Aksh Brahmbhatt")).toBeInTheDocument();
    expect(screen.queryByText("2015")).not.toBeInTheDocument();
    expect(screen.queryByText("2019")).not.toBeInTheDocument();
    expect(screen.getByText("2020")).toBeInTheDocument();
    expect(screen.getByText(/Skipped 1 with 0 invoices/i)).toBeInTheDocument();

    // Filter to Only Gaps
    fireEvent.click(screen.getByRole("button", { name: /^Only Gaps \(1\)$/i }));
    expect(screen.getByText("Adarsh Studio")).toBeInTheDocument();
    expect(screen.queryByText("Aksh Brahmbhatt")).not.toBeInTheDocument();

    // Filter to Invoices Not Made (0-invoice IDs)
    fireEvent.click(screen.getByRole("button", { name: /^Invoices Not Made \(1\)$/i }));
    expect(screen.getByText("Zero Inv Co")).toBeInTheDocument();
    expect(screen.getByText("#301")).toBeInTheDocument();
    expect(screen.queryByText("Adarsh Studio")).not.toBeInTheDocument();
  });
});
