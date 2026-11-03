import { Trophy, Rocket, Flame, Award, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

const inr = (n: number) => `₹${Math.max(0, Math.round(n)).toLocaleString("en-IN")}`;

/**
 * Motivational level-up tracker:
 * Clear, simple, and transparently driven by Superadmin commission configuration and total sales.
 */
export function LevelProgressCard({ tp, loading }: { tp: any; loading: boolean }) {
    if (loading) return null;
    if (!tp?.current) return null;

    const tiers: any[] = Array.isArray(tp.tiers) ? tp.tiers : [];
    const current = tp.current;
    const next = tp.nextTier;
    const currentRate = Number(current.ratePct ?? 0);
    const nextRate = next ? Number(next.ratePct ?? 0) : null;

    const totalRev = Number(tp.revenue?.total ?? ((Number(tp.revenue?.newOrders || 0) + Number(tp.revenue?.renewals || 0))));
    const targetThreshold = next ? Number(next.threshold || next.newOrdersThreshold || 0) : 0;
    const needed = Math.max(0, targetThreshold - totalRev);
    const overall = next && targetThreshold > 0
        ? Math.min(100, Math.round((totalRev / targetThreshold) * 100))
        : 100;

    const currentIdx = Math.max(0, tiers.findIndex((t) => t.name === current.name));

    let message = "";
    if (!next) {
        message = `You've unlocked the highest tier — ${current.name}! You earn ${currentRate}% commission on every customer order.`;
    } else if (needed === 0) {
        message = `Congratulations! You have reached the sales target for ${next.name}. Your upgrade to ${nextRate}% commission will reflect shortly.`;
    } else if (overall >= 75) {
        message = `Almost there! Just ${inr(needed)} more in sales this year to upgrade to ${next.name} and earn ${nextRate}% commission!`;
    } else if (overall >= 40) {
        message = `Great momentum! You're past 40% of the target to unlock ${next.name} (${nextRate}% commission). Keep sharing your link!`;
    } else {
        message = `You are earning ${currentRate}% commission. Reach ${inr(targetThreshold)} in total annual sales to unlock ${next.name} (${nextRate}% commission).`;
    }

    return (
        <Card className="border-border shadow-sm overflow-hidden bg-card">
            <div className="h-1.5 w-full bg-gradient-to-r from-primary via-brand-magenta to-brand-orange" />
            <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                Your Partnership Level
                            </span>
                        </div>
                        <CardTitle className="flex items-center gap-2 text-lg font-bold text-foreground">
                            {next ? <Rocket className="w-5 h-5 text-primary" /> : <Trophy className="w-5 h-5 text-amber-500" />}
                            <span>{current.name} Partner</span>
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                                {currentRate}% Commission
                            </span>
                        </CardTitle>
                        <CardDescription className="mt-1.5 text-sm text-muted-foreground">
                            {message}
                        </CardDescription>
                    </div>

                    {next && (
                        <div className="flex items-center gap-2 self-start rounded-xl px-3 py-1.5 bg-gradient-to-r from-primary/10 to-brand-magenta/10 border border-primary/20">
                            <Flame className="w-4 h-4 text-primary animate-pulse" />
                            <div className="text-right">
                                <p className="text-xs font-semibold text-foreground">Next: {next.name}</p>
                                <p className="text-[11px] font-bold text-primary">{nextRate}% Commission</p>
                            </div>
                        </div>
                    )}
                </div>
            </CardHeader>

            <CardContent className="space-y-5">
                {/* Single Milestone Progress Bar */}
                {next && (
                    <div className="p-4 rounded-xl bg-surface-2 border border-border/70 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-muted-foreground flex items-center gap-1.5">
                                <Award className="w-3.5 h-3.5 text-primary" />
                                Annual Sales: <strong className="text-foreground">{inr(totalRev)}</strong>
                            </span>
                            <span className="text-primary font-bold">
                                {overall}% of {inr(targetThreshold)} Goal
                            </span>
                        </div>
                        <Progress value={overall} className="h-2.5 bg-surface-3 [&>div]:bg-gradient-to-r [&>div]:from-primary [&>div]:to-brand-magenta" />
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            <span>{inr(totalRev)} achieved</span>
                            <span>{needed > 0 ? `${inr(needed)} remaining to reach ${next.name}` : `Target achieved!`}</span>
                        </div>
                    </div>
                )}

                {/* Clear Commission Tier Roadmap */}
                {tiers.length > 0 && (
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                            Commission Tiers Configured by Superadmin
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {tiers.map((t, i) => {
                                const isCurrent = t.name === current.name;
                                const isPassed = i < currentIdx;
                                const tierThreshold = Number(t.threshold || t.newOrdersThreshold || 0);

                                return (
                                    <div
                                        key={t.name}
                                        className={`p-3 rounded-xl border transition-all ${
                                            isCurrent
                                                ? "bg-primary/10 border-primary ring-1 ring-primary/30"
                                                : isPassed
                                                    ? "bg-emerald-500/5 border-emerald-500/30"
                                                    : "bg-surface-2 border-border"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-1 mb-1">
                                            <span className="text-xs font-bold text-foreground truncate">
                                                {t.name}
                                            </span>
                                            {isPassed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                                            {isCurrent && (
                                                <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-primary text-primary-foreground">
                                                    You
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-base font-extrabold text-primary">
                                            {Number(isCurrent ? currentRate : (t.ratePct ?? (t.rate * 100)))}%
                                        </p>
                                        <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                                            {tierThreshold > 0 ? `${inr(tierThreshold)} sales/yr` : "Base level"}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
