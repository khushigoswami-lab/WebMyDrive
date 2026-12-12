import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminUserSharedDrivesModal from "@/components/admin/AdminUserSharedDrivesModal";
import UsersPage from "@/pages/admin/Users";
import { api } from "@/lib/api";
import { toast } from "sonner";

const mockUseUser = vi.fn();
const mockCan = vi.fn(() => true);

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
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

vi.mock("@/contexts/UserContext", () => ({
  useUser: () => mockUseUser(),
}));

vi.mock("@/contexts/PermissionsContext", () => ({
  usePermissions: () => ({ can: mockCan }),
}));

describe("Shared Drives Sync UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCan.mockReturnValue(true);
    mockUseUser.mockReturnValue({
      user: { role: "SUPERADMIN", email: "admin@webmydrive.com" },
      updateUser: vi.fn(),
    });
  });

  describe("AdminUserSharedDrivesModal", () => {
    const mockUser = {
      id: 42,
      name: "Alice Doe",
      email: "alice@webmydrive.com",
    };

    it("calls POST /admin/users/:id/sync-storage, shows toast, reloads user data, and invokes onSynced", async () => {
      const onSynced = vi.fn();
      const getMock = vi.mocked(api.get);
      const postMock = vi.mocked(api.post);

      getMock.mockImplementation(async (url: string) => {
        if (url === "/admin/users/42/storage") {
          return {
            used: 1024 * 1024 * 500,
            limit: 1024 * 1024 * 1024 * 100,
            breakdown: { drive: 1024 * 1024 * 400, driveTrash: 0, mail: 1024 * 1024 * 100 },
            source: "google",
            email: "alice@webmydrive.com",
          };
        }
        if (url === "/admin/users/42/shared-drives") {
          return {
            drives: [
              {
                id: "sd-1",
                name: "Finance Team",
                createdTime: "2026-01-10T00:00:00Z",
                storageUsed: 1024 * 1024 * 250,
                fileCount: 12,
              },
            ],
            email: "alice@webmydrive.com",
          };
        }
        return {};
      });

      postMock.mockResolvedValueOnce({
        success: true,
        storageUsed: 1024 * 1024 * 750,
        sharedDrivesCount: 2,
        sharedDrivesStorage: 1024 * 1024 * 300,
        drives: [],
      });

      render(
        <AdminUserSharedDrivesModal
          open={true}
          user={mockUser}
          onClose={vi.fn()}
          onSynced={onSynced}
        />
      );

      await waitFor(() => {
        expect(getMock).toHaveBeenCalledWith("/admin/users/42/storage");
        expect(getMock).toHaveBeenCalledWith("/admin/users/42/shared-drives");
      });

      const syncBtn = await screen.findByRole("button", { name: /Sync Live Storage/i });
      fireEvent.click(syncBtn);

      await waitFor(() => {
        expect(postMock).toHaveBeenCalledWith("/admin/users/42/sync-storage", {});
      });

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith(
          expect.stringMatching(/2 shared drives/i)
        );
        expect(onSynced).toHaveBeenCalledTimes(1);
      });

      // Reloaded user storage & shared drives after sync
      const storageGets = getMock.mock.calls.filter(([u]) => u === "/admin/users/42/storage");
      const drivesGets = getMock.mock.calls.filter(([u]) => u === "/admin/users/42/shared-drives");
      expect(storageGets.length).toBe(2);
      expect(drivesGets.length).toBe(2);
    });
  });

  describe("UsersPage Sync Shared Drives", () => {
    beforeEach(() => {
      vi.mocked(api.get).mockImplementation(async (url: string) => {
        if (url.startsWith("/admin/users")) {
          return { users: [] };
        }
        if (url === "/admin/existing-users") {
          return { pendingCount: 0 };
        }
        return {};
      });
    });

    it("hides Sync Shared Drives when canSyncGoogleWorkspace is false for non-superadmin", async () => {
      mockUseUser.mockReturnValue({
        user: {
          role: "ADMIN",
          email: "staff@webmydrive.com",
          userRights: { canSyncGoogleWorkspace: false },
        },
        updateUser: vi.fn(),
      });

      render(
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(api.get).toHaveBeenCalledWith("/admin/users?limit=500&skip=0");
      });

      expect(screen.queryByRole("button", { name: /Sync Shared Drives/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Sync Live Storage/i })).not.toBeInTheDocument();
    });

    it("runs stepped drives -> members -> storage batches and refreshes users", async () => {
      const postMock = vi.mocked(api.post);
      postMock
        .mockResolvedValueOnce({
          success: true,
          drives: { synced: 12 },
          remainingMembers: 3,
          remainingStorage: 2,
        })
        .mockResolvedValueOnce({
          success: true,
          members: { synced: 2 },
          remainingMembers: 1,
          remainingStorage: 2,
        })
        .mockResolvedValueOnce({
          success: true,
          members: { synced: 1 },
          remainingMembers: 0,
          remainingStorage: 2,
        })
        .mockResolvedValueOnce({
          success: true,
          storage: { synced: 2 },
          remainingStorage: 0,
        });

      render(
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      );

      const syncDrivesBtn = await screen.findByRole("button", { name: /Sync Shared Drives/i });
      expect(screen.getByRole("button", { name: /Sync Live Storage/i })).toBeInTheDocument();

      fireEvent.click(syncDrivesBtn);

      await waitFor(() => {
        expect(postMock).toHaveBeenCalledTimes(4);
      });

      expect(postMock.mock.calls[0]).toEqual(["/admin/shared-drives/sync", { stage: "drives" }]);
      expect(postMock.mock.calls[1]).toEqual([
        "/admin/shared-drives/sync",
        { stage: "members", forceAll: false, maxSeconds: 18 },
      ]);
      expect(postMock.mock.calls[2]).toEqual([
        "/admin/shared-drives/sync",
        { stage: "members", forceAll: false, maxSeconds: 18 },
      ]);
      expect(postMock.mock.calls[3]).toEqual([
        "/admin/shared-drives/sync",
        { stage: "storage", forceAll: false, maxSeconds: 18 },
      ]);

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith(
          expect.stringMatching(/12 drives, 3 member sets, 2 storage totals/i),
          expect.objectContaining({ id: "shared-drives-sync" })
        );
      });

      const userFetches = vi
        .mocked(api.get)
        .mock.calls.filter(([u]) => u === "/admin/users?limit=500&skip=0");
      expect(userFetches.length).toBe(2);
    });

    it("caps batch loops at 10 per stage and reports remaining drives cleanly", async () => {
      const postMock = vi.mocked(api.post);
      postMock.mockImplementation(async (_url: string, body: any) => {
        if (body.stage === "drives") {
          return {
            success: true,
            drives: { synced: 911 },
            remainingMembers: 100,
            remainingStorage: 100,
          };
        }
        if (body.stage === "members") {
          return {
            success: true,
            members: { synced: 5 },
            remainingMembers: 50,
            remainingStorage: 100,
          };
        }
        return {
          success: true,
          storage: { synced: 4 },
          remainingStorage: 60,
        };
      });

      render(
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      );

      const syncDrivesBtn = await screen.findByRole("button", { name: /Sync Shared Drives/i });
      fireEvent.click(syncDrivesBtn);

      // 1 drives call + 10 members calls + 10 storage calls = 21 calls
      await waitFor(() => {
        expect(postMock).toHaveBeenCalledTimes(21);
      });

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith(
          expect.stringMatching(/50 member sets and 60 storage checks remaining/i),
          expect.objectContaining({ id: "shared-drives-sync" })
        );
      });
    });
  });
});
