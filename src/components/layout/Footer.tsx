import { useState } from "react";
import { Facebook, Twitter, Linkedin, Instagram, ShieldCheck, CheckCircle2 } from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { WmdLogo } from "@/components/WmdLogo";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { COMPANY_CONFIG } from "@/lib/api-config";

type LegalKey = "privacy" | "terms" | "security";

// NOTE: summary copy only — replace with the company's reviewed legal text.
const LEGAL_CONTENT: Record<LegalKey, { title: string; body: string[] }> = {
  privacy: {
    title: "Privacy Policy",
    body: [
      "We collect only the information needed to provision and bill your WebMyDrive account: name, email, phone, billing details and usage data.",
      "Your files stay in your WebMyDrive Workspace account. We do not sell personal data to third parties.",
      `Contact ${COMPANY_CONFIG.supportEmail} for access, correction or deletion requests.`,
    ],
  },
  terms: {
    title: "Terms of Service",
    body: [
      "WebMyDrive provides storage plans on WebMyDrive Workspace, billed in INR with GST invoices.",
      "Plans renew per the billing period selected at checkout. You are responsible for keeping your credentials secure.",
      `Accounts may be suspended for misuse or non-payment. Contact ${COMPANY_CONFIG.supportEmail} for any questions.`,
    ],
  },
  security: {
    title: "Security",
    body: [
      "Accounts are protected by WebMyDrive Workspace security, including optional 2-Step Verification.",
      "Payments are processed through Zoho Payments; card details are never stored on our servers.",
      `Report security concerns to ${COMPANY_CONFIG.supportEmail}.`,
    ],
  },
};

export function Footer() {
  const [legal, setLegal] = useState<LegalKey | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const scrollToTop = () => {
    if (location.pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      navigate("/");
    }
  };

  const scrollToSection = (id: string) => {
    if (location.pathname === "/") {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
      }
    } else {
      navigate("/", { state: { scrollTo: id } });
    }
  };

  return (
    <footer className="bg-slate-950 text-slate-300 relative border-t border-slate-800/80 overflow-hidden">
      {/* Top subtle glow divider */}
      <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-blue-500/50 to-transparent" />

      {/* Ambient background lights */}
      <div className="absolute top-0 left-1/3 w-[600px] h-[300px] bg-blue-600/5 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12">
        {/* Main Footer Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8 mb-16">
          {/* Brand & Mission Column */}
          <div className="lg:col-span-2 pr-0 lg:pr-8">
            <div className="flex items-center gap-2 mb-6 cursor-pointer" onClick={scrollToTop}>
              <WmdLogo size="footer" />
            </div>

            <p className="text-slate-400 text-sm leading-relaxed mb-6 max-w-sm">
              High-performance, enterprise-grade cloud storage integrated seamlessly into the WebMyDrive Workspace ecosystem. Built for Indian businesses with local compliance, INR billing, and instant GST invoices.
            </p>

            {/* Trust Badges */}
            <div className="flex flex-wrap items-center gap-3 mb-8 text-xs font-semibold text-slate-400">
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                Enterprise Cloud Powered
              </span>
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                GST Compliant
              </span>
            </div>

            {/* Social Icons */}
            <div className="flex items-center gap-3">
              <a
                href="https://x.com/webmydrive"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WebMyDrive on X (Twitter)"
                className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:border-blue-500 hover:bg-blue-600/10 transition-all duration-200"
              >
                <Twitter className="h-4 w-4" />
              </a>
              <a
                href="https://www.facebook.com/webmydrive"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WebMyDrive on Facebook"
                className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:border-blue-500 hover:bg-blue-600/10 transition-all duration-200"
              >
                <Facebook className="h-4 w-4" />
              </a>
              <a
                href="https://www.linkedin.com/company/webmydrive"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WebMyDrive on LinkedIn"
                className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:border-blue-500 hover:bg-blue-600/10 transition-all duration-200"
              >
                <Linkedin className="h-4 w-4" />
              </a>
              <a
                href="https://www.instagram.com/webmydrive"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WebMyDrive on Instagram"
                className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:border-blue-500 hover:bg-blue-600/10 transition-all duration-200"
              >
                <Instagram className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Column 2: Ecosystem & Reseller */}
          <div>
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-5">
              Partners & Business
            </h4>
            <ul className="space-y-3 text-sm text-slate-400">
              <li>
                <Link
                  to="/resell"
                  onClick={() => window.scrollTo({ top: 0, left: 0, behavior: "instant" })}
                  className="text-emerald-400 hover:text-emerald-300 transition-colors font-medium"
                >
                  Become a Distributor
                </Link>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("how-it-works")}
                  className="hover:text-blue-400 transition-colors text-left"
                >
                  How It Works
                </button>
              </li>
              <li>
                <Link
                  to="/login"
                  onClick={() => window.scrollTo({ top: 0, left: 0, behavior: "instant" })}
                  className="hover:text-blue-400 transition-colors"
                >
                  Distributor & User Portal
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Support & Legal */}
          <div>
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-5">
              Support & Legal
            </h4>
            <ul className="space-y-3 text-sm text-slate-400">
              <li>
                <button
                  onClick={() => scrollToSection("faq")}
                  className="hover:text-blue-400 transition-colors text-left"
                >
                  Help & FAQs
                </button>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("contact")}
                  className="hover:text-blue-400 transition-colors text-left"
                >
                  Contact Desk
                </button>
              </li>
              <li>
                <a
                  href={`mailto:${COMPANY_CONFIG.supportEmail}`}
                  className="hover:text-blue-400 transition-colors"
                >
                  {COMPANY_CONFIG.supportEmail}
                </a>
              </li>
              <li>
                <button onClick={() => setLegal("privacy")} className="hover:text-slate-200 transition-colors text-left">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button onClick={() => setLegal("terms")} className="hover:text-slate-200 transition-colors text-left">
                  Terms of Service
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-center sm:justify-end gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-5">
            <button onClick={() => setLegal("privacy")} className="hover:text-slate-400 transition-colors">Privacy</button>
            <span>•</span>
            <button onClick={() => setLegal("terms")} className="hover:text-slate-400 transition-colors">Terms</button>
            <span>•</span>
            <button onClick={() => setLegal("security")} className="hover:text-slate-400 transition-colors">Security</button>
          </div>
        </div>
      </div>

      <Dialog open={!!legal} onOpenChange={(o) => { if (!o) setLegal(null); }}>
        <DialogContent className="sm:max-w-lg">
          {legal && (
            <>
              <DialogHeader>
                <DialogTitle>{LEGAL_CONTENT[legal].title}</DialogTitle>
                <DialogDescription>WebMyDrive</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
                {LEGAL_CONTENT[legal].body.map((p, i) => <p key={i}>{p}</p>)}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </footer>
  );
}
