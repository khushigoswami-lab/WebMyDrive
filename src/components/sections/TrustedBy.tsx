import { ShieldCheck, Layers, FileCheck, CheckCircle2, Lock, Cloud, Award } from "lucide-react";

export function TrustedBy() {
  const partners = [
    {
      icon: <Cloud className="w-5 h-5 text-blue-500" />,
      label: "WebMyDrive Workspace",
      sub: "Native Cloud Ecosystem",
    },
    {
      icon: <ShieldCheck className="w-5 h-5 text-indigo-500" />,
      label: "Enterprise Cloud Infrastructure",
      sub: "Enterprise Scalability",
    },
    {
      icon: <FileCheck className="w-5 h-5 text-emerald-500" />,
      label: "18% GST Invoicing",
      sub: "Input Tax Credit (ITC)",
    },
    {
      icon: <Lock className="w-5 h-5 text-cyan-500" />,
      label: "AES-256 & TLS 1.3",
      sub: "Zero-Trust Encryption",
    },
    {
      icon: <Award className="w-5 h-5 text-amber-500" />,
      label: "Indian Data Residency",
      sub: "Local Data Center Law",
    },
    {
      icon: <Layers className="w-5 h-5 text-purple-500" />,
      label: "Instant Provisioning",
      sub: "Automated Deployment",
    },
  ];

  return (
    <section className="py-12 bg-gradient-to-b from-white via-slate-50/50 to-white border-y border-slate-100 relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-8">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">
            Trusted by 100+ Founders, Creative Studios & Enterprises Across India
          </p>
        </div>

        {/* Partner / Trust Seals Strip */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 items-center">
          {partners.map((p, i) => (
            <div
              key={i}
              className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border border-slate-200/70 shadow-sm hover:shadow-md hover:border-blue-300/80 hover:-translate-y-0.5 transition-all duration-200 group"
            >
              <div className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                {p.icon}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                  {p.label}
                </p>
                <p className="text-[10px] text-slate-500 truncate font-medium">
                  {p.sub}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
