import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { APP_DOMAIN } from "@/lib/api-config";


export interface UserFile {
    id: number;
    name: string;
    type: "folder" | "file";
    date: string;
    size: string;
    icon?: any;
    color?: string;
}

export interface UserProfile {
    id?: number;
    name?: string;
    firstName?: string;
    lastName?: string;
    email: string;
    displayEmail?: string;
    workspaceEmail?: string;
    plan: string;
    role: "user" | "distributor";
    referralCode?: string;
    walletBalance?: number;
    workspace?: { status: string; planId?: number; plan?: { name: string } } | null;
    phone?: string;
    country?: string;
    timezone?: string;
    recoveryEmail?: string;
    recoveryPhone?: string;
    hasAdminAccess?: boolean;
    idRenameCount?: number;
    createdAt?: string;
    userRights?: UserRights;
}

export interface UserRights {
    // ── 12 User Operations (from Admin Users dropdown) ──
    canEditProfile?: boolean;
    canRenameId?: boolean;
    canManageAliases?: boolean;
    canSetNewPassword?: boolean;
    canGenerateResetLink?: boolean;
    canManage2FABackupCodes?: boolean;
    canDriveBinRecovery?: boolean;
    canManageSendAs?: boolean;
    canManageSharedDrives?: boolean;
    canSuspendUser?: boolean;
    canForceLogout?: boolean;
    canDeleteUser?: boolean;

    // ── Self-Service & Portal Privileges ──
    canManage2FA?: boolean;
    canChangePassword?: boolean;
    canManageSessions?: boolean;
    canManageForwarding?: boolean;
    canRefreshStorage?: boolean;
    canAccessWorkspaceApps?: boolean;
    canAccessDriveShortcuts?: boolean;
    canManageDomainUsers?: boolean;
    canAccessReferrals?: boolean;
    canEarnCommissions?: boolean;
}

interface UserContextType {
    user: UserProfile;
    files: UserFile[];
    updateUser: (data: Partial<UserProfile>) => void;
    loginAs: (data: Partial<UserProfile>) => void;
    logout: () => void;
    refreshUser: () => Promise<void>;
    addFile: (file: UserFile) => void;
    deleteFile: (id: number) => void;
    renameFile: (id: number, newName: string) => void;
    isLoadingAuth: boolean;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

const DEFAULT_USER: UserProfile = {
    name: "",
    firstName: "",
    lastName: "",
    email: sessionStorage.getItem("wmd_user_email") || "",
    plan: "",
    role: (sessionStorage.getItem("wmd_user_role") as "user" | "distributor") || "user",
};

const getInitialUser = (): UserProfile => {
    try {
        const cached = sessionStorage.getItem("wmd_cached_user");
        if (cached) {
            return { ...DEFAULT_USER, ...JSON.parse(cached) };
        }
    } catch {
        // ignore parse error
    }
    return DEFAULT_USER;
};

export function UserProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<UserProfile>(getInitialUser);
    const [files, setFiles] = useState<UserFile[]>([]);
    const [isLoadingAuth, setIsLoadingAuth] = useState(true);

    const applyMeResponse = (data: any) => {
        const fetchedRole = (data?.user?.role || "user").toLowerCase();
        const isAdmin = fetchedRole === "admin" || fetchedRole === "superadmin";
        if (isAdmin) sessionStorage.setItem("wmd_admin_auth", "true");

        setUser((prev) => {
            const rawEmail = data?.user?.email || prev.email;
            const wsEmail = data?.user?.workspaceEmail || (rawEmail && rawEmail.includes("@webmydrive.com") ? rawEmail : null);
            const next: UserProfile = {
                ...prev,
                id: data?.user?.id ?? prev.id,
                name: data?.user?.name ?? prev.name,
                email: rawEmail,
                displayEmail: data?.user?.displayEmail ?? prev.displayEmail,
                workspaceEmail: wsEmail ?? prev.workspaceEmail,
                role: fetchedRole as any,
                referralCode: data?.user?.referralCode ?? prev.referralCode,
                walletBalance: data?.user?.walletBalance ?? prev.walletBalance,
                workspace: data?.user?.workspace ?? prev.workspace,
                phone: data?.user?.phone ?? prev.phone,
                country: data?.user?.country ?? prev.country,
                timezone: data?.user?.timezone ?? prev.timezone,
                recoveryEmail: data?.user?.recoveryEmail ?? prev.recoveryEmail,
                recoveryPhone: data?.user?.recoveryPhone ?? prev.recoveryPhone,
                hasAdminAccess: Boolean(data?.user?.hasAdminAccess ?? prev.hasAdminAccess),
                createdAt: data?.user?.createdAt ?? prev.createdAt,
                userRights: data?.user?.userRights ?? prev.userRights,
            };
            try {
                sessionStorage.setItem("wmd_cached_user", JSON.stringify(next));
            } catch {
                // ignore storage quota errors
            }
            return next;
        });
    };

    // Full refresh from /auth/me — call this after payments, referrals, etc.
    const refreshUser = useCallback(async () => {
        const token = sessionStorage.getItem("token") || localStorage.getItem("token");
        if (!token) return;
        try {
            const data = await api.get("/auth/me");
            applyMeResponse(data);
        } catch {
            // Token expired or invalid — swallow silently
        }
    }, []);

    // Hydrate on mount
    useEffect(() => {
        const token = sessionStorage.getItem("token") || localStorage.getItem("token");
        if (!token) {
            setIsLoadingAuth(false);
            return;
        }

        api.get("/auth/me")
            .then(applyMeResponse)
            .catch(() => {
                if (token.startsWith("DEMO_")) {
                    const demoEmail = localStorage.getItem("wmd_demo_email") || sessionStorage.getItem("wmd_demo_email") || `demo@${APP_DOMAIN}`;
                    applyMeResponse({
                        user: { id: 999999, email: demoEmail, name: demoEmail.split("@")[0], role: "USER", walletBalance: 0, referralCode: "DEMO123", workspace: { status: "ACTIVE", plan: { name: "Pro" } } }
                    });
                } else if (sessionStorage.getItem("wmd_user_auth") === "true" || sessionStorage.getItem("wmd_admin_auth") === "true") {
                    // Fallback to session data instead of logging out
                    const role = sessionStorage.getItem("wmd_user_role") || "user";
                    const email = sessionStorage.getItem("wmd_user_email") || "";
                    applyMeResponse({
                        user: { email, name: email.split("@")[0], role }
                    });
                } else {
                    localStorage.removeItem("token");
                    sessionStorage.removeItem("token");
                    sessionStorage.removeItem("wmd_user_auth");
                    sessionStorage.removeItem("wmd_admin_auth");
                    setUser(DEFAULT_USER);
                }
            })
            .finally(() => {
                setIsLoadingAuth(false);
            });

        // Refresh wallet/profile every 60 seconds while logged in
        const interval = setInterval(refreshUser, 60000);
        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const updateUser = (data: Partial<UserProfile>) => {
        setUser((prev) => ({ ...prev, ...data }));
        toast.success("Profile updated successfully");
    };

    const loginAs = (data: Partial<UserProfile>) => {
        setUser((prev) => {
            const next = { ...prev, ...data };
            try {
                sessionStorage.setItem("wmd_cached_user", JSON.stringify(next));
            } catch {}
            return next;
        });
        if (data.email) sessionStorage.setItem("wmd_user_email", data.email);
        if (data.role) sessionStorage.setItem("wmd_user_role", data.role);
    };

    const logout = () => {
        setUser(DEFAULT_USER);
        setFiles([]);
        localStorage.removeItem("token");
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("wmd_user_auth");
        sessionStorage.removeItem("wmd_user_email");
        sessionStorage.removeItem("wmd_user_role");
        sessionStorage.removeItem("wmd_admin_auth");
        sessionStorage.removeItem("wmd_cached_user");
        sessionStorage.removeItem("wmd_cached_storage");
        sessionStorage.removeItem("wmd_cached_2fa");
        localStorage.removeItem("wmd_pending_ref");
    };

    const addFile = (file: UserFile) => {
        setFiles((prev) => [file, ...prev]);
        toast.success(`File "${file.name}" uploaded`);
    };

    const deleteFile = (id: number) => {
        setFiles((prev) => prev.filter((f) => f.id !== id));
        toast.success("Item deleted");
    };

    const renameFile = (id: number, newName: string) => {
        setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, name: newName } : f)));
        toast.success("Item renamed");
    };

    return (
        <UserContext.Provider value={{ user, files, updateUser, loginAs, logout, refreshUser, addFile, deleteFile, renameFile, isLoadingAuth }}>
            {children}
        </UserContext.Provider>
    );
}

export function useUser() {
    const context = useContext(UserContext);
    if (context === undefined) {
        throw new Error("useUser must be used within a UserProvider");
    }
    return context;
}
