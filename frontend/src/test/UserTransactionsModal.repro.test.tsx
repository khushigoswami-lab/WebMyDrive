import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import UserTransactionsModal from "@/components/admin/UserTransactionsModal";
import { api } from "@/lib/api";

function makeCsvFile(content: string, name = "invoices.csv"): File {
  const bytes = new TextEncoder().encode(content);
  const file = new File([bytes], name, { type: "text/csv" });
  if (typeof file.arrayBuffer !== "function") {
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    });
  }
  if (typeof file.text !== "function") {
    Object.defineProperty(file, "text", {
      value: async () => content,
    });
  }
  return file;
}

const mockInvoices = [
  {
    id: 78,
    orderId: null,
    invoiceNumber: "2025-2026/000288",
    invoiceDate: "2025-11-15",
    dueDate: null,
    paymentDate: "2025-11-15",
    expiryDate: null,
    renewalDate: "2026-11-30",
    planName: "Cloud Storage - Premium",
    itemDetails: "Cloud Storage - Premium",
    baseAmount: "4500.00",
    gstAmount: "810.00",
    totalAmount: "5310.00",
    currency: "INR",
    status: "PAID",
    source: "MANUAL",
    notes: "Imported via CSV",
    createdAt: "2026-11-28 16:55:17",
    hasPdf: 1,
    hasAttachment: 0,
    isDuplicate: 0,
  },
  {
    id: 76,
    orderId: null,
    invoiceNumber: "2024-2025/000336",
    invoiceDate: "2024-12-05",
    dueDate: null,
    paymentDate: "2024-12-05",
    expiryDate: null,
    renewalDate: "2025-11-30",
    planName: "Cloud Storage - Premium",
    itemDetails: "Cloud Storage - Premium",
    baseAmount: "9000.00",
    gstAmount: "1620.00",
    totalAmount: "10620.00",
    currency: "INR",
    status: "PAID",
    source: "MANUAL",
    notes: "Imported via CSV",
    createdAt: "2026-11-28 16:55:17",
    hasPdf: 1,
    hasAttachment: 0,
    isDuplicate: 0,
  },
  {
    id: 77,
    orderId: null,
    invoiceNumber: "2024-2025/000336",
    invoiceDate: "2024-12-05",
    dueDate: null,
    paymentDate: "2024-12-05",
    expiryDate: null,
    renewalDate: "2024-11-30",
    planName: "Cloud Storage - Premium",
    itemDetails: "Cloud Storage - Premium",
    baseAmount: "9000.00",
    gstAmount: "1620.00",
    totalAmount: "10620.00",
    currency: "INR",
    status: "PAID",
    source: "MANUAL",
    notes: "Imported via CSV",
    createdAt: "2026-11-28 16:55:17",
    hasPdf: 1,
    hasAttachment: 0,
    isDuplicate: 0,
  },
  {
    id: 74,
    orderId: null,
    invoiceNumber: "2022-2023/000314",
    invoiceDate: "2022-11-01",
    dueDate: null,
    paymentDate: "2022-11-01",
    expiryDate: null,
    renewalDate: "2023-11-30",
    planName: "Cloud Storage - Premium",
    itemDetails: "Cloud Storage - Premium",
    baseAmount: "9000.00",
    gstAmount: "1620.00",
    totalAmount: "10620.00",
    currency: "INR",
    status: "PAID",
    source: "MANUAL",
    notes: "Imported via CSV",
    createdAt: "2026-11-28 16:55:17",
    hasPdf: 1,
    hasAttachment: 0,
    isDuplicate: 0,
  },
  {
    id: 75,
    orderId: null,
    invoiceNumber: "2022-2023/000314",
    invoiceDate: "2022-11-01",
    dueDate: null,
    paymentDate: "2022-11-01",
    expiryDate: null,
    renewalDate: "2022-11-30",
    planName: "Cloud Storage - Premium",
    itemDetails: "Cloud Storage - Premium",
    baseAmount: "9000.00",
    gstAmount: "1620.00",
    totalAmount: "10620.00",
    currency: "INR",
    status: "PAID",
    source: "MANUAL",
    notes: "Imported via CSV",
    createdAt: "2026-11-28 16:55:17",
    hasPdf: 1,
    hasAttachment: 0,
    isDuplicate: 0,
  },
  {
    id: 73,
    orderId: null,
    invoiceNumber: "2021-2022/000058",
    invoiceDate: "2021-05-15",
    dueDate: null,
    paymentDate: "2021-05-15",
    expiryDate: null,
    renewalDate: "2021-11-30",
    planName: "Cloud Storage - Premium",
    itemDetails: "Cloud Storage - Premium",
    baseAmount: "9000.00",
    gstAmount: "1620.00",
    totalAmount: "10620.00",
    currency: "INR",
    status: "PAID",
    source: "MANUAL",
    notes: "Imported via CSV",
    createdAt: "2026-11-28 16:55:17",
    hasPdf: 1,
    hasAttachment: 0,
    isDuplicate: 0,
  },
];

vi.mock("@/contexts/UserContext", () => ({
  useUser: () => ({
    user: { role: "SUPERADMIN", email: "admin@webmydrive.com", userRights: {} },
  }),
}));

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(async () => ({ invoices: mockInvoices })),
    delete: vi.fn(),
  },
  getApiUrl: (p: string) => `/api${p}`,
  getAuthToken: () => "tok",
}));

describe("UserTransactionsModal repro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders all 6 Approach Media invoices across 2026..2021 without false duplicate badges on different renewal dates", async () => {
    render(
      <UserTransactionsModal
        open={true}
        user={{ id: 185, name: "Approach Media", email: "approachmedia@webmydrive.com" }}
        onClose={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("2025-2026/000288")).toBeInTheDocument();
    });

    expect(api.get).toHaveBeenCalledWith("/admin/invoices/user/185");
    expect(screen.getByText("6")).toBeInTheDocument();

    // All 6 renewal year groups (2026..2021)
    for (const yr of ["2026", "2025", "2024", "2023", "2022", "2021"]) {
      expect(screen.getByText(`Renewal Year: ${yr}`)).toBeInTheDocument();
      expect(screen.getByText(`30 Nov ${yr}`)).toBeInTheDocument();
    }

    // Duplicate invoiceNumber pairs with distinct renewal dates must both render and not show [D]
    expect(screen.getAllByText("2024-2025/000336")).toHaveLength(2);
    expect(screen.getAllByText("2022-2023/000314")).toHaveLength(2);
    expect(screen.getByText("2021-2022/000058")).toBeInTheDocument();
    expect(screen.queryByText("D")).not.toBeInTheDocument();

    // Filtering by a single renewal year narrows to that row cleanly
    fireEvent.click(screen.getByRole("button", { name: "2024 (1)" }));
    expect(screen.getByText("Renewal Year: 2024")).toBeInTheDocument();
    expect(screen.queryByText("Renewal Year: 2026")).not.toBeInTheDocument();
    expect(screen.getAllByText("2024-2025/000336")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "All (6)" }));
    expect(screen.getByText("Renewal Year: 2026")).toBeInTheDocument();
    expect(screen.getAllByText("2024-2025/000336")).toHaveLength(2);

    // Refresh triggers a fresh api.get call
    fireEvent.click(screen.getByRole("button", { name: /Refresh/i }));
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  }, 15000);

  it("shows confirmation warning box and calls onUpdated after single invoice delete and bulk delete", async () => {
    const onUpdated = vi.fn();
    vi.mocked(api.delete).mockResolvedValue({ success: true });

    render(
      <UserTransactionsModal
        open={true}
        user={{ id: 185, name: "Approach Media", email: "approachmedia@webmydrive.com" }}
        onClose={() => {}}
        onUpdated={onUpdated}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("2025-2026/000288")).toBeInTheDocument();
    });

    // Single delete opens warning dialog first without calling api.delete yet
    fireEvent.click(screen.getByRole("button", { name: "Delete invoice 2025-2026/000288" }));
    expect(await screen.findByText(/Are you sure you want to delete this invoice\?/i)).toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();

    // Confirming delete executes the deletion
    fireEvent.click(screen.getByRole("button", { name: /Yes, Delete Invoice/i }));
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith("/admin/invoices/78");
      expect(onUpdated).toHaveBeenCalledTimes(1);
    });

    // Bulk delete remaining filtered rows opens bulk warning dialog first
    fireEvent.click(screen.getByRole("button", { name: /Delete All \(5\)/i }));
    expect(await screen.findByText(/Are you sure you want to delete 5 invoice\(s\)\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Yes, Delete All \(5\)/i }));
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledTimes(6);
      expect(onUpdated).toHaveBeenCalledTimes(2);
    });
  }, 15000);

  it("calls onUpdated after CSV import only when rows are imported or updated", async () => {
    const onUpdated = vi.fn();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, totalRows: 1, imported: 1, updated: 0, skipped: 0 }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, totalRows: 1, imported: 0, updated: 0, skipped: 1 }),
      } as Response);

    render(
      <UserTransactionsModal
        open={true}
        user={{ id: 185, name: "Approach Media", email: "approachmedia@webmydrive.com" }}
        onClose={() => {}}
        onUpdated={onUpdated}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("2025-2026/000288")).toBeInTheDocument();
    });

    const csvInput = document.querySelector('input[type="file"][accept*=".csv"]') as HTMLInputElement;
    expect(csvInput).toBeTruthy();

    // First import: imported=1 -> triggers onUpdated
    const csvContent =
      "invoiceNumber,invoiceDate,planName,totalAmount,status,renewalDate\nINV-2026-999,2026-01-15,Cloud Storage - Premium,5310,PAID,2027-01-15\n";
    fireEvent.change(csvInput, { target: { files: [makeCsvFile(csvContent, "import1.csv")] } });

    const importBtn1 = await screen.findByRole("button", { name: /Import 1 Row/i });
    fireEvent.click(importBtn1);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(onUpdated).toHaveBeenCalledTimes(1);
    });

    // Second import: imported=0, updated=0 -> does NOT trigger onUpdated
    fireEvent.change(csvInput, { target: { files: [makeCsvFile(csvContent, "import2.csv")] } });
    const importBtn2 = await screen.findByRole("button", { name: /Import 1 Row/i });
    fireEvent.click(importBtn2);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(api.get).toHaveBeenCalledTimes(3);
    });
    expect(onUpdated).toHaveBeenCalledTimes(1);
  }, 15000);

  it("calls onUpdated after creating a manual invoice", async () => {
    const onUpdated = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ success: true, invoice: { invoiceNumber: "INV-2026-NEW" } }),
    } as Response);

    render(
      <UserTransactionsModal
        open={true}
        user={{ id: 185, name: "Approach Media", email: "approachmedia@webmydrive.com" }}
        onClose={() => {}}
        onUpdated={onUpdated}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("2025-2026/000288")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Add Invoice/i }));
    const amountInput = await screen.findByPlaceholderText("e.g. 4200");
    fireEvent.change(amountInput, { target: { value: "4500" } });
    fireEvent.click(screen.getByRole("button", { name: /Create Invoice/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(onUpdated).toHaveBeenCalledTimes(1);
    });
  });
});
