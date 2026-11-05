import { useState, useEffect, useRef } from "react";
import {
    Copy,
    ArrowRightLeft,
    AtSign,
    CheckCircle2,
    XCircle,
    Loader2,
    RefreshCw,
    HardDrive,
    ExternalLink,
    Star,
    FolderOpen,
    Clock,
    Users2,
    Trash2,
    Mail,
    Video,
    AlertCircle,
    ShieldAlert,
    ShieldCheck,
    FileText,
    FileSpreadsheet,
    Presentation,
    Calendar,
    Contact,
    Image,
    Lock,
    Share2,
    Headset,
    Phone,
    ArrowRight,
} from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import UserLayout from "@/components/user/UserLayout";
import { useUser } from "@/contexts/UserContext";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { APP_DOMAIN, COMPANY_CONFIG } from "@/lib/api-config";
import { cn } from "@/lib/utils";
import UserRenameIdModal from "@/components/user/UserRenameIdModal";
import User2FAModal from "@/components/user/User2FAModal";
import UserReferralShareModal from "@/components/user/UserReferralShareModal";
import { FadeUp, StaggerContainer, StaggerItem } from "@/components/animations";


// ── Helpers ───────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
    if (!bytes) return "0 B";
    const gb = bytes / (1024 ** 3);
    if (gb >= 1) return gb.toFixed(2) + " GB";
    const mb = bytes / (1024 ** 2);
    if (mb >= 1) return mb.toFixed(1) + " MB";
    return (bytes / 1024).toFixed(0) + " KB";
}

function refLink(code: string): string {
    const base = import.meta.env.BASE_URL.replace(/\/$/, ""); // e.g. "/demo1"
    return `${window.location.origin}${base}/ref/${code}`;
}

// ── Google Drive shortcut rows ────────────────────────────────────────────────

const DRIVE_SHORTCUTS = [
    { label: "Recent Files", icon: Clock, href: "https://drive.google.com/drive/recent" },
    { label: "Shared with Me", icon: Users2, href: "https://drive.google.com/drive/shared-with-me" },
    { label: "Starred", icon: Star, href: "https://drive.google.com/drive/starred" },
    { label: "Trash", icon: Trash2, href: "https://drive.google.com/drive/trash" },
];

const APP_SHORTCUTS = [
    {
        label: "Drive",
        desc: "Cloud storage",
        icon: FolderOpen,
        href: "https://drive.google.com/drive/home",
        color: "text-primary",
        bgColor: "bg-primary/10",
        borderColor: "border-primary/20",
    },
    {
        label: "Gmail",
        desc: "Email inbox",
        icon: Mail,
        href: "https://mail.google.com/mail/",
        color: "text-red-500",
        bgColor: "bg-red-500/10",
        borderColor: "border-red-500/20",
    },
    {
        label: "Meet",
        desc: "Video calls",
        icon: Video,
        href: "https://meet.google.com/",
        color: "text-emerald-600",
        bgColor: "bg-emerald-500/10",
        borderColor: "border-emerald-500/20",
    },
    {
        label: "Docs",
        desc: "Word documents",
        icon: FileText,
        href: "https://docs.google.com/document/",
        color: "text-primary",
        bgColor: "bg-primary/10",
        borderColor: "border-primary/20",
    },
    {
        label: "Sheets",
        desc: "Spreadsheets",
        icon: FileSpreadsheet,
        href: "https://docs.google.com/spreadsheets/",
        color: "text-emerald-500",
        bgColor: "bg-emerald-500/10",
        borderColor: "border-emerald-500/20",
    },
    {
        label: "Slides",
        desc: "Presentations",
        icon: Presentation,
        href: "https://docs.google.com/presentation/",
        color: "text-amber-500",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/20",
    },
    {
        label: "Calendar",
        desc: "Schedule & events",
        icon: Calendar,
        href: "https://calendar.google.com/",
        color: "text-brand-magenta",
        bgColor: "bg-brand-magenta/10",
        borderColor: "border-brand-magenta/20",
    },
    {
        label: "Contacts",
        desc: "Address book",
        icon: Contact,
        href: "https://contacts.google.com/",
        color: "text-primary",
        bgColor: "bg-primary/10",
        borderColor: "border-primary/20",
    },
    {
        label: "Photos",
        desc: "Photos & media",
        icon: Image,
        href: "https://photos.google.com/",
        color: "text-rose-500",
        bgColor: "bg-rose-500/10",
        borderColor: "border-rose-500/20",
    },
];

// ── Page ──────────────────────────────────────────────────────────────────────

export default function UserDashboard() {
    const { user } = useUser();

    const rawName = user.name || (user.email ? user.email.split("@")[0] : "User");
    const displayName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    const currentPlanName = user.workspace?.plan?.name ?? "";
    const isHighestPlan = currentPlanName.toLowerCase().includes("enterprise plus");

    // ── WMD ID setup dialog ───────────────────────────────────────────────────
    type IdCheckStatus = "idle" | "checking" | "available" | "taken";
    const [wmdIdInput, setWmdIdInput] = useState("");
    const [idCheckStatus, setIdCheckStatus] = useState<IdCheckStatus>("idle");
    const [idSuggestions, setIdSuggestions] = useState<string[]>([]);
    const [chosenWmdEmail, setChosenWmdEmail] = useState("");
    const [submittingId, setSubmittingId] = useState(false);
    const idCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const needsWmdId = false;

    const normalizeIdInput = (raw: string) =>
        raw.includes("@") ? raw.split("@")[0].toLowerCase().trim() : raw.toLowerCase().trim();

    const checkIdAvailability = async (username: string) => {
        if (!username) { setIdCheckStatus("idle"); setIdSuggestions([]); return; }
        setIdCheckStatus("checking");
        setIdSuggestions([]);
        try {
            const res = await api.get(`/user/check-username?u=${encodeURIComponent(username)}`);
            if (res.available) {
                setIdCheckStatus("available");
                setChosenWmdEmail(res.email);
                setIdSuggestions([]);
            } else {
                setIdCheckStatus("taken");
                setChosenWmdEmail("");
                setIdSuggestions(res.suggestions || []);
            }
        } catch {
            setIdCheckStatus("idle");
        }
    };

    const handleWmdIdChange = (value: string) => {
        const local = normalizeIdInput(value);
        setWmdIdInput(local);
        setIdCheckStatus("idle");
        setChosenWmdEmail("");
        setIdSuggestions([]);
        if (idCheckTimerRef.current) clearTimeout(idCheckTimerRef.current);
        if (!local) return;
        idCheckTimerRef.current = setTimeout(() => checkIdAvailability(local), 600);
    };

    const handleSuggestionSelect = (suggestedEmail: string) => {
        const local = suggestedEmail.split("@")[0];
        setWmdIdInput(local);
        setIdCheckStatus("available");
        setChosenWmdEmail(suggestedEmail);
        setIdSuggestions([]);
    };

    const handleConfirmWmdId = async () => {
        if (!chosenWmdEmail || idCheckStatus !== "available") return;
        setSubmittingId(true);
        try {
            const username = chosenWmdEmail.split("@")[0];
            await api.post("/auth/setup-webmydrive-id", { username });
            toast.success("ID created! Please log in with your new email and password 'Test_1123'.");
            localStorage.removeItem("token");
            sessionStorage.removeItem("token");
            sessionStorage.removeItem("wmd_user_auth");
            sessionStorage.removeItem("wmd_user_email");
            setTimeout(() => { window.location.href = `${import.meta.env.BASE_URL}login`; }, 2000);
        } catch (e: any) {
            toast.error(e.message || "Failed to set up ID");
            setSubmittingId(false);
        }
    };

    // ── Storage ───────────────────────────────────────────────────────────────
    type StorageData = {
        used: number;
        totalUsed?: number;
        myDriveUsed?: number;
        sharedDrivesStorage?: number;
        sharedDrivesCount?: number;
        limit: number;
        source?: string;
        breakdown?: { drive: number; driveTrash: number; mail: number };
    };
    const [storageData, setStorageData] = useState<StorageData | null>(() => {
        try {
            const cached = sessionStorage.getItem("wmd_cached_storage");
            return cached ? JSON.parse(cached) : null;
        } catch {
            return null;
        }
    });
    const [storageLoading, setStorageLoading] = useState<boolean>(() => !sessionStorage.getItem("wmd_cached_storage"));

    // ── Refresh ───────────────────────────────────────────────────────────────
    const REFRESH_LIMIT = 3;
    const [refreshCount, setRefreshCount] = useState<number | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    // ── 2FA Status ────────────────────────────────────────────────────────────
    const [twoFAEnabled, setTwoFAEnabled] = useState<boolean | null>(() => {
        try {
            const cached = sessionStorage.getItem("wmd_cached_2fa");
            if (cached !== null) return JSON.parse(cached);
        } catch { }
        return null;
    });
    const [twoFAProvisioned, setTwoFAProvisioned] = useState(true);

    // ── Shared Modals ──────────────────────────────────────────────────────────
    const [show2FAModal, setShow2FAModal] = useState(false);
    const [showReferralModal, setShowReferralModal] = useState(false);
    const [showRenameModal, setShowRenameModal] = useState(false);
    const [showSupportModal, setShowSupportModal] = useState(false);

    useEffect(() => {
        // Load storage independently so it never waits on 2FA check
        api.get("/user/storage")
            .then((storage) => {
                setStorageData(storage);
                try {
                    sessionStorage.setItem("wmd_cached_storage", JSON.stringify(storage));
                } catch { }
            })
            .catch(() => {
                setStorageData((prev) => prev ?? { used: 0, limit: 0 });
            })
            .finally(() => {
                setStorageLoading(false);
            });

        // Load 2FA status independently
        api.get("/user/workspace-security")
            .then((security) => {
                setTwoFAProvisioned(security.provisioned ?? true);
                const enabled = security.twoFAEnabled ?? false;
                setTwoFAEnabled(enabled);
                try {
                    sessionStorage.setItem("wmd_cached_2fa", JSON.stringify(enabled));
                } catch { }
            })
            .catch(() => {
                setTwoFAProvisioned(true);
            });

        // Load cached refresh count from sessionStorage
        const cached = sessionStorage.getItem("wmd_refresh_count");
        if (cached !== null) setRefreshCount(parseInt(cached, 10));
        else setRefreshCount(0);
    }, []);

    async function handleRefresh() {
        if (refreshing) return;
        setRefreshing(true);
        try {
            const res = await api.post("/user/refresh-workspace-data", {});
            setRefreshCount(res.refreshCount);
            sessionStorage.setItem("wmd_refresh_count", String(res.refreshCount));
            if (res.storage) {
                setStorageData(prev => ({ ...prev, ...res.storage }));
                toast.success("Storage data refreshed.");
            } else {
                toast.info("Workspace data refreshed (storage not available yet).");
            }
        } catch (err: any) {
            if (err.status === 429 || err.message?.includes("limit")) {
                setRefreshCount(REFRESH_LIMIT);
                sessionStorage.setItem("wmd_refresh_count", String(REFRESH_LIMIT));
                toast.error("Refresh limit reached (3/day). Try again tomorrow.");
            } else {
                toast.error(err.message || "Refresh failed");
            }
        } finally {
            setRefreshing(false);
        }
    }

    const refreshUsed = refreshCount ?? 0;
    const refreshDisabled = refreshUsed >= REFRESH_LIMIT || refreshing;

    // ── Referral ──────────────────────────────────────────────────────────────
    const [referralData, setReferralData] = useState<any>(null);

    useEffect(() => {
        api.get("/referral/dashboard")
            .then(data => setReferralData(data))
            .catch(console.error);
    }, []);

    // Storage display
    const usedBytes = storageData?.used ?? 0;
    const limitBytes = storageData?.limit ?? 0;
    const pct = limitBytes > 0 ? Math.min((usedBytes / limitBytes) * 100, 100) : 0;

    return (
        <>
            <UserLayout>
                <div className="space-y-6 max-w-7xl mx-auto">

                    {/* Welcome Banner */}
                    <FadeUp threshold="top 95%" className="relative overflow-hidden rounded-2xl p-6 md:p-8 text-white shadow-sm bg-gradient-to-br from-primary via-primary to-brand-magenta">
                        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h1 className="text-2xl md:text-3xl font-bold tracking-tight mb-2">Welcome back, {displayName}!</h1>
                                <p className="text-white/85 mb-6 max-w-lg">
                                    Your WebMyDrive workspace is ready. Manage your files and plan below.
                                </p>
                                <div className="flex gap-3 flex-wrap">
                                    {!isHighestPlan && (
                                        <Link to="/user/plans" className="bg-white text-[#0b8fb8] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-white/90 transition-colors shadow-xs">
                                            Upgrade Plan
                                        </Link>
                                    )}
                                    <a
                                        href="https://drive.google.com/drive/home"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="bg-primary-dim text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary-dim transition-colors border border-primary flex items-center gap-1.5"
                                    >
                                        Open Drive <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                </div>
                            </div>
                            {/* Refresh button */}
                            <div className="shrink-0 flex flex-col items-end gap-1">
                                {(user.userRights?.canRefreshStorage === false) ? (
                                    <button
                                        disabled
                                        title="Live storage refresh has been disabled by your administrator"
                                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border bg-primary-dim/40 border-primary/30 text-primary-glow/60 cursor-not-allowed"
                                    >
                                        <Lock className="w-3.5 h-3.5" />
                                        Refresh Disabled
                                    </button>
                                ) : (
                                    <button
                                        onClick={handleRefresh}
                                        disabled={refreshDisabled}
                                        title={refreshDisabled && !refreshing ? "Daily refresh limit reached" : "Refresh workspace storage data"}
                                        className={[
                                            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors",
                                            refreshDisabled && !refreshing
                                                ? "bg-primary-dim/50 border-primary/40 text-primary-glow cursor-not-allowed"
                                                : "bg-primary-dim border-primary text-white hover:bg-primary-dim",
                                        ].join(" ")}
                                    >
                                        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                                        {refreshing ? "Refreshing…" : `Refresh (${refreshUsed}/${REFRESH_LIMIT})`}
                                    </button>
                                )}
                                {refreshUsed >= REFRESH_LIMIT && (user.userRights?.canRefreshStorage !== false) && (
                                    <p className="text-[10px] text-primary-glow">Resets in 24 hrs</p>
                                )}
                            </div>
                        </div>
                    </FadeUp>

                    {/* Storage limit alert banner if >= 85% or >= 100% */}
                    {!storageLoading && limitBytes > 0 && pct >= 85 && (
                        <div className={cn(
                            "rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm",
                            pct >= 100
                                ? "bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-400"
                                : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400"
                        )}>
                            <div className="flex items-center gap-3">
                                <AlertCircle className="w-5 h-5 shrink-0" />
                                <div>
                                    <p className="font-semibold">
                                        {pct >= 100 ? "Storage Plan Quota Reached (100% Full)" : `Storage Plan Almost Full (${pct.toFixed(1)}% Used)`}
                                    </p>
                                    <p className="text-xs opacity-90">
                                        {pct >= 100
                                            ? "You have used your total plan quota. Uploading new files or receiving attachments may fail until you upgrade or clean up."
                                            : "You are approaching your plan storage limit. Consider upgrading your plan or removing unnecessary files."}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <Link
                                    to="/user/plans"
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-white hover:bg-primary/90 transition-colors"
                                >
                                    Upgrade Plan
                                </Link>
                                <a
                                    href="https://drive.google.com/drive/quota"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-current hover:bg-current/10 transition-colors flex items-center gap-1"
                                >
                                    Clean Up <ExternalLink className="w-3 h-3" />
                                </a>
                            </div>
                        </div>
                    )}

                    {/* Quick Stats with Staggered Entrance */}
                    <StaggerContainer stagger={0.08} threshold="top 90%" className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {/* Storage Used — real data */}
                        <StaggerItem className="h-full">
                            <Card className="border-border/70 rounded-2xl shadow-sm hover:shadow-md transition-shadow h-full">
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                    <CardTitle className="text-sm font-medium text-muted-foreground">Total Storage Used</CardTitle>
                                    <HardDrive className="h-4 w-4 text-brand-magenta" />
                                </CardHeader>
                                <CardContent>
                                    <div className="text-2xl font-bold text-foreground flex items-center gap-2">
                                        {storageLoading && !storageData ? (
                                            <span className="text-muted-foreground text-base font-medium flex items-center gap-2">
                                                <Loader2 className="w-4 h-4 animate-spin" /> Loading...
                                            </span>
                                        ) : (
                                            formatBytes(usedBytes)
                                        )}
                                    </div>
                                    <Progress value={pct} className="h-2 mt-3 bg-surface-3 [&>div]:bg-brand-magenta" />
                                    <div className="flex items-center justify-between mt-2">
                                        <p className="text-xs text-muted-foreground">Total: {formatBytes(usedBytes)} of {limitBytes > 0 ? formatBytes(limitBytes) : "500.00 GB"}</p>
                                        <a
                                            href="https://drive.google.com/drive/quota"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-xs text-primary flex items-center gap-0.5 hover:underline"
                                        >
                                            View in Drive <ExternalLink className="w-3 h-3" />
                                        </a>
                                    </div>
                                    {((storageData?.sharedDrivesStorage ?? 0) > 0 || (storageData?.myDriveUsed ?? 0) > 0) && (
                                        <div className="mt-2.5 pt-2 border-t border-border/50 flex items-center justify-between text-[11px] text-muted-foreground">
                                            <span>My Drive: <strong className="text-foreground">{formatBytes(storageData?.myDriveUsed ?? usedBytes)}</strong></span>
                                            <span>Shared: <strong className="text-foreground">{formatBytes(storageData?.sharedDrivesStorage ?? 0)}</strong> {storageData?.sharedDrivesCount ? `(${storageData.sharedDrivesCount} drives)` : ""}</span>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </StaggerItem>

                        {/* 2FA Security card */}
                        <StaggerItem className="h-full">
                            <div onClick={() => twoFAProvisioned && setShow2FAModal(true)} className="block group cursor-pointer h-full select-none">
                                <Card className={cn(
                                    "rounded-2xl shadow-sm hover:shadow-md transition-all h-full",
                                    twoFAEnabled === false
                                        ? "border-brand-orange/40 dark:border-brand-orange/40 bg-brand-orange/10 dark:bg-brand-orange/10"
                                        : twoFAEnabled === true
                                            ? "border-emerald-400/50 dark:border-emerald-600/40 bg-emerald-50/50 dark:bg-emerald-950/20"
                                            : "border-border/70"
                                )}>
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                        <CardTitle className="text-sm font-medium text-foreground">2-Step Verification</CardTitle>
                                        {twoFAEnabled === true ? (
                                            <ShieldCheck className="h-4 w-4 text-emerald-500" />
                                        ) : (
                                            <ShieldAlert className="h-4 w-4 text-brand-orange" />
                                        )}
                                    </CardHeader>
                                    <CardContent>
                                        <p className="text-sm font-bold flex items-center gap-1">
                                            {twoFAEnabled === true ? (
                                                <span className="text-emerald-700 dark:text-emerald-400">Protected</span>
                                            ) : twoFAEnabled === false ? (
                                                <span className="text-brand-orange dark:text-brand-orange">Not Enabled</span>
                                            ) : (
                                                <span className="text-muted-foreground">Checking...</span>
                                            )}
                                        </p>
                                        <p className="text-xs text-muted-foreground mt-1">
                                            {twoFAEnabled === true
                                                ? "2-Step Verification is active. Tap to view backup codes or manage →"
                                                : "Account at risk. Tap to configure 2FA safeguards →"}
                                        </p>
                                    </CardContent>
                                </Card>
                            </div>
                        </StaggerItem>

                        {/* 3rd card: Link Your Account */}
                        <StaggerItem className="h-full">
                            <div onClick={() => setShowSupportModal(true)} className="block group h-full">
                                <Card className="border-border/70 rounded-2xl shadow-sm hover:shadow-md transition-all h-full cursor-pointer group-hover:border-primary/60">
                                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                        <CardTitle className="text-sm font-medium text-muted-foreground">Link Your Account</CardTitle>
                                        <ArrowRightLeft className="h-4 w-4 text-primary" />
                                    </CardHeader>
                                    <CardContent>
                                        <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors flex items-center gap-1">
                                            Do you need to link or migrate your account?
                                        </p>
                                        <p className="text-xs text-primary font-semibold mt-1.5 flex items-center gap-1 group-hover:underline">
                                            Contact Support <ArrowRight className="w-3 h-3" />
                                        </p>
                                    </CardContent>
                                </Card>
                            </div>
                        </StaggerItem>
                    </StaggerContainer>

                    {/* Drive Quick Access + Google Apps */}
                    {((user.userRights?.canAccessDriveShortcuts !== false) || (user.userRights?.canAccessWorkspaceApps !== false)) && (
                        <FadeUp threshold="top 90%" className={`grid grid-cols-1 ${(user.userRights?.canAccessDriveShortcuts !== false) && (user.userRights?.canAccessWorkspaceApps !== false) ? 'lg:grid-cols-2' : ''} gap-6`}>
                            {/* Drive shortcuts */}
                            {(user.userRights?.canAccessDriveShortcuts !== false) && (
                                <Card className="border-border/70 rounded-2xl shadow-sm">
                                    <CardHeader>
                                        <CardTitle className="text-lg flex items-center gap-2">
                                            <FolderOpen className="w-4 h-4 text-primary" /> Drive Quick Access
                                        </CardTitle>
                                        <CardDescription>Jump directly to sections of your Drive</CardDescription>
                                    </CardHeader>
                                    <CardContent className="p-0">
                                        <div className="divide-y divide-border">
                                            {DRIVE_SHORTCUTS.map(item => (
                                                <a
                                                    key={item.label}
                                                    href={item.href}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex items-center gap-4 px-6 py-3.5 hover:bg-surface-2 transition-colors group"
                                                >
                                                    <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                                        <item.icon className="w-4 h-4 text-primary" />
                                                    </div>
                                                    <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors flex-1">
                                                        {item.label}
                                                    </p>
                                                    <ExternalLink className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                                                </a>
                                            ))}
                                        </div>
                                    </CardContent>
                                </Card>
                            )}

                            {/* Google Apps shortcuts */}
                            {(user.userRights?.canAccessWorkspaceApps !== false) && (
                                <Card className="border-border/70 rounded-2xl shadow-sm flex flex-col justify-between">
                                    <CardHeader className="pb-3">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <CardTitle className="text-lg">Workspace Apps</CardTitle>
                                                <CardDescription>Access your Workspace applications</CardDescription>
                                            </div>
                                            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                                                9 Apps
                                            </span>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="p-4 pt-1 flex-1">
                                        <div className="grid grid-cols-3 gap-2.5">
                                            {APP_SHORTCUTS.map(item => (
                                                <a
                                                    key={item.label}
                                                    href={item.href}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="group flex flex-col items-center justify-center p-3 rounded-xl border border-border/70 bg-card hover:bg-surface-2 hover:border-primary/40 hover:shadow-xs transition-all duration-200 text-center relative"
                                                    title={item.label}
                                                >
                                                    <div className={`w-10 h-10 rounded-xl ${item.bgColor} ${item.borderColor} border flex items-center justify-center shrink-0 mb-2 transition-transform duration-200 group-hover:scale-110 shadow-2xs`}>
                                                        <item.icon className={`w-5 h-5 ${item.color}`} />
                                                    </div>
                                                    <p className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors leading-tight line-clamp-1 w-full">
                                                        {item.label}
                                                    </p>
                                                    <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1 opacity-75">
                                                        {item.desc}
                                                    </p>
                                                </a>
                                            ))}
                                        </div>
                                    </CardContent>
                                    <div className="px-5 py-3 border-t border-border bg-muted/20 flex items-center justify-between mt-auto">
                                        <a
                                            href="https://workspace.google.com/dashboard"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-xs text-muted-foreground hover:text-primary flex items-center gap-1.5 transition-colors font-medium"
                                        >
                                            All Workspace Apps <ExternalLink className="w-3 h-3" />
                                        </a>
                                        <span className="text-[11px] text-muted-foreground">Opens in new tab</span>
                                    </div>
                                </Card>
                            )}
                        </FadeUp>
                    )}

                    {/* Referral Section */}
                    {(user.userRights?.canAccessReferrals !== false) && (
                        <Card className="border-border/70 rounded-2xl shadow-sm mt-2">
                            <CardHeader>
                                <CardTitle className="text-xl text-foreground flex items-center gap-2">
                                    <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                                    My Referrals
                                </CardTitle>
                                <CardDescription>Earn credits towards your renewal for every friend you refer</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="mb-4">
                                    <p className="text-sm font-medium text-foreground mb-2">Your Referral Link:</p>
                                    <div className="flex items-center gap-2 bg-surface-2 border border-border rounded-md py-2 px-3">
                                        <span className="text-sm font-mono text-muted-foreground flex-1 truncate">
                                            {user?.referralCode ? refLink(user.referralCode) : "—"}
                                        </span>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 py-0 px-2 text-muted-foreground hover:text-foreground hover:bg-surface-3"
                                            onClick={() => {
                                                if (!user?.referralCode) return;
                                                navigator.clipboard.writeText(refLink(user.referralCode!));
                                                toast.success("Referral link copied to clipboard!");
                                            }}
                                        >
                                            <Copy className="w-4 h-4" />
                                        </Button>
                                    </div>
                                </div>

                                {referralData && referralData.totalReferrals > 0 ? (
                                    <div className="py-4 flex gap-6 text-foreground border-t border-border">
                                        <div>
                                            <div className="text-xl font-bold">{referralData.totalReferrals}</div>
                                            <div className="text-xs text-muted-foreground">Total Referrals</div>
                                        </div>
                                        <div>
                                            <div className="text-xl font-bold text-green-600">₹{referralData.creditBalance?.toLocaleString() || 0}</div>
                                            <div className="text-xs text-muted-foreground">Wallet Balance</div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-sm text-muted-foreground py-4 border-t border-border">
                                        No referrals yet. Share your code with friends to start earning!
                                    </div>
                                )}

                                <div className="flex justify-end gap-3 mt-2 border-t border-border pt-4">
                                    <Link to="/user/referrals">
                                        <Button variant="outline" className="border-border text-foreground hover:bg-surface-2">
                                            View Referral History
                                        </Button>
                                    </Link>
                                    <Button
                                        variant="outline"
                                        className="gap-2 border-border"
                                        onClick={() => {
                                            if (!user?.referralCode) return;
                                            navigator.clipboard.writeText(refLink(user.referralCode!));
                                            toast.success("Referral link copied! Share it with a friend.");
                                        }}
                                    >
                                        <Copy className="w-4 h-4" /> Copy Link
                                    </Button>
                                    <Button
                                        className="bg-primary hover:bg-primary-dim gap-2"
                                        onClick={() => setShowReferralModal(true)}
                                    >
                                        <Share2 className="w-4 h-4" /> Share &amp; Earn
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* WMD ID setup dialog */}
                <Dialog open={!!needsWmdId} onOpenChange={() => { }}>
                    <DialogContent className="sm:max-w-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 border-gray-200 dark:border-slate-800 shadow-xl [&>button]:hidden">
                        <DialogHeader>
                            <div className="w-12 h-12 rounded-2xl bg-[#1fb6ff] flex items-center justify-center mb-2 mx-auto">
                                <AtSign className="w-6 h-6 text-white" />
                            </div>
                            <DialogTitle className="text-center text-xl text-gray-900 dark:text-slate-100">
                                Choose your @{APP_DOMAIN} ID
                            </DialogTitle>
                            <DialogDescription className="text-center text-gray-500 dark:text-slate-400">
                                Pick your unique WebMyDrive account ID.
                                <br />
                                <span className="text-xs mt-2 block text-gray-400 dark:text-slate-500">
                                    This will be your <code className="text-[#1fb6ff]">username@{APP_DOMAIN}</code> address.
                                </span>
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex flex-col gap-4 py-4 w-full">
                            <div className="flex rounded-lg border border-gray-300 dark:border-slate-700 overflow-hidden focus-within:ring-2 focus-within:ring-[#1fb6ff]/50 focus-within:border-[#1fb6ff] transition-all">
                                <input
                                    autoFocus
                                    value={wmdIdInput}
                                    onChange={(e) => handleWmdIdChange(e.target.value)}
                                    placeholder="yourname"
                                    className="flex-1 min-w-0 h-11 px-3 py-2 outline-none text-gray-900 dark:text-slate-100 placeholder:text-gray-400 dark:placeholder:text-slate-500 border-none bg-transparent"
                                />
                                <div className="flex items-center px-3 bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-slate-400 text-sm border-l border-gray-200 dark:border-slate-700">
                                    @{APP_DOMAIN}
                                </div>
                                <div className="flex items-center pr-3 bg-gray-50 dark:bg-slate-800">
                                    {idCheckStatus === "checking" && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
                                    {idCheckStatus === "available" && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                                    {idCheckStatus === "taken" && <XCircle className="w-4 h-4 text-red-500" />}
                                </div>
                            </div>

                            {idCheckStatus === "available" && (
                                <p className="text-emerald-600 text-xs flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <strong className="font-semibold">{chosenWmdEmail}</strong> is available!
                                </p>
                            )}
                            {idCheckStatus === "taken" && (
                                <div className="space-y-2">
                                    <p className="text-red-500 text-xs flex items-center gap-1">
                                        <XCircle className="w-3.5 h-3.5" />
                                        <strong className="font-semibold">{wmdIdInput}@{APP_DOMAIN}</strong> is taken.
                                    </p>
                                    {idSuggestions.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {idSuggestions.map((s) => (
                                                <button
                                                    key={s}
                                                    onClick={() => handleSuggestionSelect(s)}
                                                    className="text-[11px] px-2.5 py-1 rounded-full bg-primary/10 text-[#1fb6ff] hover:bg-primary/10 transition-colors border border-primary/10 font-medium"
                                                >
                                                    {s.split("@")[0]}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            <Button
                                onClick={handleConfirmWmdId}
                                disabled={idCheckStatus !== "available" || submittingId}
                                className="w-full bg-[#1fb6ff] hover:bg-[#1fa0df] text-white shadow-sm mt-2"
                            >
                                {submittingId ? (
                                    <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Creating ID...</>
                                ) : (
                                    "Confirm ID & Continue"
                                )}
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>

                {/* Shared User Action Modals */}
                <User2FAModal open={show2FAModal} onOpenChange={setShow2FAModal} />
                <UserReferralShareModal
                    open={showReferralModal}
                    onOpenChange={setShowReferralModal}
                    creditBalance={referralData?.creditBalance || 0}
                    totalReferrals={referralData?.totalReferrals || 0}
                />
                <UserRenameIdModal
                    open={showRenameModal}
                    onOpenChange={setShowRenameModal}
                />

                {/* Contact Support Dialog for Link / Migrate Account */}
                <Dialog open={showSupportModal} onOpenChange={setShowSupportModal}>
                    <DialogContent className="sm:max-w-md bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                        <DialogHeader>
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0 border border-blue-500/20">
                                    <Headset className="w-5 h-5" />
                                </div>
                                <div>
                                    <DialogTitle className="text-lg font-bold text-foreground">Contact Support</DialogTitle>
                                    <DialogDescription className="text-xs text-muted-foreground">
                                        Assisted Account Linking & Migration
                                    </DialogDescription>
                                </div>
                            </div>
                        </DialogHeader>

                        <div className="space-y-4 py-2">
                            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                                To securely link your existing account or transfer data with zero downtime, our dedicated support engineering team handles the process directly for you.
                            </p>

                            <div className="space-y-2.5">
                                {/* WhatsApp */}
                                <a
                                    href={COMPANY_CONFIG.whatsappUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center justify-between p-3 rounded-xl border border-emerald-500/20 bg-emerald-50/60 dark:bg-emerald-950/20 hover:bg-emerald-100/60 transition-colors group"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 flex items-center justify-center text-sm font-bold">
                                            💬
                                        </div>
                                        <div>
                                            <p className="text-xs font-bold text-foreground">Chat on WhatsApp</p>
                                            <p className="text-[11px] text-muted-foreground">{COMPANY_CONFIG.phone}</p>
                                        </div>
                                    </div>
                                    <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                                        Chat Now <ExternalLink className="w-3 h-3" />
                                    </span>
                                </a>

                                {/* Phone Call */}
                                <a
                                    href={`tel:${COMPANY_CONFIG.phoneRaw}`}
                                    className="flex items-center justify-between p-3 rounded-xl border border-blue-500/20 bg-blue-50/60 dark:bg-blue-950/20 hover:bg-blue-100/60 transition-colors group"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-blue-500/15 text-blue-600 flex items-center justify-center text-sm font-bold">
                                            📞
                                        </div>
                                        <div>
                                            <p className="text-xs font-bold text-foreground">Call Support Hotline</p>
                                            <p className="text-[11px] text-muted-foreground">{COMPANY_CONFIG.phone}</p>
                                        </div>
                                    </div>
                                    <span className="text-xs font-semibold text-blue-600 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                                        Call Now <Phone className="w-3 h-3" />
                                    </span>
                                </a>

                                {/* Email Support */}
                                <a
                                    href={`mailto:${COMPANY_CONFIG.supportEmail}?subject=Assisted%20Account%20Linking%20/%20Migration%20Request`}
                                    className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface-1 hover:bg-surface-2 transition-colors group"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-sm font-bold">
                                            ✉️
                                        </div>
                                        <div>
                                            <p className="text-xs font-bold text-foreground">Email Support Desk</p>
                                            <p className="text-[11px] text-muted-foreground">{COMPANY_CONFIG.supportEmail}</p>
                                        </div>
                                    </div>
                                    <span className="text-xs font-semibold text-primary flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                                        Send Email <Mail className="w-3 h-3" />
                                    </span>
                                </a>
                            </div>

                            <div className="p-2.5 rounded-lg bg-muted/60 text-[11px] text-muted-foreground text-center">
                                Operating Hours: Monday – Friday, 9:30 AM to 6:30 PM IST
                            </div>
                        </div>
                    </DialogContent>
                </Dialog>
            </UserLayout>
        </>
    );
}
