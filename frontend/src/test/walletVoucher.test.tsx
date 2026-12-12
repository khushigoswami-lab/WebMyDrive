import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "@/contexts/ThemeContext";
import UserBilling from "@/pages/user/UserBilling";
import Vouchers from "@/pages/admin/Vouchers";
import { CheckoutSheet } from "@/components/sections/CheckoutSheet";

// Mock api
vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/components/user/UserLayout", () => ({
  default: ({ children }: any) => <div data-testid="user-layout">{children}</div>,
}));

import { api } from "@/lib/api";

describe("Wallet-Based Voucher Management UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("renders UserBilling wallet section with balance and transaction ledger", async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === "/referral/my-orders") return Promise.resolve({ orders: [] });
      if (url === "/user/current-plan") return Promise.resolve({ hasPlan: true, planName: "Solo Pro", billingPeriod: "yearly" });
      if (url === "/user/autorenewal-status") return Promise.resolve({ autoRenew: false, mandateStatus: "none" });
      if (url === "/user/wallet-transactions") {
        return Promise.resolve({
          walletBalance: 2000,
          transactions: [
            {
              id: 1,
              userId: 10,
              amount: 2000,
              type: "CREDIT",
              source: "VOUCHER",
              description: "Voucher WMD-TEST-2000 redeemed",
              orderId: null,
              expires_at: "2028-10-19T00:00:00Z",
              createdAt: "2026-10-19T00:00:00Z",
            },
            {
              id: 2,
              userId: 10,
              amount: 1000,
              type: "DEBIT",
              source: "SPEND",
              description: "Order #55 payment",
              orderId: 55,
              expires_at: null,
              createdAt: "2026-10-19T01:00:00Z",
            },
          ],
        });
      }
      if (url === "/invoices/my") return Promise.resolve({ invoices: [] });
      return Promise.resolve({});
    });

    render(
      <ThemeProvider>
        <BrowserRouter>
          <UserBilling />
        </BrowserRouter>
      </ThemeProvider>
    );

    // Verify wallet header and balance
    await waitFor(() => {
      expect(screen.getByText("Customer Wallet")).toBeInTheDocument();
      expect(screen.getByText("₹2,000")).toBeInTheDocument();
    });

    // Verify voucher redemption input
    expect(screen.getByPlaceholderText(/Enter voucher code/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Verify Voucher/i })).toBeInTheDocument();

    // Verify transactions in ledger
    expect(screen.getByText(/Voucher WMD-TEST-2000 redeemed/i)).toBeInTheDocument();
    expect(screen.getByText(/Order #55 payment/i)).toBeInTheDocument();
    expect(screen.getByText(/Ref Order #55/i)).toBeInTheDocument();

    // Test filter tabs: Click "Credits" tab
    const creditsTab = screen.getByRole("button", { name: /Credits/i });
    fireEvent.click(creditsTab);
    expect(screen.getByText(/Voucher WMD-TEST-2000 redeemed/i)).toBeInTheDocument();
    expect(screen.queryByText(/Order #55 payment/i)).not.toBeInTheDocument();

    // Click "Debits" tab
    const debitsTab = screen.getByRole("button", { name: /Debits/i });
    fireEvent.click(debitsTab);
    expect(screen.queryByText(/Voucher WMD-TEST-2000 redeemed/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Order #55 payment/i)).toBeInTheDocument();
  });

  it("shows distributor partner notice while preserving customer wallet when user is also distributor", async () => {
    localStorage.setItem("wmd_dist_token", "dummy_distributor_jwt");

    (api.get as any).mockImplementation((url: string) => {
      if (url === "/referral/my-orders") return Promise.resolve({ orders: [] });
      if (url === "/user/current-plan") return Promise.resolve({ hasPlan: false });
      if (url === "/user/autorenewal-status") return Promise.resolve(null);
      if (url === "/user/wallet-transactions") {
        return Promise.resolve({
          walletBalance: 600,
          transactions: [],
        });
      }
      if (url === "/invoices/my") return Promise.resolve({ invoices: [] });
      return Promise.resolve({});
    });

    render(
      <ThemeProvider>
        <BrowserRouter>
          <UserBilling />
        </BrowserRouter>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Distributor Partner Account Detected/i)).toBeInTheDocument();
      expect(screen.getByText(/Open Distributor Wallet/i)).toBeInTheDocument();
      // Crucial: Customer wallet is still visible and accessible!
      expect(screen.getByText("Customer Wallet")).toBeInTheDocument();
      expect(screen.getByText("₹600")).toBeInTheDocument();
    });
  });

  it("renders Admin Vouchers dashboard with metrics, status badges, and EXPIRED state", async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url.startsWith("/admin/vouchers")) {
        return Promise.resolve({
          counts: { total: 4, active: 1, used: 1, expired: 1, inactive: 1 },
          vouchers: [
            {
              id: 101,
              code: "WMD-ACT-1000",
              value: 1000,
              status: "ACTIVE",
              expires_at: "2027-01-01T00:00:00Z",
              description: "Active New Year Voucher",
              createdAt: "2026-01-01T00:00:00Z",
            },
            {
              id: 102,
              code: "WMD-EXP-500",
              value: 500,
              status: "EXPIRED",
              expires_at: "2025-01-01T00:00:00Z",
              description: "Past Promotion Voucher",
              createdAt: "2024-01-01T00:00:00Z",
            },
            {
              id: 103,
              code: "WMD-USD-2000",
              value: 2000,
              status: "USED",
              used_at: "2026-02-01T00:00:00Z",
              usedByName: "John Doe",
              usedByEmail: "john@example.com",
              description: "Redeemed Voucher",
              createdAt: "2026-01-01T00:00:00Z",
            },
          ],
        });
      }
      return Promise.resolve({});
    });

    render(
      <BrowserRouter>
        <Vouchers />
      </BrowserRouter>
    );

    // Verify KPI metric cards
    await waitFor(() => {
      expect(screen.getByText("Total Created")).toBeInTheDocument();
      expect(screen.getAllByText(/Active/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Redeemed/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Expired/i).length).toBeGreaterThan(0);
    });

    // Verify status badges
    expect(screen.getByText("WMD-ACT-1000")).toBeInTheDocument();
    expect(screen.getByText("WMD-EXP-500")).toBeInTheDocument();
    expect(screen.getByText("WMD-USD-2000")).toBeInTheDocument();

    // Verify that the EXPIRED voucher has the EXPIRED badge
    const expiredBadges = screen.getAllByText("EXPIRED");
    expect(expiredBadges.length).toBeGreaterThan(0);
  });

  it("clarifies distinction between promo code and wallet voucher on CheckoutSheet", () => {
    const mockPlan = {
      id: 1,
      name: "Starter Pro",
      price: 1000,
      monthlyPrice: 100,
      storage: "1 TB",
      users: "1",
      features: "[]",
    };

    render(
      <BrowserRouter>
        <CheckoutSheet
          open={true}
          onClose={vi.fn()}
          plan={mockPlan}
          billingPeriod="yearly"
          onBillingPeriodChange={vi.fn()}
        />
      </BrowserRouter>
    );

    // Verify helper text distinguishing promo coupon from wallet voucher
    expect(
      screen.getByText(/Have a gift voucher\?/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Vouchers credit your account wallet and can be redeemed in/i)
    ).toBeInTheDocument();
  });
});
