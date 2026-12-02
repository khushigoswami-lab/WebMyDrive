import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Settings from "@/pages/admin/Settings";
import UserRightsPermissions from "@/pages/admin/UserRightsPermissions";
import AdminInvoices from "@/pages/admin/AdminInvoices";
import UsersPage from "@/pages/admin/Users";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { PortalUiConfigProvider } from "@/contexts/PortalUiConfigContext";
import { api } from "@/lib/api";

const mockCan = vi.fn(() => true);
const mockUseUser = vi.fn();

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  getGwsPassphrase: () => null,
  setGwsPassphrase: vi.fn(),
  clearGwsPassphrase: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock("@/contexts/PermissionsContext", () => ({
  usePermissions: () => ({ can: mockCan, reload: vi.fn() }),
}));

vi.mock("@/contexts/UserContext", () => ({
  useUser: () => mockUseUser(),
}));

describe("Unified Settings & Configuration Hub", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCan.mockReturnValue(true);
    mockUseUser.mockReturnValue({
      user: {
        role: "SUPERADMIN",
        email: "super@webmydrive.com",
      },
      updateUser: vi.fn(),
    });
  });

  it("renders all 6 unified configuration tabs for Superadmin and saves UI & Page Views toggles", async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url === "/admin/config?type=PORTAL_UI_SETTINGS") {
        return {
          accounts: {
            showFollowupColumn: false,
            showInvoicesColumn: true,
          },
        };
      }
      if (url === "/admin/config?type=PLATFORM_SETTINGS") {
        return {};
      }
      if (url === "/admin/google-connection") {
        return {
          domain: "webmydrive.com",
          adminEmail: "admin@webmydrive.com",
          hasCredentials: true,
          connected: true,
        };
      }
      return {};
    });
    vi.mocked(api.post).mockResolvedValue({ success: true });

    render(
      <MemoryRouter initialEntries={["/admin/settings"]}>
        <ThemeProvider>
          <PortalUiConfigProvider>
            <Settings />
          </PortalUiConfigProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole("tab", { name: /UI & Page Views/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Portal Admins/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Role Permissions/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /User & GWS Rights/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Google Workspace/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Platform & System/i })).toBeInTheDocument();

    // Toggle Follow-up Column (Default) on and save
    const followupToggle = await screen.findByText(/Follow-up Column \(Default\)/i);
    fireEvent.click(followupToggle);

    const saveBtn = screen.getByRole("button", { name: /Save UI Configuration/i });
    expect(saveBtn).not.toBeDisabled();
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/admin/config",
        expect.objectContaining({
          type: "PORTAL_UI_SETTINGS",
          data: expect.objectContaining({
            accounts: expect.objectContaining({
              showFollowupColumn: true,
            }),
          }),
        })
      );
    });
  }, 15000);

  it("applies PORTAL_UI_SETTINGS from /admin/users onto Accounts Directory columns and KPI strip", async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url === "/admin/config?type=PORTAL_UI_SETTINGS") {
        return {
          accounts: {
            showInvoiceKpiStrip: false,
            showSharedDrivesColumn: false,
            showFollowupColumn: true,
          },
        };
      }
      if (url.startsWith("/admin/users")) {
        return {
          users: [
            {
              id: 21,
              name: "Configured User",
              email: "configured@webmydrive.com",
              role: "USER",
              walletBalance: 0,
              referralCode: null,
              createdAt: "2026-01-01T00:00:00Z",
              followupStatus: "IN_DISCUSSION",
              storageUsed: 2048,
              storageLimit: 102400,
              sharedDrivesCount: 3,
              invoicesTotal: 2,
              invoicesAttached: 2,
              invoicesMissing: 0,
            },
          ],
          portalUiConfig: {
            accounts: {
              showInvoiceKpiStrip: false,
              showSharedDrivesColumn: false,
              showFollowupColumn: true,
            },
          },
        };
      }
      if (url === "/admin/existing-users") {
        return { pendingCount: 0 };
      }
      return {};
    });

    render(
      <MemoryRouter>
        <PortalUiConfigProvider>
          <UsersPage />
        </PortalUiConfigProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("configured@webmydrive.com")).toBeInTheDocument();
    });

    // Invoice KPI strip and Shared Drives column hidden by config; Follow-up column shown by config
    expect(screen.queryByText("Missing Attachments")).not.toBeInTheDocument();
    expect(screen.queryByText("3 Drives")).not.toBeInTheDocument();
    expect(screen.getByText("IN_DISCUSSION")).toBeInTheDocument();
  });

  it("renders every global user/admin right including the 5 newly exposed rights in UserRightsPermissions", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      googleWorkspaceMasterEnabled: true,
      canAttachInvoices: true,
      canChangePassword: true,
      canManageSessions: true,
      canManageForwarding: true,
      canManageDomainUsers: true,
    });

    render(
      <MemoryRouter>
        <UserRightsPermissions embedded />
      </MemoryRouter>
    );

    expect(await screen.findByText("Attach Invoice Files")).toBeInTheDocument();
    expect(screen.getByText("Self-Service Change Password")).toBeInTheDocument();
    expect(screen.getByText("Self-Service Session Management")).toBeInTheDocument();
    expect(screen.getByText("Self-Service Email Forwarding")).toBeInTheDocument();
    expect(screen.getByText("Manage Domain Users")).toBeInTheDocument();
  });

  it("identifies Pre-2021, No Renewal, and 2021+ zero-invoice accounts in UsersPage and Before 2021 / No Renewal Date in AdminInvoices", async () => {
    vi.mocked(api.get).mockImplementation(async (url: string, params?: any) => {
      if (url === "/admin/config?type=PORTAL_UI_SETTINGS") {
        return {};
      }
      if (url.startsWith("/admin/users")) {
        return {
          users: [
            {
              id: 101,
              name: "Legacy User",
              email: "legacy2020@webmydrive.com",
              role: "USER",
              walletBalance: 0,
              referralCode: null,
              createdAt: "2026-01-01T00:00:00Z",
              renewalDate: "2020-10-21 12:30:07",
              storageUsed: 1024,
              storageLimit: 102400,
              invoicesTotal: 0,
              invoicesAttached: 0,
              invoicesMissing: 0,
            },
            {
              id: 102,
              name: "Portal Admin",
              email: "jeel@technodoc.in",
              role: "ADMIN",
              walletBalance: 0,
              referralCode: null,
              createdAt: "2026-01-02T00:00:00Z",
              renewalDate: null,
              storageUsed: 0,
              storageLimit: 102400,
              invoicesTotal: 0,
              invoicesAttached: 0,
              invoicesMissing: 0,
            },
            {
              id: 103,
              name: "Modern Zero User",
              email: "modern2026@webmydrive.com",
              role: "USER",
              walletBalance: 0,
              referralCode: null,
              createdAt: "2026-01-03T00:00:00Z",
              renewalDate: "2026-09-06 13:52:30",
              storageUsed: 1024,
              storageLimit: 102400,
              invoicesTotal: 0,
              invoicesAttached: 0,
              invoicesMissing: 0,
            },
          ],
          invoiceStats: {
            totalCount: 335,
            attachedCount: 56,
            missingAttachmentCount: 271,
            pre2021Count: 0,
            noRenewalCount: 14,
            earliestInvoiceDate: "2021-05-01",
            usersWithInvoices: 120,
            usersMissingAttachment: 90,
          },
        };
      }
      if (url === "/admin/existing-users") {
        return { pendingCount: 0 };
      }
      if (url === "/admin/invoices") {
        if (params?.renewalYear === "PRE_2021") {
          return {
            invoices: [],
            total: 0,
            renewalYears: ["2027", "2026"],
            stats: {
              totalCount: 335,
              totalAmount: 100000,
              paidAmount: 100000,
              zohoCount: 10,
              manualCount: 325,
              attachedCount: 56,
              missingAttachmentCount: 271,
              pre2021Count: 0,
              noRenewalCount: 14,
              earliestInvoiceDate: "2021-05-01",
            },
          };
        }
        return {
          invoices: [
            {
              id: 1,
              userId: 10,
              invoiceNumber: "INV-2026-1",
              invoiceDate: "2026-05-01",
              renewalDate: null,
              totalAmount: 1000,
              currency: "INR",
              status: "PAID",
              source: "SYSTEM",
              hasPdf: 1,
              hasAttachment: 0,
              createdAt: "2026-05-01",
            },
          ],
          total: 1,
          renewalYears: ["2027", "2026"],
          stats: {
            totalCount: 335,
            totalAmount: 100000,
            paidAmount: 100000,
            zohoCount: 10,
            manualCount: 325,
            attachedCount: 56,
            missingAttachmentCount: 271,
            pre2021Count: 0,
            noRenewalCount: 14,
            earliestInvoiceDate: "2021-05-01",
          },
        };
      }
      return {};
    });

    const { unmount } = render(
      <MemoryRouter>
        <PortalUiConfigProvider>
          <UsersPage />
        </PortalUiConfigProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("legacy2020@webmydrive.com")).toBeInTheDocument();
    });

    expect(screen.getByText("0 Inv · Pre-2021")).toBeInTheDocument();
    expect(screen.getByText("0 Inv · No Renewal")).toBeInTheDocument();
    expect(screen.getByText("0 Invoices")).toBeInTheDocument();

    // Filter to Pre-2021 Renewal (0 Inv)
    fireEvent.click(screen.getByRole("button", { name: /Pre-2021 Renewal \(0 Inv\): 1/i }));
    expect(screen.getByText("legacy2020@webmydrive.com")).toBeInTheDocument();
    expect(screen.queryByText("jeel@technodoc.in")).not.toBeInTheDocument();
    expect(screen.queryByText("modern2026@webmydrive.com")).not.toBeInTheDocument();

    unmount();

    render(<AdminInvoices />);

    await waitFor(() => {
      expect(screen.getByText("INV-2026-1")).toBeInTheDocument();
    });

    expect(screen.getByText(/Before 2021:/i)).toBeInTheDocument();
    expect(screen.getByText(/No Renewal Date:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Before 2021:/i }));

    await waitFor(() => {
      expect(screen.getByText("No invoices before 2021")).toBeInTheDocument();
    });
    expect(screen.getByText(/earliest invoice: 2021-05-01/i)).toBeInTheDocument();
  }, 15000);
});
