import { useState } from "react";
import { motion } from "framer-motion";
import { ParallaxElement } from "@/components/animations";
import {
  UserCheck,
  CreditCard,
  CloudUpload,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Globe,
  ShieldCheck,
  Zap,
  HardDrive,
  Smartphone,
  Laptop,
} from "lucide-react";

const steps = [
  {
    step: "01",
    time: "Instant",
    icon: CreditCard,
    title: "Choose Your Storage Plan",
    description:
      "Select your ideal capacity from 500 GB up to 50 TB storage. Transparent INR billing with automated GST-compliant tax invoices.",
    highlight: "500 GB to 50 TB Plans",
    accentHex: "#F20B78",
    topBar: "from-[#F20B78] to-[#FF6B9D]",
    iconBox:
      "bg-gradient-to-br from-[#FFF0F6] to-[#FFE4EF] border-[#F20B78]/25 text-[#F20B78] shadow-[0_8px_20px_-4px_rgba(242,11,120,0.2)]",
    badgeColor: "bg-[#FFF0F6] text-[#C80D62] border-[#F20B78]/20",
    hoverBorder: "hover:border-[#F20B78]/40",
    hoverShadow: "hover:shadow-[0_20px_44px_-12px_rgba(242,11,120,0.16)]",
    stepColor: "text-[#F20B78]",
    previewBg: "bg-[#FFF5F9]/80 border-[#F20B78]/15",
    previewContent: (
      <div className="flex items-center justify-between gap-1.5">
        {["500GB", "2TB", "10TB", "50TB"].map((tier, idx) => (
          <span
            key={tier}
            className={`px-2 py-1 rounded-lg text-[11px] font-extrabold tracking-tight ${idx === 1
              ? "bg-[#F20B78] text-white shadow-sm"
              : "bg-white text-[#101B49]/75 border border-pink-200/60"
              }`}
          >
            {tier}
          </span>
        ))}
      </div>
    ),
  },
  {
    step: "02",
    time: "30 seconds",
    icon: UserCheck,
    title: "Set Up Your Account",
    description:
      "Complete your quick subscription and claim your custom @webmydrive.com ID. Your workspace account is provisioned immediately.",
    highlight: "Instant Activation",
    accentHex: "#159DEB",
    topBar: "from-[#159DEB] to-[#38BDF8]",
    iconBox:
      "bg-gradient-to-br from-[#F0F9FF] to-[#E0F2FE] border-[#159DEB]/25 text-[#159DEB] shadow-[0_8px_20px_-4px_rgba(21,157,235,0.2)]",
    badgeColor: "bg-[#F0F9FF] text-[#0284C7] border-[#159DEB]/25",
    hoverBorder: "hover:border-[#159DEB]/40",
    hoverShadow: "hover:shadow-[0_20px_44px_-12px_rgba(21,157,235,0.16)]",
    stepColor: "text-[#159DEB]",
    previewBg: "bg-[#F0F9FF]/80 border-[#159DEB]/15",
    previewContent: (
      <div className="flex items-center justify-between bg-white rounded-lg px-2.5 py-1 border border-sky-200/70">
        <span className="text-[11px] font-mono font-bold text-[#101B49] truncate">
          family<span className="text-slate-500 font-normal">@webmydrive.com</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Active
        </span>
      </div>
    ),
  },
  {
    step: "03",
    time: "Zero config",
    icon: CloudUpload,
    title: "Upload & Sync Files",
    description:
      "Seamlessly back up your memories, 4K videos, and raw assets. Sync directly through Drive, Photos, or the web portal.",
    highlight: "Original Resolution Sync",
    accentHex: "#FFB323",
    topBar: "from-[#FFB323] to-[#F59E0B]",
    iconBox:
      "bg-gradient-to-br from-[#FFFBEB] to-[#FEF3C7] border-[#FFB323]/35 text-[#D97706] shadow-[0_8px_20px_-4px_rgba(255,179,35,0.22)]",
    badgeColor: "bg-[#FFFBEB] text-[#B45309] border-[#FFB323]/35",
    hoverBorder: "hover:border-[#FFB323]/55",
    hoverShadow: "hover:shadow-[0_20px_44px_-12px_rgba(245,158,11,0.16)]",
    stepColor: "text-[#D97706]",
    previewBg: "bg-[#FFFBEB]/85 border-[#FFB323]/25",
    previewContent: (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10.5px] font-bold text-[#101B49]">
          <span>4K_Memories_RAW.mov</span>
          <span className="text-[#D97706]">100% Lossless</span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-amber-100 overflow-hidden">
          <div className="w-full h-full rounded-full bg-gradient-to-r from-[#FFB323] to-[#F20B78]" />
        </div>
      </div>
    ),
  },
  {
    step: "04",
    time: "Real-time",
    icon: Globe,
    title: "Access & Share Anywhere",
    description:
      "Access your files anytime across your smartphone, tablet, and PC. Share albums and collaborate effortlessly with zero storage limits.",
    highlight: "Safe & Always Accessible",
    accentHex: "#8B32F5",
    topBar: "from-[#8B32F5] to-[#A855F7]",
    iconBox:
      "bg-gradient-to-br from-[#F5F3FF] to-[#EDE9FE] border-[#8B32F5]/25 text-[#8B32F5] shadow-[0_8px_20px_-4px_rgba(139,50,245,0.2)]",
    badgeColor: "bg-[#F5F3FF] text-[#7C3AED] border-[#8B32F5]/25",
    hoverBorder: "hover:border-[#8B32F5]/40",
    hoverShadow: "hover:shadow-[0_20px_44px_-12px_rgba(139,50,245,0.16)]",
    stepColor: "text-[#8B32F5]",
    previewBg: "bg-[#F5F3FF]/80 border-[#8B32F5]/15",
    previewContent: (
      <div className="flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-purple-200/60 text-[10.5px] font-bold text-[#101B49]">
          <Smartphone className="w-3 h-3 text-[#8B32F5]" />
          iOS &amp; Android
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-purple-200/60 text-[10.5px] font-bold text-[#101B49]">
          <Laptop className="w-3 h-3 text-[#8B32F5]" />
          Web &amp; PC
        </span>
      </div>
    ),
  },
];

export function HowItWorks() {
  const [activeStep, setActiveStep] = useState<number>(0);

  const scrollToPricing = () => {
    const el = document.getElementById("pricing");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section
      id="how-it-works"
      className="py-20 sm:py-24 lg:py-28 bg-gradient-to-b from-[#F8FAFC] via-[#FFF8FB]/60 to-white relative overflow-hidden"
    >
      {/* ── Architectural Dot Grid & Ambient Pastel Lighting ── */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:28px_28px] opacity-35 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_50%,#000_55%,transparent_100%)] pointer-events-none"
      />
      <ParallaxElement
        speed={0.18}
        className="absolute -top-24 left-1/4 w-[520px] h-[360px] bg-pink-200/25 rounded-full blur-3xl pointer-events-none"
      />
      <ParallaxElement
        speed={-0.18}
        className="absolute -bottom-24 right-1/4 w-[520px] h-[360px] bg-sky-200/25 rounded-full blur-3xl pointer-events-none"
      />

      <div className="relative z-10 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* ── Section Header ── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-3xl mx-auto mb-14 lg:mb-16"
        >
          <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full border border-[#F20B78]/20 bg-gradient-to-r from-[#FFF0F6] via-[#FFF5F9] to-[#FCE7F3] text-[#C80D62] text-[13.5px] sm:text-[15px] font-bold shadow-[0_4px_16px_rgba(242,11,120,0.08)] mb-5">
            <Sparkles className="w-4 h-4 text-[#F20B78] shrink-0" />
            <span>Effortless Onboarding</span>
          </div>

          <h2 className="text-[clamp(1.95rem,3.1vw,3.35rem)] font-extrabold text-[#101B49] tracking-[-0.025em] leading-[1.15] mb-5">
            <span>Up And Running In </span>
            <span className="relative inline-block whitespace-nowrap">
              <span
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                }}
                className="bg-clip-text text-transparent inline-block pb-2 -mb-1 font-extrabold"
              >
                4 Simple Steps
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
                  stroke="url(#howItWorksBlueUnderline)"
                  strokeWidth="4.8"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="howItWorksBlueUnderline" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                    <stop offset="50%" stopColor="#0EA5E9" stopOpacity="1" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                  </linearGradient>
                </defs>
              </svg>
            </span>
          </h2>
          <p className="text-[15px] sm:text-[17px] font-medium text-[#334155] leading-relaxed max-w-2xl mx-auto">
            Engineered for zero technical overhead. Get your 500 GB to 50 TB
            Workspace cloud storage up and running in minutes.
          </p>
        </motion.div>

        {/* ── 4 Step Cards Grid ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-7 relative">
          {steps.map((s, i) => {
            const IconComponent = s.icon;
            const isFocused = activeStep === i;

            return (
              <motion.div
                key={s.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.45, delay: i * 0.08 }}
                onMouseEnter={() => setActiveStep(i)}
                className={`group relative z-10 flex flex-col bg-white rounded-[28px] border p-6 sm:p-7 transition-all duration-300 overflow-hidden ${isFocused
                  ? "border-slate-300/90 shadow-[0_20px_44px_-12px_rgba(16,27,73,0.14)] -translate-y-1.5"
                  : "border-slate-200/80 shadow-[0_10px_30px_-8px_rgba(16,27,73,0.06)] hover:-translate-y-1.5"
                  } ${s.hoverBorder} ${s.hoverShadow}`}
              >
                {/* Top Color Accent Bar */}
                <div
                  className={`absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r ${s.topBar}`}
                />

                {/* Subtle Background Watermark Number */}
                <span
                  aria-hidden="true"
                  className="absolute -right-2 top-3 text-[76px] font-black leading-none tracking-tighter text-slate-900/[0.035] group-hover:text-slate-900/[0.06] select-none pointer-events-none transition-colors"
                >
                  {s.step}
                </span>

                {/* Card Top Header: Icon Box + Time Pill Badge */}
                <div className="flex items-start justify-between mb-6 relative z-10">
                  <div
                    className={`w-14 h-14 rounded-2xl border ${s.iconBox} flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-300`}
                  >
                    <IconComponent className="h-6 w-6" strokeWidth={2.2} />
                  </div>

                  <div className="flex flex-col items-end">
                    <span
                      className={`text-[11px] font-extrabold px-3 py-1 rounded-full border ${s.badgeColor}`}
                    >
                      {s.time}
                    </span>
                  </div>
                </div>

                {/* Step Title & Description */}
                <h3 className="text-xl font-extrabold text-[#101B49] tracking-tight mb-2.5 group-hover:text-[#F20B78] transition-colors">
                  {s.title}
                </h3>
                <p className="text-[#334155] text-sm leading-relaxed mb-5 flex-grow">
                  {s.description}
                </p>

                {/* Embedded Mini UI Preview Strip */}
                <div
                  className={`rounded-2xl border p-3 mb-5 ${s.previewBg} transition-colors`}
                >
                  {s.previewContent}
                </div>

                {/* Card Footer Feature Pill */}
                <button
                  type="button"
                  onClick={scrollToPricing}
                  className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-extrabold text-[#101B49] bg-transparent border-x-0 border-b-0 cursor-pointer w-full text-left group/btn"
                >
                  <span className="flex items-center gap-2 text-[#101B49] group-hover/btn:text-[#F20B78] transition-colors">
                    <CheckCircle2 className={`w-4 h-4 ${s.stepColor} shrink-0`} />
                    <span>{s.highlight}</span>
                  </span>
                  <span className="w-6 h-6 rounded-full bg-slate-100 group-hover:bg-[#FFF0F6] flex items-center justify-center transition-colors">
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#F20B78] group-hover:translate-x-0.5 transition-all" />
                  </span>
                </button>
              </motion.div>
            );
          })}
        </div>

        {/* ── Bottom Trust & Quick-Start Capsule Banner ── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ duration: 0.45, delay: 0.25 }}
          className="mt-12 lg:mt-14 rounded-3xl lg:rounded-full bg-white/95 backdrop-blur-md border border-slate-200/85 shadow-[0_12px_36px_-10px_rgba(16,27,73,0.08)] p-5 sm:px-8 sm:py-4 flex flex-col lg:flex-row items-center justify-between gap-4"
        >
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 sm:gap-6 text-xs sm:text-sm font-bold text-[#101B49]">
            <span className="inline-flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-[#FFF0F6] text-[#F20B78] flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span>256-Bit Private Vault</span>
            </span>
            <span className="hidden sm:inline-block w-1 h-1 rounded-full bg-slate-300" />
            <span className="inline-flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-[#F0F9FF] text-[#159DEB] flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </span>
              <span>Zero Technical Setup</span>
            </span>
            <span className="hidden sm:inline-block w-1 h-1 rounded-full bg-slate-300" />
            <span className="inline-flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-[#FFFBEB] text-[#D97706] flex items-center justify-center">
                <HardDrive className="w-4 h-4" />
              </span>
              <span>Up to 50 TB Instant Pool</span>
            </span>
          </div>

          <button
            type="button"
            onClick={scrollToPricing}
            className="group px-6 py-2.5 rounded-full bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#159DEB] text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 shadow-[0_6px_20px_rgba(242,11,120,0.3)] hover:shadow-[0_8px_24px_rgba(242,11,120,0.42)] hover:scale-[1.02] transition-all flex items-center gap-2 cursor-pointer border-0"
          >
            <span>Start Step 01 Now</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </motion.div>
      </div>
    </section>
  );
}
