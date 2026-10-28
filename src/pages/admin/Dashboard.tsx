import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  TrendingUp, TrendingDown,
  Users, ArrowRight, IndianRupee, BarChart3,
  ShoppingCart, Inbox, CreditCard, Loader2, Briefcase,
} from "lucide-react";
import {
  Tooltip as UITooltip, TooltipContent, TooltipTrigger,
} from "@/components/ui/tooltip";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";

// ── Animation variants ────────────────────────────────────────────────────────
const containerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
};

// ── Animated number counter ────────────────────────────────────────────────────
function AnimatedNumber({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
}) {
  const [display, setDisplay] = useState(0);
  const frameRef = useRef<number>();

  useEffect(() => {
    const start = 0;
    const end = value;
    const duration = 900;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + (end - start) * ease);
      if (progress < 1) frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);
    return () => { if (frameRef.current) cancelAnimationFrame(frameRef.current); };
  }, [value]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString("en-IN");

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

// ── KPI Card ──────────────────────────────────────────────────────────────────
interface KpiCardProps {
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  deltaLabel: string;
  deltaUp?: boolean;
  icon: React.ReactNode;
  tooltip: string;
  onClick?: () => void;
}

function KpiCard({
  label, value, prefix, suffix, decimals, deltaLabel, deltaUp,
  icon, tooltip, onClick,
}: KpiCardProps) {
  return (
    <UITooltip>
      <TooltipTrigger asChild>
        <motion.div
          variants={fadeUp}
          onClick={onClick}
          className={cn(
            "rounded-xl bg-surface-1 border border-border p-4 shadow-card transition-all duration-200",
            "hover:shadow-card-hover hover:border-border/80 hover:-translate-y-0.5",
            onClick && "cursor-pointer"
          )}
        >
          {/* Header row */}
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
              {label}
            </p>
            <div className="w-8 h-8 rounded-lg bg-surface-2 border border-border flex items-center justify-center shrink-0">
              {icon}
            </div>
          </div>

          {/* Primary value */}
          <p className="text-2xl font-bold text-foreground tabular-nums mb-1">
            <AnimatedNumber
              value={value}
              prefix={prefix}
              suffix={suffix}
              decimals={decimals}
            />
          </p>

          {/* Delta */}
          <div
            className={cn(
              "flex items-center gap-1 text-xs",
              deltaUp === undefined
                ? "text-muted-foreground"
                : deltaUp
                  ? "text-success"
                  : "text-danger"
            )}
          >
            {deltaUp !== undefined &&
              (deltaUp ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              ))}
            <span>{deltaLabel}</span>
          </div>
        </motion.div>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-[200px] text-xs">
        {tooltip}
      </TooltipContent>
    </UITooltip>
  );
}

// ── Empty chart placeholder ───────────────────────────────────────────────────
function ChartEmpty({ message = "No activity yet. System standing by." }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-[180px] gap-3 text-center">
      <div className="w-12 h-12 rounded-xl bg-surface-2 border border-border flex items-center justify-center">
        <Inbox className="w-5 h-5 text-muted-foreground" />
      </div>
      <p className="text-xs text-muted-foreground max-w-[200px]">{message}</p>
    </div>
  );
}

// ── Action type config ─────────────────────────────────────────────────────────
const actionTypeConfig: Record<string, { color: string; label: string }> = {
  sync: { color: "bg-primary/20 text-primary border-primary/30", label: "Sync" },
  control: { color: "bg-warning/20 text-warning border-warning/30", label: "Control" },
  queue: { color: "bg-success/20 text-success border-success/30", label: "Queue" },
  danger: { color: "bg-danger/20 text-danger border-danger/30", label: "Danger" },
  billing: { color: "bg-brand-magenta/20 text-brand-magenta border-brand-magenta/30", label: "Billing" },
  promo: { color: "bg-brand-magenta/20 text-brand-magenta border-brand-magenta/30", label: "Promo" },
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  const h = Math.floor(m / 60);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  return `${h}h ago`;
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const navigate = useNavigate();
  const [kpis, setKpis] = useState<any>(null);
  const [kpisLoading, setKpisLoading] = useState(true);

  // ── Revenue Timeline state ────────────────────────────────────────────────
  const [timelineData, setTimelineData] = useState<any[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(true);
  const [selectedMonths, setSelectedMonths] = useState<number>(6);
  const [selectedUserId, setSelectedUserId] = useState<string>("all");
  const [timelineMeta, setTimelineMeta] = useState<any>(null);

  useEffect(() => {
    api.get("/admin/kpis")
      .then(data => setKpis(data))
      .catch(console.error)
      .finally(() => setKpisLoading(false));
  }, []);

  useEffect(() => {
    setTimelineLoading(true);
    const q = new URLSearchParams();
    q.set("months", String(selectedMonths));
    if (selectedUserId && selectedUserId !== "all") {
      q.set("userId", selectedUserId);
    }
    api.get(`/admin/revenue-timeline?${q.toString()}`)
      .then(res => {
        setTimelineData(res.timeline || []);
        setTimelineMeta(res);
      })
      .catch(console.error)
      .finally(() => setTimelineLoading(false));
  }, [selectedMonths, selectedUserId]);

  const customTooltipStyle = {
    backgroundColor: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: "8px",
    color: "hsl(var(--foreground))",
    fontSize: "12px",
    padding: "8px 12px",
  };

  // ── Analytics KPI card definitions ────────────────────────────────────────
  const analyticsCards: KpiCardProps[] = [
    {
      label: "Total Users",
      value: kpis?.totalUsers || 0,
      deltaLabel: `${kpis?.totalOrders || 0} total orders`,
      deltaUp: (kpis?.totalUsers || 0) > 0,
      icon: <Users className="w-4 h-4 text-primary" />,
      tooltip: "Total registered customers across all plans.",
      onClick: () => navigate("/admin/users"),
    },
    {
      label: "Monthly Revenue",
      value: kpis?.monthRevenue || 0,
      prefix: "₹",
      deltaLabel: `₹${(kpis?.totalRevenue || 0).toLocaleString("en-IN")} all time`,
      deltaUp: (kpis?.monthRevenue || 0) > 0,
      icon: <IndianRupee className="w-4 h-4 text-success" />,
      tooltip: "Total billing collected this month.",
      onClick: () => navigate("/admin/orders"),
    },
    {
      label: "Active Distributors",
      value: kpis?.activeDistributors || 0,
      deltaLabel: "Active & approved",
      deltaUp: (kpis?.activeDistributors || 0) > 0,
      icon: <CreditCard className="w-4 h-4 text-brand-magenta" />,
      tooltip: "Number of active distributor accounts.",
      onClick: () => navigate("/admin/distributors"),
    },
    {
      label: "Pending Payouts",
      value: kpis?.pendingDistributorPayouts || 0,
      deltaLabel: (kpis?.pendingDistributorPayouts || 0) > 0 ? "Needs review" : "All clear",
      deltaUp: undefined,
      icon: <Briefcase className="w-4 h-4 text-amber-500" />,
      tooltip: "Distributor withdrawal requests awaiting admin approval.",
      onClick: () => navigate("/admin/distributor-payouts"),
    },
  ];

  return (
    <div className="p-6 space-y-8 max-w-[1600px] mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard Overview</h1>
        <p className="text-muted-foreground mt-1">Platform analytics and metrics</p>
      </div>

      {/* ── 2. Analytics Cards ── */}
      {kpisLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : (
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        >
          {analyticsCards.map((card) => (
            <KpiCard key={card.label} {...card} />
          ))}
        </motion.div>
      )}

      {/* ── 3. Revenue Timeline ── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="rounded-xl bg-surface-1 border border-border p-5 shadow-card space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" />
              Revenue Timeline
              {timelineMeta?.selectedUser && (
                <span className="text-xs font-normal text-muted-foreground bg-surface-2 px-2 py-0.5 rounded-md border border-border">
                  Customer: {timelineMeta.selectedUser.email}
                </span>
              )}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Monthly revenue breakdown & orders over time
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* User Selector */}
            <select
              value={selectedUserId}
              onChange={e => setSelectedUserId(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-lg border border-border bg-surface-2 text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="all">All Customers</option>
              {timelineMeta?.availableUsers?.map((u: any) => (
                <option key={u.id} value={u.id}>
                  {u.name ? `${u.name} (${u.email})` : u.email}
                </option>
              ))}
            </select>

            {/* Time range toggle */}
            <div className="flex items-center bg-surface-2 p-0.5 rounded-lg border border-border/60">
              {[
                { label: "6M", val: 6 },
                { label: "12M", val: 12 },
                { label: "All (24M)", val: 24 },
              ].map(item => (
                <button
                  key={item.val}
                  onClick={() => setSelectedMonths(item.val)}
                  className={cn(
                    "px-2.5 py-1 text-xs font-medium rounded-md transition-all",
                    selectedMonths === item.val
                      ? "bg-surface-1 text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <span className="text-xs text-muted-foreground font-mono bg-surface-2 border border-border px-2 py-1 rounded-md">
              ₹ INR
            </span>
          </div>
        </div>

        {/* Quick summary strip for selected range/user */}
        <div className="grid grid-cols-3 gap-3 p-3 rounded-lg bg-surface-2/50 border border-border/50 text-xs">
          <div>
            <span className="text-muted-foreground block text-[11px]">Period Revenue</span>
            <span className="font-bold text-sm text-foreground">
              ₹{(timelineMeta?.totalRevenue ?? 0).toLocaleString("en-IN")}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground block text-[11px]">Paid Orders</span>
            <span className="font-bold text-sm text-foreground">
              {timelineMeta?.totalOrders ?? 0}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground block text-[11px]">Monthly Average</span>
            <span className="font-bold text-sm text-foreground">
              ₹{(timelineMeta?.avgMonthly ?? 0).toLocaleString("en-IN")}
            </span>
          </div>
        </div>

        {/* Chart render */}
        {timelineLoading ? (
          <div className="flex items-center justify-center h-[260px]">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
          </div>
        ) : timelineData.length === 0 ? (
          <ChartEmpty message="No revenue recorded for the selected timeline and user." />
        ) : (
          <div className="w-full h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1eb2e3" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#1eb2e3" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.6} vertical={false} />
                <XAxis
                  dataKey="month"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={val => `₹${val >= 1000 ? (val / 1000).toFixed(0) + "k" : val}`}
                />
                <Tooltip
                  contentStyle={customTooltipStyle}
                  formatter={(val: any, name: string) => [
                    `₹${Number(val).toLocaleString("en-IN")}`,
                    "Revenue",
                  ]}
                  labelFormatter={(label, payload) => {
                    const row = payload?.[0]?.payload;
                    return row ? `${label} (${row.orders} orders)` : label;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#1eb2e3"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#revenueGradient)"
                  dot={{ r: 3, fill: "#1eb2e3" }}
                  activeDot={{ r: 5, strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </motion.div>
    </div>
  );
}
