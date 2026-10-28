import { useCallback, useEffect, useRef, useState } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import { toast } from "sonner";
import { CheckCircle2, Copy, ExternalLink, Loader2, Mail, RefreshCw, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me/settings";
const SCOPE = [
    "https://www.googleapis.com/auth/gmail.settings.sharing",
    "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

type Status = "idle" | "connecting" | "pending" | "accepted" | "enabled" | "error";

async function gmail(token: string, path: string, init?: RequestInit) {
    const res = await fetch(`${GMAIL_API}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers || {}) },
    });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, body };
}

/**
 * Forward another Gmail account INTO this WebMyDrive account, entirely from the portal.
 * The other account's owner grants a short-lived token (never stored); we create the forwarding
 * address (pointing to the WebMyDrive mailbox) and enable auto-forwarding once Gmail verifies it.
 */
export default function LinkOtherGmail({ workspaceEmail: workspaceEmailProp }: { workspaceEmail: string }) {
    const [fetchedEmail, setFetchedEmail] = useState("");
    const workspaceEmail = workspaceEmailProp || fetchedEmail;
    const [typedEmail, setTypedEmail] = useState("");
    const [status, setStatus] = useState<Status>("idle");
    const [otherEmail, setOtherEmail] = useState("");
    const [error, setError] = useState("");
    const tokenRef = useRef<string>("");
    const pollRef = useRef<number | null>(null);

    const stopPolling = () => {
        if (pollRef.current) { window.clearInterval(pollRef.current); pollRef.current = null; }
    };
    useEffect(() => stopPolling, []);

    // Fallback: if the profile context has no email yet, load it directly.
    useEffect(() => {
        if (workspaceEmailProp) return;
        api.get("/auth/me").then((d: any) => setFetchedEmail(d?.user?.email || "")).catch(() => {});
    }, [workspaceEmailProp]);

    const enableForwarding = useCallback(async () => {
        const token = tokenRef.current;
        const res = await gmail(token, "/autoForwarding", {
            method: "PUT",
            body: JSON.stringify({ enabled: true, emailAddress: workspaceEmail, disposition: "leaveInInbox" }),
        });
        if (res.ok) {
            stopPolling();
            setStatus("enabled");
            toast.success(`Forwarding enabled: ${otherEmail || "your other Gmail"} → ${workspaceEmail}`);
        } else {
            stopPolling();
            setStatus("error");
            setError(res.body?.error?.message || "Could not enable auto-forwarding.");
        }
    }, [workspaceEmail, otherEmail]);

    const checkVerification = useCallback(async () => {
        const token = tokenRef.current;
        if (!token) return;
        const res = await gmail(token, `/forwardingAddresses/${encodeURIComponent(workspaceEmail)}`);
        if (!res.ok) return;
        if (res.body?.verificationStatus === "accepted") {
            setStatus("accepted");
            stopPolling();
            await enableForwarding();
        }
    }, [workspaceEmail, enableForwarding]);

    const startPolling = useCallback(() => {
        stopPolling();
        pollRef.current = window.setInterval(checkVerification, 5000);
    }, [checkVerification]);

    const login = useGoogleLogin({
        scope: SCOPE,
        hint: typedEmail.trim() || undefined,
        onSuccess: async (tokenResponse) => {
            const token = tokenResponse.access_token;
            tokenRef.current = token;
            try {
                const info = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
                    headers: { Authorization: `Bearer ${token}` },
                }).then(r => r.json());
                setOtherEmail(info?.email || "");
                if (info?.email && info.email.toLowerCase() === workspaceEmail.toLowerCase()) {
                    setStatus("error");
                    setError("That is your WebMyDrive account. Sign in with your OTHER Gmail account.");
                    return;
                }

                if (typedEmail.trim() && info?.email && info.email.toLowerCase() !== typedEmail.trim().toLowerCase()) {
                    setStatus("error");
                    setError(`You signed in as ${info.email}, but you entered ${typedEmail.trim()}. Please sign in with the account you entered.`);
                    return;
                }

                const created = await gmail(token, "/forwardingAddresses", {
                    method: "POST",
                    body: JSON.stringify({ forwardingEmail: workspaceEmail }),
                });
                let verification = created.body?.verificationStatus;
                if (!created.ok) {
                    if (created.status === 409) {
                        const existing = await gmail(token, `/forwardingAddresses/${encodeURIComponent(workspaceEmail)}`);
                        verification = existing.body?.verificationStatus;
                    } else {
                        throw new Error(created.body?.error?.message || "Failed to add forwarding address");
                    }
                }

                if (verification === "accepted") {
                    setStatus("accepted");
                    await enableForwarding();
                } else {
                    setStatus("pending");
                    toast.info("Verification email sent to your WebMyDrive inbox.");
                    startPolling();
                }
            } catch (e: any) {
                setStatus("error");
                setError(e?.message || "Something went wrong.");
            }
        },
        onError: () => {
            setStatus("error");
            setError("Google sign-in was cancelled or failed.");
        },
    });

    const connect = () => {
        setError("");
        setStatus("connecting");
        login();
    };

    const reset = () => {
        stopPolling();
        tokenRef.current = "";
        setStatus("idle");
        setOtherEmail("");
        setError("");
    };

    return (
        <Card className="border-border shadow-sm">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><Mail className="w-5 h-5 text-primary" /> Forward your other Gmail into this account</CardTitle>
                <CardDescription>Receive emails from your other Gmail directly in your WebMyDrive inbox. Set it up right here — no need to open Gmail settings.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-2/60 px-3 py-2.5">
                    <span className="text-xs text-muted-foreground">Forwarding to:</span>
                    <span className="font-mono text-sm text-foreground break-all">{workspaceEmail || "—"}</span>
                    <Button
                        type="button" variant="ghost" size="sm" className="ml-auto gap-1.5 h-7"
                        onClick={() => { navigator.clipboard.writeText(workspaceEmail); toast.success("Address copied"); }}
                    >
                        <Copy className="w-3.5 h-3.5" /> Copy
                    </Button>
                </div>

                {(status === "idle" || status === "connecting") && (
                    <div className="space-y-3">
                        <div>
                            <Label htmlFor="other-gmail" className="text-xs text-muted-foreground">Your other Gmail address (the one to forward FROM)</Label>
                            <Input
                                id="other-gmail" type="email" placeholder="yourname@gmail.com" className="mt-1.5"
                                value={typedEmail} onChange={e => setTypedEmail(e.target.value)}
                            />
                        </div>
                        <Button onClick={connect} disabled={status === "connecting" || !workspaceEmail || !typedEmail.includes("@")} className="gap-1.5">
                            {status === "connecting" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                            Forward this Gmail to my WebMyDrive account
                        </Button>
                        {!workspaceEmail && <p className="text-xs text-amber-600">Loading your WebMyDrive address…</p>}
                    </div>
                )}

                {status === "pending" && (
                    <div className="space-y-3 rounded-lg border border-amber-300/50 bg-amber-50/60 dark:bg-amber-950/20 p-4">
                        <p className="text-sm font-medium text-foreground flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin text-amber-600" /> Waiting for confirmation
                        </p>
                        <p className="text-xs text-muted-foreground">
                            Gmail sent a confirmation email to <b>{workspaceEmail}</b>. Open your WebMyDrive inbox and click the
                            confirmation link. Forwarding from <b>{otherEmail}</b> will switch on automatically.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" className="gap-1.5" onClick={checkVerification}>
                                <RefreshCw className="w-3.5 h-3.5" /> I've confirmed — check now
                            </Button>
                            <Button variant="outline" size="sm" asChild>
                                <a href="https://mail.google.com/" target="_blank" rel="noopener noreferrer" className="gap-1.5">
                                    Open WebMyDrive inbox <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                            </Button>
                            <Button variant="ghost" size="sm" onClick={reset}>Cancel</Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground">Keep this page open (about an hour) while you confirm.</p>
                    </div>
                )}

                {status === "enabled" && (
                    <div className="space-y-3 rounded-lg border border-emerald-300/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-4">
                        <p className="text-sm font-medium text-foreground flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Forwarding is active
                        </p>
                        <p className="text-xs text-muted-foreground">
                            New emails sent to <b>{otherEmail}</b> are now forwarded to <b>{workspaceEmail}</b>.
                        </p>
                        <Button variant="outline" size="sm" className="gap-1.5" onClick={reset}>
                            <Unplug className="w-3.5 h-3.5" /> Link another account
                        </Button>
                    </div>
                )}

                {status === "error" && (
                    <div className="space-y-3 rounded-lg border border-red-300/50 bg-red-50/60 dark:bg-red-950/20 p-4">
                        <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
                        <Button variant="outline" size="sm" onClick={reset}>Try again</Button>
                    </div>
                )}

                <p className="text-[11px] text-muted-foreground">
                    You'll sign in to your other Gmail with Google. We only use a temporary permission to add this forwarding address
                    and turn forwarding on — it is not stored and we never read your other mailbox.
                </p>
            </CardContent>
        </Card>
    );
}
