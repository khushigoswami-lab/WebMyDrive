import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import UserTransactionsModal from "@/components/admin/UserTransactionsModal";
import { api } from "@/lib/api";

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
  });
});
