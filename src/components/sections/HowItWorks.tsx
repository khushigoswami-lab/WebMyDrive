import React from "react";
import { UserCheck, CreditCard, CloudUpload, Sparkles, ArrowRight, CheckCircle2, Globe } from "lucide-react";

const steps = [
  {
    step: "01",
    time: "Instant",
    icon: <CreditCard className="h-6 w-6 text-blue-600" />,
    title: "Choose Your Storage Plan",
    description: "Select your ideal capacity from 500 GB up to 50 TB storage. Transparent INR billing with automated GST-compliant tax invoices.",
    highlight: "500 GB to 50 TB Plans",
    gradient: "from-blue-500/10 via-indigo-500/5 to-transparent",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    step: "02",
    time: "30 seconds",
    icon: <UserCheck className="h-6 w-6 text-indigo-600" />,
    title: "Set Up Your Account",
    description: "Complete your quick subscription and claim your custom @webmydrive.com ID. Your workspace account is provisioned immediately.",
    highlight: "Instant Activation",
    gradient: "from-indigo-500/10 via-purple-500/5 to-transparent",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  {
    step: "03",
    time: "Zero config",
    icon: <CloudUpload className="h-6 w-6 text-cyan-600" />,
    title: "Upload & Sync Files",
    description: "Seamlessly back up your memories, 4K videos, and raw assets. Sync directly through Drive, Photos, or the web portal.",
    highlight: "Original Resolution Sync",
    gradient: "from-cyan-500/10 via-blue-500/5 to-transparent",
    badgeColor: "bg-cyan-50 text-cyan-700 border-cyan-200",
  },
  {
    step: "04",
    time: "Real-time",
    icon: <Globe className="h-6 w-6 text-emerald-600" />,
    title: "Access & Share Anywhere",
    description: "Access your files anytime across your smartphone, tablet, and PC. Share albums and collaborate effortlessly with zero storage limits.",
    highlight: "Safe & Always Accessible",
    gradient: "from-emerald-500/10 via-teal-500/5 to-transparent",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="py-24 bg-gradient-to-b from-white via-slate-50/50 to-white relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[500px] bg-gradient-to-tr from-blue-100/40 via-indigo-100/20 to-purple-100/30 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-20">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold tracking-wide uppercase shadow-sm mb-4">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 animate-pulse" />
            <span>Effortless Onboarding</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight mb-6">
            Up and running in{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 bg-clip-text text-transparent">
              4 simple steps
            </span>
          </h2>
          <p className="text-lg text-slate-600 leading-relaxed">
            Engineered for zero technical overhead. Get your 500 GB to 50 TB Workspace cloud storage up and running in minutes.
          </p>
        </div>

        {/* Steps Grid with Connectors */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 relative">
          {/* Subtle Connecting Rail for desktop */}
          <div className="hidden lg:block absolute top-28 left-[14%] right-[14%] h-[2px] bg-gradient-to-r from-blue-200 via-indigo-200 to-emerald-200 -z-0" />

          {steps.map((s, i) => (
            <div
              key={i}
              className="group relative z-10 flex flex-col bg-white/90 backdrop-blur-sm rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-lg shadow-slate-200/50 hover:shadow-2xl hover:border-blue-400/80 hover:-translate-y-2 transition-all duration-300"
            >
              {/* Card top banner: Step Badge + Time */}
              <div className="flex items-center justify-between mb-6">
                <span className="text-2xl font-black font-display tracking-tight text-slate-300 group-hover:text-blue-600 transition-colors">
                  {s.step}
                </span>
                <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${s.badgeColor}`}>
                  {s.time}
                </span>
              </div>

              {/* Icon container with soft glow */}
              <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-slate-50 to-slate-100 border border-slate-200/80 flex items-center justify-center mb-5 shadow-sm group-hover:scale-110 group-hover:shadow-md transition-transform duration-300">
                <div className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${s.gradient} opacity-0 group-hover:opacity-100 transition-opacity`} />
                {s.icon}
              </div>

              {/* Step Title & Description */}
              <h3 className="text-xl font-bold text-slate-900 mb-2 group-hover:text-blue-600 transition-colors">
                {s.title}
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed mb-6 flex-grow">
                {s.description}
              </p>

              {/* Card Footer Feature Pill */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="flex items-center gap-1.5 text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  {s.highlight}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-1 transition-all" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
