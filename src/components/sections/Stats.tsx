import { Users2, HardDrive, Server, Award, ArrowUpRight } from "lucide-react";

const stats = [
  {
    icon: Users2,
    value: "10,000+",
    label: "Active Team Seats",
    detail: "Businesses & Professionals across India",
    color: "from-blue-500 to-sky-400",
    glow: "rgba(59,130,246,0.25)"
  },
  {
    icon: HardDrive,
    value: "2.4 PB+",
    label: "Cloud Storage Managed",
    detail: "High-speed NVMe edge acceleration",
    color: "from-sky-400 to-teal-400",
    glow: "rgba(14,165,233,0.25)"
  },
  {
    icon: Server,
    value: "99.99%",
    label: "Guaranteed Uptime",
    detail: "High-availability geo-replicated SLA",
    color: "from-emerald-400 to-teal-500",
    glow: "rgba(16,185,129,0.25)"
  },
  {
    icon: Award,
    value: "ISO 27001",
    label: "Security Standard",
    detail: "AES-256 at rest & TLS 1.3 in transit",
    color: "from-indigo-400 to-purple-400",
    glow: "rgba(99,102,241,0.25)"
  },
];

export function Stats() {
  return (
    <section className="py-20 bg-slate-900 relative overflow-hidden text-white border-y border-slate-800">
      {/* Dynamic Background Mesh Orbs */}
      <div className="absolute -top-32 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {stats.map((s, i) => (
            <div
              key={i}
              className="relative p-6 sm:p-7 rounded-3xl bg-slate-800/60 hover:bg-slate-800/90 border border-slate-700/60 hover:border-slate-600 backdrop-blur-xl transition-all duration-300 group hover:-translate-y-1 shadow-lg hover:shadow-2xl overflow-hidden"
            >
              {/* Subtle card glow on hover */}
              <div
                className="absolute -top-16 -right-16 w-32 h-32 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                style={{ background: s.glow }}
              />

              <div className="flex items-center justify-between mb-5">
                <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${s.color} p-0.5 shadow-md group-hover:scale-105 transition-transform`}>
                  <div className="w-full h-full bg-slate-900/80 rounded-[14px] flex items-center justify-center text-white">
                    <s.icon className="w-6 h-6" />
                  </div>
                </div>

                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-400 bg-slate-800/80 px-2.5 py-1 rounded-full border border-slate-700/60">
                  Verified SLA
                </span>
              </div>

              <h3 className="text-3xl sm:text-4xl font-extrabold text-white mb-1.5 tracking-tight font-display">
                {s.value}
              </h3>
              <p className="text-sm font-bold text-slate-200 mb-1">{s.label}</p>
              <p className="text-xs text-slate-400 leading-relaxed">{s.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
