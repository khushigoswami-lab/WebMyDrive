import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PortalUsers from "@/pages/admin/PortalUsers";
import AdminInvoices from "@/pages/admin/AdminInvoices";
import UserTransactionsModal from "@/components/admin/UserTransactionsModal";
import UsersPage from "@/pages/admin/Users";
import { api } from "@/lib/api";

const mockCan = vi.fn((_module: string, action: string) => action === "view");
const mockUseUser = vi.fn();

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  getApiUrl: (p: string) => `/api${p}`,
  getAuthToken: () => "tok",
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
  usePermissions: () => ({ can: mockCan }),
}));

vi.mock("@/contexts/UserContext", () => ({
  useUser: () => mockUseUser(),
}));

describe("Portal-Only View-Only Admin & Read-Only UI Gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCan.mockImplementation((_module: string, action: string) => action === "view");
    mockUseUser.mockReturnValue({
      user: {
        role: "ADMIN",
        email: "audit@gmail.com",
        userRights: {
          canCreateGoogleUser: false,
          canSyncGoogleWorkspace: false,
          canEditProfile: false,
          canRenameId: false,
          canManageAliases: false,
          canSetNewPassword: false,
          canGenerateResetLink: false,
          canManage2FABackupCodes: false,
          canDriveBinRecovery: false,
          canManageSendAs: false,
          canManageGoogleForwarding: false,
          canSuspendUser: false,
          canSuspendGoogleUser: false,
          canForceLogout: false,
          canDeleteUser: false,
          canDeleteGoogleUser: false,
        },
      },
      updateUser: vi.fn(),
    });
  });

  describe("PortalUsers", () => {
    it("creates a Portal View-Only admin with external email without @webmydrive.com rewriting and renders badges", async () => {
      const getMock = vi.mocked(api.get);
      const postMock = vi.mocked(api.post);

      getMock.mockResolvedValueOnce({
        users: [
          {
            id: 10,
            name: "Active Audit",
            email: "existing.audit@gmail.com",
            role: "ADMIN",
            createdAt: "2026-11-01T00:00:00Z",
            portalOnly: true,
            viewOnly: true,
            expiresAt: "2099-12-31",
          },
          {
            id: 11,
            name: "Deleted Admin",
            email: "deleted@webmydrive.com",
            role: "ADMIN",
            createdAt: "2026-11-01T00:00:00Z",
            deletedAt: "2026-11-10T00:00:00Z",
          },
          {
            id: 12,
            name: "Disabled Admin",
            email: "disabled@webmydrive.com",
            role: "ADMIN",
            createdAt: "2026-11-01T00:00:00Z",
            isDisabled: true,
          },
        ],
      });

      postMock.mockResolvedValueOnce({
        success: true,
        plainPassword: "GeneratedPassword123!",
        user: {
          id: 99,
          name: "Priya Auditor",
          email: "audit@gmail.com",
          role: "ADMIN",
          createdAt: "2026-11-30T00:00:00Z",
          portalOnly: true,
          viewOnly: true,
          expiresAt: "2026-12-31",
        },
      });

      render(<PortalUsers />);

      await waitFor(() => {
        expect(screen.getByText("existing.audit@gmail.com")).toBeInTheDocument();
      });

      // Deleted and disabled admins must be filtered out
      expect(screen.queryByText("deleted@webmydrive.com")).not.toBeInTheDocument();
      expect(screen.queryByText("disabled@webmydrive.com")).not.toBeInTheDocument();

      // Badges on existing view-only portal-only user
      expect(screen.getByText("View-Only")).toBeInTheDocument();
      expect(screen.getByText("Portal-Only")).toBeInTheDocument();
      expect(screen.getByText(/Expires /i)).toBeInTheDocument();

      // Open Add Admin modal
      fireEvent.click(screen.getByRole("button", { name: /Add Admin/i }));

      expect(screen.getByText("Portal View-Only (Temporary Audit)")).toBeInTheDocument();
      const portalCheckbox = screen.getByLabelText(/Portal-Only Email/i) as HTMLInputElement;
      expect(portalCheckbox.checked).toBe(true);
      expect(screen.getByText(/Uses this permanent email for portal login only/i)).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: "Priya Auditor" } });
      fireEvent.change(screen.getByPlaceholderText(/hername@gmail\.com/i), {
        target: { value: "audit@gmail.com" },
      });
      fireEvent.change(screen.getByLabelText(/Access Expires On/i), {
        target: { value: "2026-12-31" },
      });

      fireEvent.click(screen.getByRole("button", { name: /Create Admin/i }));

      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith("/admin/users", {
          name: "Priya Auditor",
          email: "audit@gmail.com",
          password: undefined,
          role: "ADMIN",
          portalOnly: true,
          viewOnly: true,
          expiresAt: "2026-12-31",
        });
      });

      await waitFor(() => {
        expect(screen.getByText("audit@gmail.com")).toBeInTheDocument();
      });
      expect(screen.getAllByText("View-Only").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText("Portal-Only").length).toBeGreaterThanOrEqual(2);

      // Delete dialog clarifies portal-only removal does not touch Google Workspace
      const deleteButtons = screen.getAllByTitle("Delete admin");
      fireEvent.click(deleteButtons[0]);
      await waitFor(() => {
        expect(
          screen.getByText(/Removes portal admin login only — will not touch Google Workspace\./i)
        ).toBeInTheDocument();
      });
    });
  });

  describe("UserTransactionsModal read-only gating", () => {
    it("shows invoices and Download PDF/Attachment while hiding Add Invoice, Upload CSV, Attach, and Delete", async () => {
      vi.mocked(api.get).mockResolvedValueOnce({
        invoices: [
          {
            id: 201,
            invoiceNumber: "INV-2026-SYS",
            invoiceDate: "2026-01-15",
            renewalDate: "2027-01-15",
            planName: "Cloud Storage - 5 TB",
            totalAmount: "5310.00",
            status: "PAID",
            source: "SYSTEM",
            hasPdf: 1,
            hasAttachment: 0,
          },
          {
            id: 202,
            invoiceNumber: "INV-2026-MAN",
            invoiceDate: "2026-02-15",
            renewalDate: "2027-02-15",
            planName: "Cloud Storage - 1 TB",
            totalAmount: "3000.00",
            status: "PAID",
            source: "MANUAL",
            hasPdf: 0,
            hasAttachment: 0,
          },
          {
            id: 203,
            invoiceNumber: "INV-2026-ATT",
            invoiceDate: "2026-03-15",
            renewalDate: "2027-03-15",
            planName: "Cloud Storage - 2 TB",
            totalAmount: "4000.00",
            status: "PAID",
            source: "MANUAL",
            hasPdf: 0,
            hasAttachment: 1,
          },
        ],
      });

      render(
        <UserTransactionsModal
          open={true}
          user={{ id: 55, name: "Customer One", email: "cust@webmydrive.com" }}
          onClose={vi.fn()}
        />
      );

      await waitFor(() => {
        expect(screen.getByText("INV-2026-SYS")).toBeInTheDocument();
      });

      // Read-only elements remain visible
      expect(screen.getByText("INV-2026-MAN")).toBeInTheDocument();
      expect(screen.getByText("INV-2026-ATT")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Refresh/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Group by Renewal Year/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^PDF$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^Attachment$/i })).toBeInTheDocument();

      // Write actions are hidden
      expect(screen.queryByRole("button", { name: /Add Invoice/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Upload CSV/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Sample CSV/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Attach$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Replace attachment/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Delete All/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Delete invoice/i })).not.toBeInTheDocument();
    });
  });

  describe("AdminInvoices & UsersPage read-only gating", () => {
    it("hides write controls in AdminInvoices for read-only viewers while keeping Refresh and PDF download", async () => {
      vi.mocked(api.get).mockResolvedValueOnce({
        invoices: [
          {
            id: 301,
            userId: 10,
            invoiceNumber: "INV-ZOHO-1",
            invoiceDate: "2026-01-10",
            renewalDate: "2027-01-10",
            planName: "Pro 5TB",
            totalAmount: 5000,
            currency: "INR",
            status: "PAID",
            source: "SYSTEM",
            hasPdf: 1,
            hasAttachment: 0,
            createdAt: "2026-01-10",
            userName: "Alice",
            userEmail: "alice@webmydrive.com",
          },
          {
            id: 302,
            userId: 10,
            invoiceNumber: "INV-MAN-2",
            invoiceDate: "2026-02-10",
            renewalDate: "2027-02-10",
            planName: "Basic 1TB",
            totalAmount: 2000,
            currency: "INR",
            status: "PAID",
            source: "MANUAL",
            hasPdf: 0,
            hasAttachment: 1,
            createdAt: "2026-02-10",
            userName: "Alice",
            userEmail: "alice@webmydrive.com",
          },
        ],
        total: 2,
        renewalYears: ["2027"],
        stats: { totalCount: 2, totalAmount: 7000, paidAmount: 7000, zohoCount: 1, manualCount: 1 },
      });

      render(<AdminInvoices />);

      await waitFor(() => {
        expect(screen.getByText("INV-ZOHO-1")).toBeInTheDocument();
      });

      expect(screen.getByRole("button", { name: /Refresh/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Group by Renewal Year/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^PDF$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Download Attachment/i })).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Create Invoice/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Upload CSV/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Sample CSV/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Attach$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Replace Attachment/i })).not.toBeInTheDocument();
      expect(screen.queryByTitle("Edit Metadata")).not.toBeInTheDocument();
      expect(screen.queryByTitle("Delete Invoice")).not.toBeInTheDocument();
    });

    it("hides inline follow-up dropdown and sync buttons in UsersPage when read-only", async () => {
      vi.mocked(api.get).mockImplementation(async (url: string) => {
        if (url.startsWith("/admin/users")) {
          return {
            users: [
              {
                id: 1,
                name: "Bob Customer",
                email: "bob@webmydrive.com",
                role: "USER",
                walletBalance: 0,
                referralCode: null,
                createdAt: "2026-01-01T00:00:00Z",
                followupStatus: "CONTACTED",
                storageUsed: 1024,
                storageLimit: 102400,
              },
            ],
          };
        }
        if (url === "/admin/existing-users") {
          return { pendingCount: 0 };
        }
        return {};
      });

      render(
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText("bob@webmydrive.com")).toBeInTheDocument();
      });

      expect(screen.getByText("CONTACTED")).toBeInTheDocument();
      expect(screen.queryByTitle("Click to update follow-up status")).not.toBeInTheDocument();
      expect(screen.queryByTitle("Sync live storage quota from Google Workspace")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Add User/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Sync Live Storage/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Sync Shared Drives/i })).not.toBeInTheDocument();
    });
  });
});
