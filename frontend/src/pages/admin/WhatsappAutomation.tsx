import { useState, useEffect, useCallback } from "react";
import {
  MessageSquare, Settings2, Users, History, Send, RefreshCw,
  CheckCircle2, AlertTriangle, XCircle, Clock, ShieldCheck,
  Search, RotateCcw, Play, Eye, Phone, Loader2, Wifi, WifiOff
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { toast } from "sonner";
import RenewalTemplatesEditor from "@/components/admin/RenewalTemplatesEditor";
import {
  DEFAULT_RENEWAL_TEMPLATES,
  RenewalTemplate,
  RenewalTemplateCode,
  pickRenewalTemplateForDays,
  renderRenewalTemplate,
} from "@/lib/renewalTemplates";

interface WhatsappStats {
  totalCustomers: number;
  upcomingRenewals: number;
  sent: number;
  dryRun: number;
  delivered: number;
  read: number;
  failed: number;
  pending: number;
  lastRun: {
    id: number;
    startedAt: string;
    finishedAt: string | null;
    status: string;
    candidatesCount: number;
    sentCount: number;
    dryRunCount: number;
    failedCount: number;
    skippedCount: number;
  } | null;
}

interface WhatsappSettings {
  id: number;
  isEnabled: boolean;
  dryRun: boolean;
  envDryRun: boolean;
  effectiveDryRun: boolean;
  campaignName: string;
  templateName: string;
  scheduleDays: number[];
  dailySendTime: string;
  timezone: string;
  supportDetails?: string;
  reactivationFee?: number;
  updatedAt: string | null;
}

interface ConnectionInfo {
  configured: boolean;
  hasApiKey: boolean;
  apiUrl: string;
  campaignName: string;
  envDryRun: boolean;
  reachable: boolean;
  httpCode: number;
  message: string;
}

interface RenewalItem {
  workspaceId: number;
  userId: number;
  name: string;
  email: string;
  rawPhone: string;
  normalizedPhone: string | null;
  whatsappOptIn: boolean;
  planName: string;
  renewalDate: string | null;
  daysRemaining: number | null;
  storageUsed: string;
  storageTotal: string;
  sharedDrivesCount: number;
  workspaceStatus: string;
  lastReminderAt: string | null;
  lastReminderStatus: string | null;
  nextReminderDate: string | null;
}

interface MessageLogItem {
  id: number;
  userId: number;
  workspaceId: number | null;
  customerName: string | null;
  customerEmail: string | null;
  messageType: string;
  templateName: string;
  destination: string;
  templateParams: string | null;
  status: string;
  retryCount: number;
  apiResponse: string | null;
  failureReason: string | null;
  externalMessageId: string | null;
  sentAt: string | null;
  createdAt: string;
}

export default function WhatsappAutomation() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<WhatsappStats | null>(null);
  const [settings, setSettings] = useState<WhatsappSettings | null>(null);
  const [connection, setConnection] = useState<ConnectionInfo | null>(null);

  // Settings form state
  const [formEnabled, setFormEnabled] = useState(false);
  const [formDryRun, setFormDryRun] = useState(true);
  const [formCampaign, setFormCampaign] = useState("webmydrive_renewal_campaign");
  const [formTemplate, setFormTemplate] = useState("webmydrive_renewal_reminder");
  const [formDaysStr, setFormDaysStr] = useState("30, 15, 7, 3, -1");
  const [formSendTime, setFormSendTime] = useState("09:00");
  const [formSupportDetails, setFormSupportDetails] = useState("support@webmydrive.com & +91 9825027360");
  const [formReactivationFee, setFormReactivationFee] = useState("500");
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [runningScheduler, setRunningScheduler] = useState(false);

  // Renewals tab state
  const [renewals, setRenewals] = useState<RenewalItem[]>([]);
  const [renewalsTotal, setRenewalsTotal] = useState(0);
  const [renewalsPage, setRenewalsPage] = useState(1);
  const [renewalsSearch, setRenewalsSearch] = useState("");
  const [renewalsFilter, setRenewalsFilter] = useState("all");
  const [loadingRenewals, setLoadingRenewals] = useState(false);

  // Logs tab state
  const [logs, setLogs] = useState<MessageLogItem[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsPage, setLogsPage] = useState(1);
  const [logsSearch, setLogsSearch] = useState("");
  const [logsStatus, setLogsStatus] = useState("ALL");
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);

  // Manual send tab state
  const [manualCustomers, setManualCustomers] = useState<RenewalItem[]>([]);
  const [manualSearch, setManualSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<number | null>(null);
  const [overridePhone, setOverridePhone] = useState("");
  const [previewData, setPreviewData] = useState<{
    userId?: number;
    workspaceId?: number | null;
    customerName: string;
    email: string;
    rawPhone: string;
    normalizedPhone: string | null;
    params: string[];
    previewText: string;
  } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [sendingManual, setSendingManual] = useState(false);
  const [renewalTemplates, setRenewalTemplates] = useState<RenewalTemplate[]>(DEFAULT_RENEWAL_TEMPLATES);
  const [selectedTemplateCode, setSelectedTemplateCode] = useState<RenewalTemplateCode>("T1");
  const [editablePreview, setEditablePreview] = useState("");

  useEffect(() => {
    api.get("/admin/renewal-templates")
      .then((res: any) => {
        if (Array.isArray(res?.templates) && res.templates.length > 0) {
          setRenewalTemplates(res.templates);
        }
      })
      .catch(() => {});
  }, []);

  const loadDashboardAndSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, setRes] = await Promise.all([
        api.get("/admin/whatsapp/dashboard"),
        api.get("/admin/whatsapp/settings"),
      ]);
      if (dashRes?.stats) setStats(dashRes.stats);
      const s: WhatsappSettings | undefined = setRes?.settings ?? dashRes?.settings;
      if (s) {
        setSettings(s);
        setFormEnabled(s.isEnabled);
        setFormDryRun(s.dryRun);
        setFormCampaign(s.campaignName);
        setFormTemplate(s.templateName);
        setFormDaysStr(s.scheduleDays.join(", "));
        setFormSendTime(s.dailySendTime);
        if (s.supportDetails) setFormSupportDetails(s.supportDetails);
        if (s.reactivationFee !== undefined) setFormReactivationFee(String(s.reactivationFee));
      }
      if (setRes?.connection) setConnection(setRes.connection);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load WhatsApp automation dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRenewals = useCallback(async () => {
    setLoadingRenewals(true);
    try {
      const q = new URLSearchParams({
        page: String(renewalsPage),
        limit: "20",
        filter: renewalsFilter,
        ...(renewalsSearch.trim() ? { search: renewalsSearch.trim() } : {}),
      });
      const res = await api.get(`/admin/whatsapp/renewals?${q.toString()}`);
      setRenewals(res?.items || []);
      setRenewalsTotal(res?.total || 0);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load customer renewals");
    } finally {
      setLoadingRenewals(false);
    }
  }, [renewalsPage, renewalsFilter, renewalsSearch]);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const q = new URLSearchParams({
        page: String(logsPage),
        limit: "20",
        status: logsStatus,
        ...(logsSearch.trim() ? { search: logsSearch.trim() } : {}),
      });
      const res = await api.get(`/admin/whatsapp/logs?${q.toString()}`);
      setLogs(res?.items || []);
      setLogsTotal(res?.total || 0);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load message history");
    } finally {
      setLoadingLogs(false);
    }
  }, [logsPage, logsStatus, logsSearch]);

  const loadManualCustomers = useCallback(async () => {
    try {
      const res = await api.get("/admin/whatsapp/renewals?all=1&limit=500&page=1");
      setManualCustomers(res?.items || []);
    } catch {
      // fallback to renewals list
    }
  }, []);

  useEffect(() => {
    loadDashboardAndSettings();
  }, [loadDashboardAndSettings]);

  useEffect(() => {
    if (activeTab === "renewals") {
      loadRenewals();
    } else if (activeTab === "manual") {
      loadManualCustomers();
    }
  }, [activeTab, loadRenewals, loadManualCustomers]);

  useEffect(() => {
    if (activeTab === "logs") {
      loadLogs();
    }
  }, [activeTab, loadLogs]);

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const parsedDays = formDaysStr
        .split(",")
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => !Number.isNaN(n) && n >= -30 && n <= 365);

      const res = await api.post("/admin/whatsapp/settings", {
        isEnabled: formEnabled,
        dryRun: formDryRun,
        campaignName: formCampaign.trim(),
        templateName: formTemplate.trim(),
        scheduleDays: parsedDays,
        dailySendTime: formSendTime,
        supportDetails: formSupportDetails.trim(),
        reactivationFee: Math.max(0, Number(formReactivationFee || 0)),
      });
      if (res?.settings) {
        setSettings(res.settings);
      }
      toast.success("WhatsApp automation settings saved");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    try {
      const res = await api.post("/admin/whatsapp/test-connection", {});
      setConnection(res);
      if (res?.configured && res?.reachable) {
        toast.success(res.message || "AiSensy connection OK");
      } else {
        toast.warning(res?.message || "AiSensy connection check returned a warning");
      }
    } catch (err: any) {
      toast.error(err?.message || "Connection test failed");
    } finally {
      setTestingConn(false);
    }
  };

  const handleRunSchedulerNow = async () => {
    setRunningScheduler(true);
    try {
      const res = await api.post("/admin/whatsapp/run-now", { force: true });
      toast.success(
        `Scheduler complete: ${res.candidatesCount ?? 0} candidates, ${res.dryRunCount ?? 0} dry-run, ${res.sentCount ?? 0} sent, ${res.failedCount ?? 0} failed`
      );
      loadDashboardAndSettings();
      if (activeTab === "logs") loadLogs();
    } catch (err: any) {
      toast.error(err?.message || "Failed to run scheduler");
    } finally {
      setRunningScheduler(false);
    }
  };

  const handleRetryLog = async (logId: number) => {
    setRetryingId(logId);
    try {
      const res = await api.post(`/admin/whatsapp/logs/${logId}/retry`, {});
      toast.success(`Retry ${res?.dryRun ? "(Dry-Run) " : ""}status: ${res?.status}`);
      loadLogs();
      loadDashboardAndSettings();
    } catch (err: any) {
      toast.error(err?.message || "Retry failed");
    } finally {
      setRetryingId(null);
    }
  };

  const buildCustomerContext = (item: RenewalItem | undefined, previewRes?: any) => ({
    name: item?.name || previewRes?.customerName || "there",
    email: item?.email || previewRes?.email || "",
    plan: item?.planName || "Cloud Storage",
    renewalDate: item?.renewalDate || null,
    daysUntilRenewal: item?.daysRemaining ?? null,
    storageUsedText: item?.storageUsed || undefined,
    storageLimitText: item?.storageTotal || undefined,
    sharedDrivesCount: item?.sharedDrivesCount ?? 0,
    renewLink: previewRes?.renewLink || previewRes?.params?.[6] || undefined,
    reactivateLink: previewRes?.reactivateLink || undefined,
    reactivationCharges: Number(formReactivationFee || settings?.reactivationFee || 500),
    supportDetails: formSupportDetails.trim() || settings?.supportDetails || undefined,
  });

  const applyTemplateForCustomer = (
    tpl: RenewalTemplate,
    item: RenewalItem | undefined,
    previewRes?: any
  ) => {
    setSelectedTemplateCode(tpl.code);
    setEditablePreview(renderRenewalTemplate(tpl.body, buildCustomerContext(item, previewRes)));
  };

  const handleLoadPreview = async (uid?: number, wid?: number | null) => {
    const targetUid = uid ?? parseInt(selectedUserId || String(previewData?.userId || ""), 10);
    if (!targetUid || Number.isNaN(targetUid)) {
      toast.error("Select or enter a valid Customer User ID");
      return;
    }
    const list = manualCustomers.length ? manualCustomers : renewals;
    const matchedItem = list.find((r) => r.userId === targetUid);
    const autoTpl = pickRenewalTemplateForDays(renewalTemplates, matchedItem?.daysRemaining ?? null);
    applyTemplateForCustomer(autoTpl, matchedItem, previewData);

    setLoadingPreview(true);
    try {
      const res = await api.post("/admin/whatsapp/preview", {
        userId: targetUid,
        workspaceId: wid ?? selectedWorkspaceId,
      });
      setPreviewData(res);
      applyTemplateForCustomer(autoTpl, matchedItem, res);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load message preview");
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleSendManual = async (messageType: "TEST" | "MANUAL") => {
    const targetUid = parseInt(selectedUserId || String(previewData?.userId || ""), 10);
    if (!targetUid || Number.isNaN(targetUid)) {
      toast.error("Select a customer first");
      return;
    }
    setSendingManual(true);
    try {
      const res = await api.post("/admin/whatsapp/send-manual", {
        userId: targetUid,
        workspaceId: selectedWorkspaceId,
        messageType,
        templateCode: selectedTemplateCode,
        customMessage: editablePreview,
        ...(overridePhone.trim() ? { phone: overridePhone.trim() } : {}),
      });
      toast.success(
        `${messageType === "TEST" ? "Test" : "Renewal"} message ${res.dryRun ? "simulated (DRY RUN)" : "accepted by AiSensy"} → ${res.destination}`
      );
      loadDashboardAndSettings();
    } catch (err: any) {
      toast.error(err?.message || "Failed to send WhatsApp message");
    } finally {
      setSendingManual(false);
    }
  };

  const handleOpenInWhatsApp = () => {
    const targetPhone = overridePhone.trim() || previewData?.normalizedPhone || previewData?.rawPhone || "";
    const rawNumber = targetPhone.replace(/[^0-9]/g, "");
    if (!rawNumber) {
      toast.error("Please select a customer with a valid phone number or enter Override Phone Number");
      return;
    }
    if (!editablePreview.trim()) {
      toast.error("Message preview cannot be empty");
      return;
    }
    window.open(`https://wa.me/${rawNumber}?text=${encodeURIComponent(editablePreview)}`, "_blank", "noopener,noreferrer");
  };

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      DRY_RUN: "bg-amber-500/15 text-amber-600 border-amber-500/30",
      ACCEPTED: "bg-blue-500/15 text-blue-600 border-blue-500/30",
      DELIVERED: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
      READ: "bg-green-600/15 text-green-700 border-green-600/30",
      FAILED: "bg-red-500/15 text-red-600 border-red-500/30",
      QUEUED: "bg-slate-500/15 text-slate-600 border-slate-500/30",
    };
    return (
      <Badge variant="outline" className={map[status] || ""}>
        {status}
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-emerald-600" />
            WhatsApp Automation
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Automated subscription renewal reminders using approved template{" "}
            <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
              {settings?.templateName || "webmydrive_renewal_reminder"}
            </code>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {settings?.effectiveDryRun ? (
            <Badge className="bg-amber-500/15 text-amber-700 border border-amber-500/30 hover:bg-amber-500/20">
              <ShieldCheck className="w-3.5 h-3.5 mr-1" />
              DRY RUN MODE ACTIVE
            </Badge>
          ) : (
            <Badge className="bg-emerald-500/15 text-emerald-700 border border-emerald-500/30">
              LIVE SENDING ENABLED
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={loadDashboardAndSettings} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-5 h-auto">
          <TabsTrigger value="dashboard" className="gap-1.5 py-2">
            <MessageSquare className="w-4 h-4" /> Dashboard
          </TabsTrigger>
          <TabsTrigger value="settings" className="gap-1.5 py-2">
            <Settings2 className="w-4 h-4" /> Settings
          </TabsTrigger>
          <TabsTrigger value="renewals" className="gap-1.5 py-2">
            <Users className="w-4 h-4" /> Customer Renewals
          </TabsTrigger>
          <TabsTrigger value="logs" className="gap-1.5 py-2">
            <History className="w-4 h-4" /> Message History
          </TabsTrigger>
          <TabsTrigger value="manual" className="gap-1.5 py-2">
            <Send className="w-4 h-4" /> Manual Sending
          </TabsTrigger>
        </TabsList>

        {/* 1. DASHBOARD */}
        <TabsContent value="dashboard" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-muted-foreground">Active Customers</p>
                <p className="text-2xl font-bold mt-1">{stats?.totalCustomers ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-muted-foreground">Upcoming Renewals (30d)</p>
                <p className="text-2xl font-bold mt-1 text-amber-600">{stats?.upcomingRenewals ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-muted-foreground">Sent (Live Accepted)</p>
                <p className="text-2xl font-bold mt-1 text-blue-600">{stats?.sent ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-muted-foreground">Dry-Run Simulated</p>
                <p className="text-2xl font-bold mt-1 text-amber-600">{stats?.dryRun ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-muted-foreground">Delivered (Webhook)</p>
                <p className="text-2xl font-bold mt-1 text-emerald-600">{stats?.delivered ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-muted-foreground">Read (Webhook)</p>
                <p className="text-2xl font-bold mt-1 text-green-600">{stats?.read ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-muted-foreground">Failed</p>
                <p className="text-2xl font-bold mt-1 text-red-600">{stats?.failed ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-muted-foreground">Pending Scheduled</p>
                <p className="text-2xl font-bold mt-1">{stats?.pending ?? 0}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">Scheduler Status</CardTitle>
                <CardDescription>
                  Runs daily at {settings?.dailySendTime || "09:00"} ({settings?.timezone || "Asia/Kolkata"}) for{" "}
                  {(settings?.scheduleDays || [30, 15, 7, 3, 0]).join(", ")} days before renewal.
                </CardDescription>
              </div>
              <Button onClick={handleRunSchedulerNow} disabled={runningScheduler} size="sm">
                {runningScheduler ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Play className="w-4 h-4 mr-1.5" />}
                Run Scheduler Now
              </Button>
            </CardHeader>
            <CardContent>
              {stats?.lastRun ? (
                <div className="text-sm grid grid-cols-2 md:grid-cols-6 gap-3 p-3 rounded-lg bg-muted/50">
                  <div>
                    <span className="text-xs text-muted-foreground block">Last Run</span>
                    <span className="font-medium">{stats.lastRun.startedAt}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Status</span>
                    <span className="font-medium">{stats.lastRun.status}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Candidates</span>
                    <span className="font-medium">{stats.lastRun.candidatesCount}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Sent / Dry-Run</span>
                    <span className="font-medium">{stats.lastRun.sentCount} / {stats.lastRun.dryRunCount}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Skipped</span>
                    <span className="font-medium">{stats.lastRun.skippedCount}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Failed</span>
                    <span className="font-medium text-red-600">{stats.lastRun.failedCount}</span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No scheduler runs recorded yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. SETTINGS */}
        <TabsContent value="settings" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">AiSensy Connection & Automation Settings</CardTitle>
              <CardDescription>
                Configure automated WhatsApp renewal reminders. When <code>AISENSY_DRY_RUN=true</code> in{" "}
                <code>backend/.env</code>, all sends are safely simulated.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Connection banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg border bg-muted/30">
                <div className="flex items-center gap-2.5">
                  {connection?.configured && connection?.reachable ? (
                    <Wifi className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <WifiOff className="w-5 h-5 text-amber-600" />
                  )}
                  <div>
                    <p className="text-sm font-medium">
                      {connection?.configured ? "API Key Configured" : "API Key Missing in backend/.env"}
                    </p>
                    <p className="text-xs text-muted-foreground">{connection?.message || "Click Test Connection to verify"}</p>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={handleTestConnection} disabled={testingConn}>
                  {testingConn ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-1.5" />}
                  Test Connection
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex items-center justify-between p-3.5 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium">Enable Daily Automation</p>
                    <p className="text-xs text-muted-foreground">Allow daily cron to process due renewals</p>
                  </div>
                  <Switch checked={formEnabled} onCheckedChange={setFormEnabled} />
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium">Dry-Run Mode</p>
                    <p className="text-xs text-muted-foreground">
                      {settings?.envDryRun
                        ? "Locked ON by AISENSY_DRY_RUN=true in backend/.env"
                        : "Simulate sends without calling AiSensy API"}
                    </p>
                  </div>
                  <Switch
                    checked={settings?.envDryRun ? true : formDryRun}
                    disabled={!!settings?.envDryRun}
                    onCheckedChange={setFormDryRun}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">AiSensy Campaign Name</label>
                  <Input value={formCampaign} onChange={(e) => setFormCampaign(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Approved Template Name</label>
                  <Input value={formTemplate} onChange={(e) => setFormTemplate(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Reminder Schedule (Days Before Renewal)</label>
                  <Input
                    value={formDaysStr}
                    onChange={(e) => setFormDaysStr(e.target.value)}
                    placeholder="30, 15, 7, 3, -1"
                  />
                  <p className="text-xs text-muted-foreground">Comma-separated integers (0 = renewal day, -1 = T+1 day after expiry)</p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Daily Send Time (IST / Asia/Kolkata)</label>
                  <Input type="time" value={formSendTime} onChange={(e) => setFormSendTime(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Support Details (Shown at Bottom of Reminder Templates)</label>
                  <Input
                    value={formSupportDetails}
                    onChange={(e) => setFormSupportDetails(e.target.value)}
                    placeholder="+91 9825027360"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Reactivation Charges (₹ Excl. GST, used in T4 &amp; T5)</label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={formReactivationFee}
                    onChange={(e) => setFormReactivationFee(e.target.value)}
                    placeholder="500"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button onClick={handleSaveSettings} disabled={savingSettings}>
                  {savingSettings && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
                  Save Settings
                </Button>
              </div>
            </CardContent>
          </Card>

          <RenewalTemplatesEditor onSaved={(updated) => setRenewalTemplates(updated)} />
        </TabsContent>

        {/* 3. CUSTOMER RENEWAL LIST */}
        <TabsContent value="renewals" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Customer Renewal List</CardTitle>
                  <CardDescription>{renewalsTotal} active workspace subscriptions</CardDescription>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      className="pl-8 w-56"
                      placeholder="Search name, email, phone..."
                      value={renewalsSearch}
                      onChange={(e) => {
                        setRenewalsSearch(e.target.value);
                        setRenewalsPage(1);
                      }}
                    />
                  </div>
                  <select
                    className="h-9 rounded-md border bg-background px-3 text-sm"
                    value={renewalsFilter}
                    onChange={(e) => {
                      setRenewalsFilter(e.target.value);
                      setRenewalsPage(1);
                    }}
                  >
                    <option value="all">All Active</option>
                    <option value="due_30">Due in 30 days</option>
                    <option value="due_7">Due in 7 days</option>
                    <option value="expired">Past Due</option>
                    <option value="invalid_phone">Missing Phone</option>
                  </select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">WhatsApp</th>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">Renewal Date</th>
                      <th className="py-2 pr-3">Storage</th>
                      <th className="py-2 pr-3">Last / Next Reminder</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingRenewals ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                          Loading renewals...
                        </td>
                      </tr>
                    ) : renewals.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          No matching subscriptions found.
                        </td>
                      </tr>
                    ) : (
                      renewals.map((r) => (
                        <tr key={r.workspaceId} className="border-b last:border-0">
                          <td className="py-2.5 pr-3">
                            <div className="font-medium">{r.name}</div>
                            <div className="text-xs text-muted-foreground">{r.email}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            {r.normalizedPhone ? (
                              <span className="font-mono text-xs">{r.normalizedPhone}</span>
                            ) : (
                              <Badge variant="outline" className="text-red-600 border-red-500/30">
                                INVALID_PHONE
                              </Badge>
                            )}
                          </td>
                          <td className="py-2.5 pr-3">{r.planName}</td>
                          <td className="py-2.5 pr-3">
                            <div>{r.renewalDate ? r.renewalDate.slice(0, 10) : "—"}</div>
                            {r.daysRemaining !== null && (
                              <span className="text-xs text-muted-foreground">
                                {r.daysRemaining >= 0 ? `${r.daysRemaining}d left` : `${Math.abs(r.daysRemaining)}d overdue`}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-xs">
                            {r.storageUsed} / {r.storageTotal}
                            <div className="text-muted-foreground">{r.sharedDrivesCount} Shared Drives</div>
                          </td>
                          <td className="py-2.5 pr-3 text-xs">
                            <div>Last: {r.lastReminderAt ? r.lastReminderAt.slice(0, 16) : "Never"}</div>
                            <div className="text-muted-foreground">Next: {r.nextReminderDate || "—"}</div>
                          </td>
                          <td className="py-2.5 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedUserId(String(r.userId));
                                setSelectedWorkspaceId(r.workspaceId);
                                setActiveTab("manual");
                                handleLoadPreview(r.userId, r.workspaceId);
                              }}
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" />
                              Preview / Send
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {renewalsTotal > 20 && (
                <div className="flex items-center justify-between mt-4 text-sm">
                  <span className="text-muted-foreground">
                    Page {renewalsPage} of {Math.ceil(renewalsTotal / 20)}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={renewalsPage <= 1}
                      onClick={() => setRenewalsPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={renewalsPage >= Math.ceil(renewalsTotal / 20)}
                      onClick={() => setRenewalsPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <RenewalTemplatesEditor onSaved={(updated) => setRenewalTemplates(updated)} />
        </TabsContent>

        {/* 4. MESSAGE HISTORY */}
        <TabsContent value="logs" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">WhatsApp Message History</CardTitle>
                  <CardDescription>{logsTotal} logged messages</CardDescription>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      className="pl-8 w-56"
                      placeholder="Search customer or phone..."
                      value={logsSearch}
                      onChange={(e) => {
                        setLogsSearch(e.target.value);
                        setLogsPage(1);
                      }}
                    />
                  </div>
                  <select
                    className="h-9 rounded-md border bg-background px-3 text-sm"
                    value={logsStatus}
                    onChange={(e) => {
                      setLogsStatus(e.target.value);
                      setLogsPage(1);
                    }}
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="DRY_RUN">DRY_RUN</option>
                    <option value="ACCEPTED">ACCEPTED</option>
                    <option value="DELIVERED">DELIVERED</option>
                    <option value="READ">READ</option>
                    <option value="FAILED">FAILED</option>
                  </select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Destination</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Timestamp</th>
                      <th className="py-2 pr-3">Details / Failure</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingLogs ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                          Loading logs...
                        </td>
                      </tr>
                    ) : logs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          No message logs yet.
                        </td>
                      </tr>
                    ) : (
                      logs.map((l) => (
                        <tr key={l.id} className="border-b last:border-0">
                          <td className="py-2.5 pr-3">
                            <div className="font-medium">{l.customerName || `User #${l.userId}`}</div>
                            <div className="text-xs text-muted-foreground">{l.customerEmail}</div>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-xs">{l.destination}</td>
                          <td className="py-2.5 pr-3 text-xs">{l.messageType}</td>
                          <td className="py-2.5 pr-3">{statusBadge(l.status)}</td>
                          <td className="py-2.5 pr-3 text-xs">{l.sentAt || l.createdAt}</td>
                          <td className="py-2.5 pr-3 text-xs max-w-xs truncate text-muted-foreground">
                            {l.failureReason || (l.externalMessageId ? `ID: ${l.externalMessageId}` : "OK")}
                          </td>
                          <td className="py-2.5 text-right">
                            {l.status === "FAILED" && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={retryingId === l.id}
                                onClick={() => handleRetryLog(l.id)}
                              >
                                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                Retry
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {logsTotal > 20 && (
                <div className="flex items-center justify-between mt-4 text-sm">
                  <span className="text-muted-foreground">
                    Page {logsPage} of {Math.ceil(logsTotal / 20)}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={logsPage <= 1}
                      onClick={() => setLogsPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={logsPage >= Math.ceil(logsTotal / 20)}
                      onClick={() => setLogsPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <RenewalTemplatesEditor onSaved={(updated) => setRenewalTemplates(updated)} />
        </TabsContent>

        {/* 5. MANUAL SENDING */}
        <TabsContent value="manual" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Select Customer & Send</CardTitle>
                <CardDescription>
                  Preview dynamic parameters <code>{"{{1}}"}</code>–<code>{"{{8}}"}</code> and send a test or manual
                  renewal reminder.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Customer ({manualCustomers.length} available)</label>
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-2.5 top-3 text-muted-foreground" />
                    <Input
                      className="pl-8"
                      placeholder="Filter customer by name, email, or phone..."
                      value={manualSearch}
                      onChange={(e) => setManualSearch(e.target.value)}
                    />
                  </div>
                  <select
                    className="w-full h-10 rounded-md border bg-background px-3 text-sm"
                    value={selectedUserId || (previewData?.userId ? String(previewData.userId) : "")}
                    onChange={(e) => {
                      const uid = e.target.value;
                      setSelectedUserId(uid);
                      const list = manualCustomers.length ? manualCustomers : renewals;
                      const found = list.find((r) => String(r.userId) === uid);
                      setSelectedWorkspaceId(found ? found.workspaceId : null);
                      if (uid) {
                        handleLoadPreview(parseInt(uid, 10), found ? found.workspaceId : null);
                      } else {
                        setPreviewData(null);
                      }
                    }}
                  >
                    <option value="">-- Select a customer --</option>
                    {previewData?.userId &&
                      !(manualCustomers.length ? manualCustomers : renewals).some(
                        (r) => String(r.userId) === String(previewData.userId)
                      ) && (
                        <option value={String(previewData.userId)}>
                          {previewData.customerName} ({previewData.email}) — {previewData.normalizedPhone || "No phone"}
                        </option>
                      )}
                    {(manualCustomers.length ? manualCustomers : renewals)
                      .filter((r) => {
                        const q = manualSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          r.name.toLowerCase().includes(q) ||
                          r.email.toLowerCase().includes(q) ||
                          (r.normalizedPhone || r.rawPhone || "").toLowerCase().includes(q)
                        );
                      })
                      .map((r) => (
                        <option key={`${r.userId}-${r.workspaceId}`} value={String(r.userId)}>
                          {r.name} ({r.email}) — {r.normalizedPhone || "No phone"}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium">Renewal Template (R0–R6)</label>
                    <button
                      type="button"
                      onClick={() => setActiveTab("settings")}
                      className="text-xs text-primary hover:underline cursor-pointer"
                    >
                      Configure R0–R6
                    </button>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-7 gap-1.5">
                    {renewalTemplates.map((tpl) => {
                      const isSel = tpl.code === selectedTemplateCode;
                      return (
                        <button
                          key={tpl.code}
                          type="button"
                          onClick={() => {
                            const uid = parseInt(selectedUserId || String(previewData?.userId || ""), 10);
                            const list = manualCustomers.length ? manualCustomers : renewals;
                            const matchedItem = list.find((r) => r.userId === uid);
                            applyTemplateForCustomer(tpl, matchedItem, previewData);
                          }}
                          className={`px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                            isSel
                              ? "bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30"
                              : "bg-surface-2 border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold">{tpl.code}</span>
                            <span className="text-[10px] opacity-80">{tpl.daysBefore}d</span>
                          </div>
                          <div className="text-[10px] truncate opacity-80 mt-0.5">{tpl.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Override Phone Number (Optional — for Test Sending)</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-2.5 top-3 text-muted-foreground" />
                    <Input
                      className="pl-8"
                      placeholder="e.g. 98XXXXXXXX (leave blank to use customer phone)"
                      value={overridePhone}
                      onChange={(e) => setOverridePhone(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => handleLoadPreview()}
                    disabled={loadingPreview || !(selectedUserId || previewData?.userId)}
                  >
                    {loadingPreview ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Eye className="w-4 h-4 mr-1.5" />}
                    Refresh Preview
                  </Button>
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => handleSendManual("TEST")}
                    disabled={sendingManual || !(selectedUserId || previewData?.userId)}
                  >
                    {sendingManual ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}
                    Send Test Message
                  </Button>
                  <Button
                    onClick={() => handleSendManual("MANUAL")}
                    disabled={sendingManual || !(selectedUserId || previewData?.userId)}
                  >
                    {sendingManual ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}
                    Trigger Renewal Reminder
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleOpenInWhatsApp}
                    disabled={!editablePreview.trim()}
                    className="border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10"
                  >
                    <MessageSquare className="w-4 h-4 mr-1.5" />
                    Open in WhatsApp
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Live Message Preview ({selectedTemplateCode}) — Editable</CardTitle>
                  <CardDescription>
                    {previewData
                      ? `To: ${overridePhone.trim() || previewData.normalizedPhone || "INVALID_PHONE"}`
                      : "Select a customer to render the WhatsApp template preview"}
                  </CardDescription>
                </div>
                {previewData && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const uid = parseInt(selectedUserId || String(previewData?.userId || ""), 10);
                      const list = manualCustomers.length ? manualCustomers : renewals;
                      const matchedItem = list.find((r) => r.userId === uid);
                      const tpl = renewalTemplates.find((t) => t.code === selectedTemplateCode) || renewalTemplates[0];
                      applyTemplateForCustomer(tpl, matchedItem, previewData);
                    }}
                    className="h-7 text-xs gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {previewData || editablePreview ? (
                  <Textarea
                    value={editablePreview}
                    onChange={(e) => setEditablePreview(e.target.value)}
                    rows={13}
                    className="bg-emerald-950/5 dark:bg-emerald-950/30 border-emerald-500/20 text-sm leading-relaxed font-sans resize-y"
                  />
                ) : (
                  <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                    No customer selected.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
