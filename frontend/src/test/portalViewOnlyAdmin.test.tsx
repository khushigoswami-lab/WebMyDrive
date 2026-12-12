import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PortalUsers from "@/pages/admin/PortalUsers";
import AdminInvoices from "@/pages/admin/AdminInvoices";
import UserTransactionsModal from "@/components/admin/UserTransactionsModal";
import UsersPage from "@/pages/admin/Users";
import AdminRightsModal, { ADMIN_MODULE_OPTIONS } from "@/components/admin/AdminRightsModal";
import AdminLayout from "@/components/admin/AdminLayout";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { TooltipProvider } from "@/components/ui/tooltip";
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

    it("requires at least one selected module and sends allowedModules when Specific Pages Only is selected", async () => {
      const getMock = vi.mocked(api.get);
      const postMock = vi.mocked(api.post);

      getMock.mockResolvedValueOnce({ users: [] });
      postMock.mockResolvedValueOnce({
        success: true,
        plainPassword: "Pass123!",
        user: {
          id: 105,
          name: "Scoped Audit",
          email: "scoped@gmail.com",
          role: "ADMIN",
          createdAt: "2026-11-30T00:00:00Z",
          portalOnly: true,
          viewOnly: true,
        },
      });

      render(<PortalUsers />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /Add Admin/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole("button", { name: /Add Admin/i }));
      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: "Scoped Audit" } });
      fireEvent.change(screen.getByPlaceholderText(/hername@gmail\.com/i), {
        target: { value: "scoped@gmail.com" },
      });

      fireEvent.click(screen.getByRole("button", { name: /Specific Pages Only/i }));

      // Submitting with 0 selected pages must not POST
      fireEvent.click(screen.getByRole("button", { name: /Create Admin/i }));
      expect(postMock).not.toHaveBeenCalled();

      // Select 3 specific pages
      fireEvent.click(screen.getByLabelText("Accounts (Portal Users)"));
      fireEvent.click(screen.getByLabelText("Orders & Billing"));
      fireEvent.click(screen.getByLabelText("Invoices"));

      fireEvent.click(screen.getByRole("button", { name: /Create Admin/i }));

      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith("/admin/users", {
          name: "Scoped Audit",
          email: "scoped@gmail.com",
          password: undefined,
          role: "ADMIN",
          portalOnly: true,
          viewOnly: true,
          allowedModules: ["users", "orders", "invoices"],
        });
      });
    });
  });

  describe("AdminRightsModal Hide All (None)", () => {
    it("sets all modules to 'none' when clicking Hide All (None) and displays the view-only banner", async () => {
      const getMock = vi.mocked(api.get);
      const postMock = vi.mocked(api.post);

      getMock.mockResolvedValueOnce({
        effectiveRights: { viewOnly: true, portalOnly: true },
        effectivePerms: {
          dashboard: "read",
          users: "read",
          orders: "read",
          invoices: "read",
        },
        customRights: null,
        customPermissions: null,
      });

      postMock.mockResolvedValueOnce({
        success: true,
        effectiveRights: { viewOnly: true, portalOnly: true },
        effectivePerms: Object.fromEntries(ADMIN_MODULE_OPTIONS.map((m) => [m.key, "none"])),
      });

      render(
        <AdminRightsModal
          open={true}
          user={{ id: 77, name: "Audit Admin", email: "audit@gmail.com", role: "ADMIN" }}
          onClose={vi.fn()}
        />
      );

      await waitFor(() => {
        expect(screen.getByRole("tab", { name: /Module Permissions/i })).toBeInTheDocument();
      });

      const modulesTab = screen.getByRole("tab", { name: /Module Permissions/i });
      fireEvent.mouseDown(modulesTab);
      fireEvent.click(modulesTab);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /Hide All \(None\)/i })).toBeInTheDocument();
      });

      expect(screen.getByText(/View-Only Admin:/i)).toBeInTheDocument();
      expect(screen.getByText(/hides a page from the sidebar/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Hide All \(None\)/i }));
      fireEvent.click(screen.getByRole("button", { name: /Save Rights & Permissions/i }));

      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith(
          "/admin/users/77/rights",
          expect.objectContaining({
            permissions: Object.fromEntries(ADMIN_MODULE_OPTIONS.map((m) => [m.key, "none"])),
          })
        );
      });
    });
  });

  describe("AdminLayout scoped view-only sidebar & footer hiding", () => {
    it("hides Portal Views, footer portal shortcuts, Admin Settings, and 'none' modules for a 3-page viewOnly admin", async () => {
      vi.mocked(api.get).mockResolvedValueOnce({ pendingDistributorPayouts: 0 });

      const allowed = new Set(["users", "orders", "invoices"]);
      mockCan.mockImplementation((module: string, action: string) => action === "view" && allowed.has(module));
      mockUseUser.mockReturnValue({
        user: {
          role: "ADMIN",
          name: "Priya Auditor",
          email: "audit@gmail.com",
          userRights: {
            viewOnly: true,
            portalOnly: true,
          },
        },
        updateUser: vi.fn(),
      });

      render(
        <MemoryRouter initialEntries={["/admin/users"]}>
          <ThemeProvider>
            <TooltipProvider>
              <AdminLayout />
            </TooltipProvider>
          </ThemeProvider>
        </MemoryRouter>
      );

      // Only the 3 allowed sidebar items should appear
      expect(screen.getByRole("button", { name: /^Accounts$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^Orders$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^Invoices$/i })).toBeInTheDocument();

      // Disallowed modules and Portal Views must be hidden
      expect(screen.queryByRole("button", { name: /^Dashboard$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Plans$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Settings$/i })).not.toBeInTheDocument();
      expect(screen.queryByText("User Portal View")).not.toBeInTheDocument();
      expect(screen.queryByText("Distributor Portal View")).not.toBeInTheDocument();

      // Open UserFooter dropdown menu and verify User Portal / Dashboard / Admin Settings are hidden
      const footerTrigger = screen.getByText("Priya Auditor").closest('[aria-haspopup="menu"]')!;
      fireEvent.pointerDown(footerTrigger, { button: 0, ctrlKey: false });
      fireEvent.keyDown(footerTrigger, { key: "Enter" });

      await waitFor(() => {
        expect(screen.getByText("Logout")).toBeInTheDocument();
      });
      expect(screen.queryByText("User Portal / Settings")).not.toBeInTheDocument();
      expect(screen.queryByText("User Dashboard")).not.toBeInTheDocument();
      expect(screen.queryByText("Admin Settings")).not.toBeInTheDocument();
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

      // Attachments KPI card shows counts
      expect(screen.getByText("Attachments")).toBeInTheDocument();
      expect(screen.getByText("1 Attached")).toBeInTheDocument();
      expect(screen.getByText("1 missing")).toBeInTheDocument();
    });

    it("shows Attach and Replace attachment buttons plus Attachments KPI card for viewOnly admin with canAttachInvoices", async () => {
      mockUseUser.mockReturnValue({
        user: {
          role: "ADMIN",
          email: "attach-audit@gmail.com",
          userRights: {
            viewOnly: true,
            portalOnly: true,
            canAttachInvoices: true,
          },
        },
        updateUser: vi.fn(),
      });

      vi.mocked(api.get).mockResolvedValueOnce({
        invoices: [
          {
            id: 211,
            invoiceNumber: "INV-2026-MAN-NEW",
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
            id: 212,
            invoiceNumber: "INV-2026-ATT-OLD",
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
        expect(screen.getByText("INV-2026-MAN-NEW")).toBeInTheDocument();
      });

      expect(screen.getByText("Attachments")).toBeInTheDocument();
      expect(screen.getByText("1 Attached")).toBeInTheDocument();
      expect(screen.getByText("1 missing")).toBeInTheDocument();

      // Attach & Replace attachment buttons ARE visible
      expect(screen.getByRole("button", { name: /^Attach$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Replace attachment/i })).toBeInTheDocument();

      // Write controls stay hidden
      expect(screen.queryByRole("button", { name: /Add Invoice/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Upload CSV/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Sample CSV/i })).not.toBeInTheDocument();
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

    it("shows Attach / Replace Attachment buttons and top Attachments KPI card in AdminInvoices when canAttachInvoices is true", async () => {
      mockUseUser.mockReturnValue({
        user: {
          role: "ADMIN",
          email: "attach-audit@gmail.com",
          userRights: {
            viewOnly: true,
            portalOnly: true,
            canAttachInvoices: true,
          },
        },
        updateUser: vi.fn(),
      });

      vi.mocked(api.get).mockResolvedValueOnce({
        invoices: [
          {
            id: 311,
            userId: 10,
            invoiceNumber: "INV-MAN-MISSING",
            invoiceDate: "2026-01-10",
            renewalDate: "2027-01-10",
            planName: "Pro 5TB",
            totalAmount: 5000,
            currency: "INR",
            status: "PAID",
            source: "MANUAL",
            hasPdf: 0,
            hasAttachment: 0,
            createdAt: "2026-01-10",
            userName: "Alice",
            userEmail: "alice@webmydrive.com",
          },
          {
            id: 312,
            userId: 10,
            invoiceNumber: "INV-MAN-ATTACHED",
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
        stats: {
          totalCount: 2,
          totalAmount: 7000,
          paidAmount: 7000,
          zohoCount: 0,
          manualCount: 2,
          attachedCount: 1,
          missingAttachmentCount: 1,
        },
      });

      render(<AdminInvoices />);

      await waitFor(() => {
        expect(screen.getByText("INV-MAN-MISSING")).toBeInTheDocument();
      });

      // Top Attachments KPI card shows attachedCount & missingAttachmentCount
      expect(screen.getByText("Attachments")).toBeInTheDocument();
      expect(screen.getByText(/1 missing attachment/i)).toBeInTheDocument();

      // Attach and Replace Attachment buttons ARE visible
      expect(screen.getByRole("button", { name: /^Attach$/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Replace Attachment/i })).toBeInTheDocument();

      // Other write controls remain hidden
      expect(screen.queryByRole("button", { name: /Create Invoice/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Upload CSV/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Sample CSV/i })).not.toBeInTheDocument();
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

      // Follow-up column is hidden by default
      expect(screen.queryByText("CONTACTED")).not.toBeInTheDocument();

      // Revealing Follow-up column shows read-only status without editable dropdown
      fireEvent.click(screen.getByRole("button", { name: /Show Follow-up/i }));
      expect(screen.getByText("CONTACTED")).toBeInTheDocument();
      expect(screen.queryByTitle("Click to update follow-up status")).not.toBeInTheDocument();
      expect(screen.queryByTitle("Sync live storage quota from Google Workspace")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Add User/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Sync Live Storage/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Sync Shared Drives/i })).not.toBeInTheDocument();
    });

    it("shows top invoice/attachment KPI strip in UsersPage, filters on Needs Attach, and opens UserTransactionsModal with Attach enabled on pill click", async () => {
      mockUseUser.mockReturnValue({
        user: {
          role: "ADMIN",
          email: "jeel@gmail.com",
          userRights: {
            viewOnly: true,
            portalOnly: true,
            canAttachInvoices: true,
          },
        },
        updateUser: vi.fn(),
      });

      vi.mocked(api.get).mockImplementation(async (url: string) => {
        if (url.startsWith("/admin/invoices/user/11")) {
          return {
            invoices: [
              {
                id: 501,
                invoiceNumber: "INV-MISSING-11",
                invoiceDate: "2026-04-01",
                renewalDate: "2027-04-01",
                planName: "Cloud Storage - 5 TB",
                totalAmount: "5000.00",
                status: "PAID",
                source: "MANUAL",
                hasPdf: 0,
                hasAttachment: 0,
              },
            ],
          };
        }
        if (url.startsWith("/admin/users")) {
          return {
            users: [
              {
                id: 11,
                name: "Missing User",
                email: "missing@webmydrive.com",
                role: "USER",
                walletBalance: 0,
                referralCode: null,
                createdAt: "2026-01-01T00:00:00Z",
                storageUsed: 1024,
                storageLimit: 102400,
                invoicesTotal: 3,
                invoicesAttached: 1,
                invoicesMissing: 2,
              },
              {
                id: 12,
                name: "Complete User",
                email: "complete@webmydrive.com",
                role: "USER",
                walletBalance: 0,
                referralCode: null,
                createdAt: "2026-01-02T00:00:00Z",
                storageUsed: 1024,
                storageLimit: 102400,
                invoicesTotal: 2,
                invoicesAttached: 2,
                invoicesMissing: 0,
              },
            ],
            invoiceStats: {
              totalCount: 5,
              attachedCount: 3,
              missingAttachmentCount: 2,
              usersWithInvoices: 2,
              usersMissingAttachment: 1,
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
          <UsersPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByText("missing@webmydrive.com")).toBeInTheDocument();
        expect(screen.getByText("complete@webmydrive.com")).toBeInTheDocument();
      });

      // Top KPI summary strip
      expect(screen.getByText("Total Invoices")).toBeInTheDocument();
      expect(screen.getByText("5")).toBeInTheDocument();
      expect(screen.getByText(/across 2 accounts/i)).toBeInTheDocument();
      expect(screen.getByText("Attached")).toBeInTheDocument();
      expect(screen.getByText("3")).toBeInTheDocument();
      expect(screen.getByText("Missing Attachments")).toBeInTheDocument();
      expect(screen.getByText("2")).toBeInTheDocument();
      expect(screen.getByText(/across 1 account/i)).toBeInTheDocument();

      // Per-user invoice pills
      expect(screen.getByText("1/3")).toBeInTheDocument();
      expect(screen.getByText("2 missing")).toBeInTheDocument();
      expect(screen.getByText("2/2")).toBeInTheDocument();
      expect(screen.getByText("attached")).toBeInTheDocument();

      // Filter using Needs Attach (1) chip
      fireEvent.click(screen.getByRole("button", { name: /Needs Attach \(1\)/i }));

      expect(screen.getByText("missing@webmydrive.com")).toBeInTheDocument();
      expect(screen.queryByText("complete@webmydrive.com")).not.toBeInTheDocument();

      // Click the account hyperlink directly (name / email) to open UserTransactionsModal without 3-dots menu
      fireEvent.click(screen.getByText("missing@webmydrive.com"));

      await waitFor(() => {
        expect(screen.getByText("INV-MISSING-11")).toBeInTheDocument();
      });
      expect(screen.getByRole("button", { name: /^Attach$/i })).toBeInTheDocument();
    });
  });
});
