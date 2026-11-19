import { Mail, MapPin, Phone, MessageSquare, Clock, ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COMPANY_CONFIG } from "@/lib/api-config";
import { StaggerContainer, StaggerItem, ParallaxElement, FadeUp, ScaleReveal } from "@/components/animations";

export function Contact() {
  return (
    <section
      id="contact"
      className="py-24 bg-gradient-to-b from-white via-[#FFF5F9]/25 to-white relative overflow-hidden scroll-mt-20"
    >
      {/* Ambient background glows with subtle parallax */}
      <ParallaxElement
        speed={0.16}
        className="absolute top-10 left-1/4 w-[500px] h-[500px] bg-gradient-to-br from-pink-100/40 to-transparent rounded-full blur-3xl pointer-events-none -z-10"
      />
      <ParallaxElement
        speed={-0.16}
        className="absolute bottom-10 right-1/4 w-[500px] h-[500px] bg-gradient-to-tl from-sky-100/35 to-transparent rounded-full blur-3xl pointer-events-none -z-10"
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <FadeUp threshold="top 85%" className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full border border-[#F20B78]/20 bg-gradient-to-r from-[#FFF0F6] via-[#FFF5F9] to-[#FCE7F3] text-[#C80D62] text-[13.5px] sm:text-[15px] font-bold shadow-[0_4px_16px_rgba(242,11,120,0.08)] mb-5">
            <Sparkles className="w-4 h-4 text-[#F20B78] shrink-0" />
            <span>Direct Human Support</span>
          </div>

          <h2 className="text-[clamp(1.95rem,3.1vw,3.35rem)] font-extrabold text-[#101B49] tracking-[-0.025em] leading-[1.15] mb-5">
            <span>We’re Here To Accelerate </span>
            <span className="relative inline-block whitespace-nowrap">
              <span
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                }}
                className="bg-clip-text text-transparent inline-block pb-2 -mb-1 font-extrabold"
              >
                Your Workflow
              </span>
              <svg
                className="absolute -bottom-1 left-[34%] w-[64%] h-2.5 sm:h-3 pointer-events-none overflow-visible"
                viewBox="0 0 160 14"
                fill="none"
                preserveAspectRatio="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 10C48 3.5 112 3.5 156 10"
                  stroke="url(#contactBlueUnderline)"
                  strokeWidth="4.8"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="contactBlueUnderline" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                    <stop offset="50%" stopColor="#0EA5E9" stopOpacity="1" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                  </linearGradient>
                </defs>
              </svg>
            </span>
          </h2>
          <p className="text-[15px] sm:text-[17px] font-medium text-[#334155] leading-relaxed max-w-2xl mx-auto">
            Fast onboarding guidance, bulk quota requests, distributor partnerships, and priority migration assistance.
          </p>
        </FadeUp>

        {/* 3 Contact Channels Grid with Staggered Entrance */}
        <StaggerContainer
          stagger={0.1}
          threshold="top 85%"
          className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12"
        >
          {/* Email Support Card */}
          <StaggerItem className="rounded-3xl bg-white/95 backdrop-blur-sm border border-slate-200/90 p-7 sm:p-8 shadow-[0_8px_30px_rgba(16,27,73,0.06)] hover:shadow-[0_14px_36px_rgba(242,11,120,0.12)] hover:border-[#F20B78]/35 hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between group">
            <div>
              <div className="w-14 h-14 rounded-2xl bg-[#FFF0F6] border border-[#F20B78]/20 flex items-center justify-center text-[#F20B78] mb-6 group-hover:scale-110 transition-transform">
                <Mail className="h-6 w-6" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#C80D62] bg-[#FFF0F6] px-2.5 py-1 rounded-full border border-[#F20B78]/20">
                Email Desk
              </span>
              <h3 className="font-extrabold text-[#101B49] tracking-tight text-xl mt-3 mb-2">Technical & Sales Email</h3>
              <p className="text-[#334155] text-sm leading-relaxed mb-4">Average response in under 15 minutes during working hours.</p>
              <a
                href={`mailto:${COMPANY_CONFIG.supportEmail}`}
                className="text-base font-bold text-[#F20B78] hover:text-[#C80D62] break-all transition-colors flex items-center gap-1.5"
              >
                <span>{COMPANY_CONFIG.supportEmail}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </a>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100">
              <Button
                className="w-full h-11 rounded-full text-xs font-bold bg-white hover:bg-[#FFF0F6]/60 text-[#101B49] border border-[#CBD5E1] hover:border-[#F20B78]/40 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                onClick={() => (window.location.href = `mailto:${COMPANY_CONFIG.supportEmail}`)}
              >
                <Mail className="w-4 h-4 text-[#F20B78]" />
                <span>Compose Mail</span>
              </Button>
            </div>
          </StaggerItem>

          {/* Direct Phone & WhatsApp Support Card */}
          <StaggerItem className="rounded-3xl bg-white/95 backdrop-blur-sm border border-slate-200/90 p-7 sm:p-8 shadow-[0_8px_30px_rgba(16,27,73,0.06)] hover:shadow-[0_14px_36px_rgba(2,132,199,0.12)] hover:border-[#159DEB]/35 hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between group">
            <div>
              <div className="w-14 h-14 rounded-2xl bg-[#F0F9FF] border border-[#159DEB]/25 flex items-center justify-center text-[#159DEB] mb-6 group-hover:scale-110 transition-transform">
                <Phone className="h-6 w-6" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0284C7] bg-[#F0F9FF] px-2.5 py-1 rounded-full border border-[#159DEB]/25">
                Voice & WhatsApp
              </span>
              <h3 className="font-extrabold text-[#101B49] tracking-tight text-xl mt-3 mb-2">Direct Phone Line</h3>
              <p className="text-[#334155] text-sm leading-relaxed mb-4">Monday through Friday, 9:30 AM to 6:30 PM IST.</p>
              <a
                href={`tel:${COMPANY_CONFIG.phoneRaw}`}
                className="text-base font-bold text-[#0284C7] hover:text-[#101B49] transition-colors flex items-center gap-1.5"
              >
                <span>{COMPANY_CONFIG.phone}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </a>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100 flex gap-2.5">
              <Button
                className="flex-1 h-11 rounded-full text-xs font-bold bg-white hover:bg-[#FFF0F6]/60 text-[#101B49] border border-[#CBD5E1] hover:border-[#F20B78]/40 shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                onClick={() => (window.location.href = `tel:${COMPANY_CONFIG.phoneRaw}`)}
              >
                <Phone className="w-3.5 h-3.5 text-[#F20B78]" />
                <span>Call Line</span>
              </Button>
              <Button
                className="flex-1 h-11 rounded-full text-xs font-bold bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white shadow-[0_6px_18px_-4px_rgba(242,11,120,0.4)] hover:shadow-[0_10px_24px_-4px_rgba(242,11,120,0.55)] hover:scale-[1.02] transition-all flex items-center justify-center gap-1.5 border-0 cursor-pointer"
                onClick={() => window.open(COMPANY_CONFIG.whatsappUrl, "_blank")}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </Button>
            </div>
          </StaggerItem>

          {/* Headquarters Location Card */}
          <StaggerItem className="rounded-3xl bg-white/95 backdrop-blur-sm border border-slate-200/90 p-7 sm:p-8 shadow-[0_8px_30px_rgba(16,27,73,0.06)] hover:shadow-[0_14px_36px_rgba(139,50,245,0.12)] hover:border-[#8B32F5]/35 hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between group">
            <div>
              <div className="w-14 h-14 rounded-2xl bg-[#F5F3FF] border border-[#8B32F5]/25 flex items-center justify-center text-[#8B32F5] mb-6 group-hover:scale-110 transition-transform">
                <MapPin className="h-6 w-6" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#8B32F5] bg-[#F5F3FF] px-2.5 py-1 rounded-full border border-[#8B32F5]/25">
                Data & Operations
              </span>
              <h3 className="font-extrabold text-[#101B49] tracking-tight text-xl mt-3 mb-2">Corporate Office</h3>
              <p className="text-[#334155] text-sm leading-relaxed mb-4">{COMPANY_CONFIG.companyName} • Registered Indian Entity.</p>
              <p className="text-base font-extrabold text-[#101B49]">
                {COMPANY_CONFIG.companyName}
              </p>
              <p className="text-sm text-[#334155] mt-1">
                {COMPANY_CONFIG.address}
              </p>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100">
              <Button
                className="w-full h-11 rounded-full text-xs font-bold bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white shadow-[0_6px_18px_-4px_rgba(242,11,120,0.4)] hover:shadow-[0_10px_24px_-4px_rgba(242,11,120,0.55)] hover:scale-[1.02] transition-all flex items-center justify-center gap-2 border-0 cursor-pointer"
                onClick={() => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(COMPANY_CONFIG.companyName + " " + COMPANY_CONFIG.address)}`, "_blank")}
              >
                <MapPin className="w-4 h-4" />
                <span>Open in Maps</span>
              </Button>
            </div>
          </StaggerItem>
        </StaggerContainer>

        {/* Enterprise Operations & SLA Panel with Smooth Reveal */}
        <ScaleReveal threshold="top 90%" className="rounded-3xl bg-gradient-to-r from-[#FFF0F6]/90 via-[#F5F3FF]/80 to-[#F0F9FF]/90 text-[#101B49] p-8 sm:p-10 border border-[#F20B78]/20 shadow-[0_12px_40px_rgba(16,27,73,0.06)] relative overflow-hidden">
          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="max-w-xl">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F20B78] animate-ping" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#C80D62]">
                  Support Desk Live & Operational
                </span>
              </div>
              <h3 className="text-2xl font-extrabold tracking-tight text-[#101B49] mb-2">
                Business & High-Capacity Workflows
              </h3>
              <p className="text-[#334155] text-sm leading-relaxed mb-4">
                Need customized multi-terabyte plans, automated WebMyDrive Workspace tenant migration, or distributor white-labeling? Our specialists provide dedicated engineering guidance.
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#101B49]">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#F20B78]" />
                  Mon–Fri: 9:30 AM – 6:30 PM IST
                </span>
              </div>
            </div>

            <div className="shrink-0 flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
              <Button
                className="w-full sm:w-auto h-12 px-8 rounded-full bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white font-bold text-sm shadow-[0_10px_26px_-4px_rgba(242,11,120,0.45)] hover:shadow-[0_14px_32px_-4px_rgba(242,11,120,0.58)] hover:scale-[1.02] transition-all border-0 cursor-pointer"
                onClick={() => (window.location.href = `mailto:${COMPANY_CONFIG.supportEmail}?subject=Enterprise%20Storage%20Inquiry`)}
              >
                Inquire for Enterprise Plan
              </Button>
            </div>
          </div>
        </ScaleReveal>
      </div>
    </section>
  );
}
