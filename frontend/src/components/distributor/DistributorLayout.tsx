import { useState, useEffect } from "react";
import { Link, useLocation, Navigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
    LayoutDashboard,
    Users,
    CreditCard,
    Briefcase,
    Wallet,
    Megaphone,
    Settings,
    LogOut,
    Bell,
    ChevronLeft,
    ChevronRight,
    Menu,
    Award,
} from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { usePanelTheme } from "@/hooks/use-panel-theme";
import { useUser } from "@/contexts/UserContext";
import { useTheme } from "@/contexts/ThemeContext";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { PanelSwitcher } from "@/components/PanelSwitcher";
import { api } from "@/lib/api";

interface DistributorLayoutProps {
    children: React.ReactNode;
}

const navItems = [
    { label: "Dashboard", href: "/distributor/dashboard", icon: LayoutDashboard },
    { label: "Referrals", href: "/distributor/referrals", icon: Users },
    { label: "Earnings", href: "/distributor/earnings", icon: Briefcase },
    { label: "Wallet", href: "/distributor/wallet", icon: Wallet },
    { label: "Customers", href: "/distributor/customers", icon: Users },
    { label: "Payouts", href: "/distributor/payouts", icon: CreditCard },
    { label: "Marketing Tools", href: "/distributor/marketing", icon: Megaphone },
    { label: "Settings", href: "/distributor/settings", icon: Settings },
];

export default function DistributorLayout({ children }: DistributorLayoutProps) {
    const [collapsed, setCollapsed] = useState(false);
    usePanelTheme();
    const [mobileOpen, setMobileOpen] = useState(false);
    const [tierName, setTierName] = useState<string | null>(null);
    const { isDark, toggleTheme } = useTheme();
    const location = useLocation();
    const { user } = useUser();
    const isAuth = sessionStorage.getItem("wmd_user_auth") === "true" || sessionStorage.getItem("wmd_admin_auth") === "true";

    useEffect(() => {
        if (!isAuth) return;
        let cancelled = false;
        api.get("/distributor/dashboard")
            .then((data) => {
                if (cancelled) return;
                const name = data?.tierProgress?.current?.name || data?.distributor?.tier || null;
                if (name) setTierName(name);
            })
            .catch(() => { /* non-fatal */ });
        return () => { cancelled = true; };
    }, [isAuth]);

    if (!isAuth) {
        return <Navigate to="/login" replace />;
    }

    const handleLogout = () => {
        sessionStorage.removeItem("wmd_user_auth");
        sessionStorage.removeItem("wmd_user_email");
        sessionStorage.removeItem("wmd_user_role");
        localStorage.removeItem("wmd_pending_ref");
        window.location.href = `${import.meta.env.BASE_URL}login`;
    };

    const initials = (user?.name || user?.email || "D")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(n => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "D";

    function NavItem({ item, mobile = false }: { item: typeof navItems[0]; mobile?: boolean }) {
        const isActive = location.pathname === item.href;
        const btn = (
            <Link
                to={item.href}
                onClick={() => mobile && setMobileOpen(false)}
                className={cn(
                    "relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150",
                    collapsed && !mobile ? "justify-center" : "justify-start",
                    isActive
                        ? "bg-gradient-to-r from-primary to-primary/80 text-white shadow-md shadow-primary/30"
                        : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                )}
            >
                <item.icon className={cn("w-5 h-5 shrink-0", isActive ? "text-white" : "")} />
                {(!collapsed || mobile) && <span className="truncate">{item.label}</span>}
            </Link>
        );
        if (collapsed && !mobile) {
            return (
                <Tooltip>
                    <TooltipTrigger asChild>{btn}</TooltipTrigger>
                    <TooltipContent side="right" className="text-xs font-medium">{item.label}</TooltipContent>
                </Tooltip>
            );
        }
        return btn;
    }

    function SidebarContent({ mobile = false }: { mobile?: boolean }) {
        return (
            <>
                <div className={cn(
                    "h-16 flex items-center border-b border-border px-4 shrink-0",
                    collapsed && !mobile ? "justify-center" : "justify-between"
                )}>
                    <div className={cn("flex items-center gap-2 text-primary font-bold min-w-0", collapsed && !mobile && "justify-center")}>
                        <img src={`${import.meta.env.BASE_URL}Logo-2.png`} alt="Logo" className="w-7 h-7 object-contain shrink-0" />
                        {(!collapsed || mobile) && (
                            <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="leading-tight min-w-0">
                                <p className="text-xs font-semibold text-muted-foreground">Distributor Portal</p>
                            </motion.div>
                        )}
                    </div>
                    {!mobile && !collapsed && (
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button onClick={() => setCollapsed(true)} className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-primary transition-colors shrink-0">
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="right" className="text-xs">Collapse</TooltipContent>
                        </Tooltip>
                    )}
                    {!mobile && collapsed && (
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button onClick={() => setCollapsed(false)} className="p-1.5 rounded-md text-muted-foreground hover:bg-accent hover:text-primary transition-colors">
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="right" className="text-xs">Expand</TooltipContent>
                        </Tooltip>
                    )}
                </div>

                <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto" data-lenis-prevent>
                    {navItems.map(item => <NavItem key={item.href} item={item} mobile={mobile} />)}
                </nav>

                <div className={cn("p-3 border-t border-border", collapsed && !mobile ? "flex flex-col items-center gap-2" : "space-y-2")}>
                    <div className={cn("flex items-center", collapsed && !mobile ? "justify-center" : "justify-between px-3 py-1.5")}>
                        {(!collapsed || mobile) && <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Theme</span>}
                        <ThemeSwitch
                            checked={isDark}
                            onCheckedChange={toggleTheme}
                            size={collapsed && !mobile ? 10 : 12}
                        />
                    </div>

                    <div className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-lg bg-surface-2",
                        collapsed && !mobile ? "px-0 py-0 bg-transparent justify-center" : ""
                    )}>
                        <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                            {initials}
                        </div>
                        {(!collapsed || mobile) && (
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-foreground truncate">{user?.name || user?.email}</p>
                                <p className="text-[10px] text-muted-foreground truncate flex items-center gap-1">
                                    {tierName ? (
                                        <>
                                            <Award className="w-3 h-3 text-amber-500 shrink-0" />
                                            {tierName} Tier
                                        </>
                                    ) : (
                                        "Distributor Partner"
                                    )}
                                </p>
                            </div>
                        )}
                    </div>
                    {collapsed && !mobile ? (
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button onClick={handleLogout} className="p-2 rounded-md text-danger hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors">
                                    <LogOut className="w-4 h-4" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="right" className="text-xs">Sign Out</TooltipContent>
                        </Tooltip>
                    ) : (
                        <button onClick={handleLogout} className="flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm font-medium text-danger hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors">
                            <LogOut className="w-4 h-4" /> Sign Out
                        </button>
                    )}
                </div>
            </>
        );
    }

    return (
        <div className="flex h-screen bg-slate-50/50 dark:bg-slate-950 font-sans text-foreground overflow-hidden relative">
            {/* ── Brand Hero Background Image Layer ── */}
            <div className="fixed inset-0 pointer-events-none select-none z-0 overflow-hidden">
                <img
                    src="/hero_background.png"
                    alt=""
                    aria-hidden="true"
                    className="w-full h-full object-cover object-bottom opacity-85 dark:opacity-15"
                    loading="eager"
                />
                {/* Ambient Lighting Meshes */}
                <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-tr from-blue-500/15 via-sky-400/15 to-indigo-500/15 rounded-full blur-3xl" />
                <div className="absolute top-1/3 -right-48 w-96 h-96 bg-indigo-500/15 rounded-full blur-3xl" />
                <div className="absolute bottom-0 left-10 w-96 h-96 bg-rose-400/15 rounded-full blur-3xl" />
            </div>

            <motion.aside
                animate={{ width: collapsed ? 64 : 240 }}
                transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                className="hidden lg:flex flex-col brand-accent-top bg-gradient-to-b from-card to-surface-2 border-r border-border h-full shrink-0 z-30 overflow-hidden"
            >
                <SidebarContent />
            </motion.aside>

            <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative z-10">
                <header className="hidden lg:flex items-center justify-end h-14 px-6 border-b border-border bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/70 shrink-0 z-20 gap-3">
                    {(user?.role === "admin" || user?.role === "superadmin" || sessionStorage.getItem("wmd_admin_auth") === "true") && (
                        <Link
                            to="/admin/dashboard"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 transition-colors mr-auto"
                        >
                            <ChevronLeft className="w-3.5 h-3.5" /> Admin Console
                        </Link>
                    )}
                    {tierName && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full mr-auto">
                            <Award className="w-3.5 h-3.5" />
                            {tierName} Tier
                        </span>
                    )}

                    <PanelSwitcher currentPanel="distributor" />

                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
                        <Bell className="w-5 h-5" />
                    </Button>
                </header>

                <header className="lg:hidden h-14 bg-card border-b border-border flex items-center justify-between px-4 shrink-0 z-20">
                    <div className="flex items-center gap-2 text-primary font-bold">
                        <img src={`${import.meta.env.BASE_URL}Logo-2.png`} alt="WebMyDrive" className="w-5 h-5 object-contain" />
                        <span className="text-sm">WebMyDrive Dist.</span>
                        {tierName && (
                            <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 px-1.5 py-0.5 rounded-full">
                                {tierName}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)}>
                            <Menu className="w-5 h-5" />
                        </Button>
                    </div>
                </header>

                <main className="flex-1 overflow-y-auto app-canvas p-4 md:p-6 lg:p-8 relative" data-lenis-prevent>
                    {children}
                </main>
            </div>

            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetContent side="left" className="w-[80vw] sm:w-[300px] p-0">
                    <div className="flex flex-col h-full bg-card">
                        <SidebarContent mobile />
                    </div>
                </SheetContent>
            </Sheet>
        </div>
    );
}
