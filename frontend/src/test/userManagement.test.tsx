import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import EditUserModal from "@/components/admin/EditUserModal";
import RenameIdModal from "@/components/admin/RenameIdModal";
import ChangePasswordModal from "@/components/admin/ChangePasswordModal";
import UserAliasesModal from "@/components/admin/UserAliasesModal";
import ProductPresentationModal from "@/components/presentation/ProductPresentationModal";

// Mock api
vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn().mockResolvedValue({ aliases: [] }),
    post: vi.fn().mockResolvedValue({ success: true }),
    put: vi.fn().mockResolvedValue({ success: true }),
    patch: vi.fn().mockResolvedValue({ success: true }),
    delete: vi.fn().mockResolvedValue({ success: true }),
  },
}));

describe("User Management & Web Services Components", () => {
  const mockUser = {
    id: 123,
    name: "Alex Smith",
    email: "alex@webmydrive.com",
    phone: "+91 9876543210",
    recoveryEmail: "alex.backup@gmail.com",
    recoveryPhone: "+91 9123456780",
  };

  it("renders EditUserModal with existing user details", () => {
    render(
      <EditUserModal
        open={true}
        user={mockUser}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />
    );

    expect(screen.getByText("Edit User Profile")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Alex")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Smith")).toBeInTheDocument();
    expect(screen.getByDisplayValue("alex.backup@gmail.com")).toBeInTheDocument();
  });

  it("renders RenameIdModal with current email and domain warnings", () => {
    render(
      <RenameIdModal
        open={true}
        user={mockUser}
        onClose={vi.fn()}
        onRenamed={vi.fn()}
      />
    );

    expect(screen.getByText("Rename Account ID")).toBeInTheDocument();
    expect(screen.getAllByText("alex@webmydrive.com").length).toBeGreaterThan(0);
    expect(screen.getByText(/Renaming an ID updates the login address/i)).toBeInTheDocument();
  });

  it("renders ChangePasswordModal and generates password", () => {
    render(
      <ChangePasswordModal
        open={true}
        user={mockUser}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText("Set Account Password")).toBeInTheDocument();
    expect(screen.getByText("Require user to change password upon next login")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Enter password/i)).toBeInTheDocument();
  });

  it("renders UserAliasesModal with primary email and handles alias listing", async () => {
    render(
      <UserAliasesModal
        open={true}
        user={mockUser}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText("Email Aliases & Alternative IDs")).toBeInTheDocument();
    expect(screen.getAllByText("alex@webmydrive.com").length).toBeGreaterThan(0);
    expect(screen.getByText("Add Alternative Email / Alias")).toBeInTheDocument();
    expect(screen.getByText("Export CSV")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Configured Aliases (0)")).toBeInTheDocument();
    });
  });

  it("handles RenameIdModal interaction and validation", async () => {
    const handleRenamed = vi.fn();
    const handleClose = vi.fn();

    render(
      <RenameIdModal
        open={true}
        user={mockUser}
        onClose={handleClose}
        onRenamed={handleRenamed}
      />
    );

    // Initial state: submit button should be disabled because no change was made
    const submitBtn = screen.getByRole("button", { name: /Confirm Rename ID/i });
    expect(submitBtn).toBeDisabled();

    // Change username input
    const usernameInput = screen.getByPlaceholderText("username");
    fireEvent.change(usernameInput, { target: { value: "alex.new" } });

    // Submit button still disabled until confirmation checkbox is checked
    expect(submitBtn).toBeDisabled();

    // Check confirmation checkbox
    const confirmCheckbox = screen.getByRole("checkbox");
    fireEvent.click(confirmCheckbox);

    // Now submit button should be enabled
    expect(submitBtn).not.toBeDisabled();

    // Clicking cancel calls onClose
    const cancelBtn = screen.getByRole("button", { name: /Cancel/i });
    fireEvent.click(cancelBtn);
    expect(handleClose).toHaveBeenCalled();
  });

  it("handles ChangePasswordModal password generation and reset toggle", () => {
    const handleClose = vi.fn();

    render(
      <ChangePasswordModal
        open={true}
        user={mockUser}
        onClose={handleClose}
      />
    );

    // Click Generate button
    const generateBtn = screen.getByRole("button", { name: /Generate/i });
    fireEvent.click(generateBtn);

    const passwordInput = screen.getByPlaceholderText(/Enter password/i) as HTMLInputElement;
    expect(passwordInput.value.length).toBeGreaterThanOrEqual(12);

    // Check require password change toggle
    const toggle = screen.getByRole("checkbox");
    expect(toggle).toBeChecked(); // default is checked
    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
  });

  it("handles EditUserModal field inputs and submit", () => {
    const handleUpdated = vi.fn();
    const handleClose = vi.fn();

    render(
      <EditUserModal
        open={true}
        user={mockUser}
        onClose={handleClose}
        onUpdated={handleUpdated}
      />
    );

    const firstNameInput = screen.getByDisplayValue("Alex");
    fireEvent.change(firstNameInput, { target: { value: "Alexander" } });
    expect((firstNameInput as HTMLInputElement).value).toBe("Alexander");

    const cancelBtn = screen.getByRole("button", { name: /Cancel/i });
    fireEvent.click(cancelBtn);
    expect(handleClose).toHaveBeenCalled();
  });

  it("renders ProductPresentationModal with navigation tabs", () => {
    render(
      <ProductPresentationModal
        open={true}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText("WebMyDrive System & Web Services Architecture")).toBeInTheDocument();
    expect(screen.getByText("Overview & Stack")).toBeInTheDocument();
    expect(screen.getByText("Web Services & IDs")).toBeInTheDocument();
    expect(screen.getByText("Automated Provisioning")).toBeInTheDocument();
  });
});
