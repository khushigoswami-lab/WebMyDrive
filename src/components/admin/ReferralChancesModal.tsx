import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";

interface Props {
    open: boolean;
    user: { id: number; name?: string; email: string } | null;
    onClose: () => void;
}

/** Super-admin only: give a user extra referral-code change chances and/or revert their code. */
export default function ReferralChancesModal({ open, user, onClose }: Props) {
    const [extra, setExtra] = useState("1");
    const [revert, setRevert] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) { setExtra("1"); setRevert(false); }
    }, [open]);

    const extraNum = Math.max(0, Math.min(20, parseInt(extra || "0", 10) || 0));

    const submit = async () => {
        if (!user) return;
        setSaving(true);
        try {
            const res: any = await api.post(`/admin/users/${user.id}/referral-code/grant`, {
                extraChances: extraNum,
                revertCode: revert,
            });
            toast.success(
                `Done. Code: ${res.referralCode} · ${res.changesRemaining} change${res.changesRemaining === 1 ? "" : "s"} remaining`
            );
            onClose();
        } catch (e: any) {
            toast.error(e.message || "Failed to update referral code chances");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><RotateCcw className="w-4 h-4 text-primary" /> Referral code chances</DialogTitle>
                    <DialogDescription>
                        {user?.name || user?.email} — users get 2 code changes. Give more chances or revert their code. Users cannot do this themselves.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 py-2">
                    <div className="space-y-1.5">
                        <Label htmlFor="extra-chances">Extra chances to give (0–20)</Label>
                        <Input id="extra-chances" type="number" min={0} max={20} value={extra} onChange={e => setExtra(e.target.value)} />
                    </div>
                    <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
                        <div className="space-y-0.5">
                            <p className="text-sm font-medium text-foreground">Also revert to original code</p>
                            <p className="text-xs text-muted-foreground">Restores the code the user had before their first change (if still available).</p>
                        </div>
                        <Switch checked={revert} onCheckedChange={setRevert} />
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button onClick={submit} disabled={saving || (extraNum === 0 && !revert)} className="gap-1.5">
                        {saving && <Loader2 className="w-4 h-4 animate-spin" />} Apply
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
