import { Mail, MapPin, Phone, MessageSquare, Clock, ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COMPANY_CONFIG } from "@/lib/api-config";

export function Contact() {
  return (
    <section
      id="contact"
      className="py-24 bg-gradient-to-b from-white via-slate-50/60 to-white relative overflow-hidden scroll-mt-20"
    >
      {/* Ambient background glows */}
      <div className="absolute top-10 left-1/4 w-[500px] h-[500px] bg-gradient-to-br from-blue-100/40 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-10 right-1/4 w-[500px] h-[500px] bg-gradient-to-tl from-indigo-100/30 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold tracking-wide uppercase shadow-sm mb-4">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 animate-pulse" />
            <span>Direct Human Support</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight mb-5">
            We're here to accelerate{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 bg-clip-text text-transparent">
              your workflow
            </span>
          </h2>
          <p className="text-lg text-slate-600 leading-relaxed">
            Fast onboarding guidance, bulk quota requests, distributor partnerships, and priority migration assistance.
          </p>
        </div>

        {/* 3 Contact Channels Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          {/* Email Support Card */}
          <div className="rounded-3xl bg-white/90 backdrop-blur-sm border border-slate-200/90 p-7 sm:p-8 shadow-lg shadow-slate-200/50 hover:shadow-xl hover:border-blue-400 hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between group">
            <div>
              <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-600 mb-6 group-hover:scale-110 transition-transform">
                <Mail className="h-6 w-6" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100">
                Email Desk
              </span>
              <h3 className="font-bold text-slate-900 text-xl mt-3 mb-2">Technical & Sales Email</h3>
              <p className="text-slate-500 text-xs mb-4">Average response in under 15 minutes during working hours.</p>
              <a
                href={`mailto:${COMPANY_CONFIG.supportEmail}`}
                className="text-base font-semibold text-blue-600 hover:text-blue-800 break-all transition-colors flex items-center gap-1.5"
              >
                <span>{COMPANY_CONFIG.supportEmail}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </a>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100">
              <Button
                className="w-full h-11 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm hover:shadow transition-all flex items-center justify-center gap-2"
                onClick={() => (window.location.href = `mailto:${COMPANY_CONFIG.supportEmail}`)}
              >
                <Mail className="w-4 h-4" />
                <span>Send Direct Email</span>
              </Button>
            </div>
          </div>

          {/* Phone & WhatsApp Card */}
          <div className="rounded-3xl bg-white/90 backdrop-blur-sm border border-slate-200/90 p-7 sm:p-8 shadow-lg shadow-slate-200/50 hover:shadow-xl hover:border-emerald-400 hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between group">
            <div>
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-600 mb-6 group-hover:scale-110 transition-transform">
                <Phone className="h-6 w-6" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                Voice & WhatsApp
              </span>
              <h3 className="font-bold text-slate-900 text-xl mt-3 mb-2">Direct Phone Line</h3>
              <p className="text-slate-500 text-xs mb-4">Monday through Saturday, 9:30 AM to 6:30 PM IST.</p>
              <a
                href={`tel:${COMPANY_CONFIG.phoneRaw}`}
                className="text-base font-semibold text-emerald-700 hover:text-emerald-900 transition-colors flex items-center gap-1.5"
              >
                <span>{COMPANY_CONFIG.phone}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </a>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100 flex gap-2">
              <Button
                className="flex-1 h-11 rounded-xl text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 hover:border-emerald-400 shadow-sm transition-all flex items-center justify-center gap-1.5"
                onClick={() => (window.location.href = `tel:${COMPANY_CONFIG.phoneRaw}`)}
              >
                <Phone className="w-3.5 h-3.5 text-emerald-700" />
                <span>Call Line</span>
              </Button>
              <Button
                className="flex-1 h-11 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm hover:shadow transition-all flex items-center justify-center gap-1.5"
                onClick={() => window.open(COMPANY_CONFIG.whatsappUrl, "_blank")}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </Button>
            </div>
          </div>

          {/* Headquarters Location Card */}
          <div className="rounded-3xl bg-white/90 backdrop-blur-sm border border-slate-200/90 p-7 sm:p-8 shadow-lg shadow-slate-200/50 hover:shadow-xl hover:border-indigo-400 hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between group">
            <div>
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-200/80 flex items-center justify-center text-indigo-600 mb-6 group-hover:scale-110 transition-transform">
                <MapPin className="h-6 w-6" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-100">
                Data & Operations
              </span>
              <h3 className="font-bold text-slate-900 text-xl mt-3 mb-2">Corporate Office</h3>
              <p className="text-slate-500 text-xs mb-4">{COMPANY_CONFIG.companyName} • Registered Indian Entity.</p>
              <p className="text-base font-semibold text-slate-800">
                {COMPANY_CONFIG.companyName}
              </p>
              <p className="text-sm text-slate-500 mt-1">
                {COMPANY_CONFIG.address}
              </p>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100">
              <Button
                className="w-full h-11 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm hover:shadow transition-all flex items-center justify-center gap-2"
                onClick={() => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(COMPANY_CONFIG.companyName + " " + COMPANY_CONFIG.address)}`, "_blank")}
              >
                <MapPin className="w-4 h-4" />
                <span>Open in Maps</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Enterprise Operations & SLA Panel */}
        <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white p-8 sm:p-10 border border-slate-800 shadow-2xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="max-w-xl">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Support Desk Live & Operational
                </span>
              </div>
              <h3 className="text-2xl font-bold tracking-tight text-white mb-2">
                Business & High-Capacity Workflows
              </h3>
              <p className="text-slate-300 text-sm leading-relaxed mb-4">
                Need customized multi-terabyte plans, automated WebMyDrive Workspace tenant migration, or distributor white-labeling? Our specialists provide dedicated engineering guidance.
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-cyan-400" />
                  Mon–Fri: 9:30 AM – 6:30 PM IST
                </span>
              </div>
            </div>

            <div className="shrink-0 flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
              <Button
                className="w-full sm:w-auto h-12 px-8 rounded-2xl bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-400 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 hover:shadow-xl transition-all"
                onClick={() => (window.location.href = `mailto:${COMPANY_CONFIG.supportEmail}?subject=Enterprise%20Storage%20Inquiry`)}
              >
                Inquire for Enterprise Plan
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
