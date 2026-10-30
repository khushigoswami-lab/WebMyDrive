import { Trophy, Rocket, Flame } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

const inr = (n: number) => `₹${Math.max(0, Math.round(n)).toLocaleString("en-IN")}`;

/** Motivational level-up tracker: current tier → next tier, driven by real tier progress data. */
export function LevelProgressCard({ tp, loading }: { tp: any; loading: boolean }) {
    if (loading) return null;
    if (!tp?.current) return null;

    const tiers: any[] = Array.isArray(tp.tiers) ? tp.tiers : [];
    const current = tp.current;
    const next = tp.nextTier;
    const overall = Number(tp.progress?.overallPct ?? 0);
    const newRev = Number(tp.revenue?.newOrders ?? 0);
    const renRev = Number(tp.revenue?.renewals ?? 0);
    const newLeft = next ? Number(next.newOrdersThreshold || 0) - newRev : 0;
    const renLeft = next ? Number(next.renewalThreshold || 0) - renRev : 0;
    const currentIdx = Math.max(0, tiers.findIndex((t) => t.name === current.name));

    let message = "";
    if (!next) {
        message = `You've reached the top level — ${current.name}! Keep going and enjoy ${Number(current.ratePct)}% commission on every sale.`;
    } else if (overall >= 75) {
        message = `So close! Only ${inr(Math.max(newLeft, 0))} in new orders and ${inr(Math.max(renLeft, 0))} in renewals to unlock ${next.name}.`;
    } else if (overall >= 40) {
        message = `Great momentum — you're past the halfway mark to ${next.name}. Keep sharing your link!`;
    } else if (overall > 0) {
        message = `Good start! Every referral moves you closer to ${next.name} and a higher commission.`;
    } else {
        message = `Your journey starts here. Share your link and make your first sale to begin levelling up to ${next.name}.`;
    }

    return (
        <Card className="border-border shadow-sm overflow-hidden">
            <div className="h-1 w-full bg-gradient-to-r from-primary via-brand-magenta to-brand-orange" />
            <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            {next ? <Rocket className="w-5 h-5 text-primary" /> : <Trophy className="w-5 h-5 text-amber-500" />}
                            Your Level: {current.name}
                        </CardTitle>
                        <CardDescription className="mt-1">{message}</CardDescription>
                    </div>
                    {next && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                            <Flame className="w-3.5 h-3.5" /> Next: {next.name} · {Number(next.ratePct)}% commission
                        </span>
                    )}
                </div>
            </CardHeader>
            <CardContent className="space-y-5">
                <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-foreground">{current.name}</span>
                        <span className="font-bold text-primary">{next ? `${Math.round(overall)}%` : "MAX"}</span>
                        <span className="font-semibold text-foreground">{next ? next.name : "🏆"}</span>
                    </div>
                    <Progress value={next ? overall : 100} className="h-3" />
                </div>

                {next && (
                    <div className="grid sm:grid-cols-2 gap-4">
                        {[
                            { label: "New orders", have: newRev, need: Number(next.newOrdersThreshold || 0), pct: Number(tp.progress?.newOrdersPct ?? 0) },
                            { label: "Renewals", have: renRev, need: Number(next.renewalThreshold || 0), pct: Number(tp.progress?.renewalsPct ?? 0) },
                        ].map((b) => (
                            <div key={b.label} className="rounded-lg border border-border bg-surface-2 p-3">
                                <div className="flex justify-between text-xs mb-1.5">
                                    <span className="text-muted-foreground">{b.label}</span>
                                    <span className="font-semibold text-foreground">{inr(b.have)} / {inr(b.need)}</span>
                                </div>
                                <Progress value={b.pct} className="h-2" />
                            </div>
                        ))}
                    </div>
                )}

                {tiers.length > 1 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {tiers.map((t, i) => (
                            <span
                                key={t.name}
                                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                                    i < currentIdx
                                        ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                                        : i === currentIdx
                                            ? "bg-primary text-primary-foreground border-primary"
                                            : "bg-muted text-muted-foreground border-border"
                                }`}
                            >
                                {i < currentIdx ? "✓ " : ""}{t.name} · {Number(t.ratePct)}%
                            </span>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
