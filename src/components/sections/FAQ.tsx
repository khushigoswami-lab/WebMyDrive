import { useState } from "react";
import { ChevronDown, HelpCircle, Sparkles, MessageCircle, ArrowRight } from "lucide-react";
import { StaggerContainer, StaggerItem, ParallaxElement, FadeUp } from "@/components/animations";
import { smoothScrollTo } from "@/lib/animations/lenis";

interface FAQItem {
  q: string;
  a: string;
  category?: string;
}

const faqs: FAQItem[] = [
  {
    q: "What file types does WebMyDrive support?",
    a: "WebMyDrive supports all file types without limitation — documents (PDF, Docx, Xlsx, PPT), photography assets (RAW, JPG, PNG, PSD, TIFF), high-resolution 4K/8K video footage (MP4, MOV, ProRes), 3D assets, code archives, database backups, and disk images. There are zero artificial file extension restrictions.",
    category: "General",
  },
  {
    q: "How does the WebMyDrive Workspace integration work?",
    a: "WebMyDrive provisions high-capacity cloud storage directly into the enterprise WebMyDrive Workspace ecosystem. This allows you to utilize native WebMyDrive Drive desktop sync apps, mobile apps, and WebMyDrive Photos backup with the speed, scale, and high-uptime infrastructure of WebMyDrive Cloud.",
    category: "Integration",
  },
  {
    q: "Is my data private and encrypted?",
    a: "Yes. All data stored through WebMyDrive is encrypted at rest using industry-standard AES-256 encryption and encrypted in-flight using TLS 1.3. Your files remain confidential and protected under enterprise-level security protocols.",
    category: "Security",
  },
  {
    q: "Can I share files with clients who don't have a WebMyDrive account?",
    a: "Absolutely. You can generate secure, password-protected shareable links for any file or folder with custom expiry dates and view/download permissions. Recipients do not need a paid account to access or download shared files.",
    category: "Features",
  },
  {
    q: "What happens if I reach or exceed my storage limit?",
    a: "You will receive automated proactive email notices when reaching 80% and 95% of your quota. Once you reach 100%, existing files remain safe and accessible, while new uploads are temporarily paused until you upgrade to a higher storage plan, which takes effect in seconds.",
    category: "Billing",
  },
  {
    q: "Do you issue official GST tax invoices for business expenses?",
    a: "Yes! Every single subscription generates an automated, GST-compliant tax invoice. You can input your registered Business Name and GSTIN number during checkout, allowing you to claim 18% Input Tax Credit (ITC) on all storage expenses.",
    category: "Billing",
  },
  {
    q: "How does the referral and distributor commission program work?",
    a: "Every WebMyDrive subscriber receives a personal referral link. When any colleague or customer buys through your link, recurring commissions are credited directly to your digital wallet or bank account. Dedicated distributors can also run wholesale cycles.",
    category: "Referrals",
  },
  {
    q: "Can I cancel or change my plan anytime?",
    a: "Yes. There are no lock-in contracts or cancellation penalties. You can easily upgrade to a higher capacity or downgrade your plan anytime right from your self-help management dashboard.",
    category: "Account",
  },
];

export function FAQ() {
  const [open, setOpen] = useState<number | null>(null); // Collapsed by default

  const scrollToContact = (e: React.MouseEvent) => {
    e.preventDefault();
    const el = document.getElementById("contact");
    if (el) {
      smoothScrollTo(el, { offset: -72, duration: 1.1 });
    }
  };

  return (
    <section id="faq" className="py-24 bg-gradient-to-b from-white via-[#FFF5F9]/25 to-white relative overflow-hidden">
      {/* Ambient background glow with subtle parallax */}
      <ParallaxElement speed={0.16} className="absolute top-1/3 -right-24 w-80 h-80 bg-gradient-to-bl from-pink-100/40 via-amber-50/20 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
      <ParallaxElement speed={-0.16} className="absolute bottom-1/4 -left-24 w-80 h-80 bg-gradient-to-tr from-sky-100/35 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <FadeUp threshold="top 85%" className="text-center mb-16">
          <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full border border-[#F20B78]/20 bg-gradient-to-r from-[#FFF0F6] via-[#FFF5F9] to-[#FCE7F3] text-[#C80D62] text-[13.5px] sm:text-[15px] font-bold shadow-[0_4px_16px_rgba(242,11,120,0.08)] mb-5">
            <HelpCircle className="w-4 h-4 text-[#F20B78] shrink-0" />
            <span>Got Questions?</span>
          </div>

          <h2 className="text-[clamp(1.95rem,3.1vw,3.35rem)] font-extrabold text-[#101B49] tracking-[-0.025em] leading-[1.15] mb-5">
            <span>Frequently Asked </span>
            <span className="relative inline-block whitespace-nowrap">
              <span
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, #F20B78 0%, #F20B78 28%, #FF7A18 46%, #FFB323 57%, #229ED9 74%, #0284C7 100%)",
                }}
                className="bg-clip-text text-transparent inline-block pb-2 -mb-1 font-extrabold"
              >
                Questions
              </span>
              <svg
                className="absolute -bottom-1 left-[15%] w-[82%] h-2.5 sm:h-3 pointer-events-none overflow-visible"
                viewBox="0 0 160 14"
                fill="none"
                preserveAspectRatio="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 10C48 3.5 112 3.5 156 10"
                  stroke="url(#faqBlueUnderline)"
                  strokeWidth="4.8"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient id="faqBlueUnderline" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                    <stop offset="50%" stopColor="#0EA5E9" stopOpacity="1" />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                  </linearGradient>
                </defs>
              </svg>
            </span>
          </h2>
          <p className="text-[15px] sm:text-[17px] font-medium text-[#334155] leading-relaxed max-w-2xl mx-auto">
            Everything you need to know about our cloud architecture, WebMyDrive Workspace synergy, billing, and team collaboration.
          </p>
        </FadeUp>

        {/* FAQ Accordion List with Staggered Entrance */}
        <StaggerContainer stagger={0.06} threshold="top 85%" className="space-y-4">
          {faqs.map((faq, i) => {
            const isOpen = open === i;
            return (
              <StaggerItem
                key={i}
                className={`rounded-2xl transition-all duration-200 border ${
                  isOpen
                    ? "bg-white border-[#F20B78]/40 shadow-lg shadow-[#F20B78]/5 ring-2 ring-[#F20B78]/10"
                    : "bg-white/90 backdrop-blur-sm border-slate-200 hover:border-[#F20B78]/30 hover:shadow-sm"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="w-full flex items-center justify-between p-5 sm:p-6 text-left gap-4 cursor-pointer select-none bg-transparent border-0"
                  aria-expanded={isOpen}
                >
                  <div className="flex items-center gap-3 sm:gap-4">
                    <span
                      className={`text-xs font-mono font-bold w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isOpen
                          ? "bg-gradient-to-r from-[#F20B78] to-[#9B2DEF] text-white shadow-sm"
                          : "bg-[#FFF0F6] text-[#C80D62]"
                      }`}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span
                      className={`font-extrabold text-base sm:text-lg transition-colors leading-snug ${
                        isOpen ? "text-[#F20B78]" : "text-[#101B49]"
                      }`}
                    >
                      {faq.q}
                    </span>
                  </div>

                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 ${
                      isOpen
                        ? "bg-[#FFF0F6] text-[#F20B78] rotate-180"
                        : "bg-slate-50 text-slate-400"
                    }`}
                  >
                    <ChevronDown className="w-4 h-4" />
                  </div>
                </button>

                {isOpen && (
                  <div className="px-5 sm:px-6 pb-6 pt-1 text-[#334155] leading-relaxed text-sm sm:text-base border-t border-slate-100 mt-1">
                    <p className="pl-10 sm:pl-11">{faq.a}</p>
                  </div>
                )}
              </StaggerItem>
            );
          })}
        </StaggerContainer>

        {/* Still Have Questions CTA */}
        <FadeUp delay={0.15} threshold="top 90%" className="mt-12 text-center p-8 rounded-3xl bg-gradient-to-r from-[#FFF0F6]/80 via-white to-[#F0F9FF]/80 border border-slate-200/90 shadow-sm">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-white shadow-sm border border-slate-200 mb-3 text-[#F20B78]">
            <MessageCircle className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-extrabold text-[#101B49] mb-1.5">Still have questions?</h3>
          <p className="text-sm text-[#334155] mb-5 max-w-md mx-auto">
            Our storage engineers and customer success team in India are available to assist you.
          </p>
          <a
            href="#contact"
            onClick={scrollToContact}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs font-bold uppercase tracking-wider text-white bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] shadow-md shadow-[#F20B78]/25 hover:shadow-lg hover:scale-105 transition-all no-underline"
          >
            <span>Contact Support Desk</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </FadeUp>
      </div>
    </section>
  );
}
