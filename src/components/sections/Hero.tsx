import { useState } from "react";
import { ArrowRight, ShieldCheck, Zap, HardDrive, CheckCircle2, Cloud, Search, Folder, FileText, Image, Film, Users, Sparkles, Lock, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function Hero() {
  const [activeTab, setActiveTab] = useState<"drive" | "shared" | "photos">("drive");

  return (
    <section className="relative pt-28 pb-20 md:pt-40 md:pb-32 overflow-hidden bg-gradient-to-b from-slate-50 via-white to-blue-50/30 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      {/* Background Lighting Meshes */}
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-tr from-blue-500/15 via-sky-400/20 to-indigo-500/15 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-1/4 -left-48 w-96 h-96 bg-cyan-400/15 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-1/3 -right-48 w-96 h-96 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Grid pattern overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f01a_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f01a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center max-w-4xl mx-auto flex flex-col items-center">

          {/* Announcement Badge */}
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/80 dark:bg-blue-950/50 backdrop-blur-md shadow-sm mb-8 hover:border-blue-300 transition-all cursor-pointer group">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600 dark:bg-blue-400" />
            </span>
            <span className="text-xs sm:text-sm font-semibold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
              <span>Google Workspace Integrated Cloud Storage</span>
              <span className="text-blue-500 group-hover:translate-x-0.5 transition-transform">→</span>
            </span>
          </div>

          {/* Main Headline */}
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold leading-[1.12] mb-6 tracking-tight text-slate-900 dark:text-white">
            Secure Cloud Storage <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600 bg-clip-text text-transparent">
              Engineered for Modern Teams
            </span>
          </h1>

          {/* Subtitle */}
          <p className="text-base sm:text-xl text-slate-600 dark:text-slate-300 mb-10 max-w-2xl mx-auto leading-relaxed">
            Store, sync, and collaborate with enterprise-grade cloud storage. Unified Google Drive, Photos, and Gmail with high-speed bandwidth, automated ransomware rollback, and GST invoicing.
          </p>

          {/* CTA Group */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto mb-16">
            <Button
              size="lg"
              className="w-full sm:w-auto h-14 px-8 rounded-2xl bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600 text-white font-bold text-base shadow-[0_8px_28px_-6px_rgba(37,99,235,0.5)] hover:shadow-[0_12px_36px_-6px_rgba(37,99,235,0.65)] hover:scale-[1.02] transition-all flex items-center justify-center gap-2 group"
              onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
            >
              <span>Explore Plans & Pricing</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Button>

            <Button
              size="lg"
              variant="outline"
              className="w-full sm:w-auto h-14 px-8 rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md text-slate-800 dark:text-slate-200 font-bold text-base hover:bg-slate-100 dark:hover:bg-slate-800 hover:scale-[1.02] transition-all"
              onClick={() => document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" })}
            >
              Contact Sales
            </Button>
          </div>
        </div>

        {/* ── Interactive Live Product Showcase Mockup ── */}
        <div className="relative max-w-5xl mx-auto">
          {/* Ambient Glow behind the Card */}
          <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-cyan-500 rounded-3xl blur-xl opacity-25 group-hover:opacity-40 transition duration-1000 -z-10" />

          {/* Mock Browser Container */}
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.12)] overflow-hidden">
            {/* Top Window Bar */}
            <div className="px-4 py-3 bg-slate-100/70 dark:bg-slate-900/70 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-400" />
                <span className="w-3 h-3 rounded-full bg-amber-400" />
                <span className="w-3 h-3 rounded-full bg-emerald-400" />
                <span className="ml-3 text-xs font-medium text-slate-400 dark:text-slate-500 hidden sm:inline">
                  webmydrive.com/portal/drive
                </span>
              </div>

              {/* Status pill */}
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Sync · 1.4 Gbps</span>
              </div>
            </div>

            {/* Mock Dashboard Body */}
            <div className="grid grid-cols-1 md:grid-cols-4 min-h-[380px]">
              {/* Left Mock Sidebar */}
              <div className="hidden md:flex flex-col justify-between p-4 bg-slate-50/50 dark:bg-slate-900/40 border-r border-slate-200/60 dark:border-slate-800/60">
                <div className="space-y-1">
                  {[
                    { key: "drive", label: "My Drive", icon: HardDrive },
                    { key: "shared", label: "Shared Team Drives", icon: Users },
                    { key: "photos", label: "Google Photos", icon: Image },
                  ].map((item) => (
                    <button
                      key={item.key}
                      onClick={() => setActiveTab(item.key as any)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all text-left ${
                        activeTab === item.key
                          ? "bg-blue-600 text-white shadow-sm"
                          : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      }`}
                    >
                      <item.icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>

                {/* Storage Meter Widget */}
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-2">
                  <div className="flex justify-between items-center text-[11px] font-semibold text-slate-500">
                    <span>Storage Pool</span>
                    <span className="text-primary font-bold">48%</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div className="bg-gradient-to-r from-blue-600 to-sky-400 h-full w-[48%] rounded-full" />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    <strong className="text-slate-900 dark:text-white">4.8 TB</strong> of 10 TB used
                  </p>
                </div>
              </div>

              {/* Main Drive Mock Explorer */}
              <div className="md:col-span-3 p-4 sm:p-6 flex flex-col justify-between space-y-6">
                {/* Search Bar & Quick Actions */}
                <div className="flex items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      readOnly
                      value="Search enterprise assets, docs, videos..."
                      className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 text-xs text-slate-500 cursor-default focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[11px] py-1 bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300 border-blue-200 dark:border-blue-800">
                      ISO 27001
                    </Badge>
                    <Badge variant="outline" className="text-[11px] py-1 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800">
                      AES-256
                    </Badge>
                  </div>
                </div>

                {/* Mock File Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { name: "Brand Guidelines 2026", type: "PDF Document", size: "48 MB", icon: FileText, color: "text-rose-500", bg: "bg-rose-500/10" },
                    { name: "Financial Audit Q3", type: "Sheets Ledger", size: "12 MB", icon: Folder, color: "text-emerald-500", bg: "bg-emerald-500/10" },
                    { name: "Product Keynote 4K", type: "MP4 Video", size: "1.4 GB", icon: Film, color: "text-indigo-500", bg: "bg-indigo-500/10" },
                    { name: "Client Assets Vault", type: "Shared Folder", size: "240 GB", icon: Cloud, color: "text-sky-500", bg: "bg-sky-500/10" },
                  ].map((file, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 hover:bg-white dark:hover:bg-slate-900 hover:shadow-md transition-all group cursor-pointer"
                    >
                      <div className={`w-9 h-9 rounded-xl ${file.bg} ${file.color} flex items-center justify-center mb-2.5 group-hover:scale-110 transition-transform`}>
                        <file.icon className="w-4 h-4" />
                      </div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">{file.name}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{file.size} · {file.type}</p>
                    </div>
                  ))}
                </div>

                {/* Bottom Trust Line inside Card */}
                <div className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-500/10 via-sky-500/10 to-indigo-500/10 border border-blue-200/60 dark:border-blue-900/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Continuous 30-Day Version Rollback & Zero-Loss Guarantee</span>
                  </div>
                  <span className="font-bold text-blue-600 dark:text-blue-400">99.99% Guaranteed SLA</span>
                </div>
              </div>
            </div>
          </div>

          {/* Floating Trust Pills around the showcase */}
          <div className="hidden lg:flex absolute -left-6 top-1/2 -translate-y-1/2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl rounded-2xl p-3.5 items-center gap-3 animate-bounce duration-1000">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">Bank-Grade Encryption</p>
              <p className="text-[11px] text-slate-500">AES-256 at Rest & TLS 1.3</p>
            </div>
          </div>

          <div className="hidden lg:flex absolute -right-6 bottom-12 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xl rounded-2xl p-3.5 items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">Google Workspace</p>
              <p className="text-[11px] text-slate-500">Instant Automated Provisioning</p>
            </div>
          </div>
        </div>

        {/* Trust Logos / Badges Bar */}
        <div className="mt-16 pt-10 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-center items-center gap-8 md:gap-16 text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
            <ShieldCheck className="h-5 w-5 text-blue-600" />
            <span>ISO 27001 Certified</span>
          </div>
          <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
            <Zap className="h-5 w-5 text-sky-500" />
            <span>99.99% Uptime SLA</span>
          </div>
          <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
            <HardDrive className="h-5 w-5 text-indigo-500" />
            <span>Encrypted at Rest & Transit</span>
          </div>
          <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            <span>GST Tax Invoicing (India)</span>
          </div>
        </div>
      </div>
    </section>
  );
}
