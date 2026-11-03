import { useState } from "react";
import { Facebook, Twitter, Linkedin, Instagram, ShieldCheck, CheckCircle2, ExternalLink } from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { WmdLogo } from "@/components/WmdLogo";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { COMPANY_CONFIG } from "@/lib/api-config";
import { LEGAL_DOCUMENTS } from "@/lib/legal-content";
import { Button } from "@/components/ui/button";

type LegalKey = "privacy" | "terms" | "security";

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
                <Link to="/privacy" className="hover:text-slate-200 transition-colors block text-left">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-slate-200 transition-colors block text-left">
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-center sm:justify-end gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-5">
            <Link to="/privacy" className="hover:text-slate-400 transition-colors">Privacy</Link>
            <span>•</span>
            <Link to="/terms" className="hover:text-slate-400 transition-colors">Terms</Link>
            <span>•</span>
            <Link to="/security" className="hover:text-slate-400 transition-colors">Security</Link>
          </div>
        </div>
      </div>

      <Dialog open={!!legal} onOpenChange={(o) => { if (!o) setLegal(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden rounded-2xl bg-white border-slate-200">
          {legal && (
            <>
              <DialogHeader className="p-6 border-b border-slate-100 bg-slate-50/70 text-left">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-semibold mb-2">
                      <ShieldCheck className="w-3 h-3 text-blue-600" />
                      <span>{LEGAL_DOCUMENTS[legal].badge}</span>
                    </div>
                    <DialogTitle className="text-xl font-bold text-slate-900">
                      {LEGAL_DOCUMENTS[legal].title}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-slate-500 mt-1">
                      Last Updated: {LEGAL_DOCUMENTS[legal].lastUpdated} • WebMyDrive ({COMPANY_CONFIG.companyName})
                    </DialogDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 text-xs font-semibold gap-1 hidden sm:flex rounded-full border-slate-200"
                    onClick={() => {
                      const docKey = legal;
                      setLegal(null);
                      navigate(`/${docKey}`);
                    }}
                  >
                    <span>Full Page</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm text-slate-600 leading-relaxed">
                {LEGAL_DOCUMENTS[legal].sections.map((sec) => (
                  <div key={sec.id} className="space-y-2">
                    <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <span className="w-1.5 h-4 bg-blue-600 rounded-full" />
                      <span>{sec.title}</span>
                    </h3>
                    {sec.paragraphs.map((p, i) => (
                      <p key={i} className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                        {p}
                      </p>
                    ))}
                    {sec.bullets && (
                      <ul className="space-y-1.5 pt-1 pl-1">
                        {sec.bullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-slate-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
                <span>Inquiries: {COMPANY_CONFIG.supportEmail}</span>
                <Button
                  size="sm"
                  onClick={() => {
                    const docKey = legal;
                    setLegal(null);
                    navigate(`/${docKey}`);
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white rounded-full text-xs font-bold px-4"
                >
                  Open Dedicated Page →
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </footer>
  );
}
