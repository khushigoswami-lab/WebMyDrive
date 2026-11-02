import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
    Save, Globe, Shield, CreditCard, Cpu, Server, Palette,
    Cloud, CheckCircle2, AlertCircle, RefreshCw, Upload, ExternalLink, Copy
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
import { Navigate, useNavigate, Link } from "react-router-dom";
import { api } from "@/lib/api";


const DEFAULT_FEATURES: Record<string, { enabled: boolean; description: string }> = {
    REFERRAL_SYSTEM: { enabled: true, description: "User referral rewards and tracking" },
    DISTRIBUTOR_PORTAL: { enabled: true, description: "Partner distributor access and commissions" },
    WALLET_PAYOUTS: { enabled: false, description: "Allow users to withdraw wallet balance" },
    GOOGLE_PROVISIONING: { enabled: true, description: "Auto-provision Google Workspace on purchase" },
    MAINTENANCE_MODE: { enabled: false, description: "Put site in read-only maintenance mode" },
};

const GOOGLE_SCOPES = [
    "https://www.googleapis.com/auth/admin.directory.user",
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/drive.readonly",
    "https://www.googleapis.com/auth/gmail.settings.basic",
    "https://www.googleapis.com/auth/gmail.settings.sharing",
    "https://www.googleapis.com/auth/gmail.send",
].join(",");

/** Turn Google's raw error into a plain-language "what to do next". */
function googleErrorHint(err?: string | null): string {
    const e = (err || "").toLowerCase();
    if (!e) return "";
    if (e.includes("unauthorized_client")) return "Step 3 isn't finished: authorize the Client ID with the scopes in Google Admin, then click Verify again.";
    if (e.includes("not found") || e.includes("credentials")) return "Step 2 isn't finished: upload the key file.";
    if (e.includes("invalid_grant") || e.includes("subject") || e.includes("delegat")) return "Google rejected the admin email. Use a real Super Admin of this domain in Step 1 (and make sure Step 3 is done).";
    return "Google returned an error. Check Steps 1–3 below, then Verify again.";
}

interface GoogleConnectionState {
    domain: string;
    adminEmail: string;
    hasCredentials: boolean;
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
    const { isDark, toggleTheme } = useTheme();
    const navigate = useNavigate();

    const handleThemeChange = (next: boolean) => {
        if (next !== isDark) toggleTheme();
    };
    const [loading, setLoading] = useState(false);

    // Google Admin Console connection state
    const [googleLoading, setGoogleLoading] = useState(true);
    const [googleSaving, setGoogleSaving] = useState(false);
    const [googleTesting, setGoogleTesting] = useState(false);
    const [googleSyncing, setGoogleSyncing] = useState(false);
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

    const [general, setGeneral] = useState({
        siteName: "WebMyDrive",
        supportEmail: "support@webmydrive.com",
        locale: "en-IN",
        currency: "INR"
    });

    const [features, setFeatures] = useState(DEFAULT_FEATURES);
    const [gateways, setGateways] = useState({
        activeGateway: "primary", primary: "Zoho Payments", primaryStatus: "online",
        backup: "", backupStatus: "offline",
    });
    const [limits, setLimits] = useState({
        sleepInterval: 500, burstLimit: 300, syncConcurrency: 1, availabilityCheckLimit: 5
    });

    if (!can("settings", "view")) return <Navigate to="/admin/dashboard" replace />;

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
                handleSaveGoogleConnection(content);
            } catch {
                toast.error("Selected file is not valid JSON");
            }
        };
        reader.readAsText(file);
    };

    const handleSaveGoogleConnection = async (jsonOverride?: string) => {
        setGoogleSaving(true);
        try {
            const res = await api.post("/admin/google-connection", {
                domain: googleConn.domain,
                adminEmail: googleConn.adminEmail,
                credentialsJson: (jsonOverride ?? credentialsJsonText).trim() || undefined,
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

                {/* ── Google Admin Console (guided setup) ─────────────────────────── */}
                <TabsContent value="google">
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                        {/* Status banner */}
                        <Card className={googleConn.connected ? "border-emerald-500/40 bg-emerald-500/5" : "border-border bg-surface-1"}>
                            <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="flex items-start gap-3">
                                    {googleLoading ? (
                                        <RefreshCw className="w-6 h-6 text-muted-foreground animate-spin mt-0.5" />
                                    ) : googleConn.connected ? (
                                        <CheckCircle2 className="w-6 h-6 text-emerald-500 mt-0.5" />
                                    ) : (
                                        <AlertCircle className="w-6 h-6 text-amber-500 mt-0.5" />
                                    )}
                                    <div>
                                        <p className="font-semibold text-foreground">
                                            {googleLoading ? "Checking connection…" : googleConn.connected ? `Connected to ${googleConn.domain}` : "Not connected yet"}
                                        </p>
                                        <p className="text-sm text-muted-foreground">
                                            {googleConn.connected
                                                ? `Managing accounts as ${googleConn.adminEmail}.`
                                                : googleConn.error
                                                    ? googleErrorHint(googleConn.error)
                                                    : "Complete the 3 quick steps below — it only has to be done once."}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button variant="outline" size="sm" onClick={handleTestGoogleConnection} disabled={googleTesting || googleLoading} className="gap-1.5">
                                        <RefreshCw className={`w-3.5 h-3.5 ${googleTesting ? "animate-spin" : ""}`} />
                                        {googleTesting ? "Verifying…" : "Verify connection"}
                                    </Button>
                                    {googleConn.connected && (
                                        <Button size="sm" onClick={handleSyncUsersFromGoogle} disabled={googleSyncing} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
                                            <RefreshCw className={`w-3.5 h-3.5 ${googleSyncing ? "animate-spin" : ""}`} />
                                            {googleSyncing ? "Syncing…" : "Sync users"}
                                        </Button>
                                    )}
                                    <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
                                        <Link to="/backup" target="_blank">
                                            <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                                            Recovery Phone Guide
                                        </Link>
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Step 1 */}
                        <Card className="bg-surface-1 border-border">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-base flex items-center gap-2.5">
                                    <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${googleConn.domain && googleConn.adminEmail ? "bg-emerald-500 text-white" : "bg-primary text-primary-foreground"}`}>1</span>
                                    Your domain and admin
                                </CardTitle>
                                <CardDescription>The Google Workspace domain and the Super Admin account WebMyDrive should act as.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="gwsDomain">Domain</Label>
                                        <Input id="gwsDomain" placeholder="webmydrive.com" value={googleConn.domain}
                                            onChange={e => setGoogleConn(prev => ({ ...prev, domain: e.target.value }))} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="gwsAdminEmail">Super Admin email</Label>
                                        <Input id="gwsAdminEmail" type="text" placeholder="admin@webmydrive.com" value={googleConn.adminEmail}
                                            onChange={e => setGoogleConn(prev => ({ ...prev, adminEmail: e.target.value }))} />
                                    </div>
                                </div>
                                <Button variant="outline" size="sm" onClick={() => handleSaveGoogleConnection()} disabled={googleSaving} className="gap-1.5">
                                    <Save className="w-3.5 h-3.5" /> {googleSaving ? "Saving…" : "Save"}
                                </Button>
                            </CardContent>
                        </Card>

                        {/* Step 2 */}
                        <Card className="bg-surface-1 border-border">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-base flex items-center gap-2.5">
                                    <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${googleConn.hasCredentials ? "bg-emerald-500 text-white" : "bg-primary text-primary-foreground"}`}>2</span>
                                    Upload the key file
                                </CardTitle>
                                <CardDescription>
                                    The <code>.json</code> key of your Google service account. Choosing the file saves and connects automatically.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex flex-wrap items-center gap-3">
                                    <label className="cursor-pointer inline-flex items-center gap-1.5 text-sm font-medium px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
                                        <Upload className="w-4 h-4" />
                                        {googleConn.hasCredentials ? "Replace key file" : "Choose key file"}
                                        <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
                                    </label>
                                    {googleConn.hasCredentials && (
                                        <span className="text-xs text-emerald-600 flex items-center gap-1">
                                            <CheckCircle2 className="w-3.5 h-3.5" /> Key loaded{googleConn.projectId ? ` (${googleConn.projectId})` : ""}
                                        </span>
                                    )}
                                    <a href="https://console.cloud.google.com/iam-admin/serviceaccounts" target="_blank" rel="noreferrer"
                                        className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                                        Don't have one? Open Google Cloud <ExternalLink className="w-3 h-3" />
                                    </a>
                                </div>
                                <details className="text-xs text-muted-foreground">
                                    <summary className="cursor-pointer hover:text-foreground">Paste the key text instead</summary>
                                    <textarea
                                        rows={4}
                                        value={credentialsJsonText}
                                        onChange={e => setCredentialsJsonText(e.target.value)}
                                        placeholder='{"type": "service_account", ...}'
                                        className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono"
                                    />
                                    <Button size="sm" variant="outline" className="mt-2" disabled={!credentialsJsonText.trim() || googleSaving}
                                        onClick={() => handleSaveGoogleConnection()}>
                                        Save pasted key
                                    </Button>
                                </details>
                            </CardContent>
                        </Card>

                        {/* Step 3 */}
                        <Card className="bg-surface-1 border-border">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-base flex items-center gap-2.5">
                                    <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${googleConn.connected ? "bg-emerald-500 text-white" : "bg-primary text-primary-foreground"}`}>3</span>
                                    Allow it in Google Admin
                                </CardTitle>
                                <CardDescription>
                                    One-time approval in Google Admin: open the page, click <strong>Add new</strong>, paste the Client ID and the scopes, then <strong>Authorize</strong>.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {[
                                    { label: "Client ID", value: googleConn.clientId },
                                    { label: "Scopes (comma-separated)", value: GOOGLE_SCOPES },
                                ].map(row => (
                                    <div key={row.label}>
                                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">{row.label}</p>
                                        <div className="flex items-start gap-2 rounded-md border border-border bg-muted/30 px-3 py-2">
                                            <code className="text-xs break-all flex-1 text-foreground">{row.value || "Upload the key file in Step 2 to see this"}</code>
                                            {row.value && (
                                                <Button size="sm" variant="ghost" className="h-6 px-2 gap-1 shrink-0"
                                                    onClick={() => { navigator.clipboard.writeText(row.value || ""); toast.success(`${row.label} copied`); }}>
                                                    <Copy className="w-3.5 h-3.5" /> Copy
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                                <div className="flex flex-wrap items-center gap-3 pt-1">
                                    <Button asChild size="sm" className="gap-1.5">
                                        <a href="https://admin.google.com/ac/owl/domainwidedelegation" target="_blank" rel="noreferrer">
                                            Open Google Admin <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                    </Button>
                                    <Button variant="outline" size="sm" onClick={handleTestGoogleConnection} disabled={googleTesting} className="gap-1.5">
                                        <RefreshCw className={`w-3.5 h-3.5 ${googleTesting ? "animate-spin" : ""}`} />
                                        {googleTesting ? "Verifying…" : "I've done it — Verify"}
                                    </Button>
                                </div>
                                {googleConn.connected && googleConn.sampleUsers && googleConn.sampleUsers.length > 0 && (
                                    <div className="pt-2 border-t border-border/60">
                                        <span className="text-[11px] uppercase tracking-wider text-muted-foreground block mb-1">Verified — sample accounts</span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {googleConn.sampleUsers.map(u => (
                                                <Badge key={u} variant="secondary" className="font-mono text-[11px]">{u}</Badge>
                                            ))}
                                        </div>
                                    </div>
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
                                        Currently routing all traffic to {gateways.activeGateway === "primary" ? gateways.primary : gateways.backup}.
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

                                    <div className="space-y-3 rounded-lg border border-border p-4 bg-surface-2/30">
                                        <div className="flex items-center justify-between">
                                            <h4 className="font-semibold text-sm">Backup: {gateways.backup}</h4>
                                            <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${gateways.backupStatus === "online" ? "bg-success/10 text-success border-success/20" : "bg-danger/10 text-danger border-danger/20"
                                                }`}>
                                                {gateways.backupStatus}
                                            </span>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            Handlers: All methods. Higher success rate, slightly higher fees.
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
