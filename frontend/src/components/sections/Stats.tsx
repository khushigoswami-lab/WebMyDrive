import { Users2, HardDrive, ShieldCheck } from "lucide-react";
import { StaggerContainer, StaggerItem, ParallaxElement } from "@/components/animations";

const stats = [
  {
    icon: Users2,
    value: "100+",
    label: "Active Users",
    detail: "Businesses & Families across India",
    iconBg: "bg-[#FFF0F6] border-[#F20B78]/20 text-[#F20B78]",
    badgeBg: "bg-[#FFF0F6] text-[#C80D62] border-[#F20B78]/20",
  },
  {
    icon: HardDrive,
    value: "1 PB+",
    label: "Cloud Storage Managed",
    detail: "High-speed NVMe edge acceleration",
    iconBg: "bg-[#F0F9FF] border-[#159DEB]/25 text-[#159DEB]",
    badgeBg: "bg-[#F0F9FF] text-[#0284C7] border-[#159DEB]/25",
  },
  {
    icon: ShieldCheck,
    value: "99.9%",
    label: "Uptime Reliability",
    detail: "Enterprise high-availability cloud infrastructure",
    iconBg: "bg-[#F5F3FF] border-[#8B32F5]/25 text-[#8B32F5]",
    badgeBg: "bg-[#F5F3FF] text-[#8B32F5] border-[#8B32F5]/25",
  },
];

export function Stats() {
  return (
    <section className="py-16 bg-gradient-to-b from-white via-[#FFF5F9]/35 to-white relative overflow-hidden border-y border-slate-100">
      {/* Subtle Parallax Background Glows */}
      <ParallaxElement speed={0.2} className="absolute -top-12 -left-12 w-96 h-96 bg-pink-100/30 rounded-full blur-3xl pointer-events-none" />
      <ParallaxElement speed={-0.2} className="absolute -bottom-12 -right-12 w-96 h-96 bg-sky-100/30 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <StaggerContainer
          stagger={0.12}
          threshold="top 88%"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {stats.map((s, i) => (
            <StaggerItem
              key={i}
              className="relative p-6 sm:p-7 rounded-3xl bg-white/95 border border-slate-200/80 hover:border-[#F20B78]/35 backdrop-blur-xl transition-all duration-300 group hover:-translate-y-1 shadow-[0_8px_30px_rgba(16,27,73,0.06)] hover:shadow-[0_14px_36px_rgba(242,11,120,0.1)] overflow-hidden"
            >
              <div className="flex items-center justify-between mb-5">
                <div className={`w-12 h-12 rounded-2xl border ${s.iconBg} flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform`}>
                  <s.icon className="w-6 h-6" strokeWidth={2.2} />
                </div>

                <span className={`text-xs font-bold uppercase tracking-wider px-3.5 py-1 rounded-full border ${s.badgeBg}`}>
                  Verified
                </span>
              </div>

              <h3
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                }}
                className="text-4xl sm:text-5xl font-extrabold bg-clip-text text-transparent inline-block mb-2 tracking-[-0.025em]"
              >
                {s.value}
              </h3>
              <p className="text-xl sm:text-2xl font-extrabold text-[#101B49] tracking-tight mb-1.5">{s.label}</p>
              <p className="text-[15.5px] sm:text-base text-[#334155] leading-relaxed">{s.detail}</p>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}
