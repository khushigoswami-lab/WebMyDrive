import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
    Megaphone, Copy, QrCode, Link, FileText, Share2, CheckCheck,
    Palette, Loader2, Tag, Download, Zap, TrendingUp, Award
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import DistributorLayout from "@/components/distributor/DistributorLayout";
import { toast } from "sonner";
import { copyToClipboard } from "@/lib/utils";
import { api } from "@/lib/api";

const templates = [
    { id: 1, name: "Cloud Storage Promo", type: "Banner", size: "1200×628", desc: "LinkedIn/Facebook ad banner with discount badge", preview: "🖼️" },
    { id: 2, name: "Referral WhatsApp Post", type: "Social", size: "1080×1080", desc: "Square WhatsApp/Instagram promo with your code", preview: "📱" },
    { id: 3, name: "Email Signature Block", type: "Email", size: "HTML", desc: "Professional email signature with referral link", preview: "✉️" },
    { id: 4, name: "A4 Flyer Template", type: "Print", size: "A4 Print", desc: "Printable partner flyer with QR code for events", preview: "🖨️" },
];

export default function DistributorMarketing() {
    const [copied, setCopied] = useState<string | null>(null);
    const [refCode, setRefCode] = useState<string | null>(null);
    const [promoCode, setPromoCode] = useState<string | null>(null);
    const [promoDiscounts, setPromoDiscounts] = useState<Record<string, number>>({});
    const [distName, setDistName] = useState("Distributor");
    const [tierProgress, setTierProgress] = useState<any>(null);
    const [nextTier, setNextTier] = useState<any>(null);
    const [currentTier, setCurrentTier] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get("/distributor/dashboard")
            .then((data: any) => {
                const code =
                    data?.referralCode ||
                    (data?.distributor as any)?.referralCode ||
                    null;
                setRefCode(code);
                setPromoCode(data?.promoCode ?? null);
                setPromoDiscounts(data?.promoDiscounts ?? {});
                setDistName(data?.distributor?.name || "Distributor");
                setTierProgress(data?.tierProgress ?? null);
                setNextTier(data?.nextTier ?? data?.tierProgress?.nextTier ?? null);
                setCurrentTier(data?.tierProgress?.current ?? { name: data?.distributor?.tier || "Starter", ratePct: data?.distributor?.commissionRatePct || 2 });
            })
            .catch(() => toast.error("Failed to load marketing data"))
            .finally(() => setLoading(false));
    }, []);

    const activeCode = promoCode || refCode || "";
    const refLink = activeCode
        ? `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}/plans?ref=${activeCode}`
        : "";

    const copyLink = (url: string, label: string) => {
        if (!url) { toast.error("Referral code not loaded yet."); return; }
        copyToClipboard(url).then(() => {
            setCopied(label);
            toast.success(`${label} copied!`);
            setTimeout(() => setCopied(null), 2000);
        }).catch(() => toast.error("Failed to copy."));
    };

    const downloadQRCode = () => {
        const canvas = document.getElementById("distributor-qr-canvas") as HTMLCanvasElement;
        if (!canvas) {
            toast.error("QR Code not ready");
            return;
        }
        // Export high resolution 800x800 image
        const exportCanvas = document.createElement("canvas");
        exportCanvas.width = 800;
        exportCanvas.height = 800;
        const ctx = exportCanvas.getContext("2d");
        if (!ctx) return;

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, 800, 800);
        ctx.drawImage(canvas, 100, 100, 600, 600);

        // Header and Footer text on image
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 28px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("WebMyDrive.com · Scan to Explore Plans", 400, 60);

        ctx.fillStyle = "#2563eb";
        ctx.font = "bold 24px monospace";
        ctx.fillText(`Partner Code: ${activeCode}`, 400, 740);

        const a = document.createElement("a");
        a.download = `WebMyDrive-QR-${activeCode || "partner"}.png`;
        a.href = exportCanvas.toDataURL("image/png");
        a.click();
        toast.success("High-res QR Code downloaded!");
    };

    const handleDownloadTemplate = (template: typeof templates[0]) => {
        const code = activeCode || "PARTNER";
        const link = refLink || `https://webmydrive.com/plans?ref=${code}`;

        if (template.id === 1) {
            // Cloud Storage Promo Banner 1200x628
            const canvas = document.createElement("canvas");
            canvas.width = 1200;
            canvas.height = 628;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;

            const grad = ctx.createLinearGradient(0, 0, 1200, 628);
            grad.addColorStop(0, "#0b1329");
            grad.addColorStop(1, "#1e3a8a");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 1200, 628);

            ctx.fillStyle = "#38bdf8";
            ctx.font = "bold 36px sans-serif";
            ctx.fillText("WebMyDrive.com", 80, 95);

            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 52px sans-serif";
            ctx.fillText("Enterprise Cloud Storage", 80, 180);
            ctx.font = "bold 40px sans-serif";
            ctx.fillStyle = "#93c5fd";
            ctx.fillText("Integrated with Google Workspace", 80, 240);

            // Promo code badge
            ctx.fillStyle = "#2563eb";
            if (ctx.roundRect) ctx.roundRect(80, 290, 520, 90, 16);
            else ctx.fillRect(80, 290, 520, 90);
            ctx.fill();

            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 30px sans-serif";
            ctx.fillText(`Special Promo Code: ${code}`, 110, 348);

            ctx.fillStyle = "#e2e8f0";
            ctx.font = "24px sans-serif";
            ctx.fillText("Get up to 40% OFF on all cloud storage plans!", 80, 430);

            ctx.fillStyle = "#38bdf8";
            ctx.font = "20px monospace";
            ctx.fillText(`Visit: ${link}`, 80, 530);

            const a = document.createElement("a");
            a.download = `WebMyDrive-Promo-Banner-${code}.png`;
            a.href = canvas.toDataURL("image/png");
            a.click();
            toast.success("Promo banner downloaded!");
        } else if (template.id === 2) {
            // WhatsApp Square Post 1080x1080
            const canvas = document.createElement("canvas");
            canvas.width = 1080;
            canvas.height = 1080;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;

            const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
            grad.addColorStop(0, "#090d16");
            grad.addColorStop(1, "#172554");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 1080, 1080);

            ctx.fillStyle = "#38bdf8";
            ctx.font = "bold 44px sans-serif";
            ctx.fillText("WebMyDrive", 90, 130);

            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 60px sans-serif";
            ctx.fillText("Secure Cloud Storage", 90, 230);
            ctx.fillText("For Modern Teams", 90, 310);

            ctx.fillStyle = "#1d4ed8";
            if (ctx.roundRect) ctx.roundRect(90, 380, 620, 120, 20);
            else ctx.fillRect(90, 380, 620, 120);
            ctx.fill();

            ctx.fillStyle = "#93c5fd";
            ctx.font = "bold 24px sans-serif";
            ctx.fillText("EXCLUSIVE PARTNER CODE", 130, 425);
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 46px monospace";
            ctx.fillText(code, 130, 475);

            ctx.fillStyle = "#cbd5e1";
            ctx.font = "28px sans-serif";
            ctx.fillText("✓ High-Speed Google Drive Shared Storage", 90, 580);
            ctx.fillText("✓ Enterprise-Grade Security & Controls", 90, 640);
            ctx.fillText("✓ Instant Activation & 24/7 Support", 90, 700);

            ctx.fillStyle = "#38bdf8";
            ctx.font = "bold 30px sans-serif";
            ctx.fillText("Get Started Now:", 90, 810);
            ctx.fillStyle = "#ffffff";
            ctx.font = "22px monospace";
            ctx.fillText(link, 90, 860);

            const a = document.createElement("a");
            a.download = `WebMyDrive-WhatsApp-Post-${code}.png`;
            a.href = canvas.toDataURL("image/png");
            a.click();
            toast.success("WhatsApp post downloaded!");
        } else if (template.id === 3) {
            // Email Signature HTML
            const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body>
<div style="font-family: Arial, sans-serif; font-size: 14px; color: #333; line-height: 1.5; padding: 12px; border-left: 4px solid #2563eb; background: #f8fafc; border-radius: 4px;">
    <p style="margin: 0; font-weight: bold; font-size: 16px; color: #0f172a;">${distName}</p>
    <p style="margin: 2px 0 8px 0; font-size: 13px; color: #64748b;">Authorized WebMyDrive Partner</p>
    <p style="margin: 0 0 10px 0; font-size: 13px; color: #334155;">
        Get enterprise cloud storage powered by Google Workspace. Use partner code <strong style="color: #2563eb; background: #dbeafe; padding: 2px 6px; border-radius: 4px;">${code}</strong> for plan discounts.
    </p>
    <a href="${link}" target="_blank" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; padding: 8px 16px; border-radius: 6px; font-weight: bold; font-size: 13px;">
        Claim Cloud Storage Discount &rarr;
    </a>
</div>
</body>
</html>`;
            const blob = new Blob([html], { type: "text/html;charset=utf-8" });
            const a = document.createElement("a");
            a.download = `Email-Signature-${code}.html`;
            a.href = URL.createObjectURL(blob);
            a.click();
            toast.success("Email signature HTML downloaded!");
        } else if (template.id === 4) {
            // Printable A4 Flyer HTML
            const html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>WebMyDrive Partner Flyer - ${code}</title>
    <style>
        @page { size: A4; margin: 15mm; }
        body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; }
        .header { text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; }
        .logo { font-size: 34px; font-weight: 800; color: #0284c7; }
        .title { font-size: 28px; font-weight: 700; margin: 25px 0 10px; text-align: center; }
        .subtitle { font-size: 16px; color: #64748b; text-align: center; margin-bottom: 30px; }
        .box { background: #f8fafc; border: 2px dashed #0284c7; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0; }
        .code-label { font-size: 13px; font-weight: 600; text-transform: uppercase; color: #64748b; letter-spacing: 1px; }
        .code { font-size: 42px; font-weight: 800; font-family: monospace; color: #2563eb; letter-spacing: 4px; margin: 10px 0; }
        .features { margin: 30px 0; }
        .feature-item { font-size: 16px; margin: 12px 0; line-height: 1.6; }
        .footer { margin-top: 50px; text-align: center; font-size: 13px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 20px; }
    </style>
</head>
<body>
    <div class="header">
        <div class="logo">WebMyDrive.com</div>
        <div style="font-size: 14px; color: #64748b; margin-top: 4px;">Enterprise Cloud Storage Solutions</div>
    </div>
    <div class="title">Exclusive Partner Offer</div>
    <div class="subtitle">Special discounts on high-capacity Google Workspace storage</div>
    <div class="box">
        <div class="code-label">Use Partner Code at Checkout</div>
        <div class="code">${code}</div>
        <div style="font-size: 15px; color: #334155; margin-top: 8px;">Order online: <strong>${link}</strong></div>
    </div>
    <div class="features">
        <div class="feature-item">✔ <strong>Seamless Google Drive Integration:</strong> Connect directly with Docs, Sheets, and Gmail.</div>
        <div class="feature-item">✔ <strong>Enterprise Security & Reliability:</strong> 256-bit encryption with high transfer speeds.</div>
        <div class="feature-item">✔ <strong>Instant Provisioning:</strong> Get your drive running instantly with priority support.</div>
        <div class="feature-item">✔ <strong>High Scalability:</strong> Easily upgrade storage anytime as your data grows.</div>
    </div>
    <div class="footer">
        Authorized Partner: ${distName} | WebMyDrive Partner Program
    </div>
    <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;
            const blob = new Blob([html], { type: "text/html;charset=utf-8" });
            const a = document.createElement("a");
            a.download = `A4-Flyer-${code}.html`;
            a.href = URL.createObjectURL(blob);
            a.click();
            toast.success("Printable A4 flyer downloaded! (Opens print dialog)");
        }
    };

    const trackingLinks = refLink
        ? [
            { id: 1, name: "LinkedIn Campaign", url: `${refLink}&utm_source=linkedin&utm_medium=social`, clicks: 0, conversions: 0 },
            { id: 2, name: "WhatsApp Blast", url: `${refLink}&utm_source=whatsapp&utm_medium=chat`, clicks: 0, conversions: 0 },
            { id: 3, name: "Email Sequence", url: `${refLink}&utm_source=email&utm_medium=newsletter`, clicks: 0, conversions: 0 },
        ]
        : [];

    return (
        <DistributorLayout>
            <div className="space-y-8">
                <div>
                    <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
                        <Megaphone className="w-6 h-6 text-primary" /> Marketing Hub
                    </h1>
                    <p className="text-muted-foreground text-sm mt-1">
                        Hi <span className="font-semibold text-foreground">{distName}</span> — all the tools you need to promote WebMyDrive and grow your network.
                    </p>
                </div>

                {/* Motivation to move to next tier banner */}
                {nextTier && (
                    <div className="rounded-xl border border-primary/25 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
                        <div className="space-y-1">
                            <div className="flex items-center gap-2">
                                <Zap className="w-4 h-4 text-primary fill-primary" />
                                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                                    Motivation to Move to Next Tier
                                </span>
                                <Badge variant="outline" className="text-xs font-semibold bg-primary/10 text-primary border-primary/30">
                                    Next: {nextTier.name} ({Number(nextTier.ratePct ?? 0)}% Commission)
                                </Badge>
                            </div>
                            <p className="text-sm text-foreground">
                                Every customer who uses your referral link brings you closer to <strong className="text-primary font-bold">{nextTier.name}</strong> tier!
                                {" "}Generate new orders to boost your commission from <strong>{Number(currentTier?.ratePct ?? 2)}%</strong> to <strong className="text-primary">{Number(nextTier.ratePct ?? 0)}%</strong>.
                            </p>
                        </div>
                        <Badge className="bg-primary hover:bg-primary text-primary-foreground font-semibold px-3 py-1 text-xs shrink-0">
                            Higher Commission Ahead
                        </Badge>
                    </div>
                )}

                {/* Promo Code Card */}
                <Card className="border-border shadow-sm">
                    <CardHeader className="pb-3">
                        <div className="flex items-center gap-2">
                            <Tag className="w-5 h-5 text-primary" />
                            <CardTitle className="text-base">Promo Code</CardTitle>
                        </div>
                        <CardDescription>
                            Share this code — customers enter it at checkout for a plan discount and you earn commission.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {loading ? (
                            <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                        ) : (() => {
                            const displayCode = promoCode ?? refCode;
                            if (!displayCode) return (
                                <div className="py-6 text-center text-sm text-muted-foreground">
                                    Code not loaded — contact support.
                                </div>
                            );
                            return (
                                <>
                                    <div className="flex items-center gap-3">
                                        <div className="flex-1 bg-muted rounded-lg px-5 py-3 font-mono text-2xl font-bold tracking-widest text-foreground border border-border select-all">
                                            {displayCode}
                                        </div>
                                        <Button variant="outline" size="icon" className="h-12 w-12 shrink-0"
                                            onClick={() => copyLink(displayCode, "Promo code")}
                                            title="Copy promo code">
                                            {copied === "Promo code" ? <CheckCheck className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                                        </Button>
                                    </div>
                                    {Object.keys(promoDiscounts).length > 0 && (
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                                                Customer discounts by plan:
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                {Object.entries(promoDiscounts).map(([plan, pct]) => (
                                                    <span key={plan}
                                                        className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-medium bg-muted">
                                                        <span className="text-foreground">{plan}</span>
                                                        <span className="text-primary font-bold">{pct}% off</span>
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </>
                            );
                        })()}
                    </CardContent>
                </Card>

                {/* My Referral Hub Card */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* QR + Code */}
                    <Card className="border-border bg-gradient-to-br from-primary/5 to-indigo-500/5">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <QrCode className="w-5 h-5 text-primary" /> Referral Link & QR Code
                            </CardTitle>
                            <CardDescription>Share this URL or QR code — customers who scan or click it are tracked as your referrals.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-5">
                            {loading ? (
                                <div className="flex justify-center py-10">
                                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                                </div>
                            ) : activeCode ? (
                                <>
                                    {/* Real Scannable QR Code */}
                                    <div className="flex flex-col items-center justify-center gap-3">
                                        <div className="p-3 bg-white rounded-2xl shadow-sm border border-border inline-flex items-center justify-center">
                                            <QRCodeCanvas
                                                id="distributor-qr-canvas"
                                                value={refLink || `${window.location.origin}/plans?ref=${activeCode}`}
                                                size={160}
                                                level="H"
                                                includeMargin={false}
                                            />
                                        </div>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={downloadQRCode}
                                            className="text-xs gap-1.5 h-8 border-border text-muted-foreground hover:text-foreground"
                                        >
                                            <Download className="w-3.5 h-3.5 text-primary" /> Download Scannable QR (PNG)
                                        </Button>
                                    </div>

                                    {/* Big code badge */}
                                    <div className="flex items-center gap-3">
                                        <div className="flex-1 bg-primary/5 border-2 border-primary/20 rounded-xl px-5 py-4 flex items-center justify-between hover:border-primary/40 transition-colors">
                                            <span className="font-mono text-2xl font-extrabold tracking-widest text-primary select-all">
                                                {activeCode}
                                            </span>
                                            <Button
                                                variant="ghost" size="icon"
                                                onClick={() => copyLink(activeCode, "Referral code")}
                                                className={copied === "Referral code" ? "text-green-600" : "text-muted-foreground hover:text-primary"}
                                                title="Copy code"
                                            >
                                                {copied === "Referral code" ? <CheckCheck className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Full link (secondary) */}
                                    <div className="space-y-1">
                                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Or share the full link</p>
                                        <div className="flex items-center gap-2">
                                            <Input
                                                value={refLink} readOnly
                                                className="font-mono text-xs bg-surface-2 border-border text-muted-foreground h-8"
                                            />
                                            <Button size="icon" variant="outline" onClick={() => copyLink(refLink, "Referral link")} className="shrink-0 h-8 w-8">
                                                {copied === "Referral link" ? <CheckCheck className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                                            </Button>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="py-10 text-center text-sm text-muted-foreground">
                                    No referral code assigned — contact support.
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Share Quick Actions */}
                    <Card className="border-border">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><Share2 className="w-5 h-5 text-primary" /> Quick Share</CardTitle>
                            <CardDescription>Share directly to your favourite channels.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {[
                                { name: "WhatsApp", icon: "💬", color: "bg-green-600 hover:bg-green-700" },
                                { name: "LinkedIn", icon: "💼", color: "bg-blue-700 hover:bg-blue-800" },
                                { name: "Email Share", icon: "✉️", color: "bg-indigo-600 hover:bg-indigo-700" },
                                { name: "Copy Message", icon: "📋", color: "bg-surface-3 hover:bg-muted border border-border text-foreground" },
                            ].map((s, i) => (
                                <motion.button key={i} whileTap={{ scale: 0.97 }}
                                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-white font-medium text-sm transition-colors ${s.color}`}
                                    disabled={!refLink}
                                    onClick={() => {
                                        if (!refLink) { toast.error("Code not loaded yet."); return; }
                                        const waMsg = `Hi! I'm sharing WebMyDrive with you. Use my referral code *${activeCode}* or link: ${refLink}`;
                                        const copyMsg = `🚀 Get Google Workspace storage with WebMyDrive! Use my referral code *${activeCode}* for tracking: ${refLink}`;
                                        if (s.name === "WhatsApp") window.open(`https://wa.me/?text=${encodeURIComponent(waMsg)}`, "_blank");
                                        else if (s.name === "LinkedIn") window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(refLink)}`, "_blank");
                                        else if (s.name === "Email Share") window.location.href = `mailto:?subject=Try WebMyDrive&body=${encodeURIComponent(`Hi! Check out WebMyDrive: ${refLink}`)}`;
                                        else copyToClipboard(copyMsg).then(() => toast.success("Message copied to clipboard!"));
                                    }}
                                >
                                    <span className="text-lg">{s.icon}</span> Share on {s.name}
                                </motion.button>
                            ))}
                        </CardContent>
                    </Card>
                </div>

                {/* UTM Tracking Links */}
                <Card className="border-border">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Link className="w-5 h-5 text-primary" /> Campaign Tracking Links</CardTitle>
                        <CardDescription>Track your referral link performance across different marketing channels.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {trackingLinks.length === 0 ? (
                            <div className="py-6 text-center text-sm text-muted-foreground">
                                {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : "Tracking links will appear once your referral code loads."}
                            </div>
                        ) : (
                            trackingLinks.map(tl => (
                                <div key={tl.id} className="flex items-center gap-4 p-4 rounded-xl bg-surface-2 border border-border">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <p className="text-sm font-semibold text-foreground">{tl.name}</p>
                                            <Badge variant="outline" className="text-[10px] text-success border-success/30 bg-success/10">{tl.conversions} converted</Badge>
                                        </div>
                                        <p className="font-mono text-xs text-muted-foreground truncate">{tl.url}</p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className="text-sm font-bold text-foreground">{tl.clicks}</p>
                                        <p className="text-xs text-muted-foreground">clicks</p>
                                    </div>
                                    <Button size="icon" variant="outline" onClick={() => copyLink(tl.url, tl.name)} className="shrink-0 text-muted-foreground hover:text-primary">
                                        {copied === tl.name ? <CheckCheck className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                                    </Button>
                                </div>
                            ))
                        )}
                        <Button variant="outline" className="w-full gap-2 border-dashed border-border text-muted-foreground hover:text-primary">
                            <Link className="w-4 h-4" /> Create New Tracking Link
                        </Button>
                    </CardContent>
                </Card>

                {/* Marketing Assets */}
                <Card className="border-border">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Palette className="w-5 h-5 text-primary" /> Marketing Assets</CardTitle>
                        <CardDescription>Ready-to-use banners, posts, and flyers pre-loaded with your referral code.</CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {templates.map(t => (
                            <div key={t.id} className="flex items-center gap-4 p-4 rounded-xl bg-surface-2 border border-border hover:border-primary/30 transition-colors">
                                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center text-2xl shrink-0">{t.preview}</div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-foreground">{t.name}</p>
                                    <p className="text-xs text-muted-foreground">{t.desc}</p>
                                    <p className="text-[10px] text-muted-foreground mt-0.5">{t.type} · {t.size}</p>
                                </div>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleDownloadTemplate(t)}
                                    className="shrink-0 gap-1.5 h-8 text-xs font-medium hover:bg-primary hover:text-primary-foreground transition-colors"
                                >
                                    <Download className="w-3.5 h-3.5" /> Download
                                </Button>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>
        </DistributorLayout>
    );
}
