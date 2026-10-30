import { useState } from "react";
import { ChevronDown, HelpCircle, Sparkles, MessageCircle, ArrowRight } from "lucide-react";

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
  const [open, setOpen] = useState<number | null>(0); // First one open by default

  const scrollToContact = (e: React.MouseEvent) => {
    e.preventDefault();
    const el = document.getElementById("contact");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section id="faq" className="py-24 bg-gradient-to-b from-white via-slate-50/50 to-white relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute top-1/3 -right-24 w-80 h-80 bg-gradient-to-bl from-blue-100/40 via-indigo-100/20 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-1/4 -left-24 w-80 h-80 bg-gradient-to-tr from-cyan-100/30 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold tracking-wide uppercase shadow-sm mb-4">
            <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
            <span>Got Questions?</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight mb-5">
            Frequently Asked{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 bg-clip-text text-transparent">
              Questions
            </span>
          </h2>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            Everything you need to know about our cloud architecture, WebMyDrive Workspace synergy, billing, and team collaboration.
          </p>
        </div>

        {/* FAQ Accordion List */}
        <div className="space-y-4">
          {faqs.map((faq, i) => {
            const isOpen = open === i;
            return (
              <div
                key={i}
                className={`rounded-2xl transition-all duration-200 border ${
                  isOpen
                    ? "bg-white border-blue-300 shadow-lg shadow-blue-500/5 ring-2 ring-blue-500/10"
                    : "bg-white/80 backdrop-blur-sm border-slate-200 hover:border-blue-200 hover:shadow-sm"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="w-full flex items-center justify-between p-5 sm:p-6 text-left gap-4 cursor-pointer select-none"
                  aria-expanded={isOpen}
                >
                  <div className="flex items-center gap-3 sm:gap-4">
                    <span
                      className={`text-xs font-mono font-bold w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isOpen
                          ? "bg-blue-600 text-white shadow-sm"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span
                      className={`font-bold text-base sm:text-lg transition-colors leading-snug ${
                        isOpen ? "text-blue-700" : "text-slate-900"
                      }`}
                    >
                      {faq.q}
                    </span>
                  </div>

                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 ${
                      isOpen
                        ? "bg-blue-50 text-blue-600 rotate-180"
                        : "bg-slate-50 text-slate-400"
                    }`}
                  >
                    <ChevronDown className="w-4 h-4" />
                  </div>
                </button>

                {isOpen && (
                  <div className="px-5 sm:px-6 pb-6 pt-1 text-slate-600 leading-relaxed text-sm sm:text-base border-t border-slate-100 mt-1">
                    <p className="pl-10 sm:pl-11">{faq.a}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Support Callout Card */}
        <div className="mt-14 rounded-3xl bg-gradient-to-r from-blue-50 via-indigo-50/60 to-cyan-50/40 p-8 sm:p-10 border border-blue-100 text-center shadow-sm relative overflow-hidden">
          <div className="max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-white border border-blue-200/60 shadow-sm flex items-center justify-center mx-auto mb-4 text-blue-600">
              <MessageCircle className="w-6 h-6" />
            </div>

            <h3 className="text-xl font-bold text-slate-900 mb-2">
              Have a custom enterprise requirement?
            </h3>
            <p className="text-slate-600 text-sm mb-6 leading-relaxed">
              Our cloud architecture team is available Monday through Saturday to help with custom quotas, migration scripts, and distributor setups.
            </p>

            <a
              href="#contact"
              onClick={scrollToContact}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-sm font-semibold shadow-lg shadow-blue-500/25 hover:shadow-xl hover:scale-105 transition-all duration-200"
            >
              <span>Speak With Our Team</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
