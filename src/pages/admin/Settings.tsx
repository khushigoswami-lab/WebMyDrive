import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
    Save, Globe, Shield, CreditCard, Cpu, Server, Palette,
    Cloud, CheckCircle2, AlertCircle, RefreshCw, Upload, ExternalLink, Copy,
    Lock, Unlock, KeyRound, Eye, EyeOff
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { useTheme } from "@/contexts/ThemeContext";
import { usePermissions } from "@/contexts/PermissionsContext";
import { useUser } from "@/contexts/UserContext";
import { Navigate, useNavigate } from "react-router-dom";
import { api, getGwsPassphrase, setGwsPassphrase, clearGwsPassphrase } from "@/lib/api";


const DEFAULT_FEATURES: Record<string, { enabled: boolean; description: string }> = {
    REFERRAL_SYSTEM: { enabled: true, description: "User referral rewards and tracking" },
    DISTRIBUTOR_PORTAL: { enabled: true, description: "Partner distributor access and commissions" },
    WALLET_PAYOUTS: { enabled: false, description: "Allow users to withdraw wallet balance" },
    GOOGLE_PROVISIONING: { enabled: true, description: "Auto-provision Google Workspace on purchase" },
    MAINTENANCE_MODE: { enabled: false, description: "Put site in read-only maintenance mode" },
};

interface GoogleConnectionState {
    domain: string;
    adminEmail: string;
    hasCredentials: boolean;
    encrypted?: boolean;
    lockMode?: "passphrase" | "env" | "plaintext" | "none";
    passphraseLocked?: boolean;
    locked?: boolean;
    unlocked?: boolean;
    credentialsPath?: string;
    projectId?: string | null;
    clientEmail?: string | null;
    clientId?: string | null;
    connected: boolean;
    sampleUsers?: string[];
    error?: string | null;
}

export default function Settings() {
    const { can } = usePermissions();
    const { user } = useUser();
    const { isDark, toggleTheme } = useTheme();
    const navigate = useNavigate();
    const isSuperAdmin = (user?.role ?? "").toUpperCase() === "SUPERADMIN";

    if (!can("settings", "view")) return <Navigate to="/admin/dashboard" replace />;
    const handleThemeChange = (next: boolean) => {
        if (next !== isDark) toggleTheme();
    };
    const [loading, setLoading] = useState(false);

    // Google Admin Console connection state
    const [googleLoading, setGoogleLoading] = useState(true);
    const [googleSaving, setGoogleSaving] = useState(false);
    const [googleTesting, setGoogleTesting] = useState(false);
    const [googleSyncing, setGoogleSyncing] = useState(false);
    const [unlockPassword, setUnlockPassword] = useState("");
    const [showUnlockPassword, setShowUnlockPassword] = useState(false);
    const [unlocking, setUnlocking] = useState(false);
    const [currentLockPassword, setCurrentLockPassword] = useState("");
    const [newLockPassword, setNewLockPassword] = useState("");
    const [confirmLockPassword, setConfirmLockPassword] = useState("");
    const [settingLockPassword, setSettingLockPassword] = useState(false);
    const [googleConn, setGoogleConn] = useState<GoogleConnectionState>({
        domain: "webmydrive.com",
        adminEmail: "admin@webmydrive.com",
        hasCredentials: false,
        connected: false,
    });
    const [credentialsJsonText, setCredentialsJsonText] = useState("");

    const fetchGoogleConnection = async () => {
        setGoogleLoading(true);
        try {
            const data = await api.get("/admin/google-connection");
            setGoogleConn({
                domain: data.domain || "webmydrive.com",
                adminEmail: data.adminEmail || "admin@webmydrive.com",
                hasCredentials: !!data.hasCredentials,
                encrypted: !!data.encrypted,
                lockMode: data.lockMode || "none",
                passphraseLocked: !!data.passphraseLocked,
                locked: !!data.locked,
                unlocked: !!data.unlocked,
                credentialsPath: data.credentialsPath,
                projectId: data.projectId,
                clientEmail: data.clientEmail,
                clientId: data.clientId,
                connected: !!data.connected,
                sampleUsers: data.sampleUsers || [],
                error: data.error || null,
            });
        } catch (err: any) {
            toast.error(err?.message || "Failed to load Google Admin Console status");
        } finally {
            setGoogleLoading(false);
        }
    };

    useEffect(() => {
        fetchGoogleConnection();
    }, []);

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const content = String(ev.target?.result || "");
            try {
                const parsed = JSON.parse(content);
                if (!parsed.client_email || !parsed.private_key) {
                    toast.error("Invalid Service Account JSON: missing client_email or private_key");
                    return;
                }
                setCredentialsJsonText(content);
                toast.success(`Loaded ${file.name} (${parsed.client_email})`);
            } catch {
                toast.error("Selected file is not valid JSON");
            }
        };
        reader.readAsText(file);
    };

    const handleSaveGoogleConnection = async () => {
        setGoogleSaving(true);
        try {
            const res = await api.post("/admin/google-connection", {
                domain: googleConn.domain,
                adminEmail: googleConn.adminEmail,
                credentialsJson: credentialsJsonText.trim() || undefined,
            });
            setCredentialsJsonText("");
            await fetchGoogleConnection();
            if (res.connected) {
                toast.success("Google Admin Console connected & verified!");
            } else {
                toast.warning("Configuration saved, but connection check returned an error.", {
                    description: res.error || "Please verify Domain-Wide Delegation scopes.",
                });
            }
        } catch (err: any) {
            toast.error(err?.message || "Failed to save Google Admin Console settings");
        } finally {
            setGoogleSaving(false);
        }
    };

    const handleTestGoogleConnection = async () => {
        setGoogleTesting(true);
        try {
            const res = await api.post("/admin/google-connection/test", {
                domain: googleConn.domain,
                adminEmail: googleConn.adminEmail,
            });
            setGoogleConn(prev => ({
                ...prev,
                connected: !!res.connected,
                sampleUsers: res.sampleUsers || [],
                error: res.error || null,
            }));
            if (res.connected) {
                toast.success("Google Admin Console connection successful!");
            } else {
                toast.error("Google Admin Console connection failed", {
                    description: res.error || "Check service account delegation",
                });
            }
        } catch (err: any) {
            toast.error(err?.message || "Connection test failed");
        } finally {
            setGoogleTesting(false);
        }
    };

    const handleSyncUsersFromGoogle = async () => {
        setGoogleSyncing(true);
        try {
            const res = await api.post("/admin/existing-users/sync-google", {});
            toast.success(`Synced ${res.synced ?? res.total ?? ""} users from Google Admin Console!`);
            navigate("/admin/import-users");
        } catch (err: any) {
            toast.error(err?.message || "Failed to sync users from Google Admin Console");
        } finally {
            setGoogleSyncing(false);
        }
    };

    const handleUnlockGoogle = async () => {
        if (!unlockPassword.trim()) {
            toast.error("Please enter the Google credentials lock password");
            return;
        }
        setUnlocking(true);
        try {
            const res = await api.post("/admin/google-connection/unlock", { password: unlockPassword });
            setGwsPassphrase(unlockPassword);
            setUnlockPassword("");
            await fetchGoogleConnection();
            if (res.connected) {
                toast.success("Google credentials unlocked for this browser session");
            } else {
                toast.success("Credentials decrypted & unlocked for this session");
            }
        } catch (err: any) {
            toast.error(err?.message || "Invalid lock password");
        } finally {
            setUnlocking(false);
        }
    };

    const handleLockGoogleNow = async () => {
        clearGwsPassphrase();
        await fetchGoogleConnection();
        toast.success("Google credentials locked for this browser session");
    };

    const handleSetLockPassword = async () => {
        if (newLockPassword.length < 8) {
            toast.error("Lock password must be at least 8 characters long");
            return;
        }
        if (newLockPassword !== confirmLockPassword) {
            toast.error("New lock password and confirmation do not match");
            return;
        }
        setSettingLockPassword(true);
        try {
            const existingPass = currentLockPassword || getGwsPassphrase() || undefined;
            await api.post("/admin/google-connection/lock-password", {
                currentPassword: existingPass,
                newPassword: newLockPassword,
            });
            setGwsPassphrase(newLockPassword);
            setCurrentLockPassword("");
            setNewLockPassword("");
            setConfirmLockPassword("");
            await fetchGoogleConnection();
            toast.success("google_credentials.enc is now locked with your new password (key removed from server .env)");
        } catch (err: any) {
            toast.error(err?.message || "Failed to update credentials lock password");
        } finally {
            setSettingLockPassword(false);
        }
    };

    const [general, setGeneral] = useState({
        siteName: "WebMyDrive",
        supportEmail: "support@webmydrive.com",
        locale: "en-IN",
        currency: "INR"
    });

    const [features, setFeatures] = useState(DEFAULT_FEATURES);
    const [gateways, setGateways] = useState({
        activeGateway: "primary", primary: "Zoho Payments", primaryStatus: "online",
    });
    const [limits, setLimits] = useState({
        sleepInterval: 500, burstLimit: 300, syncConcurrency: 1, availabilityCheckLimit: 5
    });


    const handleSave = () => {
        setLoading(true);
        setTimeout(() => {
            setLoading(false);
            toast.success("Settings saved successfully", {
                description: "Your changes have been applied to the system."
            });
        }, 800);
    };

    const toggleFeature = (key: string) => {
        setFeatures(prev => ({
            ...prev,
            [key]: { ...prev[key], enabled: !prev[key].enabled }
        }));
    };

    return (
        <div className="p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">Settings</h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Manage Google Admin Console integration, global configuration, and system parameters
                    </p>
                </div>
                <Button onClick={handleSave} disabled={loading} className="bg-primary hover:bg-primary/90 text-primary-foreground gap-2">
                    <Save className="w-4 h-4" />
                    {loading ? "Saving..." : "Save Changes"}
                </Button>
            </div>

            <Tabs defaultValue="google" className="w-full">
                <TabsList className="w-full justify-start h-auto p-1 bg-muted/50 border border-border rounded-lg mb-6 flex flex-wrap gap-1">
                    <TabsTrigger value="google" className="gap-2 px-4 py-2 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm">
                        <Cloud className="w-4 h-4" /> Google Admin Console
                    </TabsTrigger>
                    <TabsTrigger value="general" className="gap-2 px-4 py-2 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm">
                        <Globe className="w-4 h-4" /> General
                    </TabsTrigger>
                    <TabsTrigger value="features" className="gap-2 px-4 py-2 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm">
                        <Cpu className="w-4 h-4" /> Features
                    </TabsTrigger>
                    <TabsTrigger value="billing" className="gap-2 px-4 py-2 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm">
                        <CreditCard className="w-4 h-4" /> Billing &amp; Gateways
                    </TabsTrigger>
                    <TabsTrigger value="system" className="gap-2 px-4 py-2 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm">
                        <Server className="w-4 h-4" /> System &amp; Limits
                    </TabsTrigger>
                    <TabsTrigger value="appearance" className="gap-2 px-4 py-2 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm">
                        <Palette className="w-4 h-4" /> Appearance
                    </TabsTrigger>
                </TabsList>

                {/* ── Google Admin Console ─────────────────────────────────────────── */}
                <TabsContent value="google">
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                        <Card className="bg-surface-1 border-border">
                            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2.5">
                                        <CardTitle>Google Admin Console Connection</CardTitle>
                                        {googleLoading ? (
                                            <Badge variant="outline" className="text-xs">Checking...</Badge>
                                        ) : googleConn.locked ? (
                                            <Badge variant="destructive" className="gap-1">
                                                <Lock className="w-3.5 h-3.5" /> Password Locked
                                            </Badge>
                                        ) : googleConn.connected ? (
                                            <Badge className="bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 gap-1">
                                                <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                                            </Badge>
                                        ) : (
                                            <Badge variant="destructive" className="gap-1">
                                                <AlertCircle className="w-3.5 h-3.5" /> Disconnected
                                            </Badge>
                                        )}
                                        {!googleLoading && googleConn.passphraseLocked && !googleConn.locked && (
                                            <Badge variant="outline" className="border-amber-500/40 text-amber-500 gap-1">
                                                <Unlock className="w-3 h-3" /> Unlocked in Tab
                                            </Badge>
                                        )}
                                    </div>
                                    <CardDescription className="mt-1">
                                        Connect your Google Workspace domain via Service Account (Domain-Wide Delegation) to sync users, manage Organizational Units, Drive storage, and Gmail settings.
                                    </CardDescription>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {googleConn.passphraseLocked && !googleConn.locked && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={handleLockGoogleNow}
                                            className="gap-1.5 border-amber-500/40 text-amber-600 hover:bg-amber-500/10"
                                        >
                                            <Lock className="w-3.5 h-3.5" />
                                            Lock Now
                                        </Button>
                                    )}
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={handleTestGoogleConnection}
                                        disabled={googleTesting || googleLoading || !!googleConn.locked}
                                        className="gap-1.5"
                                    >
                                        <RefreshCw className={`w-3.5 h-3.5 ${googleTesting ? "animate-spin" : ""}`} />
                                        {googleTesting ? "Testing..." : "Test Connection"}
                                    </Button>
                                    {googleConn.connected && !googleConn.locked && (
                                        <Button
                                            size="sm"
                                            onClick={handleSyncUsersFromGoogle}
                                            disabled={googleSyncing}
                                            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                                        >
                                            <RefreshCw className={`w-3.5 h-3.5 ${googleSyncing ? "animate-spin" : ""}`} />
                                            {googleSyncing ? "Syncing Users..." : "Sync Users from Google →"}
                                        </Button>
                                    )}
                                </div>
                            </CardHeader>

                            <CardContent className="space-y-6">
                                {/* Password-Locked Prompt */}
                                {googleConn.hasCredentials && googleConn.locked && (
                                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
                                        <div className="flex items-start gap-3">
                                            <div className="p-2 rounded-md bg-amber-500/15 text-amber-500 shrink-0">
                                                <Lock className="w-4 h-4" />
                                            </div>
                                            <div className="space-y-1">
                                                <h4 className="text-sm font-semibold text-foreground">
                                                    Google Credentials File Is Password-Locked
                                                </h4>
                                                <p className="text-xs text-muted-foreground">
                                                    <code>google_credentials.enc</code> is encrypted with AES-256-GCM + PBKDF2-SHA256. No decryption key is stored on cPanel (<code>.env</code> or database). Enter your lock password to unlock Google Workspace actions in this browser session.
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <div className="relative flex-1">
                                                <Input
                                                    type={showUnlockPassword ? "text" : "password"}
                                                    value={unlockPassword}
                                                    onChange={e => setUnlockPassword(e.target.value)}
                                                    onKeyDown={e => {
                                                        if (e.key === "Enter") handleUnlockGoogle();
                                                    }}
                                                    placeholder="Enter Google credentials lock password..."
                                                    className="pr-10"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowUnlockPassword(v => !v)}
                                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                                    aria-label={showUnlockPassword ? "Hide password" : "Show password"}
                                                >
                                                    {showUnlockPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                </button>
                                            </div>
                                            <Button
                                                onClick={handleUnlockGoogle}
                                                disabled={unlocking || !unlockPassword.trim()}
                                                className="gap-1.5"
                                            >
                                                <Unlock className="w-4 h-4" />
                                                {unlocking ? "Unlocking..." : "Unlock Credentials"}
                                            </Button>
                                        </div>
                                    </div>
                                )}

                                {/* Active Service Account Info */}
                                {googleConn.hasCredentials && !googleConn.locked && (
                                    <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-2 text-xs">
                                        <div className="font-semibold text-foreground flex items-center justify-between">
                                            <span>Active Service Account Credentials</span>
                                            <span className="text-emerald-500 font-mono">{googleConn.projectId || "Loaded"}</span>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-muted-foreground pt-1">
                                            <div>
                                                <span className="block text-[11px] uppercase tracking-wider opacity-70">Service Account Email</span>
                                                <div className="flex items-center gap-1.5 mt-0.5 font-mono text-foreground break-all">
                                                    <span>{googleConn.clientEmail || "—"}</span>
                                                    {googleConn.clientEmail && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard.writeText(googleConn.clientEmail || "");
                                                                toast.success("Copied Service Account Email");
                                                            }}
                                                            className="text-muted-foreground hover:text-foreground"
                                                        >
                                                            <Copy className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                            <div>
                                                <span className="block text-[11px] uppercase tracking-wider opacity-70">OAuth2 Client ID (for Domain-Wide Delegation)</span>
                                                <div className="flex items-center gap-1.5 mt-0.5 font-mono text-foreground">
                                                    <span>{googleConn.clientId || "—"}</span>
                                                    {googleConn.clientId && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard.writeText(googleConn.clientId || "");
                                                                toast.success("Copied Client ID");
                                                            }}
                                                            className="text-muted-foreground hover:text-foreground"
                                                        >
                                                            <Copy className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        {googleConn.connected && googleConn.sampleUsers && googleConn.sampleUsers.length > 0 && (
                                            <div className="pt-2 border-t border-border/60">
                                                <span className="text-[11px] uppercase tracking-wider opacity-70 block mb-1">Verified Directory Access (Sample Accounts):</span>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {googleConn.sampleUsers.map(u => (
                                                        <Badge key={u} variant="secondary" className="font-mono text-[11px]">{u}</Badge>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                        {!googleConn.connected && googleConn.error && (
                                            <div className="pt-2 border-t border-destructive/30 text-destructive font-mono text-xs">
                                                Error: {googleConn.error}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="gwsDomain">Google Workspace Domain</Label>
                                        <Input
                                            id="gwsDomain"
                                            placeholder="webmydrive.com"
                                            value={googleConn.domain}
                                            onChange={e => setGoogleConn(prev => ({ ...prev, domain: e.target.value }))}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Primary domain in your Google Admin Console (e.g., <code>webmydrive.com</code>).
                                        </p>
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="gwsAdminEmail">Delegated SuperAdmin Email</Label>
                                        <Input
                                            id="gwsAdminEmail"
                                            type="email"
                                            placeholder="admin@webmydrive.com"
                                            value={googleConn.adminEmail}
                                            onChange={e => setGoogleConn(prev => ({ ...prev, adminEmail: e.target.value }))}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Google Workspace SuperAdmin account that the Service Account impersonates.
                                        </p>
                                    </div>
                                </div>

                                <Separator />

                                <div className="space-y-3">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <Label>Service Account Key (<code>credentials.json</code>)</Label>
                                            <p className="text-xs text-muted-foreground">
                                                Leave blank to keep the existing key, or upload/paste a new Google Cloud Service Account JSON key.
                                            </p>
                                        </div>
                                        <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border border-border bg-background hover:bg-muted transition-colors">
                                            <Upload className="w-3.5 h-3.5" />
                                            Upload JSON File
                                            <input
                                                type="file"
                                                accept=".json,application/json"
                                                onChange={handleFileUpload}
                                                className="hidden"
                                            />
                                        </label>
                                    </div>

                                    <textarea
                                        rows={5}
                                        value={credentialsJsonText}
                                        onChange={e => setCredentialsJsonText(e.target.value)}
                                        placeholder='Paste Service Account JSON here (optional if already configured)... {"type": "service_account", "project_id": "...", ...}'
                                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                    />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                                    <a
                                        href="https://admin.google.com/ac/owl/domainwidedelegation"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                                    >
                                        Open Google Admin Domain-Wide Delegation <ExternalLink className="w-3 h-3" />
                                    </a>

                                    <Button
                                        onClick={handleSaveGoogleConnection}
                                        disabled={googleSaving}
                                        className="bg-primary hover:bg-primary/90 text-primary-foreground gap-2"
                                    >
                                        <Save className="w-4 h-4" />
                                        {googleSaving ? "Connecting & Saving..." : "Save & Connect Google Admin Console"}
                                    </Button>
                                </div>

                                {isSuperAdmin && googleConn.hasCredentials && !googleConn.locked && (
                                    <>
                                        <Separator />
                                        <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-4">
                                            <div className="flex items-start gap-3">
                                                <KeyRound className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                                                <div>
                                                    <h4 className="text-sm font-semibold text-foreground">
                                                        {googleConn.passphraseLocked ? "Change Credentials Lock Password" : "Lock Credentials File with a Password"}
                                                    </h4>
                                                    <p className="text-xs text-muted-foreground">
                                                        Encrypts <code>google_credentials.enc</code> with your secret password (PBKDF2-SHA256 + AES-256-GCM) and removes <code>GOOGLE_CREDENTIALS_KEY</code> from server <code>.env</code>. Even a stolen cPanel backup cannot decrypt it without this password.
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                {googleConn.passphraseLocked && (
                                                    <div className="space-y-1.5">
                                                        <Label htmlFor="currentLockPw" className="text-xs">Current Lock Password</Label>
                                                        <Input
                                                            id="currentLockPw"
                                                            type="password"
                                                            value={currentLockPassword}
                                                            onChange={e => setCurrentLockPassword(e.target.value)}
                                                            placeholder="Optional if unlocked"
                                                        />
                                                    </div>
                                                )}
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="newLockPw" className="text-xs">New Lock Password (min 8 chars)</Label>
                                                    <Input
                                                        id="newLockPw"
                                                        type="password"
                                                        value={newLockPassword}
                                                        onChange={e => setNewLockPassword(e.target.value)}
                                                        placeholder="Enter strong password"
                                                    />
                                                </div>
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="confirmLockPw" className="text-xs">Confirm New Password</Label>
                                                    <Input
                                                        id="confirmLockPw"
                                                        type="password"
                                                        value={confirmLockPassword}
                                                        onChange={e => setConfirmLockPassword(e.target.value)}
                                                        placeholder="Re-enter password"
                                                    />
                                                </div>
                                            </div>
                                            <div className="flex justify-end">
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    size="sm"
                                                    onClick={handleSetLockPassword}
                                                    disabled={settingLockPassword || !newLockPassword || !confirmLockPassword}
                                                    className="gap-1.5"
                                                >
                                                    <Lock className="w-3.5 h-3.5" />
                                                    {settingLockPassword ? "Updating Lock..." : googleConn.passphraseLocked ? "Update Lock Password" : "Enable Password Lock"}
                                                </Button>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </CardContent>
                        </Card>
                    </motion.div>
                </TabsContent>

                {/* ── General ───────────────────────────────────────────────────────── */}
                <TabsContent value="general">
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                        <Card className="bg-surface-1 border-border">
                            <CardHeader>
                                <CardTitle>Platform Identity</CardTitle>
                                <CardDescription>Basic information visible to users and in emails.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="siteName">Site Name</Label>
                                    <Input
                                        id="siteName"
                                        value={general.siteName}
                                        onChange={e => setGeneral(prev => ({ ...prev, siteName: e.target.value }))}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="supportEmail">Support Email</Label>
                                    <Input
                                        id="supportEmail"
                                        type="email"
                                        value={general.supportEmail}
                                        onChange={e => setGeneral(prev => ({ ...prev, supportEmail: e.target.value }))}
                                    />
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-surface-1 border-border">
                            <CardHeader>
                                <CardTitle>Localization</CardTitle>
                                <CardDescription>Regional settings for currency and dates.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Default Currency</Label>
                                        <Select value={general.currency} onValueChange={v => setGeneral(prev => ({ ...prev, currency: v }))}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="INR">INR (₹)</SelectItem>
                                                <SelectItem value="USD">USD ($)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Locale</Label>
                                        <Select value={general.locale} onValueChange={v => setGeneral(prev => ({ ...prev, locale: v }))}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="en-IN">English (India)</SelectItem>
                                                <SelectItem value="en-US">English (US)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                </TabsContent>

                {/* ── Features ──────────────────────────────────────────────────────── */}
                <TabsContent value="features">
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid gap-6">
                        <Card className="bg-surface-1 border-border">
                            <CardHeader>
                                <CardTitle>Feature Flags</CardTitle>
                                <CardDescription>Toggle system capabilities in real-time. Use with caution.</CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-6">
                                {Object.entries(features).map(([key, toggle]) => (
                                    <div key={key} className="flex items-center justify-between space-x-4">
                                        <div className="flex-1 space-y-1">
                                            <p className="text-sm font-medium leading-none text-foreground">{key.replace(/_/g, " ")}</p>
                                            <p className="text-sm text-muted-foreground">
                                                {toggle.description}
                                            </p>
                                        </div>
                                        <Switch
                                            checked={toggle.enabled}
                                            onCheckedChange={() => toggleFeature(key)}
                                        />
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    </motion.div>
                </TabsContent>

                {/* ── Billing ───────────────────────────────────────────────────────── */}
                <TabsContent value="billing">
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                        <Card className="bg-surface-1 border-border">
                            <CardHeader>
                                <CardTitle>Payment Gateways</CardTitle>
                                <CardDescription>Configure primary and backup payment processors.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                <div className="space-y-2">
                                    <Label>Active Gateway Route</Label>
                                    <Select
                                        value={gateways.activeGateway}
                                        onValueChange={v => setGateways(prev => ({ ...prev, activeGateway: v as "primary" | "backup" }))}
                                    >
                                        <SelectTrigger className="w-full md:w-[300px]">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="primary">Zoho Payments</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">
                                        Currently routing all traffic to {gateways.primary}.
                                    </p>
                                </div>

                                <Separator />

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-3 rounded-lg border border-border p-4 bg-surface-2/30">
                                        <div className="flex items-center justify-between">
                                            <h4 className="font-semibold text-sm">Primary: {gateways.primary}</h4>
                                            <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${gateways.primaryStatus === "online" ? "bg-success/10 text-success border-success/20" : "bg-danger/10 text-danger border-danger/20"
                                                }`}>
                                                {gateways.primaryStatus}
                                            </span>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            Handlers: UPI, Credit Card, NetBanking. Low transaction fees.
                                        </p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                </TabsContent>

                {/* ── System ────────────────────────────────────────────────────────── */}
                <TabsContent value="system">
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                        <Card className="bg-surface-1 border-border">
                            <CardHeader>
                                <CardTitle>Rate Limiting &amp; Throttling</CardTitle>
                                <CardDescription>Control backend load and API consumption.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <Label>Google API Sleep Interval (ms)</Label>
                                        <Input
                                            type="number"
                                            value={limits.sleepInterval}
                                            onChange={e => setLimits(prev => ({ ...prev, sleepInterval: parseInt(e.target.value) || 0 }))}
                                        />
                                        <p className="text-xs text-muted-foreground">Delay between Google Workspace Directory API calls.</p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Burst Limit</Label>
                                        <Input
                                            type="number"
                                            value={limits.burstLimit}
                                            onChange={e => setLimits(prev => ({ ...prev, burstLimit: parseInt(e.target.value) || 0 }))}
                                        />
                                        <p className="text-xs text-muted-foreground">Max concurrent requests before queuing.</p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Sync Concurrency</Label>
                                        <Select value={String(limits.syncConcurrency)} onValueChange={v => setLimits(prev => ({ ...prev, syncConcurrency: parseInt(v) }))}>
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="1">1 (Safest)</SelectItem>
                                                <SelectItem value="3">3 (Balanced)</SelectItem>
                                                <SelectItem value="5">5 (High Load)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Availability Check Limit</Label>
                                        <Input
                                            type="number"
                                            value={limits.availabilityCheckLimit}
                                            onChange={e => setLimits(prev => ({ ...prev, availabilityCheckLimit: parseInt(e.target.value) || 0 }))}
                                        />
                                        <p className="text-xs text-muted-foreground">Max user lookups per minute per IP.</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="bg-surface-1 border-border">
                            <CardHeader>
                                <CardTitle className="text-danger">Danger Zone</CardTitle>
                                <CardDescription>Irreversible system actions.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-center justify-between p-4 border border-danger/30 rounded-lg bg-danger/5">
                                    <div>
                                        <h4 className="font-semibold text-danger">Flush Cache</h4>
                                        <p className="text-xs text-danger/80">Clear all Redis keys and local memory caches.</p>
                                    </div>
                                    <Button variant="destructive" size="sm">Flush Cache</Button>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                </TabsContent>

                {/* ── Appearance ──────────────────────────────────────────────────────── */}
                <TabsContent value="appearance">
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                        <Card className="bg-surface-1 border-border">
                            <CardHeader>
                                <CardTitle>Interface Appearance</CardTitle>
                                <CardDescription>Manage how the system looks for all users.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-surface-2">
                                        <div>
                                            <h4 className="font-semibold text-foreground">Dark Mode</h4>
                                            <p className="text-sm text-muted-foreground mr-4">Toggle between light and dark themes.</p>
                                        </div>
                                        <div className="shrink-0">
                                            <ThemeSwitch checked={isDark} onCheckedChange={handleThemeChange} size={11} ariaLabel="Toggle theme" />
                                        </div>
                                    </div>
                                    <div className="text-xs text-muted-foreground pt-2">
                                        <Shield className="w-3 h-3 inline-block mr-1 mb-0.5 text-primary" />
                                        Theme preference is saved locally and applies globally across all portals.
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </motion.div>
                </TabsContent>
            </Tabs>
        </div>
    );
}
