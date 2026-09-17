import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
    User, Lock, Bell, Loader2, Save, HardDrive,
    Monitor, Phone, Shield, Briefcase,
    CheckCircle2, AlertCircle, Info, FolderOpen,
    Clock, MapPin, ShieldAlert, ShieldCheck, ExternalLink,
    RefreshCw, CalendarClock, ArrowRightLeft, AtSign, Trash2, X,
    Eye, EyeOff, FolderPlus, Users, Plus,
    Copy, Download, KeyRound, Mail, PenTool, Send, Check, Printer, FileText, Undo2, Star
} from "lucide-react";
import UserLayout from "@/components/user/UserLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useUser } from "@/contexts/UserContext";
import { api } from "@/lib/api";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { APP_DOMAIN } from "@/lib/api-config";
import {
    Dialog, DialogContent, DialogDescription,
    DialogFooter, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";

// ── Helpers ───────────────────────────────────────────────────────────────────

function splitName(full?: string): { firstName: string; lastName: string } {
    const parts = (full || "").trim().split(/\s+/);
    return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
}

function formatBytes(bytes: number): string {
    if (!bytes) return "0 B";
    const gb = bytes / (1024 ** 3);
    if (gb >= 1) return gb.toFixed(2) + " GB";
    const mb = bytes / (1024 ** 2);
    if (mb >= 1) return mb.toFixed(1) + " MB";
    return (bytes / 1024).toFixed(0) + " KB";
}

function formatDate(dt: string): string {
    try {
        return new Date(dt).toLocaleString("en-IN", {
            year: "numeric", month: "short", day: "numeric",
            hour: "2-digit", minute: "2-digit",
        });
    } catch { return dt; }
}

// ── Storage Ring ──────────────────────────────────────────────────────────────

function StorageRing({ used, limit }: { used: number; limit: number }) {
    const pct = limit > 0 ? Math.min(used / limit, 1) : 0;
    const r = 52;
    const circ = 2 * Math.PI * r;
    const dash = pct * circ;
    const color = pct > 0.9 ? "#ef4444" : pct > 0.7 ? "#f59e0b" : "#3b82f6";

    return (
        <div className="flex flex-col items-center gap-3">
            <svg width="128" height="128" className="-rotate-90">
                <circle cx="64" cy="64" r={r} fill="none" stroke="currentColor" strokeWidth="10" className="text-muted/30" />
                <circle
                    cx="64" cy="64" r={r} fill="none"
                    stroke={color} strokeWidth="10"
                    strokeDasharray={`${dash} ${circ}`}
                    strokeLinecap="round"
                    style={{ transition: "stroke-dasharray 0.5s ease" }}
                />
            </svg>
            <div className="text-center -mt-2">
                <p className="text-lg font-bold text-foreground">{formatBytes(used)}</p>
                <p className="text-xs text-muted-foreground">of {limit > 0 ? formatBytes(limit) : "—"}</p>
            </div>
        </div>
    );
}

// ── Password target segment ───────────────────────────────────────────────────

type PwTarget = "portal" | "google" | "both";

function TargetPicker({ value, onChange }: { value: PwTarget; onChange: (v: PwTarget) => void }) {
    const opts: { v: PwTarget; label: string; desc: string }[] = [
        { v: "portal", label: "Portal only",    desc: "WebMyDrive login password" },
        { v: "google", label: "Google only",    desc: `@${APP_DOMAIN} account` },
        { v: "both",   label: "Both (keep same)", desc: "Sync both to same password" },
    ];
    return (
        <div className="grid sm:grid-cols-3 gap-2.5">
            {opts.map(o => {
                const selected = value === o.v;
                return (
                    <button
                        key={o.v}
                        type="button"
                        onClick={() => onChange(o.v)}
                        className={[
                            "rounded-xl border p-3 text-left transition-all relative",
                            selected
                                ? "border-primary bg-primary/5 ring-1 ring-primary shadow-xs"
                                : "border-border hover:border-primary/40 bg-card hover:bg-surface-2/60",
                        ].join(" ")}
                    >
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-foreground">{o.label}</p>
                            {selected && <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{o.desc}</p>
                    </button>
                );
            })}
        </div>
    );
}



export default function UserSettings() {

    const { user, updateUser } = useUser();

    // ── Profile tab ───────────────────────────────────────────────────────────
    const [nameLoading, setNameLoading] = useState(false);
    const [contactLoading, setContactLoading] = useState(false);
    const [recoveryLoading, setRecoveryLoading] = useState(false);

    const init = splitName(user.name);
    const [firstName, setFirstName] = useState(init.firstName);
    const [lastName,  setLastName]  = useState(init.lastName);
    const [phone,     setPhone]     = useState(user.phone    || "");
    const [country,   setCountry]   = useState(user.country  || "");
    const [timezone,  setTimezone]  = useState(user.timezone || "");
    const [recoveryEmail, setRecoveryEmail] = useState(user.recoveryEmail || "");
    const [recoveryPhone, setRecoveryPhone] = useState(user.recoveryPhone || "");

    useEffect(() => {
        const n = splitName(user.name);
        setFirstName(n.firstName);
        setLastName(n.lastName);
        setPhone(user.phone    || "");
        setCountry(user.country  || "");
        setTimezone(user.timezone || "");
        setRecoveryEmail(user.recoveryEmail || "");
        setRecoveryPhone(user.recoveryPhone || "");
    }, [user.name, user.phone, user.country, user.timezone, user.recoveryEmail, user.recoveryPhone]);

    async function saveName(e: React.FormEvent) {
        e.preventDefault();
        setNameLoading(true);
        try {
            await api.put("/user/profile/name", { firstName, lastName });
            updateUser({ name: `${firstName} ${lastName}`.trim(), firstName, lastName });
            toast.success("Name updated");
        } catch (err: any) { toast.error(err.message || "Failed"); }
        finally { setNameLoading(false); }
    }

    async function saveContact(e: React.FormEvent) {
        e.preventDefault();
        setContactLoading(true);
        try {
            await api.put("/user/profile/contact", { phone, country, timezone });
            updateUser({ phone, country, timezone });
            toast.success("Contact info updated");
        } catch (err: any) { toast.error(err.message || "Failed"); }
        finally { setContactLoading(false); }
    }

    async function saveRecovery(e: React.FormEvent) {
        e.preventDefault();
        setRecoveryLoading(true);
        try {
            await api.put("/user/profile/recovery", { recoveryEmail, recoveryPhone });
            updateUser({ recoveryEmail, recoveryPhone });
            toast.success("Recovery info updated");
        } catch (err: any) { toast.error(err.message || "Failed"); }
        finally { setRecoveryLoading(false); }
    }

    const [profileSaving, setProfileSaving] = useState(false);

    async function saveCombinedProfile(e: React.FormEvent) {
        e.preventDefault();
        setProfileSaving(true);
        try {
            await Promise.all([
                api.put("/user/profile/name", { firstName, lastName }),
                api.put("/user/profile/contact", { phone, country, timezone }),
                api.put("/user/profile/recovery", { recoveryEmail, recoveryPhone }),
            ]);
            updateUser({
                name: `${firstName} ${lastName}`.trim(),
                firstName,
                lastName,
                phone,
                country,
                timezone,
                recoveryEmail,
                recoveryPhone,
            });
            toast.success("Profile details and recovery contacts saved successfully");
        } catch (err: any) {
            toast.error(err.message || "Failed to save profile");
        } finally {
            setProfileSaving(false);
        }
    }

    // ── Account Rights (Rename & Aliases) ─────────────────────────────────────
    const [renaming, setRenaming] = useState(false);
    const [showRename, setShowRename] = useState(false);
    const [newEmail, setNewEmail] = useState("");
    const [showRenameWarningModal, setShowRenameWarningModal] = useState(false);
    const [confirmRenameUnderstood, setConfirmRenameUnderstood] = useState(false);
    const [aliases, setAliases] = useState<any[]>([]);
    const [aliasesLoading, setAliasesLoading] = useState(false);
    const [addingAlias, setAddingAlias] = useState(false);
    const [newAlias, setNewAlias] = useState("");

    const hasRenamedId = (user.idRenameCount ?? 0) >= 1;

    useEffect(() => {
        setAliasesLoading(true);
        api.get("/user/aliases")
            .then(d => setAliases(d.aliases || []))
            .catch(() => setAliases([]))
            .finally(() => setAliasesLoading(false));
    }, []);

    function handleInitiateRename(e: React.FormEvent) {
        e.preventDefault();
        const trimmed = newEmail.toLowerCase().trim();
        if (!trimmed || !trimmed.includes("@")) {
            toast.error("Please enter a valid email address.");
            return;
        }
        if (trimmed === user.email.toLowerCase().trim()) {
            toast.error("New email must be different from current email.");
            return;
        }
        setConfirmRenameUnderstood(false);
        setShowRenameWarningModal(true);
    }

    async function executeRename() {
        setRenaming(true);
        try {
            const res = await api.patch("/user/rename", { newEmail: newEmail.toLowerCase().trim() });
            setShowRenameWarningModal(false);
            toast.success(res.message || "Account renamed successfully! Please log in again with your new email.");
            setTimeout(() => { window.location.href = "/user/login"; }, 2000);
        } catch (err: any) {
            toast.error(err.message || "Failed to rename account");
        } finally {
            setRenaming(false);
        }
    }

    async function addAlias(e: React.FormEvent) {
        e.preventDefault();
        setAddingAlias(true);
        try {
            const res = await api.post("/user/aliases", { aliasEmail: newAlias });
            setAliases([res.alias, ...aliases]);
            setNewAlias("");
            toast.success("Alias added successfully");
        } catch (err: any) { toast.error(err.message || "Failed to add alias"); }
        finally { setAddingAlias(false); }
    }

    async function removeAlias(id: number) {
        if (!confirm("Are you sure you want to remove this alias?")) return;
        try {
            await api.delete(`/user/aliases/${id}`);
            setAliases(aliases.filter(a => a.id !== id));
            toast.success("Alias removed");
        } catch (err: any) { toast.error(err.message || "Failed to remove alias"); }
    }

    // ── Security tab ──────────────────────────────────────────────────────────
    const [pwTarget, setPwTarget] = useState<PwTarget>("portal");
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword,     setNewPassword]     = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [passwordLoading, setPasswordLoading] = useState(false);
    const [showCurrentPw,   setShowCurrentPw]   = useState(false);
    const [showNewPw,       setShowNewPw]       = useState(false);
    const [showConfirmPw,   setShowConfirmPw]   = useState(false);

    async function handleChangePassword(e: React.FormEvent) {
        e.preventDefault();
        if (newPassword !== confirmPassword) { toast.error("Passwords do not match"); return; }
        if (newPassword.length < 8)          { toast.error("Password must be at least 8 characters"); return; }
        setPasswordLoading(true);
        try {
            const res = await api.post("/auth/change-password", {
                currentPassword,
                newPassword,
                target: pwTarget,
            });
            const parts: string[] = [];
            if (res.portalUpdated) parts.push("portal");
            if (res.googleUpdated) parts.push("Google Workspace");
            toast.success(`Password updated for: ${parts.join(" & ") || "nothing"}`);
            if (!res.googleUpdated && (pwTarget === "google" || pwTarget === "both")) {
                toast.warning("Google Workspace password could not be updated — your workspace may not be provisioned yet.");
            }
            setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
            setShowCurrentPw(false); setShowNewPw(false); setShowConfirmPw(false);
        } catch (err: any) { toast.error(err.message || "Failed"); }
        finally { setPasswordLoading(false); }
    }

    // Login history — real data from AuditLog
    const [loginHistory, setLoginHistory] = useState<{ ip: string; date: string }[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    useEffect(() => {
        setHistoryLoading(true);
        api.get("/user/login-history")
            .then(d => setLoginHistory(d.history ?? []))
            .catch(() => setLoginHistory([]))
            .finally(() => setHistoryLoading(false));
    }, []);

    // Sessions — real data from UserSession table
    const [sessions, setSessions] = useState<{
        id: number; ip: string; device: string; createdAt: string; current: boolean;
    }[]>([]);
    const [sessionsLoading, setSessionsLoading] = useState(false);

    useEffect(() => {
        setSessionsLoading(true);
        api.get("/user/sessions")
            .then(d => setSessions(d.sessions ?? []))
            .catch(() => setSessions([]))
            .finally(() => setSessionsLoading(false));
    }, []);

    async function revokeSession(id: number) {
        try {
            await api.delete(`/user/sessions/${id}`);
            setSessions(prev => prev.filter(s => s.id !== id));
            toast.success("Session revoked");
        } catch { toast.error("Could not revoke session"); }
    }

    // ── Storage tab ───────────────────────────────────────────────────────────
    const [storageLoading, setStorageLoading] = useState(false);
    const [storageData, setStorageData] = useState<{
        used: number; limit: number; source?: string;
        breakdown: { drive: number; driveTrash: number; mail: number };
    } | null>(null);

    useEffect(() => {
        setStorageLoading(true);
        api.get("/user/storage")
            .then(d => setStorageData(d))
            .catch(() => setStorageData({ used: 0, limit: 0, breakdown: { drive: 0, driveTrash: 0, mail: 0 } }))
            .finally(() => setStorageLoading(false));
    }, []);

    // ── 2FA Status ────────────────────────────────────────────────────────────
    const [twoFAEnabled, setTwoFAEnabled] = useState<boolean | null>(null);
    const [twoFAProvisioned, setTwoFAProvisioned] = useState(false);

    useEffect(() => {
        api.get("/user/workspace-security")
            .then(d => {
                setTwoFAProvisioned(d.provisioned ?? false);
                setTwoFAEnabled(d.twoFAEnabled ?? null);
            })
            .catch(() => { setTwoFAProvisioned(false); setTwoFAEnabled(null); });
    }, []);

    // ── Task 34: 2FA Backup Codes ─────────────────────────────────────────────
    const [backupCodes, setBackupCodes] = useState<string[]>([]);
    const [backupCodesLoading, setBackupCodesLoading] = useState(false);
    const [backupCodesGenerating, setBackupCodesGenerating] = useState(false);
    const [backupCodesCopied, setBackupCodesCopied] = useState(false);
    const [backupCodesScopeNeeded, setBackupCodesScopeNeeded] = useState(false);

    const fetchBackupCodes = () => {
        setBackupCodesLoading(true);
        api.get("/user/backup-codes")
            .then(d => {
                if (d.success) {
                    setBackupCodes(d.codes || []);
                    setBackupCodesScopeNeeded(false);
                } else if (d.error && (d.error.includes("unauthorized_client") || d.error.includes("insufficientPermissions") || d.error.includes("PERMISSION_DENIED"))) {
                    setBackupCodesScopeNeeded(true);
                }
            })
            .catch(() => {})
            .finally(() => setBackupCodesLoading(false));
    };

    useEffect(() => {
        fetchBackupCodes();
    }, []);

    async function handleGenerateBackupCodes() {
        setBackupCodesGenerating(true);
        try {
            const d = await api.post("/user/backup-codes/generate", {});
            if (d.success) {
                setBackupCodes(d.codes || []);
                setBackupCodesScopeNeeded(false);
                toast.success("10 new emergency backup codes generated!");
            } else {
                toast.error(d.error || "Failed to generate backup codes");
            }
        } catch (err: any) {
            if (err.message?.includes("unauthorized_client") || err.message?.includes("PERMISSION_DENIED")) {
                setBackupCodesScopeNeeded(true);
                toast.error("Google Admin scope required: admin.directory.user.security");
            } else {
                toast.error(err.message || "Failed to generate backup codes");
            }
        } finally {
            setBackupCodesGenerating(false);
        }
    }

    function copyBackupCodes() {
        if (!backupCodes.length) return;
        navigator.clipboard.writeText(backupCodes.join("\n"));
        setBackupCodesCopied(true);
        toast.success("All 10 backup codes copied to clipboard");
        setTimeout(() => setBackupCodesCopied(false), 2500);
    }

    function downloadBackupCodes() {
        if (!backupCodes.length) return;
        const content = `Google Workspace 2-Step Verification Backup Codes\nAccount: ${user.email}\nGenerated: ${new Date().toLocaleString()}\n\nEach code can only be used once:\n` + backupCodes.map((c, i) => `${i + 1}. ${c}`).join("\n") + "\n\nStore these codes in a safe, confidential place.";
        const blob = new Blob([content], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `google-backup-codes-${user.email}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Backup codes downloaded");
    }

    // ── Task 36: Drive Trash / Bin Restoration ────────────────────────────────
    const [trashFiles, setTrashFiles] = useState<any[]>([]);
    const [trashLoading, setTrashLoading] = useState(false);
    const [restoringFileId, setRestoringFileId] = useState<string | null>(null);

    const fetchDriveTrash = () => {
        setTrashLoading(true);
        api.get("/user/drive/trash")
            .then(d => {
                if (d.success) {
                    setTrashFiles(d.files || []);
                }
            })
            .catch(() => {})
            .finally(() => setTrashLoading(false));
    };

    useEffect(() => {
        fetchDriveTrash();
    }, []);

    async function handleRestoreFile(fileId: string, fileName: string) {
        setRestoringFileId(fileId);
        try {
            const res = await api.post("/user/drive/trash/restore", { fileId });
            if (res.success) {
                toast.success(`"${fileName}" restored back to your Google Drive!`);
                setTrashFiles(prev => prev.filter(f => f.id !== fileId));
            } else {
                toast.error(res.error || "Failed to restore file");
            }
        } catch (err: any) {
            toast.error(err.message || "Failed to restore file");
        } finally {
            setRestoringFileId(null);
        }
    }

    // ── Tasks 11, 12, 28: Gmail Signature & Forwarding ───────────────────────
    const [gmailSignature, setGmailSignature] = useState("");
    const [gmailDisplayName, setGmailDisplayName] = useState("");
    const [signatureLoading, setSignatureLoading] = useState(false);
    const [signatureSaving, setSignatureSaving] = useState(false);
    const [signatureScopeNeeded, setSignatureScopeNeeded] = useState(false);
    const [signaturePreviewTab, setSignaturePreviewTab] = useState<"preview" | "code">("preview");
    interface AutoForwardingConfig {
        enabled: boolean;
        email: string;
        disposition: "leaveInInbox" | "archive" | "markRead" | "trash";
        liveSynced?: boolean;
    }

    const [forwardingAddresses, setForwardingAddresses] = useState<any[]>([]);
    const [forwardingInput, setForwardingInput] = useState("");
    const [forwardingLoading, setForwardingLoading] = useState(false);
    const [forwardingAdding, setForwardingAdding] = useState(false);
    const [autoForwarding, setAutoForwarding] = useState<AutoForwardingConfig>({
        enabled: false,
        email: "",
        disposition: "leaveInInbox"
    });
    const [forwardingTargetEmail, setForwardingTargetEmail] = useState("");
    const [forwardingDisposition, setForwardingDisposition] = useState<"leaveInInbox" | "archive" | "markRead" | "trash">("leaveInInbox");
    const [autoForwardingSaving, setAutoForwardingSaving] = useState(false);
    const [forwardingDeletingEmail, setForwardingDeletingEmail] = useState<string | null>(null);

    // ── Task 31: Send-As Addresses ───────────────────────────────────────────
    interface SendAsItem {
        sendAsEmail: string;
        displayName: string;
        replyToAddress: string;
        isDefault: boolean;
        isPrimary: boolean;
        treatAsAlias: boolean;
        verificationStatus: string;
    }
    const [sendAsList, setSendAsList] = useState<SendAsItem[]>([]);
    const [sendAsLoading, setSendAsLoading] = useState(false);
    const [sendAsEmailInput, setSendAsEmailInput] = useState("");
    const [sendAsNameInput, setSendAsNameInput] = useState("");
    const [sendAsReplyToInput, setSendAsReplyToInput] = useState("");
    const [sendAsTreatAsAlias, setSendAsTreatAsAlias] = useState(true);
    const [sendAsSubmitting, setSendAsSubmitting] = useState(false);

    const fetchSignatureAndForwarding = () => {
        setSignatureLoading(true);
        api.get("/user/email/signature")
            .then(d => {
                if (d.success) {
                    setGmailSignature(d.signature || "");
                    setGmailDisplayName(d.displayName || "");
                    setSignatureScopeNeeded(false);
                } else if (d.error && d.error.includes("unauthorized_client")) {
                    setSignatureScopeNeeded(true);
                }
            })
            .catch(() => {})
            .finally(() => setSignatureLoading(false));

        setForwardingLoading(true);
        api.get("/user/email/forwarding")
            .then(d => {
                if (d.success) {
                    const addrs = d.addresses || [];
                    setForwardingAddresses(addrs);
                    if (d.autoForwarding) {
                        setAutoForwarding(d.autoForwarding);
                        if (d.autoForwarding.email) {
                            setForwardingTargetEmail(d.autoForwarding.email);
                        } else if (addrs.length > 0) {
                            setForwardingTargetEmail(addrs[0].forwardingEmail);
                        }
                        if (d.autoForwarding.disposition) {
                            setForwardingDisposition(d.autoForwarding.disposition);
                        }
                    } else if (addrs.length > 0) {
                        setForwardingTargetEmail(addrs[0].forwardingEmail);
                    }
                }
            })
            .catch(() => {})
            .finally(() => setForwardingLoading(false));

        setSendAsLoading(true);
        api.get("/user/email/send-as")
            .then(d => {
                if (d.success) {
                    setSendAsList(d.sendAs || []);
                }
            })
            .catch(() => {})
            .finally(() => setSendAsLoading(false));
    };

    useEffect(() => {
        fetchSignatureAndForwarding();
    }, []);

    async function handleSaveSignature() {
        setSignatureSaving(true);
        try {
            const res = await api.put("/user/email/signature", {
                signature: gmailSignature,
                displayName: gmailDisplayName,
            });
            if (res.success) {
                toast.success("Gmail signature updated live!");
            } else {
                toast.error(res.error || "Failed to save signature");
            }
        } catch (err: any) {
            if (err.message?.includes("unauthorized_client")) {
                setSignatureScopeNeeded(true);
                toast.error("Google Admin scope required: gmail.settings.basic");
            } else {
                toast.error(err.message || "Failed to save signature");
            }
        } finally {
            setSignatureSaving(false);
        }
    }

    async function handleAddForwarding(e: React.FormEvent) {
        e.preventDefault();
        if (!forwardingInput.trim()) return;
        setForwardingAdding(true);
        try {
            const res = await api.post("/user/email/forwarding", { forwardingEmail: forwardingInput.trim() });
            if (res.success) {
                toast.success(`Verification link sent to ${forwardingInput}! Check that inbox to confirm.`);
                setForwardingAddresses(prev => [...prev, { forwardingEmail: forwardingInput.trim(), verificationStatus: 'pending' }]);
                setForwardingInput("");
            } else {
                toast.error(res.error || "Failed to add forwarding address");
            }
        } catch (err: any) {
            if (err.message?.includes("unauthorized_client")) {
                toast.error("Google Admin scope required: gmail.settings.sharing");
            } else {
                toast.error(err.message || "Failed to add forwarding address");
            }
        } finally {
            setForwardingAdding(false);
        }
    }

    async function handleSaveAutoForwarding(enableState: boolean, targetEmail?: string, disp?: "leaveInInbox" | "archive" | "markRead" | "trash") {
        const emailToUse = targetEmail !== undefined ? targetEmail : forwardingTargetEmail;
        const dispToUse = disp !== undefined ? disp : forwardingDisposition;

        if (enableState && !emailToUse) {
            toast.error("Please select or add a forwarding destination email address.");
            return;
        }

        setAutoForwardingSaving(true);
        try {
            const res = await api.put("/user/email/forwarding/auto", {
                enabled: enableState,
                forwardingEmail: enableState ? emailToUse : "",
                disposition: dispToUse,
            });
            if (res.success && res.autoForwarding) {
                setAutoForwarding(res.autoForwarding);
                if (enableState) {
                    toast.success(`Auto-forwarding active! Incoming emails forwarded to ${emailToUse}`);
                } else {
                    toast.success("Auto-forwarding disabled. All incoming mail stays in your inbox.");
                }
                api.get("/user/email/forwarding").then(d => {
                    if (d.success) {
                        setForwardingAddresses(d.addresses || []);
                        if (d.autoForwarding) setAutoForwarding(d.autoForwarding);
                    }
                });
            } else {
                toast.error(res.error || "Failed to update forwarding settings");
            }
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message || "Failed to update forwarding settings");
        } finally {
            setAutoForwardingSaving(false);
        }
    }

    async function handleDeleteForwarding(email: string) {
        if (!confirm(`Are you sure you want to delete ${email} from forwarding addresses?`)) return;
        setForwardingDeletingEmail(email);
        try {
            const res = await api.delete("/user/email/forwarding", {
                forwardingEmail: email,
            });
            if (res.success) {
                toast.success(`Removed ${email} from forwarding addresses`);
                setForwardingAddresses(prev => prev.filter(item => item.forwardingEmail.toLowerCase() !== email.toLowerCase()));
                if (autoForwarding.email.toLowerCase() === email.toLowerCase()) {
                    setAutoForwarding(prev => ({ ...prev, enabled: false, email: "" }));
                }
            } else {
                toast.error(res.error || "Failed to remove forwarding address");
            }
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message || "Failed to remove forwarding address");
        } finally {
            setForwardingDeletingEmail(null);
        }
    }

    async function handleAddSendAs(e: React.FormEvent) {
        e.preventDefault();
        if (!sendAsEmailInput.trim() || !sendAsNameInput.trim()) {
            toast.error("Send-As Email and Display Name are required");
            return;
        }
        setSendAsSubmitting(true);
        try {
            const res = await api.post("/user/email/send-as", {
                sendAsEmail: sendAsEmailInput.trim(),
                displayName: sendAsNameInput.trim(),
                replyTo: sendAsReplyToInput.trim() || undefined,
                treatAsAlias: sendAsTreatAsAlias,
            });
            if (res.success) {
                toast.success(`Send As address ${sendAsEmailInput} configured successfully!`);
                setSendAsEmailInput("");
                setSendAsNameInput("");
                setSendAsReplyToInput("");
                api.get("/user/email/send-as").then(d => {
                    if (d.success) setSendAsList(d.sendAs || []);
                });
            } else {
                toast.error(res.error || "Failed to configure Send-As address");
            }
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message || "Failed to add Send-As address");
        } finally {
            setSendAsSubmitting(false);
        }
    }

    async function handleSetDefaultSendAs(email: string) {
        try {
            const res = await api.put("/user/email/send-as/default", { sendAsEmail: email });
            if (res.success) {
                toast.success(`${email} is now your default sender address!`);
                setSendAsList(prev => prev.map(item => ({
                    ...item,
                    isDefault: item.sendAsEmail.toLowerCase() === email.toLowerCase()
                })));
            } else {
                toast.error(res.error || "Failed to set default sender");
            }
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message || "Failed to set default sender");
        }
    }

    async function handleDeleteSendAs(email: string) {
        if (!confirm(`Are you sure you want to remove ${email} from your Send-As addresses?`)) return;
        try {
            const res = await api.delete("/user/email/send-as", { data: { sendAsEmail: email } });
            if (res.success) {
                toast.success(`Removed ${email} from Send-As`);
                setSendAsList(prev => prev.filter(item => item.sendAsEmail.toLowerCase() !== email.toLowerCase()));
            } else {
                toast.error(res.error || "Failed to remove Send-As address");
            }
        } catch (err: any) {
            toast.error(err.response?.data?.error || err.message || "Failed to remove Send-As address");
        }
    }

    // ── Auto-Renewal ──────────────────────────────────────────────────────────
    const [autoRenew, setAutoRenew]           = useState(false);
    const [mandateStatus, setMandateStatus]   = useState<"none" | "pending" | "active">("none");
    const [autoRenewLoading, setAutoRenewLoading] = useState(false);

    useEffect(() => {
        api.get("/user/autorenewal-status")
            .then(d => {
                setAutoRenew(d.autoRenew ?? false);
                setMandateStatus(d.mandateStatus ?? "none");
            })
            .catch(() => {});
    }, []);

    async function handleEnableAutoRenewal() {
        setAutoRenewLoading(true);
        try {
            const res = await api.post("/user/enable-autorenewal", {});
            if (!res.success) { toast.error(res.error || "Failed to enable auto-renewal"); return; }

            setAutoRenew(true);
            setMandateStatus("pending");

            // Open Zoho mandate widget for user to authorize
            const loadAndOpen = async () => {
                const zpay = new (window as any).ZPayments({
                    account_id: res.account_id,
                    domain: "IN",
                    otherOptions: { api_key: res.api_key },
                });
                try {
                    await zpay.requestPaymentMethod({
                        payments_session_id: res.mandate_session_id,
                        transaction_type: "mandate",
                        amount: parseFloat(res.max_amount).toFixed(2),
                        currency_code: "INR",
                        business: "WebMyDrive",
                        description: "WebMyDrive Auto-Renewal Authorization",
                    });
                    // After widget completes, confirm with backend
                    const confirm = await api.post("/user/confirm-mandate", {});
                    if (confirm.mandateStatus === "active") {
                        setMandateStatus("active");
                        toast.success("Auto-renewal is now active.");
                    } else {
                        toast.info("Authorization is being processed. Check back in a moment.");
                    }
                } catch {
                    toast.info("Complete the mandate authorization to activate auto-renewal.");
                }
            };

            if ((window as any).ZPayments) {
                loadAndOpen();
            } else {
                const script = document.createElement("script");
                script.src = "https://static.zohocdn.com/zpay/zpay-js/v1/zpayments.js";
                script.async = true;
                script.onload = loadAndOpen;
                script.onerror = () => toast.error("Failed to load payment widget.");
                document.body.appendChild(script);
            }
        } catch (err: any) {
            toast.error(err.message || "Failed to enable auto-renewal");
        } finally {
            setAutoRenewLoading(false);
        }
    }

    async function handleDisableAutoRenewal() {
        if (!confirm("Disable auto-renewal? Your subscription will not renew automatically.")) return;
        setAutoRenewLoading(true);
        try {
            await api.post("/user/disable-autorenewal", {});
            setAutoRenew(false);
            setMandateStatus("none");
            toast.success("Auto-renewal disabled.");
        } catch (err: any) {
            toast.error(err.message || "Failed to disable auto-renewal");
        } finally {
            setAutoRenewLoading(false);
        }
    }

    async function handleCheckMandateStatus() {
        setAutoRenewLoading(true);
        try {
            const res = await api.post("/user/confirm-mandate", {});
            setMandateStatus(res.mandateStatus ?? "pending");
            if (res.mandateStatus === "active") toast.success("Auto-renewal mandate is now active.");
            else toast.info("Mandate not yet authorized. Please complete the bank approval.");
        } catch (err: any) {
            toast.error(err.message || "Failed to check mandate status");
        } finally {
            setAutoRenewLoading(false);
        }
    }

    // ── Workspace & Shared Drives ──────────────────────────────────────────
    interface SharedDriveItem {
        id: string;
        name: string;
        createdTime: string;
        storageUsed: number;
        activeBytes?: number;
        trashBytes?: number;
        fileCount: number;
        folderCount?: number;
        trashCount?: number;
        totalItems?: number;
        itemLimit?: number;
        quotaPercent?: number;
        isDemo?: boolean;
    }

    const DEMO_SHARED_DRIVES: SharedDriveItem[] = [
        {
            id: "0AJk1_demo_marketing_team",
            name: "Marketing & Brand Assets",
            createdTime: "2026-08-01T10:00:00Z",
            storageUsed: 36980000000,
            activeBytes: 34850000000,
            trashBytes: 2130000000,
            fileCount: 2840,
            folderCount: 145,
            trashCount: 84,
            totalItems: 3069,
            itemLimit: 400000,
            quotaPercent: 0.77,
            isDemo: true,
        },
        {
            id: "0AJk2_demo_client_projects",
            name: "Client Deliverables & Projects",
            createdTime: "2026-08-28T14:30:00Z",
            storageUsed: 24260000000,
            activeBytes: 23110000000,
            trashBytes: 1150000000,
            fileCount: 1920,
            folderCount: 88,
            trashCount: 32,
            totalItems: 2040,
            itemLimit: 400000,
            quotaPercent: 0.51,
            isDemo: true,
        },
    ];

    const [drivesLoading, setDrivesLoading] = useState(false);
    const [sharedDrives, setSharedDrives] = useState<SharedDriveItem[]>(DEMO_SHARED_DRIVES);
    const [drivesProvisioned, setDrivesProvisioned] = useState(true);

    const [createDriveOpen, setCreateDriveOpen] = useState(false);
    const [newDriveName, setNewDriveName] = useState("");
    const [driveMembers, setDriveMembers] = useState<{ email: string; role: string }[]>([]);
    const [memberInputEmail, setMemberInputEmail] = useState("");
    const [memberInputRole, setMemberInputRole] = useState("fileOrganizer");
    const [creatingDrive, setCreatingDrive] = useState(false);

    useEffect(() => {
        setDrivesLoading(true);
        api.get("/user/shared-drives")
            .then(d => {
                if (d.drives && d.drives.length > 0) {
                    setSharedDrives(d.drives);
                } else {
                    setSharedDrives(DEMO_SHARED_DRIVES);
                }
                setDrivesProvisioned(d.provisioned ?? true);
            })
            .catch(() => { setSharedDrives(DEMO_SHARED_DRIVES); setDrivesProvisioned(true); })
            .finally(() => setDrivesLoading(false));
    }, []);

    const handleAddMember = () => {
        const email = memberInputEmail.trim();
        if (!email) return;
        if (!email.includes("@") || !email.includes(".")) {
            toast.error("Please enter a valid email address");
            return;
        }
        if (driveMembers.some(m => m.email.toLowerCase() === email.toLowerCase())) {
            toast.error("Member already added to the list");
            return;
        }
        setDriveMembers(prev => [...prev, { email, role: memberInputRole }]);
        setMemberInputEmail("");
        setMemberInputRole("fileOrganizer");
    };

    const handleRemoveMember = (idx: number) => {
        setDriveMembers(prev => prev.filter((_, i) => i !== idx));
    };

    const handleCreateSharedDrive = async (e: React.FormEvent) => {
        e.preventDefault();
        const name = newDriveName.trim();
        if (!name) {
            toast.error("Please enter a drive name");
            return;
        }

        let finalMembers = [...driveMembers];
        const pendingEmail = memberInputEmail.trim();
        if (pendingEmail && pendingEmail.includes("@") && pendingEmail.includes(".")) {
            if (!finalMembers.some(m => m.email.toLowerCase() === pendingEmail.toLowerCase())) {
                finalMembers.push({ email: pendingEmail, role: memberInputRole });
            }
        }

        setCreatingDrive(true);
        try {
            const res = await api.post("/user/shared-drives", {
                name,
                members: finalMembers,
            });
            if (res.drive) {
                setSharedDrives(prev => [res.drive, ...prev]);
            }
            toast.success(res.message || "Shared drive created successfully!");
            setCreateDriveOpen(false);
            setNewDriveName("");
            setDriveMembers([]);
            setMemberInputEmail("");
        } catch (err: any) {
            toast.error(err.message || "Failed to create shared drive");
        } finally {
            setCreatingDrive(false);
        }
    };

    const totalSharedStorage = sharedDrives.reduce((acc, d) => acc + (d.storageUsed || 0), 0);
    const totalActiveBytes = sharedDrives.reduce((acc, d) => acc + (d.activeBytes ?? d.storageUsed ?? 0), 0);
    const totalTrashBytes = sharedDrives.reduce((acc, d) => acc + (d.trashBytes ?? 0), 0);
    const totalActiveFiles = sharedDrives.reduce((acc, d) => acc + (d.fileCount ?? 0), 0);
    const totalTrashFiles = sharedDrives.reduce((acc, d) => acc + (d.trashCount ?? 0), 0);
    const totalItemsCount = sharedDrives.reduce((acc, d) => acc + (d.totalItems ?? d.fileCount ?? 0), 0);
    const sharedLimit = (storageData?.limit && storageData.limit > 0) ? storageData.limit : (905 * 1024 * 1024 * 1024);
    const hasDemoDrives = sharedDrives.some(d => d.isDemo);

    // ── Render ────────────────────────────────────────────────────────────────
    return (
        <UserLayout>
            <div className="space-y-6 w-full relative">
                <div>
                    <h1 className="text-2xl font-bold text-foreground">Account Settings</h1>
                    <p className="text-xs text-muted-foreground mt-0.5">Manage your profile, security, and account preferences.</p>
                </div>
                <Tabs defaultValue="profile" className="w-full">
                    <TabsList className="mb-4 bg-surface-3 p-1 rounded-lg flex-wrap h-auto gap-1">
                        <TabsTrigger value="profile"       className="gap-1.5 px-4 py-2"><User      className="w-4 h-4" /> Profile</TabsTrigger>
                        <TabsTrigger value="security"      className="gap-1.5 px-4 py-2"><Lock      className="w-4 h-4" /> Security</TabsTrigger>
                        <TabsTrigger value="storage"       className="gap-1.5 px-4 py-2"><HardDrive className="w-4 h-4" /> Storage</TabsTrigger>
                        <TabsTrigger value="workspace"     className="gap-1.5 px-4 py-2"><Briefcase className="w-4 h-4" /> Workspace</TabsTrigger>
                        <TabsTrigger value="email"         className="gap-1.5 px-4 py-2"><Mail      className="w-4 h-4" /> Email & Signature</TabsTrigger>
                        <TabsTrigger value="notifications" className="gap-1.5 px-4 py-2"><Bell      className="w-4 h-4" /> Notifications</TabsTrigger>
                    </TabsList>

                    {/* ── Profile ─────────────────────────────────────────── */}
                    <TabsContent value="profile" className="space-y-5">
                        {/* 1. Account Identity & Email Routing Card */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/50">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                                            <AtSign className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-base font-semibold">Account Identity & Email Routing</CardTitle>
                                            <CardDescription className="text-xs">Primary username and secondary aliases for @{APP_DOMAIN}</CardDescription>
                                        </div>
                                    </div>
                                    {Boolean(user.hasAdminAccess) && (
                                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                                            Self-Service Enabled
                                        </span>
                                    )}
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-5">
                                {/* Primary Account ID */}
                                <div className="rounded-xl bg-surface-2/70 border border-border/70 p-3.5 space-y-3">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Primary Account Email</Label>
                                            <p className="font-mono text-sm font-semibold text-foreground mt-0.5">{user.email}</p>
                                        </div>
                                        {Boolean(user.hasAdminAccess) && (
                                            (user.userRights?.canRenameId === false) ? (
                                                <div
                                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted text-muted-foreground text-xs border border-border shrink-0 select-none"
                                                    title="Account ID rename has been disabled by the administrator."
                                                >
                                                    <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                                                    <span className="font-medium">Rename Disabled by Admin</span>
                                                </div>
                                            ) : hasRenamedId ? (
                                                <div
                                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted text-muted-foreground text-xs border border-border shrink-0 select-none"
                                                    title="Account ID can only be renamed once. You have already used your one-time rename."
                                                >
                                                    <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                                                    <span className="font-medium">Rename Limit Reached (1/1)</span>
                                                </div>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant={showRename ? "secondary" : "outline"}
                                                    onClick={() => setShowRename(!showRename)}
                                                    className="h-7 text-xs gap-1.5 shrink-0 border-border"
                                                >
                                                    <ArrowRightLeft className="w-3.5 h-3.5 text-amber-500" />
                                                    {showRename ? "Cancel" : "Rename ID"}
                                                </Button>
                                            )
                                        )}
                                    </div>

                                    {/* Inline Rename Form (only if rename not yet used and allowed) */}
                                    {showRename && (user.userRights?.canRenameId !== false) && !hasRenamedId && Boolean(user.hasAdminAccess) && (
                                        <form onSubmit={handleInitiateRename} className="pt-3 border-t border-border/60 space-y-3">
                                            <div className="space-y-1">
                                                <Label className="text-xs font-medium">New Account Email</Label>
                                                <Input
                                                    type="email"
                                                    value={newEmail}
                                                    onChange={(e) => setNewEmail(e.target.value)}
                                                    placeholder={`new-id@${APP_DOMAIN}`}
                                                    disabled={renaming}
                                                    className="h-8 text-xs font-mono"
                                                    required
                                                />
                                            </div>
                                            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                                                <p className="font-semibold mb-0.5 flex items-center gap-1.5">
                                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" /> One-Time Rename Policy
                                                </p>
                                                You can only rename your primary ID <strong>once</strong>. After this, your ID is permanent. The previous address will temporarily remain an alias for 3 minutes before automatic deletion.
                                            </div>
                                            <div className="flex gap-2">
                                                <Button type="submit" size="sm" disabled={renaming} className="h-8 text-xs bg-amber-600 hover:bg-amber-700 text-white gap-1.5">
                                                    <ArrowRightLeft className="w-3.5 h-3.5" /> Review &amp; Rename ID
                                                </Button>
                                                <Button type="button" size="sm" variant="ghost" onClick={() => setShowRename(false)} className="h-8 text-xs">
                                                    Cancel
                                                </Button>
                                            </div>
                                        </form>
                                    )}

                                    {/* One-Time Rename Disclaimer Warning Dialog */}
                                    <Dialog open={showRenameWarningModal} onOpenChange={setShowRenameWarningModal}>
                                        <DialogContent className="sm:max-w-md">
                                            <DialogHeader>
                                                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                                                    <AlertTriangle className="w-5 h-5" />
                                                    <DialogTitle className="text-base font-semibold">
                                                        Warning: One-Time Account ID Rename
                                                    </DialogTitle>
                                                </div>
                                                <DialogDescription className="text-xs text-muted-foreground pt-1">
                                                    Please review this critical policy disclaimer carefully before confirming your rename.
                                                </DialogDescription>
                                            </DialogHeader>

                                            <div className="space-y-3 py-2 text-xs">
                                                <div className="p-3 bg-surface-2 rounded-lg space-y-1 font-mono">
                                                    <div className="text-muted-foreground text-[11px]">Current ID: <span className="text-foreground font-semibold">{user.email}</span></div>
                                                    <div className="text-primary text-[11px]">New ID: <span className="font-bold">{newEmail}</span></div>
                                                </div>

                                                <div className="p-3.5 bg-amber-500/10 border border-amber-500/25 rounded-xl space-y-2 text-amber-900 dark:text-amber-200">
                                                    <div className="flex items-start gap-2">
                                                        <span className="font-bold text-amber-600 dark:text-amber-400 shrink-0">1.</span>
                                                        <p><strong>One-Time Limit:</strong> You can only rename your Account ID <strong>once</strong>. After this, your ID will be permanently locked and cannot be changed again.</p>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="font-bold text-amber-600 dark:text-amber-400 shrink-0">2.</span>
                                                        <p><strong>Primary Google Workspace Login:</strong> Your new ID will become your official Google Drive, Gmail, and WebMyDrive login identity.</p>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="font-bold text-amber-600 dark:text-amber-400 shrink-0">3.</span>
                                                        <p><strong>Alias Deleted After 3 Minutes:</strong> Your old address will remain active as a temporary alias for <strong>3 minutes</strong> so in-flight emails don't bounce, after which it will be <strong>permanently deleted</strong>.</p>
                                                    </div>
                                                    <div className="flex items-start gap-2">
                                                        <span className="font-bold text-amber-600 dark:text-amber-400 shrink-0">4.</span>
                                                        <p><strong>Automatic Sign Out:</strong> You will be logged out upon confirmation and must sign back in using your new email address.</p>
                                                    </div>
                                                </div>

                                                <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border bg-card cursor-pointer select-none">
                                                    <input
                                                        type="checkbox"
                                                        checked={confirmRenameUnderstood}
                                                        onChange={(e) => setConfirmRenameUnderstood(e.target.checked)}
                                                        className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-primary border-border"
                                                    />
                                                    <span className="text-xs font-medium text-foreground leading-snug">
                                                        I understand that this change can only be done <strong>once</strong> and my old ID alias will be permanently deleted after 3 minutes.
                                                    </span>
                                                </label>
                                            </div>

                                            <DialogFooter className="gap-2 sm:gap-0">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => setShowRenameWarningModal(false)}
                                                    disabled={renaming}
                                                    className="text-xs"
                                                >
                                                    Cancel
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={renaming || !confirmRenameUnderstood}
                                                    onClick={executeRename}
                                                    className="bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1.5"
                                                >
                                                    {renaming ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Renaming...</> : <><ArrowRightLeft className="w-3.5 h-3.5" />Confirm &amp; Rename ID</>}
                                                </Button>
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                </div>

                                {/* Secondary Email Aliases */}
                                {Boolean(user.hasAdminAccess) && (
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label className="text-xs font-semibold text-foreground">Secondary Email Aliases</Label>
                                                <p className="text-[11px] text-muted-foreground">Alternative addresses delivering into your primary inbox</p>
                                            </div>
                                            <span className="text-[11px] font-mono text-muted-foreground">{aliases.length} alias{aliases.length === 1 ? "" : "es"}</span>
                                        </div>

                                        <form onSubmit={addAlias} className="flex gap-2">
                                            <Input
                                                type="email"
                                                placeholder={`alias@${APP_DOMAIN}`}
                                                value={newAlias}
                                                onChange={(e) => setNewAlias(e.target.value)}
                                                disabled={addingAlias}
                                                className="h-8 text-xs flex-1"
                                                required
                                            />
                                            <Button
                                                type="submit"
                                                size="sm"
                                                disabled={addingAlias || !newAlias}
                                                className="h-8 text-xs shrink-0 px-3"
                                            >
                                                {addingAlias ? <Loader2 className="w-3 h-3 animate-spin" /> : "Add Alias"}
                                            </Button>
                                        </form>

                                        <div className="space-y-1.5">
                                            {aliasesLoading ? (
                                                <div className="flex items-center justify-center py-3 text-xs text-muted-foreground gap-2">
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading aliases...
                                                </div>
                                            ) : aliases.length === 0 ? (
                                                <p className="text-xs text-muted-foreground italic py-2">No secondary aliases configured.</p>
                                            ) : (
                                                <div className="grid sm:grid-cols-2 gap-2">
                                                    {aliases.map((a) => (
                                                        <div key={a.id} className="flex items-center justify-between bg-surface-2 p-2 rounded-lg border border-border/60 text-xs">
                                                            <span className="font-mono text-foreground truncate pr-2">{a.aliasEmail}</span>
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                onClick={() => removeAlias(a.id)}
                                                                className="h-6 px-2 text-danger hover:text-danger hover:bg-danger/10 text-[11px] shrink-0"
                                                            >
                                                                <Trash2 className="w-3 h-3 mr-1" /> Remove
                                                            </Button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* 2. Personal Information & Recovery Contacts Card */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/50">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold">
                                        <User className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <CardTitle className="text-base font-semibold">Personal Profile & Recovery Contacts</CardTitle>
                                        <CardDescription className="text-xs">Your name, phone number, location, and account recovery details</CardDescription>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-4">
                                <form onSubmit={saveCombinedProfile} className="space-y-4">
                                    {/* Name Section */}
                                    <div className="space-y-2">
                                        <Label className="text-xs font-semibold text-foreground">Name & Display</Label>
                                        <div className="grid sm:grid-cols-2 gap-3">
                                            <div className="space-y-1">
                                                <Label htmlFor="firstName" className="text-[11px] text-muted-foreground">First Name</Label>
                                                <Input id="firstName" value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="First name" className="h-8.5 text-xs" />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="lastName" className="text-[11px] text-muted-foreground">Last Name</Label>
                                                <Input id="lastName" value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Last name" className="h-8.5 text-xs" />
                                            </div>
                                        </div>
                                    </div>

                                    <Separator />

                                    {/* Contact Section */}
                                    <div className="space-y-2">
                                        <Label className="text-xs font-semibold text-foreground">Contact & Location</Label>
                                        <div className="grid sm:grid-cols-3 gap-3">
                                            <div className="space-y-1">
                                                <Label htmlFor="phone" className="text-[11px] text-muted-foreground">Primary Phone</Label>
                                                <Input id="phone" type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91 98765 43210" className="h-8.5 text-xs" />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="country" className="text-[11px] text-muted-foreground">Country</Label>
                                                <Input id="country" value={country} onChange={e => setCountry(e.target.value)} placeholder="e.g. India" className="h-8.5 text-xs" />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="timezone" className="text-[11px] text-muted-foreground">Timezone</Label>
                                                <Input id="timezone" value={timezone} onChange={e => setTimezone(e.target.value)} placeholder="e.g. Asia/Kolkata" className="h-8.5 text-xs" />
                                            </div>
                                        </div>
                                    </div>

                                    <Separator />

                                    {/* Security Recovery Section */}
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-1.5">
                                            <Shield className="w-3.5 h-3.5 text-emerald-600" />
                                            <Label className="text-xs font-semibold text-foreground">Security Recovery Contacts</Label>
                                        </div>
                                        <div className="grid sm:grid-cols-2 gap-3">
                                            <div className="space-y-1">
                                                <Label htmlFor="recoveryEmail" className="text-[11px] text-muted-foreground">Recovery Email</Label>
                                                <Input id="recoveryEmail" type="email" value={recoveryEmail} onChange={e => setRecoveryEmail(e.target.value)} placeholder="backup@example.com" className="h-8.5 text-xs" />
                                            </div>
                                            <div className="space-y-1">
                                                <Label htmlFor="recoveryPhone" className="text-[11px] text-muted-foreground">Recovery Phone</Label>
                                                <Input id="recoveryPhone" type="tel" value={recoveryPhone} onChange={e => setRecoveryPhone(e.target.value)} placeholder="+91 98765 43210" className="h-8.5 text-xs" />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex justify-end pt-3">
                                        <Button
                                            type="submit"
                                            disabled={profileSaving}
                                            className="h-10 px-5 text-xs font-semibold gap-2 shadow-sm rounded-lg"
                                        >
                                            {profileSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                            {profileSaving ? "Saving..." : "Save Profile Details"}
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* ── Security ────────────────────────────────────────── */}
                    {/* ── Security ────────────────────────────────────────── */}
                    <TabsContent value="security" className="space-y-5">

                        {/* 1. Account Password & Access Protection Card */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/50">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                                            <Lock className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-base font-semibold">Password & Access Protection</CardTitle>
                                            <CardDescription className="text-xs">Manage credentials, multi-factor authentication, and subscription renewal</CardDescription>
                                        </div>
                                    </div>
                                    {Boolean(user.hasAdminAccess) && (
                                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                                            Self-Service Enabled
                                        </span>
                                    )}
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-5">
                                {/* Security Safeguards: 2FA & Auto-Renewal status row */}
                                <div className="grid sm:grid-cols-2 gap-3">
                                    {/* Google 2FA */}
                                    <div className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                                        twoFAEnabled === false
                                            ? "border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/20"
                                            : twoFAEnabled === true
                                                ? "border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20"
                                                : "border-border/70 bg-surface-2/60"
                                    }`}>
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                {twoFAEnabled === true ? (
                                                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                                                ) : (
                                                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                                                )}
                                                <Label className="text-xs font-semibold text-foreground">Google 2-Step Verification</Label>
                                            </div>
                                            {twoFAEnabled === true ? (
                                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                                                    Enabled
                                                </span>
                                            ) : twoFAEnabled === false ? (
                                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20">
                                                    Off
                                                </span>
                                            ) : (
                                                <span className="text-[10px] text-muted-foreground">Checking...</span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                                            {twoFAEnabled === true
                                                ? "Your Google Workspace account is securely protected."
                                                : twoFAEnabled === false
                                                    ? "Protect your account from unauthorized access with 2-Step verification."
                                                    : "Checking Google Workspace 2-Step Verification status..."}
                                        </p>
                                        {twoFAEnabled === true && (
                                            <div>
                                                <a
                                                    href="https://myaccount.google.com/signinoptions/two-step-verification"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-medium transition-colors"
                                                >
                                                    Manage or Turn Off 2FA <ExternalLink className="w-3 h-3" />
                                                </a>
                                            </div>
                                        )}
                                        {twoFAEnabled === false && (
                                            <div>
                                                <a
                                                    href="https://myaccount.google.com/signinoptions/two-step-verification"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium transition-colors"
                                                >
                                                    Enable 2-Step Verification <ExternalLink className="w-3 h-3" />
                                                </a>
                                            </div>
                                        )}
                                    </div>

                                    {/* Auto-Renewal Status & Toggle */}
                                    <div className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                                        autoRenew && mandateStatus === "active"
                                            ? "border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20"
                                            : "border-border/70 bg-surface-2/60"
                                    }`}>
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                {autoRenew && mandateStatus === "active" ? (
                                                    <RefreshCw className="w-4 h-4 text-emerald-600 shrink-0" />
                                                ) : (
                                                    <CalendarClock className="w-4 h-4 text-muted-foreground shrink-0" />
                                                )}
                                                <Label className="text-xs font-semibold text-foreground">Subscription Auto-Renewal</Label>
                                            </div>
                                            {autoRenew && mandateStatus === "active" ? (
                                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                                                    Active
                                                </span>
                                            ) : autoRenew && mandateStatus === "pending" ? (
                                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20">
                                                    Pending Auth
                                                </span>
                                            ) : (
                                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                                                    Disabled
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                                            {autoRenew && mandateStatus === "active"
                                                ? "Plan renews automatically. You'll be notified 7 days prior."
                                                : autoRenew && mandateStatus === "pending"
                                                    ? "Awaiting your bank authorization to activate renewal."
                                                    : "Enable auto-renewal so you never lose workspace access."}
                                        </p>
                                        <div className="flex items-center gap-2">
                                            {!autoRenew && (
                                                <Button size="sm" onClick={handleEnableAutoRenewal} disabled={autoRenewLoading} className="h-7 text-xs px-3 bg-blue-600 hover:bg-blue-700 text-white">
                                                    {autoRenewLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <RefreshCw className="w-3 h-3 mr-1" />}
                                                    Enable Auto-Renewal
                                                </Button>
                                            )}
                                            {autoRenew && mandateStatus === "pending" && (
                                                <>
                                                    <Button size="sm" onClick={handleCheckMandateStatus} disabled={autoRenewLoading} variant="outline" className="h-7 text-xs px-2.5">
                                                        {autoRenewLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <RefreshCw className="w-3 h-3 mr-1" />}
                                                        Check Status
                                                    </Button>
                                                    <Button size="sm" onClick={handleDisableAutoRenewal} disabled={autoRenewLoading} variant="ghost" className="h-7 text-xs px-2 text-rose-600 hover:bg-rose-50">
                                                        Cancel
                                                    </Button>
                                                </>
                                            )}
                                            {autoRenew && mandateStatus === "active" && (
                                                <Button size="sm" onClick={handleDisableAutoRenewal} disabled={autoRenewLoading} variant="outline" className="h-7 text-xs px-2.5 text-rose-600 border-rose-300 hover:bg-rose-50">
                                                    {autoRenewLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null}
                                                    Disable Renewal
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {Boolean(user.hasAdminAccess) && (
                                    <>
                                        <Separator />

                                        {/* Password Update Form */}
                                        <div>
                                            <div className="mb-4">
                                                <Label className="text-xs font-semibold text-foreground">Update Password</Label>
                                                <p className="text-[11px] text-muted-foreground mt-0.5">Change your portal or linked Google Workspace login credentials</p>
                                            </div>

                                            <form onSubmit={handleChangePassword} className="space-y-4 max-w-2xl">
                                            {/* Target picker */}
                                            <div className="space-y-1.5">
                                                <Label className="text-xs font-medium text-foreground">Apply password change to</Label>
                                                <TargetPicker value={pwTarget} onChange={setPwTarget} />
                                            </div>

                                            {/* Recommendation banner */}
                                            <div className={[
                                                "flex items-center gap-2.5 rounded-xl border p-3 text-xs leading-relaxed",
                                                pwTarget === "both"
                                                    ? "border-amber-400/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                                                    : "border-blue-400/30 bg-blue-500/10 text-blue-900 dark:text-blue-200",
                                            ].join(" ")}>
                                                {pwTarget === "both"
                                                    ? <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                                                    : <Info className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
                                                }
                                                <span>
                                                    {pwTarget === "both"
                                                        ? "Using identical passwords across both accounts reduces security isolation."
                                                        : "Tip: Use unique passwords for your Portal and Google Workspace for stronger security."
                                                    }
                                                </span>
                                            </div>

                                            {/* Password Inputs Grid */}
                                            <div className="grid sm:grid-cols-2 gap-4">
                                                {/* Current Password - spans full width */}
                                                <div className="sm:col-span-2 space-y-1.5">
                                                    <Label htmlFor="currentPassword" className="text-xs font-medium text-foreground">
                                                        Current Portal Password
                                                    </Label>
                                                    <div className="relative">
                                                        <Input
                                                            id="currentPassword"
                                                            type={showCurrentPw ? "text" : "password"}
                                                            value={currentPassword}
                                                            onChange={e => setCurrentPassword(e.target.value)}
                                                            placeholder="Enter your current portal password"
                                                            className="h-10 text-sm pr-10 bg-background border-border/80 focus-visible:ring-primary/20"
                                                            required
                                                        />
                                                        <button
                                                            type="button"
                                                            tabIndex={-1}
                                                            onClick={() => setShowCurrentPw(!showCurrentPw)}
                                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1 rounded-md"
                                                            title={showCurrentPw ? "Hide password" : "Show password"}
                                                        >
                                                            {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* New Password */}
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="newPassword" className="text-xs font-medium text-foreground">
                                                        New Password
                                                    </Label>
                                                    <div className="relative">
                                                        <Input
                                                            id="newPassword"
                                                            type={showNewPw ? "text" : "password"}
                                                            value={newPassword}
                                                            onChange={e => setNewPassword(e.target.value)}
                                                            placeholder="Min. 8 characters"
                                                            className="h-10 text-sm pr-10 bg-background border-border/80 focus-visible:ring-primary/20"
                                                            required
                                                        />
                                                        <button
                                                            type="button"
                                                            tabIndex={-1}
                                                            onClick={() => setShowNewPw(!showNewPw)}
                                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1 rounded-md"
                                                            title={showNewPw ? "Hide password" : "Show password"}
                                                        >
                                                            {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Confirm New Password */}
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="confirmPassword" className="text-xs font-medium text-foreground">
                                                        Confirm New Password
                                                    </Label>
                                                    <div className="relative">
                                                        <Input
                                                            id="confirmPassword"
                                                            type={showConfirmPw ? "text" : "password"}
                                                            value={confirmPassword}
                                                            onChange={e => setConfirmPassword(e.target.value)}
                                                            placeholder="Re-enter new password"
                                                            required
                                                            className={`h-10 text-sm pr-10 bg-background border-border/80 focus-visible:ring-primary/20 ${
                                                                confirmPassword && confirmPassword !== newPassword
                                                                    ? "border-rose-400 focus-visible:ring-rose-400/20"
                                                                    : confirmPassword && confirmPassword === newPassword
                                                                        ? "border-emerald-500 focus-visible:ring-emerald-500/20"
                                                                        : ""
                                                            }`}
                                                        />
                                                        <button
                                                            type="button"
                                                            tabIndex={-1}
                                                            onClick={() => setShowConfirmPw(!showConfirmPw)}
                                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1 rounded-md"
                                                            title={showConfirmPw ? "Hide password" : "Show password"}
                                                        >
                                                            {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Validation feedback */}
                                            {confirmPassword && confirmPassword !== newPassword && (
                                                <p className="text-xs text-rose-500 flex items-center gap-1.5 font-medium">
                                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" /> Passwords do not match
                                                </p>
                                            )}
                                            {confirmPassword && confirmPassword === newPassword && (
                                                <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
                                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Passwords match
                                                </p>
                                            )}
                                            {newPassword && newPassword.length > 0 && newPassword.length < 8 && (
                                                <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 font-medium">
                                                    <Info className="w-3 h-3 shrink-0" /> Password must be at least 8 characters
                                                </p>
                                            )}

                                            <div className="flex items-center gap-3 pt-2">
                                                <Button
                                                    type="submit"
                                                    disabled={passwordLoading}
                                                    className="h-10 px-5 text-xs font-semibold gap-2 shadow-sm transition-all"
                                                >
                                                    {passwordLoading ? (
                                                        <>
                                                            <Loader2 className="w-4 h-4 animate-spin" />
                                                            Updating Password...
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Lock className="w-4 h-4" />
                                                            Update Password
                                                        </>
                                                    )}
                                                </Button>
                                            </div>
                                        </form>
                                    </div>
                                </>
                            )}
                            </CardContent>
                        </Card>

                        {/* 2. Device Sessions & Sign-in Audit Card */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/50">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold">
                                            <Monitor className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-base font-semibold">Sessions & Sign-in Activity</CardTitle>
                                            <CardDescription className="text-xs">Active device authorizations and recent account sign-in audit logs</CardDescription>
                                        </div>
                                    </div>
                                    <span className="text-[11px] font-mono text-muted-foreground">
                                        {sessions.length} device{sessions.length === 1 ? "" : "s"} online
                                    </span>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4">
                                <div className="grid lg:grid-cols-2 gap-6">
                                    {/* Left: Active Devices */}
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                                <Monitor className="w-3.5 h-3.5 text-muted-foreground" />
                                                Active Devices & Sessions
                                            </Label>
                                            <span className="text-[10px] text-muted-foreground">Last 7 days</span>
                                        </div>

                                        {sessionsLoading ? (
                                            <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                                        ) : sessions.length === 0 ? (
                                            <p className="text-xs text-muted-foreground text-center py-6 bg-surface-2/40 rounded-lg border border-dashed border-border/60">No active sessions found.</p>
                                        ) : (
                                            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                                                {sessions.map(s => (
                                                    <div key={s.id} className="flex items-center justify-between rounded-lg border border-border/70 bg-surface-2/60 p-2.5 px-3">
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <Monitor className="w-4 h-4 text-muted-foreground shrink-0" />
                                                            <div className="min-w-0">
                                                                <div className="flex items-center gap-1.5">
                                                                    <p className="text-xs font-medium text-foreground truncate">{s.device}</p>
                                                                    {s.current && (
                                                                        <span className="text-[9px] bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 px-1.5 py-0.2 rounded-full font-semibold shrink-0">Current</span>
                                                                    )}
                                                                </div>
                                                                <p className="text-[10px] text-muted-foreground">{s.ip} · {formatDate(s.createdAt)}</p>
                                                            </div>
                                                        </div>
                                                        {!s.current && (
                                                            <Button size="sm" variant="outline" className="text-[11px] h-6 px-2 shrink-0 text-muted-foreground hover:text-danger hover:border-danger/30" onClick={() => revokeSession(s.id)}>
                                                                Revoke
                                                            </Button>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Right: Login History */}
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                                <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                                                Recent Sign-in History
                                            </Label>
                                            <span className="text-[10px] text-muted-foreground">{loginHistory.length} records</span>
                                        </div>

                                        {historyLoading ? (
                                            <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                                        ) : loginHistory.length === 0 ? (
                                            <p className="text-xs text-muted-foreground text-center py-6 bg-surface-2/40 rounded-lg border border-dashed border-border/60">No login history available.</p>
                                        ) : (
                                            <div className="rounded-lg border border-border/70 divide-y divide-border/60 text-xs overflow-hidden max-h-[300px] overflow-y-auto">
                                                {loginHistory.map((row, i) => (
                                                    <div key={i} className="flex items-center justify-between px-3 py-2 bg-surface-2/30 hover:bg-surface-2/60 transition-colors">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                            <span className="font-mono text-xs font-medium text-foreground truncate">{row.ip}</span>
                                                        </div>
                                                        <span className="text-[10px] text-muted-foreground shrink-0 whitespace-nowrap pl-2">{formatDate(row.date)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* 4. Google 2FA Emergency Backup Codes Card */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/50">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold">
                                            <KeyRound className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-base font-semibold">2-Step Verification Backup Codes</CardTitle>
                                            <CardDescription className="text-xs">Emergency 8-digit single-use codes to log into your Google account if your phone or 2FA app is unavailable</CardDescription>
                                        </div>
                                    </div>
                                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 border border-blue-500/20">
                                        Task 34 • Recovery
                                    </span>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-4">
                                {backupCodesScopeNeeded ? (
                                    <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-3">
                                        <div className="flex items-start gap-2.5">
                                            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                            <div className="space-y-1">
                                                <h4 className="text-xs font-bold text-amber-900 dark:text-amber-200">Google Admin Authorization Scope Required</h4>
                                                <p className="text-xs text-amber-800/90 dark:text-amber-300/80 leading-relaxed">
                                                    To generate and view 2FA backup codes via WebMyDrive, the Google Workspace domain administrator needs to add the security scope to the API client:
                                                </p>
                                                <code className="inline-block mt-1 px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/20 font-mono text-[11px] text-amber-950 dark:text-amber-100 select-all">
                                                    https://www.googleapis.com/auth/admin.directory.user.security
                                                </code>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 pt-1">
                                            <Button
                                                asChild
                                                size="sm"
                                                variant="outline"
                                                className="h-8 text-xs border-amber-500/40 hover:bg-amber-500/10 text-amber-900 dark:text-amber-100"
                                            >
                                                <a href="https://myaccount.google.com/two-step-verification" target="_blank" rel="noopener noreferrer">
                                                    <span>Open Google 2FA Security Directly</span>
                                                    <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                                                </a>
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="h-8 text-xs"
                                                onClick={fetchBackupCodes}
                                            >
                                                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${backupCodesLoading ? "animate-spin" : ""}`} />
                                                Check Again
                                            </Button>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-2/60 border border-border/70">
                                            <div className="space-y-0.5">
                                                <p className="text-xs font-semibold text-foreground">Available Single-Use Codes</p>
                                                <p className="text-[11px] text-muted-foreground">
                                                    {backupCodes.length > 0 
                                                        ? `${backupCodes.length} active emergency backup codes ready to use.` 
                                                        : "No backup codes currently active. Click Generate to create 10 new emergency codes."}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <Button
                                                    size="sm"
                                                    onClick={handleGenerateBackupCodes}
                                                    disabled={backupCodesGenerating}
                                                    className="gap-1.5 text-xs h-8"
                                                >
                                                    {backupCodesGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                                                    {backupCodes.length > 0 ? "Generate New Codes" : "Generate 10 Codes"}
                                                </Button>
                                                {backupCodes.length > 0 && (
                                                    <>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={copyBackupCodes}
                                                            className="gap-1.5 text-xs h-8"
                                                        >
                                                            {backupCodesCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                                                            {backupCodesCopied ? "Copied" : "Copy All"}
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={downloadBackupCodes}
                                                            className="gap-1.5 text-xs h-8"
                                                        >
                                                            <Download className="w-3.5 h-3.5" />
                                                            Download
                                                        </Button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {backupCodes.length > 0 && (
                                            <div className="space-y-2">
                                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                                                    {backupCodes.map((code, idx) => (
                                                        <div
                                                            key={idx}
                                                            className="group relative flex items-center justify-between p-2.5 rounded-lg border border-border bg-card hover:border-primary/50 transition-colors shadow-xs"
                                                        >
                                                            <div className="space-y-0.5">
                                                                <span className="text-[10px] text-muted-foreground font-mono">#{idx + 1}</span>
                                                                <p className="font-mono text-sm font-bold tracking-wider text-foreground">
                                                                    {code.slice(0, 4)} {code.slice(4)}
                                                                </p>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    navigator.clipboard.writeText(code);
                                                                    toast.success(`Copied code #${idx + 1}`);
                                                                }}
                                                                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                                                                title="Copy single code"
                                                            >
                                                                <Copy className="w-3 h-3" />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                                <p className="text-[11px] text-muted-foreground/80 text-center pt-1">
                                                    ⚠️ Each code can be used exactly once. Generating new codes immediately invalidates any previously issued backup codes.
                                                </p>
                                            </div>
                                        )}
                                    </>
                                )}
                            </CardContent>
                        </Card>

                    </TabsContent>

                    {/* ── Storage ─────────────────────────────────────────── */}
                    <TabsContent value="storage" className="space-y-4">
                        <Card className="border-border shadow-sm">
                            <CardHeader>
                                <CardTitle>Storage Usage</CardTitle>
                                <CardDescription>
                                    Current storage across your Google Workspace.
                                    {storageData?.source === "google" && (
                                        <span className="ml-2 text-emerald-600 dark:text-emerald-400 text-xs font-medium">● Live data</span>
                                    )}
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                {storageLoading ? (
                                    <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
                                ) : (
                                    <div className="flex flex-col sm:flex-row items-center gap-10">
                                        <StorageRing used={storageData?.used ?? 0} limit={storageData?.limit ?? 0} />
                                        <div className="grid grid-cols-3 gap-4 flex-1 w-full">
                                            {[
                                                { label: "Drive Files", icon: "📁", bytes: storageData?.breakdown?.drive ?? 0 },
                                                { label: "Mail & Photos", icon: "📧", bytes: storageData?.breakdown?.mail ?? 0 },
                                                { label: "Trash",       icon: "🗑️", bytes: storageData?.breakdown?.driveTrash ?? 0 },
                                            ].map(item => (
                                                <div key={item.label} className="rounded-lg border border-border bg-surface-2 p-4 text-center">
                                                    <div className="text-2xl mb-1">{item.icon}</div>
                                                    <p className="text-xs text-muted-foreground">{item.label}</p>
                                                    <p className="text-sm font-semibold text-foreground mt-0.5">{formatBytes(item.bytes)}</p>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {!storageLoading && storageData?.source === "db" && (
                                    <p className="text-xs text-muted-foreground mt-4 flex items-center gap-1">
                                        <Info className="w-3 h-3" />
                                        Live storage data not available yet — shown after your Google Workspace is fully provisioned.
                                    </p>
                                )}
                            </CardContent>
                        </Card>

                        {/* Shared Drives Storage Card */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                <div>
                                    <CardTitle>Shared Drives Storage</CardTitle>
                                    <CardDescription>
                                        Current storage across collaborative Shared Drives.
                                        {hasDemoDrives ? (
                                            <span className="ml-2 text-blue-600 dark:text-blue-400 text-xs font-medium">● Demo data</span>
                                        ) : drivesProvisioned ? (
                                            <span className="ml-2 text-emerald-600 dark:text-emerald-400 text-xs font-medium">● Live data</span>
                                        ) : null}
                                    </CardDescription>
                                </div>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-2 shrink-0"
                                    onClick={() => {
                                        setNewDriveName("");
                                        setDriveMembers([]);
                                        setMemberInputEmail("");
                                        setCreateDriveOpen(true);
                                    }}
                                >
                                    <Plus className="w-4 h-4" /> New Shared Drive
                                </Button>
                            </CardHeader>
                            <CardContent>
                                {drivesLoading ? (
                                    <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
                                ) : (
                                    <>
                                        {/* Storage Ring + 3 Stat Boxes matching Attachment 2 */}
                                        <div className="flex flex-col sm:flex-row items-center gap-10">
                                            <StorageRing used={totalSharedStorage} limit={sharedLimit} />
                                            <div className="grid grid-cols-3 gap-4 flex-1 w-full">
                                                <div className="rounded-lg border border-border bg-surface-2 p-4 text-center">
                                                    <div className="text-2xl mb-1">📁</div>
                                                    <p className="text-xs text-muted-foreground">Drive Files</p>
                                                    <p className="text-sm font-semibold text-foreground mt-0.5">{formatBytes(totalActiveBytes)}</p>
                                                </div>
                                                <div className="rounded-lg border border-border bg-surface-2 p-4 text-center">
                                                    <div className="text-2xl mb-1">🗂️</div>
                                                    <p className="text-xs text-muted-foreground">Shared Drives</p>
                                                    <p className="text-sm font-semibold text-foreground mt-0.5">
                                                        {sharedDrives.length} {sharedDrives.length === 1 ? "Drive" : "Drives"}
                                                    </p>
                                                </div>
                                                <div className="rounded-lg border border-border bg-surface-2 p-4 text-center">
                                                    <div className="text-2xl mb-1">🗑️</div>
                                                    <p className="text-xs text-muted-foreground">Trash</p>
                                                    <p className="text-sm font-semibold text-foreground mt-0.5">{formatBytes(totalTrashBytes)}</p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Individual Shared Drives Breakdown */}
                                        {sharedDrives.length > 0 && (
                                            <div className="mt-8 pt-6 border-t border-border/60 space-y-4">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <h4 className="text-sm font-semibold text-foreground">Active Shared Drives ({sharedDrives.length})</h4>
                                                        <p className="text-xs text-muted-foreground">Detailed storage and Google 400,000 item limit capacity per drive</p>
                                                    </div>
                                                    <Button
                                                        asChild
                                                        variant="ghost"
                                                        size="sm"
                                                        className="text-xs gap-1.5 h-8 text-primary hover:text-primary"
                                                    >
                                                        <a href="https://drive.google.com/drive/u/0/shared-drives" target="_blank" rel="noopener noreferrer">
                                                            <span>View all in Drive</span>
                                                            <ExternalLink className="w-3.5 h-3.5" />
                                                        </a>
                                                    </Button>
                                                </div>

                                                <div className="space-y-3">
                                                    {sharedDrives.map(d => {
                                                        const totalItems = d.totalItems ?? d.fileCount;
                                                        const itemQuota = d.itemLimit ?? 400000;
                                                        const quotaPct = Math.min(100, Math.max(0.01, (totalItems / itemQuota) * 100));
                                                        return (
                                                            <div key={d.id} className="p-4 rounded-xl border border-border bg-card hover:border-primary/40 transition-all space-y-3.5 shadow-xs">
                                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                                    <div className="flex items-center gap-3">
                                                                        <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                                                                            <FolderOpen className="w-5 h-5" />
                                                                        </div>
                                                                        <div className="min-w-0">
                                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                                <h4 className="text-sm sm:text-base font-semibold text-foreground truncate">{d.name}</h4>
                                                                                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                                                                    Shared Drive
                                                                                </span>
                                                                                {d.isDemo && (
                                                                                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                                                                        Demo
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <p className="text-xs text-muted-foreground mt-0.5">Created {formatDate(d.createdTime)}</p>
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        <Button asChild size="sm" variant="outline" className="gap-1.5 h-8 text-xs">
                                                                            <a href={`https://drive.google.com/drive/u/0/folders/${d.id}`} target="_blank" rel="noopener noreferrer">
                                                                                <span>Open in Drive</span>
                                                                                <ExternalLink className="w-3.5 h-3.5" />
                                                                            </a>
                                                                        </Button>
                                                                    </div>
                                                                </div>

                                                                {/* Storage & Item Breakdown Grid */}
                                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                                                                    <div className="rounded-lg border border-border/80 bg-surface-2/60 p-3">
                                                                        <p className="text-[11px] font-medium text-muted-foreground">Total Storage Used</p>
                                                                        <p className="text-base font-bold text-foreground mt-0.5">{formatBytes(d.storageUsed)}</p>
                                                                        <p className="text-[10px] text-muted-foreground mt-1">
                                                                            Active: <span className="text-foreground font-medium">{formatBytes(d.activeBytes ?? d.storageUsed)}</span>
                                                                            {d.trashBytes ? ` • Bin: ${formatBytes(d.trashBytes)}` : ""}
                                                                        </p>
                                                                    </div>
                                                                    <div className="rounded-lg border border-border/80 bg-surface-2/60 p-3">
                                                                        <p className="text-[11px] font-medium text-muted-foreground">Total Items</p>
                                                                        <p className="text-base font-bold text-foreground mt-0.5">{totalItems.toLocaleString()}</p>
                                                                        <p className="text-[10px] text-muted-foreground mt-1">
                                                                            {d.fileCount.toLocaleString()} files {d.folderCount ? `• ${d.folderCount.toLocaleString()} folders` : ""}
                                                                            {d.trashCount ? ` • ${d.trashCount.toLocaleString()} in bin` : ""}
                                                                        </p>
                                                                    </div>
                                                                    <div className="rounded-lg border border-border/80 bg-surface-2/60 p-3">
                                                                        <div className="flex items-center justify-between">
                                                                            <p className="text-[11px] font-medium text-muted-foreground">Google 400k Quota</p>
                                                                            <span className="text-[10px] font-semibold text-muted-foreground">{quotaPct.toFixed(2)}%</span>
                                                                        </div>
                                                                        <Progress value={quotaPct} className="h-1.5 mt-2 bg-surface-3 [&>div]:bg-primary" />
                                                                        <p className="text-[10px] text-muted-foreground mt-1.5">
                                                                            {totalItems.toLocaleString()} / 400,000 items
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* ── Workspace ───────────────────────────────────────── */}
                    <TabsContent value="workspace" className="space-y-4">
                        {/* Google Drive Quick Launcher Card */}
                        <Card className="border-border/80 shadow-sm bg-gradient-to-br from-card via-card to-blue-500/[0.04] dark:to-blue-500/[0.08] overflow-hidden">
                            <CardContent className="p-5 sm:p-6">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 text-primary">
                                            <HardDrive className="w-5 h-5" />
                                        </div>
                                        <div className="space-y-0.5">
                                            <div className="flex items-center gap-2">
                                                <h3 className="text-sm sm:text-base font-semibold text-foreground">Google Workspace Drive</h3>
                                                {drivesProvisioned && (
                                                    <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                                        Active
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground max-w-lg">
                                                Access your personal cloud storage, folders, Docs, Sheets, and files directly in Google Drive.
                                            </p>
                                        </div>
                                    </div>
                                    <Button
                                        asChild
                                        className="gap-2 shrink-0 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm w-full sm:w-auto"
                                    >
                                        <a href="https://drive.google.com" target="_blank" rel="noopener noreferrer">
                                            <span>Open Google Drive</span>
                                            <ExternalLink className="w-4 h-4" />
                                        </a>
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Shared Drives Card */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4">
                                <div className="space-y-1">
                                    <CardTitle className="flex items-center gap-2">
                                        <FolderOpen className="w-5 h-5 text-primary" /> Shared Drives
                                    </CardTitle>
                                    <CardDescription>Collaborative Shared Drives associated with your account.</CardDescription>
                                </div>
                                {drivesProvisioned && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="gap-2 shrink-0"
                                        onClick={() => {
                                            setNewDriveName("");
                                            setDriveMembers([]);
                                            setMemberInputEmail("");
                                            setCreateDriveOpen(true);
                                        }}
                                    >
                                        <Plus className="w-4 h-4" /> New Shared Drive
                                    </Button>
                                )}
                            </CardHeader>
                            <CardContent>
                                {drivesLoading ? (
                                    <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
                                ) : !drivesProvisioned ? (
                                    <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
                                        <div className="w-12 h-12 rounded-xl bg-muted/40 border border-border flex items-center justify-center text-xl">🔗</div>
                                        <p className="text-sm font-medium text-foreground">Workspace not provisioned</p>
                                        <p className="text-xs text-muted-foreground max-w-xs">Your @{APP_DOMAIN} Google account needs to be active to view shared drives.</p>
                                    </div>
                                ) : sharedDrives.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-12 px-4 gap-4 text-center">
                                        <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-inner">
                                            <FolderOpen className="w-7 h-7" />
                                        </div>
                                        <div className="space-y-1 max-w-md">
                                            <p className="text-base font-semibold text-foreground">No shared drives yet</p>
                                            <p className="text-xs text-muted-foreground leading-relaxed">
                                                Your personal cloud storage is active in Google Drive. Any collaborative Shared Drives shared with your account will automatically appear here.
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                                            <Button
                                                asChild
                                                size="sm"
                                                className="gap-2"
                                            >
                                                <a href="https://drive.google.com" target="_blank" rel="noopener noreferrer">
                                                    <ExternalLink className="w-4 h-4" /> Open Google Drive
                                                </a>
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="gap-2"
                                                onClick={() => {
                                                    setNewDriveName("");
                                                    setDriveMembers([]);
                                                    setMemberInputEmail("");
                                                    setCreateDriveOpen(true);
                                                }}
                                            >
                                                <Plus className="w-4 h-4" /> Create Shared Drive
                                            </Button>
                                        </div>
                                        <p className="text-[11px] text-muted-foreground/80 max-w-xs pt-2">
                                            Note: Creating new shared drives requires a Google Workspace Business Standard or higher tier.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="rounded border border-border overflow-hidden">
                                        <table className="w-full text-sm">
                                            <thead>
                                                <tr className="border-b border-border bg-muted/30">
                                                    <th className="text-left py-2.5 px-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Drive Name</th>
                                                    <th className="text-right py-2.5 px-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Files</th>
                                                    <th className="text-right py-2.5 px-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Storage Used</th>
                                                    <th className="text-right py-2.5 px-4 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Action</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border">
                                                {sharedDrives.map(d => (
                                                    <tr key={d.id} className="hover:bg-muted/20 transition-colors">
                                                        <td className="py-3 px-4">
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
                                                                    <FolderOpen className="w-4 h-4" />
                                                                </div>
                                                                <div className="min-w-0">
                                                                    <p className="font-medium text-foreground truncate">{d.name}</p>
                                                                    <p className="text-xs text-muted-foreground">Created {formatDate(d.createdTime)}</p>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="py-3 px-4 text-right text-muted-foreground tabular-nums">{d.fileCount.toLocaleString()}</td>
                                                        <td className="py-3 px-4 text-right text-muted-foreground tabular-nums">{formatBytes(d.storageUsed)}</td>
                                                        <td className="py-3 px-4 text-right">
                                                            <a
                                                                href={`https://drive.google.com/drive/u/0/folders/${d.id}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-border hover:border-primary/50 text-xs font-medium text-foreground hover:text-primary transition-colors bg-surface-1"
                                                            >
                                                                <span>Open</span>
                                                                <ExternalLink className="w-3.5 h-3.5" />
                                                            </a>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Google Drive Bin / Trash Recovery Card (Task 36) */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/50">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
                                            <Trash2 className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-base font-semibold">Drive Bin & Trash Recovery</CardTitle>
                                            <CardDescription className="text-xs">Browse deleted files in your Google Drive Bin and instantly restore them back to your Drive</CardDescription>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20">
                                            Task 36 • Data Recovery
                                        </span>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={fetchDriveTrash}
                                            disabled={trashLoading}
                                            className="h-7 text-xs gap-1.5"
                                        >
                                            <RefreshCw className={`w-3.5 h-3.5 ${trashLoading ? "animate-spin" : ""}`} />
                                            Refresh
                                        </Button>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4">
                                {trashLoading ? (
                                    <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
                                ) : trashFiles.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-10 px-4 text-center space-y-2">
                                        <div className="w-12 h-12 rounded-xl bg-muted/40 border border-border flex items-center justify-center text-muted-foreground">
                                            <Trash2 className="w-5 h-5" />
                                        </div>
                                        <p className="text-sm font-medium text-foreground">Your Drive Bin is Empty</p>
                                        <p className="text-xs text-muted-foreground max-w-sm">
                                            No deleted files found in your Google Drive trash. When you delete files or folders, they remain restorable here for 30 days.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="rounded-xl border border-border overflow-hidden">
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-xs text-left">
                                                <thead className="bg-surface-2/80 text-muted-foreground uppercase text-[10px] font-semibold tracking-wider border-b border-border">
                                                    <tr>
                                                        <th className="px-4 py-3">File / Folder Name</th>
                                                        <th className="px-4 py-3">Size</th>
                                                        <th className="px-4 py-3">Deleted Date</th>
                                                        <th className="px-4 py-3 text-right">Action</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-border/60">
                                                    {trashFiles.map(file => (
                                                        <tr key={file.id} className="hover:bg-surface-2/40 transition-colors">
                                                            <td className="px-4 py-3 font-medium text-foreground">
                                                                <div className="flex items-center gap-2">
                                                                    {file.isFolder ? (
                                                                        <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                                                                    ) : (
                                                                        <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                                                                    )}
                                                                    <span className="truncate max-w-xs sm:max-w-md font-medium" title={file.name}>
                                                                        {file.name}
                                                                    </span>
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                                                                {file.size ? formatBytes(file.size) : (file.isFolder ? "Folder" : "—")}
                                                            </td>
                                                            <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                                                                {file.trashedTime ? formatDate(file.trashedTime) : (file.modifiedTime ? formatDate(file.modifiedTime) : "Recent")}
                                                            </td>
                                                            <td className="px-4 py-3 text-right whitespace-nowrap">
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="h-7 text-xs gap-1.5 border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-600 hover:text-emerald-700"
                                                                    disabled={restoringFileId === file.id}
                                                                    onClick={() => handleRestoreFile(file.id, file.name)}
                                                                >
                                                                    {restoringFileId === file.id ? (
                                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                    ) : (
                                                                        <Undo2 className="w-3.5 h-3.5" />
                                                                    )}
                                                                    Restore to Drive
                                                                </Button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* ── Email & Signature ─────────────────────────────────── */}
                    <TabsContent value="email" className="space-y-4">
                        {/* Gmail Signature Card (Tasks 11 & 12) */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/50">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                                            <PenTool className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-base font-semibold">Official Gmail HTML Signature</CardTitle>
                                            <CardDescription className="text-xs">
                                                Design and update the signature appended to outgoing emails from your @{APP_DOMAIN} address
                                            </CardDescription>
                                        </div>
                                    </div>
                                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                                        Tasks 11 & 12 • Gmail Sync
                                    </span>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-5">
                                {signatureScopeNeeded ? (
                                    <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-3">
                                        <div className="flex items-start gap-2.5">
                                            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                            <div className="space-y-1">
                                                <h4 className="text-xs font-bold text-amber-900 dark:text-amber-200">Gmail Settings Scope Required in Google Admin Console</h4>
                                                <p className="text-xs text-amber-800/90 dark:text-amber-300/80 leading-relaxed">
                                                    To sync email signatures live to Gmail, the Google Workspace administrator needs to add the Gmail Settings scope:
                                                </p>
                                                <code className="inline-block mt-1 px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/20 font-mono text-[11px] text-amber-950 dark:text-amber-100 select-all">
                                                    https://www.googleapis.com/auth/gmail.settings.basic
                                                </code>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 pt-1">
                                            <Button
                                                asChild
                                                size="sm"
                                                variant="outline"
                                                className="h-8 text-xs border-amber-500/40 hover:bg-amber-500/10 text-amber-900 dark:text-amber-100"
                                            >
                                                <a href="https://mail.google.com/mail/u/0/#settings/general" target="_blank" rel="noopener noreferrer">
                                                    <span>Open Gmail Signature Settings</span>
                                                    <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                                                </a>
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="h-8 text-xs"
                                                onClick={fetchSignatureAndForwarding}
                                            >
                                                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${signatureLoading ? "animate-spin" : ""}`} />
                                                Check Again
                                            </Button>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <div className="grid sm:grid-cols-2 gap-4">
                                            <div className="space-y-1.5">
                                                <Label className="text-xs font-semibold">Sender Display Name (Send As)</Label>
                                                <Input
                                                    value={gmailDisplayName}
                                                    onChange={e => setGmailDisplayName(e.target.value)}
                                                    placeholder={user.name || "Your Full Name"}
                                                    className="text-xs h-9"
                                                />
                                                <p className="text-[10px] text-muted-foreground">The friendly name recipients see in their inbox header.</p>
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label className="text-xs font-semibold">Quick Signature Presets</Label>
                                                <div className="flex flex-wrap gap-2 pt-0.5">
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-7 text-xs"
                                                        onClick={() => {
                                                            const name = gmailDisplayName || user.name || "User";
                                                            setGmailSignature(`<table style="font-family:Arial,sans-serif;font-size:13px;color:#333;line-height:1.4;"><tr><td style="padding-right:15px;border-right:2px solid #3b82f6;vertical-align:top;"><strong style="font-size:15px;color:#1e3a8a;">${name}</strong><br><span style="color:#64748b;font-size:12px;">Google Workspace Account</span><br><span style="color:#2563eb;font-weight:bold;font-size:11px;">WebMyDrive User</span></td><td style="padding-left:15px;vertical-align:top;font-size:12px;color:#475569;">📧 <a href="mailto:${user.email}" style="color:#2563eb;text-decoration:none;">${user.email}</a><br>🌐 <a href="https://webmydrive.com" style="color:#2563eb;text-decoration:none;">webmydrive.com</a><br>🔒 <em>Sent securely via WebMyDrive Workspace</em></td></tr></table>`);
                                                        }}
                                                    >
                                                        Corporate Clean
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-7 text-xs"
                                                        onClick={() => {
                                                            const name = gmailDisplayName || user.name || "User";
                                                            setGmailSignature(`<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13px;color:#1e293b;border-top:1px solid #e2e8f0;padding-top:10px;margin-top:15px;"><div style="font-weight:600;font-size:14px;color:#0f172a;">${name}</div><div style="color:#64748b;font-size:12px;margin-bottom:4px;">${user.email}</div><div style="font-size:11px;color:#94a3b8;">Protected by WebMyDrive Cloud Solutions</div></div>`);
                                                        }}
                                                    >
                                                        Modern Minimal
                                                    </Button>
                                                </div>
                                                <p className="text-[10px] text-muted-foreground">Click a preset to insert a pre-designed layout.</p>
                                            </div>
                                        </div>

                                        {/* Editor and Preview Split */}
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs font-semibold">Signature HTML Code & Live Preview</Label>
                                                <div className="flex items-center gap-1 bg-surface-2 p-0.5 rounded-md border border-border">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSignaturePreviewTab("preview")}
                                                        className={`px-2 py-1 text-[11px] rounded font-medium transition-colors ${signaturePreviewTab === "preview" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                                                    >
                                                        Live Preview
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSignaturePreviewTab("code")}
                                                        className={`px-2 py-1 text-[11px] rounded font-medium transition-colors ${signaturePreviewTab === "code" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                                                    >
                                                        Edit HTML
                                                    </button>
                                                </div>
                                            </div>

                                            {signaturePreviewTab === "code" ? (
                                                <textarea
                                                    rows={6}
                                                    value={gmailSignature}
                                                    onChange={e => setGmailSignature(e.target.value)}
                                                    placeholder="Enter HTML signature code here..."
                                                    className="w-full p-3 rounded-lg border border-border bg-card font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                                                />
                                            ) : (
                                                <div className="p-4 rounded-xl border border-border bg-card/60 shadow-xs min-h-[140px] flex flex-col justify-center">
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 pb-1 border-b border-border/40">
                                                        Email Footer Preview:
                                                    </div>
                                                    {gmailSignature ? (
                                                        <div
                                                            className="prose prose-sm dark:prose-invert max-w-none text-foreground"
                                                            dangerouslySetInnerHTML={{ __html: gmailSignature }}
                                                        />
                                                    ) : (
                                                        <p className="text-xs text-muted-foreground italic">
                                                            No signature configured yet. Use a preset above or type your signature.
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
                                            <Button
                                                onClick={handleSaveSignature}
                                                disabled={signatureSaving}
                                                className="gap-1.5 text-xs h-8"
                                            >
                                                {signatureSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                                Save & Sync to Gmail
                                            </Button>
                                        </div>
                                    </>
                                )}
                            </CardContent>
                        </Card>

                        {/* Email Forwarding Card (Task 28) */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/50">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold">
                                            <Send className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-base font-semibold">Automatic Email Forwarding</CardTitle>
                                            <CardDescription className="text-xs">
                                                Manage automatic mail forwarding directly from WebMyDrive without opening Gmail settings
                                            </CardDescription>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {autoForwarding.enabled ? (
                                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center gap-1.5">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                Forwarding Active
                                            </span>
                                        ) : (
                                            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                                                Forwarding Disabled
                                            </span>
                                        )}
                                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 border border-blue-500/20">
                                            Task 28 • Routing
                                        </span>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-5">
                                {/* 1. Active Auto-Forwarding Rule Controller */}
                                <div className={`p-4 rounded-xl border transition-all ${
                                    autoForwarding.enabled
                                        ? "bg-emerald-500/[0.04] border-emerald-500/30"
                                        : "bg-surface-2/40 border-border/70"
                                }`}>
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/50">
                                        <div className="space-y-0.5">
                                            <div className="flex items-center gap-2">
                                                <h4 className="text-sm font-semibold text-foreground">Auto-Forwarding Rule</h4>
                                                {autoForwarding.enabled ? (
                                                    <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                                                        Active
                                                    </span>
                                                ) : (
                                                    <span className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                                                        Disabled
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground">
                                                {autoForwarding.enabled
                                                    ? `Currently forwarding all incoming emails to ${autoForwarding.email}.`
                                                    : "When enabled, incoming emails received by your WebMyDrive account will automatically be forwarded to your selected destination."}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {autoForwarding.enabled ? (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={autoForwardingSaving}
                                                    onClick={() => handleSaveAutoForwarding(false)}
                                                    className="h-8 text-xs text-destructive hover:bg-destructive/10 border-destructive/30 gap-1.5"
                                                >
                                                    {autoForwardingSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                                                    Disable Forwarding
                                                </Button>
                                            ) : null}
                                        </div>
                                    </div>

                                    {/* Forwarding Settings Configuration Controls */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-medium text-foreground">
                                                Forward incoming mail to:
                                            </Label>
                                            {forwardingAddresses.length === 0 ? (
                                                <p className="text-xs text-amber-600 bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20">
                                                    No forwarding addresses added yet. Add a destination address below first.
                                                </p>
                                            ) : (
                                                <select
                                                    value={forwardingTargetEmail}
                                                    onChange={e => setForwardingTargetEmail(e.target.value)}
                                                    className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-xs text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                                                >
                                                    {forwardingAddresses.map((item, idx) => (
                                                        <option key={idx} value={item.forwardingEmail}>
                                                            {item.forwardingEmail} {item.verificationStatus === 'accepted' ? '(Verified)' : '(Pending Confirmation)'}
                                                        </option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>

                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-medium text-foreground">
                                                WebMyDrive Gmail inbox copy action:
                                            </Label>
                                            <select
                                                value={forwardingDisposition}
                                                onChange={e => setForwardingDisposition(e.target.value as any)}
                                                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-xs text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                                            >
                                                <option value="leaveInInbox">Keep WebMyDrive Mail's copy in the Inbox (Recommended)</option>
                                                <option value="markRead">Mark WebMyDrive Mail's copy as read</option>
                                                <option value="archive">Archive WebMyDrive Mail's copy</option>
                                                <option value="trash">Delete WebMyDrive Mail's copy (Move to Trash)</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pt-3 mt-1">
                                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                            <span>Configured and applied directly to Google Workspace from WebMyDrive.</span>
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            disabled={autoForwardingSaving || forwardingAddresses.length === 0}
                                            onClick={() => handleSaveAutoForwarding(true)}
                                            className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white shrink-0 ml-auto"
                                        >
                                            {autoForwardingSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                            {autoForwarding.enabled ? "Update Forwarding Rule" : "Save & Enable Forwarding"}
                                        </Button>
                                    </div>
                                </div>

                                {/* 2. Configured Forwarding Addresses List */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-xs font-semibold text-foreground">Configured Forwarding Destinations</Label>
                                        <span className="text-[11px] text-muted-foreground">
                                            {forwardingAddresses.length} address{forwardingAddresses.length === 1 ? '' : 'es'}
                                        </span>
                                    </div>

                                    {forwardingLoading ? (
                                        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                                    ) : forwardingAddresses.length === 0 ? (
                                        <p className="text-xs text-muted-foreground py-4 text-center bg-surface-2/40 rounded-lg border border-dashed border-border/60">
                                            No forwarding addresses configured yet. Add your external email below.
                                        </p>
                                    ) : (
                                        <div className="rounded-xl border border-border divide-y divide-border/60">
                                            {forwardingAddresses.map((item, idx) => {
                                                const isTarget = autoForwarding.enabled && autoForwarding.email.toLowerCase() === item.forwardingEmail.toLowerCase();
                                                const isVerified = item.verificationStatus === 'accepted';
                                                return (
                                                    <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 gap-2.5 text-xs bg-card hover:bg-surface-2/30 transition-colors">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                                                                isTarget
                                                                    ? "bg-emerald-500/10 text-emerald-600"
                                                                    : "bg-surface-2 text-muted-foreground"
                                                            }`}>
                                                                <Mail className="w-3.5 h-3.5" />
                                                            </div>
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-mono font-medium text-foreground">{item.forwardingEmail}</span>
                                                                    {isTarget && (
                                                                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                                                                            Active Target
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="flex items-center gap-2 pt-0.5">
                                                                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                                                        isVerified
                                                                            ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                                                                            : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                                                                    }`}>
                                                                        {isVerified ? 'Verified' : 'Pending Confirmation'}
                                                                    </span>
                                                                    {!isVerified && (
                                                                        <span className="text-[10px] text-muted-foreground">
                                                                            (Google emailed a verification link to this address)
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-1.5 self-end sm:self-auto">
                                                            {!isTarget && (
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    disabled={autoForwardingSaving}
                                                                    onClick={() => {
                                                                        setForwardingTargetEmail(item.forwardingEmail);
                                                                        handleSaveAutoForwarding(true, item.forwardingEmail);
                                                                    }}
                                                                    className="h-7 text-[11px] gap-1 px-2.5 text-blue-600 border-blue-500/30 hover:bg-blue-500/10"
                                                                >
                                                                    Forward to this
                                                                </Button>
                                                            )}
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="ghost"
                                                                disabled={forwardingDeletingEmail === item.forwardingEmail}
                                                                onClick={() => handleDeleteForwarding(item.forwardingEmail)}
                                                                className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                                                title="Delete forwarding address"
                                                            >
                                                                {forwardingDeletingEmail === item.forwardingEmail ? (
                                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                ) : (
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                )}
                                                            </Button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {/* 3. Add New Forwarding Address Form */}
                                <div className="space-y-2 pt-1 border-t border-border/50">
                                    <Label className="text-xs font-semibold text-foreground">Add Forwarding Address</Label>
                                    <p className="text-[11px] text-muted-foreground">
                                        Google security requires sending a one-time verification link to any external destination before forwarding mail to it. Once clicked, you can activate forwarding with one click from WebMyDrive.
                                    </p>
                                    <form onSubmit={handleAddForwarding} className="flex flex-col sm:flex-row gap-2 pt-1">
                                        <Input
                                            type="email"
                                            value={forwardingInput}
                                            onChange={e => setForwardingInput(e.target.value)}
                                            placeholder="forward-to@example.com"
                                            className="text-xs h-9 flex-1"
                                            required
                                        />
                                        <Button
                                            type="submit"
                                            disabled={forwardingAdding}
                                            className="h-9 text-xs gap-1.5 shrink-0"
                                        >
                                            {forwardingAdding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                                            Add Forwarding Address
                                        </Button>
                                    </form>
                                </div>
                            </CardContent>
                        </Card>

                        {/* ── Task 31: Send-As Account Setup Card ────────────── */}
                        <Card className="border-border shadow-sm">
                            <CardHeader className="pb-3 border-b border-border/50">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 flex items-center justify-center font-bold">
                                            <AtSign className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <CardTitle className="text-base font-semibold">Send As (Custom Sender Addresses)</CardTitle>
                                            <CardDescription className="text-xs">
                                                Send emails from alternative addresses (like aliases, support@, or sales@) directly from your Gmail inbox
                                            </CardDescription>
                                        </div>
                                    </div>
                                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
                                        Task 31 • Send As
                                    </span>
                                </div>
                            </CardHeader>
                            <CardContent className="pt-4 space-y-4">
                                <form onSubmit={handleAddSendAs} className="space-y-3 p-3.5 rounded-xl border border-border/70 bg-surface-2/30">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium">Send-As Email Address</Label>
                                            <Input
                                                type="email"
                                                value={sendAsEmailInput}
                                                onChange={e => setSendAsEmailInput(e.target.value)}
                                                placeholder={`alias@${APP_DOMAIN}`}
                                                className="text-xs h-8"
                                                required
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium">Outbound Display Name</Label>
                                            <Input
                                                type="text"
                                                value={sendAsNameInput}
                                                onChange={e => setSendAsNameInput(e.target.value)}
                                                placeholder="e.g. Support Team / Billing Dept"
                                                className="text-xs h-8"
                                                required
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-muted-foreground">Optional Reply-To Address</Label>
                                            <Input
                                                type="email"
                                                value={sendAsReplyToInput}
                                                onChange={e => setSendAsReplyToInput(e.target.value)}
                                                placeholder="replies@example.com (optional)"
                                                className="text-xs h-8"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between sm:justify-end gap-3 pt-1">
                                            <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={sendAsTreatAsAlias}
                                                    onChange={e => setSendAsTreatAsAlias(e.target.checked)}
                                                    className="rounded border-border"
                                                />
                                                <span>Treat as alias</span>
                                            </label>
                                            <Button
                                                type="submit"
                                                disabled={sendAsSubmitting}
                                                className="h-8 text-xs gap-1.5 shrink-0 bg-indigo-600 hover:bg-indigo-700 text-white"
                                            >
                                                {sendAsSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                                                Add Send-As Address
                                            </Button>
                                        </div>
                                    </div>
                                </form>

                                <div className="space-y-2 pt-1">
                                    <Label className="text-xs font-semibold">Configured Sender Identities in Gmail</Label>
                                    {sendAsLoading ? (
                                        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                                    ) : sendAsList.length === 0 ? (
                                        <div className="text-xs text-muted-foreground py-4 text-center bg-surface-2/40 rounded-lg border border-dashed border-border/60 space-y-1">
                                            <p className="font-medium">No custom Send-As addresses configured yet.</p>
                                            <p className="text-[11px]">Add an email alias from your WebMyDrive account above to send emails as that identity.</p>
                                        </div>
                                    ) : (
                                        <div className="rounded-xl border border-border divide-y divide-border/60">
                                            {sendAsList.map((item, idx) => (
                                                <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 text-xs bg-card gap-2">
                                                    <div className="flex items-start gap-2.5">
                                                        <div className="w-7 h-7 rounded-md bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                                                            <Mail className="w-3.5 h-3.5" />
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span className="font-mono font-semibold text-foreground">{item.sendAsEmail}</span>
                                                                {item.isPrimary && (
                                                                    <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-blue-500/10 text-blue-600 border border-blue-500/20">
                                                                        Primary
                                                                    </span>
                                                                )}
                                                                {item.isDefault && (
                                                                    <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                                                                        Default Sender
                                                                    </span>
                                                                )}
                                                                {item.treatAsAlias && (
                                                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground">
                                                                        Alias
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="text-muted-foreground text-[11px] mt-0.5">
                                                                Display Name: <strong className="text-foreground font-medium">{item.displayName || "Not set"}</strong>
                                                                {item.replyToAddress && (
                                                                    <span className="ml-2">| Reply-To: <span className="font-mono">{item.replyToAddress}</span></span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                                                        {!item.isDefault && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => handleSetDefaultSendAs(item.sendAsEmail)}
                                                                className="h-7 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
                                                            >
                                                                <Star className="w-3 h-3" />
                                                                Set Default
                                                            </Button>
                                                        )}
                                                        {!item.isPrimary && (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => handleDeleteSendAs(item.sendAsEmail)}
                                                                className="h-7 w-7 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                                                                title="Delete Send-As address"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* ── Notifications ───────────────────────────────────── */}
                    <TabsContent value="notifications" className="space-y-4">
                        <Card className="border-border shadow-sm">
                            <CardHeader>
                                <CardTitle>Notification Preferences</CardTitle>
                                <CardDescription>Choose what updates you want to receive.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                <div className="flex items-center justify-between">
                                    <div className="space-y-0.5">
                                        <h4 className="text-sm font-medium text-foreground">Email Notifications</h4>
                                        <p className="text-xs text-muted-foreground">Receive emails about your account activity.</p>
                                    </div>
                                    <Switch defaultChecked />
                                </div>
                                <Separator />
                                <div className="flex items-center justify-between">
                                    <div className="space-y-0.5">
                                        <h4 className="text-sm font-medium text-foreground">Marketing Emails</h4>
                                        <p className="text-xs text-muted-foreground">Receive emails about new products, features, and more.</p>
                                    </div>
                                    <Switch />
                                </div>
                                <Separator />
                                <div className="flex items-center justify-between">
                                    <div className="space-y-0.5">
                                        <h4 className="text-sm font-medium text-foreground">Security Alerts</h4>
                                        <p className="text-xs text-muted-foreground">Get notified about suspicious login attempts.</p>
                                    </div>
                                    <Switch defaultChecked disabled />
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                </Tabs>

                {/* ── Create Shared Drive Dialog ─────────────────────── */}
                <Dialog open={createDriveOpen} onOpenChange={setCreateDriveOpen}>
                    <DialogContent className="sm:max-w-lg">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <FolderPlus className="w-5 h-5 text-primary" /> Create Shared Drive
                            </DialogTitle>
                            <DialogDescription>
                                Shared drives belong to your team rather than an individual. Files stay even if members leave.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 p-3 text-xs text-foreground flex items-start gap-2.5">
                            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                                <p className="font-semibold text-foreground">Google Workspace Notice</p>
                                <p className="text-[11px] text-muted-foreground leading-relaxed">
                                    Creating new shared drives requires a Google Workspace Business Standard or Enterprise plan. You can always access and collaborate on shared drives shared with your account.
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleCreateSharedDrive} className="space-y-4 pt-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="driveName" className="text-xs font-medium">Drive Name <span className="text-destructive">*</span></Label>
                                <Input
                                    id="driveName"
                                    placeholder="e.g. Marketing Projects, Finance Q4"
                                    value={newDriveName}
                                    onChange={e => setNewDriveName(e.target.value)}
                                    disabled={creatingDrive}
                                    autoFocus
                                    maxLength={100}
                                />
                            </div>

                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs font-medium flex items-center gap-1.5">
                                        <Users className="w-3.5 h-3.5 text-muted-foreground" /> Add Initial Members (Optional)
                                    </Label>
                                    <span className="text-[11px] text-muted-foreground">You can also add members later</span>
                                </div>

                                <div className="flex items-center gap-2">
                                    <Input
                                        type="email"
                                        placeholder="colleague@example.com"
                                        value={memberInputEmail}
                                        onChange={e => setMemberInputEmail(e.target.value)}
                                        disabled={creatingDrive}
                                        className="text-xs"
                                        onKeyDown={e => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                handleAddMember();
                                            }
                                        }}
                                    />
                                    <select
                                        value={memberInputRole}
                                        onChange={e => setMemberInputRole(e.target.value)}
                                        disabled={creatingDrive}
                                        className="h-10 px-2.5 rounded-md border border-input bg-background text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
                                    >
                                        <option value="fileOrganizer">Content Manager</option>
                                        <option value="organizer">Manager</option>
                                        <option value="writer">Contributor</option>
                                        <option value="commenter">Commenter</option>
                                        <option value="reader">Viewer</option>
                                    </select>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={handleAddMember}
                                        disabled={creatingDrive || !memberInputEmail.trim()}
                                        className="shrink-0 h-10 px-3 text-xs"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                    </Button>
                                </div>

                                {driveMembers.length > 0 && (
                                    <div className="rounded-md border border-border divide-y divide-border max-h-40 overflow-y-auto mt-2 bg-muted/20">
                                        {driveMembers.map((m, idx) => {
                                            const roleLabels: Record<string, string> = {
                                                organizer: "Manager",
                                                fileOrganizer: "Content Manager",
                                                writer: "Contributor",
                                                commenter: "Commenter",
                                                reader: "Viewer",
                                            };
                                            return (
                                                <div key={idx} className="flex items-center justify-between px-3 py-2 text-xs">
                                                    <div className="min-w-0 pr-2">
                                                        <p className="font-medium text-foreground truncate">{m.email}</p>
                                                        <p className="text-[11px] text-muted-foreground">{roleLabels[m.role] || m.role}</p>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive shrink-0"
                                                        onClick={() => handleRemoveMember(idx)}
                                                        disabled={creatingDrive}
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <DialogFooter className="gap-2 sm:gap-0 pt-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setCreateDriveOpen(false)}
                                    disabled={creatingDrive}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={creatingDrive || !newDriveName.trim()}
                                    className="gap-2"
                                >
                                    {creatingDrive && <Loader2 className="w-4 h-4 animate-spin" />}
                                    {creatingDrive ? "Creating Drive..." : "Create Shared Drive"}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>
        </UserLayout>
    );
}
