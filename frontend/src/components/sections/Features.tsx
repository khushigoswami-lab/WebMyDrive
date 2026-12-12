import { Shield, Zap, Globe2, RefreshCw, Lock, Users, ArrowUpRight, Sparkles, CheckCircle, Database } from "lucide-react";
import { FadeUp, StaggerContainer, StaggerItem, ParallaxElement } from "@/components/animations";

const bentoFeatures = [
  {
    colSpan: "lg:col-span-2",
    icon: Globe2,
    badge: "Unified Ecosystem",
    title: "WebMyDrive Workspace & Drive Integration",
    description: "Connect seamlessly to WebMyDrive Drive, Photos, and Gmail under your own company domain. Centralize storage across team members with instant automated provisioning.",
    gradient: "from-blue-600/10 via-sky-500/10 to-transparent",
    iconColor: "text-blue-600 dark:text-blue-400",
    iconBg: "bg-blue-500/10",
    border: "border-blue-200/60 dark:border-blue-900/40",
    stats: "Supports 100+ File Formats"
  },
  {
    colSpan: "lg:col-span-1",
    icon: Lock,
    badge: "Zero-Trust",
    title: "Bank-Grade Encryption",
    description: "AES-256 encryption at rest and TLS 1.3 in transit. Your files remain confidential with zero unauthorized employee access.",
    gradient: "from-indigo-600/10 via-purple-500/10 to-transparent",
    iconColor: "text-indigo-600 dark:text-indigo-400",
    iconBg: "bg-indigo-500/10",
    border: "border-indigo-200/60 dark:border-indigo-900/40",
    stats: "256-Bit SSL Protection"
  },
  {
    colSpan: "lg:col-span-1",
    icon: RefreshCw,
    badge: "Disaster Recovery",
    title: "Ransomware Defense & Rollback",
    description: "Continuous version snapshotting ensures you can roll back malicious alterations or accidental deletions with one click.",
    gradient: "from-rose-600/10 via-amber-500/10 to-transparent",
    iconColor: "text-rose-600 dark:text-rose-400",
    iconBg: "bg-rose-500/10",
    border: "border-rose-200/60 dark:border-rose-900/40",
    stats: "30-Day Version History"
  },
  {
    colSpan: "lg:col-span-2",
    icon: Zap,
    badge: "Edge Acceleration",
    title: "Blazing Bandwidth & Local Edge Cache",
    description: "High-speed multi-gigabit connections ensure massive video files, raw camera photos, and CAD models upload and download at maximum network speed.",
    gradient: "from-sky-600/10 via-teal-500/10 to-transparent",
    iconColor: "text-sky-600 dark:text-sky-400",
    iconBg: "bg-sky-500/10",
    border: "border-sky-200/60 dark:border-sky-900/40",
    stats: "Up to 10 Gbps Edge Speeds"
  },
  {
    colSpan: "lg:col-span-2",
    icon: Users,
    badge: "Team Management",
    title: "Granular Member & Drive Permissions",
    description: "Manage multiple user accounts, aliases, and shared team vaults. Control exact view, edit, and download rights from a unified self-service portal.",
    gradient: "from-emerald-600/10 via-teal-500/10 to-transparent",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-500/10",
    border: "border-emerald-200/60 dark:border-emerald-900/40",
    stats: "Role-Based Access Control"
  },
  {
    colSpan: "lg:col-span-1",
    icon: Database,
    badge: "Local Compliance",
    title: "GST Invoices & Indian Support",
    description: "Transparent pricing in INR with automatic GST tax invoices and dedicated local priority customer support.",
    gradient: "from-amber-600/10 via-orange-500/10 to-transparent",
    iconColor: "text-amber-600 dark:text-amber-400",
    iconBg: "bg-amber-500/10",
    border: "border-amber-200/60 dark:border-amber-900/40",
    stats: "100% Tax Compliant"
  },
];

export function Features() {
  return (
    <section id="features" className="py-24 sm:py-32 relative scroll-mt-20 bg-white dark:bg-slate-950 overflow-hidden">
      {/* Ambient background glows */}
      <ParallaxElement speed={0.15} className="absolute -top-24 left-1/4 w-[500px] h-[350px] bg-sky-200/20 rounded-full blur-3xl pointer-events-none" />
      <ParallaxElement speed={-0.15} className="absolute -bottom-24 right-1/4 w-[500px] h-[350px] bg-pink-200/20 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <FadeUp threshold="top 85%" className="text-center max-w-4xl mx-auto mb-16 sm:mb-20">
          <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full border border-[#F20B78]/20 bg-gradient-to-r from-[#FFF0F6] via-[#FFF5F9] to-[#FCE7F3] text-[#C80D62] text-[14.5px] sm:text-[16.5px] font-bold shadow-[0_4px_16px_rgba(242,11,120,0.08)] mb-5">
            <Sparkles className="w-4 h-4 text-[#F20B78] shrink-0" />
            <span>Enterprise Power · Zero Friction</span>
          </div>

          <h2 className="text-[clamp(2.35rem,3.65vw,3.9rem)] font-extrabold text-[#101B49] tracking-[-0.025em] leading-[1.15] mb-5">
            <span>Everything Your Team Needs To </span>
            <span className="relative inline-block whitespace-nowrap">
              <span
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                }}
                className="bg-clip-text text-transparent inline-block pb-2 -mb-1 font-extrabold"
              >
                Store, Share, And Scale
              </span>
              <svg
                className="absolute -bottom-1 left-[42%] w-[56%] h-2.5 sm:h-3 pointer-events-none overflow-visible"
                viewBox="0 0 160 14"
                fill="none"
                preserveAspectRatio="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 10C48 3.5 112 3.5 156 10"
                  stroke="url(#featuresBlueUnderline)"
                  strokeWidth="4.8"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="featuresBlueUnderline" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                    <stop offset="50%" stopColor="#0EA5E9" stopOpacity="1" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                  </linearGradient>
                </defs>
              </svg>
            </span>
          </h2>

          <p className="text-[17px] sm:text-[19px] xl:text-[20.5px] font-medium text-[#334155] leading-relaxed max-w-3xl mx-auto">
            Built from the ground up for modern businesses. Enjoy seamless WebMyDrive Workspace storage without complicated IT setups or exorbitant multi-user fees.
          </p>
        </FadeUp>

        {/* Bento Grid with Staggered Entrance */}
        <StaggerContainer
          stagger={0.08}
          threshold="top 85%"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {bentoFeatures.map((feat, index) => (
            <StaggerItem
              key={index}
              className={`${feat.colSpan} relative rounded-3xl p-7 sm:p-9 bg-slate-50/70 dark:bg-slate-900/50 border ${feat.border} backdrop-blur-xl hover:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.08)] dark:hover:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.5)] transition-all duration-300 group hover:-translate-y-1 overflow-hidden flex flex-col justify-between`}
            >
              {/* Subtle background glow */}
              <div className={`absolute inset-0 bg-gradient-to-br ${feat.gradient} opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none`} />

              <div className="relative z-10">
                <div className="flex items-center justify-between mb-6">
                  <div className={`w-12 h-12 rounded-2xl ${feat.iconBg} ${feat.iconColor} flex items-center justify-center group-hover:scale-110 transition-transform duration-300 shadow-sm`}>
                    <feat.icon className="w-6 h-6" />
                  </div>

                  <span className="text-xs sm:text-[13px] font-semibold tracking-wide uppercase px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    {feat.badge}
                  </span>
                </div>

                <h3 className="text-xl sm:text-2xl font-extrabold text-[#101B49] tracking-tight mb-3 group-hover:text-[#F20B78] transition-colors">
                  {feat.title}
                </h3>

                <p className="text-[15.5px] sm:text-base text-[#334155] leading-relaxed mb-6">
                  {feat.description}
                </p>
              </div>

              <div className="relative z-10 pt-4 border-t border-slate-200/60 dark:border-slate-800/80 flex items-center justify-between text-sm font-semibold text-slate-500 dark:text-slate-400">
                <span>{feat.stats}</span>
                <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}
