import { useState } from "react";
import { Facebook, Twitter, Linkedin, Instagram, ShieldCheck, CheckCircle2, ExternalLink } from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { WmdLogo } from "@/components/WmdLogo";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { COMPANY_CONFIG } from "@/lib/api-config";
import { LEGAL_DOCUMENTS } from "@/lib/legal-content";
import { Button } from "@/components/ui/button";
import { smoothScrollTo } from "@/lib/animations/lenis";
import { StaggerContainer, StaggerItem, FadeUp } from "@/components/animations";

type LegalKey = "privacy" | "terms" | "security";

export function Footer() {
  const [legal, setLegal] = useState<LegalKey | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const scrollToTop = () => {
    if (location.pathname === "/") {
      smoothScrollTo(0, { duration: 1.1 });
    } else {
      navigate("/");
    }
  };

  const scrollToSection = (id: string) => {
    if (location.pathname === "/") {
      const el = document.getElementById(id);
      if (el) {
        smoothScrollTo(el, { offset: -72, duration: 1.1 });
      }
    } else {
      navigate("/", { state: { scrollTo: id } });
    }
  };

  return (
    <footer className="bg-gradient-to-b from-[#FAFBFD] to-[#F3F6FC] text-[#334155] font-sans relative border-t border-slate-200/80 overflow-hidden">
      {/* Top subtle glow divider */}
      <div
        className="h-[2px] w-full opacity-80"
        style={{
          backgroundImage:
            "linear-gradient(90deg, transparent 0%, #F20B78 20%, #FF7A18 40%, #FFB323 55%, #159DEB 75%, transparent 100%)",
        }}
      />

      {/* Ambient background lights */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[260px] bg-[#F20B78]/[0.04] rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-0 right-1/4 w-[500px] h-[260px] bg-[#159DEB]/[0.05] rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12">
        {/* Main Footer Grid */}
        <StaggerContainer
          stagger={0.1}
          threshold="top 90%"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8 mb-16"
        >
          {/* Brand & Mission Column */}
          <StaggerItem className="lg:col-span-2 pr-0 lg:pr-8">
            <div className="flex items-center gap-2 mb-6 cursor-pointer" onClick={scrollToTop}>
              <WmdLogo size="footer" />
            </div>

            <p className="text-[#334155] text-sm font-medium leading-relaxed mb-6 max-w-sm">
              High-performance, enterprise-grade cloud storage integrated seamlessly into the WebMyDrive Workspace ecosystem. Built for families and businesses with local compliance, INR billing, and instant GST invoices.
            </p>

            {/* Trust Badges */}
            <div className="flex flex-wrap items-center gap-3 mb-8 text-xs font-bold text-[#101B49]">
              <span className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/90 text-[#101B49] shadow-sm">
                <ShieldCheck className="w-3.5 h-3.5 text-[#159DEB]" />
                Enterprise Cloud Powered
              </span>
              <span className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/90 text-[#101B49] shadow-sm">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#F20B78]" />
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
                className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-center text-[#101B49] hover:text-white hover:border-[#F20B78] hover:bg-gradient-to-r hover:from-[#F20B78] hover:to-[#9B2DEF] transition-all duration-200"
              >
                <Twitter className="h-4 w-4" />
              </a>
              <a
                href="https://www.facebook.com/webmydrive"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WebMyDrive on Facebook"
                className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-center text-[#101B49] hover:text-white hover:border-[#159DEB] hover:bg-gradient-to-r hover:from-[#9B2DEF] hover:to-[#0EA5E9] transition-all duration-200"
              >
                <Facebook className="h-4 w-4" />
              </a>
              <a
                href="https://www.linkedin.com/company/webmydrive"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WebMyDrive on LinkedIn"
                className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-center text-[#101B49] hover:text-white hover:border-[#159DEB] hover:bg-gradient-to-r hover:from-[#9B2DEF] hover:to-[#0EA5E9] transition-all duration-200"
              >
                <Linkedin className="h-4 w-4" />
              </a>
              <a
                href="https://www.instagram.com/webmydrive"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WebMyDrive on Instagram"
                className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-center text-[#101B49] hover:text-white hover:border-[#F20B78] hover:bg-gradient-to-r hover:from-[#F20B78] hover:to-[#FF7A18] transition-all duration-200"
              >
                <Instagram className="h-4 w-4" />
              </a>
            </div>
          </StaggerItem>

          {/* Column 2: Ecosystem & Reseller */}
          <StaggerItem>
            <h4 className="text-[#101B49] text-sm font-extrabold uppercase tracking-wider mb-5">
              Partners & Business
            </h4>
            <ul className="space-y-3 text-sm font-semibold text-[#334155]">
              <li>
                <Link
                  to="/resell"
                  onClick={() => window.scrollTo({ top: 0, left: 0, behavior: "instant" })}
                  className="text-[#F20B78] hover:text-[#9B2DEF] transition-colors font-bold"
                >
                  Become a Distributor
                </Link>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("how-it-works")}
                  className="hover:text-[#F20B78] transition-colors text-left"
                >
                  How It Works
                </button>
              </li>
              <li>
                <Link
                  to="/login"
                  onClick={() => window.scrollTo({ top: 0, left: 0, behavior: "instant" })}
                  className="hover:text-[#F20B78] transition-colors"
                >
                  Distributor & User Portal
                </Link>
              </li>
            </ul>
          </StaggerItem>

          {/* Column 3: Support & Legal */}
          <StaggerItem>
            <h4 className="text-[#101B49] text-sm font-extrabold uppercase tracking-wider mb-5">
              Support & Legal
            </h4>
            <ul className="space-y-3 text-sm font-semibold text-[#334155]">
              <li>
                <button
                  onClick={() => scrollToSection("faq")}
                  className="hover:text-[#F20B78] transition-colors text-left"
                >
                  Help & FAQs
                </button>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("contact")}
                  className="hover:text-[#F20B78] transition-colors text-left"
                >
                  Contact Desk
                </button>
              </li>
              <li>
                <a
                  href={`mailto:${COMPANY_CONFIG.supportEmail}`}
                  className="hover:text-[#F20B78] transition-colors"
                >
                  {COMPANY_CONFIG.supportEmail}
                </a>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-[#101B49] transition-colors block text-left">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-[#101B49] transition-colors block text-left">
                  Terms of Service
                </Link>
              </li>
            </ul>
          </StaggerItem>
        </StaggerContainer>

        {/* Bottom Bar */}
        <FadeUp
          delay={0.1}
          threshold="top 95%"
          className="pt-8 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-semibold text-[#475569]"
        >
          <span>© {new Date().getFullYear()} WebMyDrive. All rights reserved.</span>
          <div className="flex items-center gap-5">
            <Link to="/privacy" className="hover:text-[#F20B78] transition-colors">Privacy</Link>
            <span>•</span>
            <Link to="/terms" className="hover:text-[#F20B78] transition-colors">Terms</Link>
            <span>•</span>
            <Link to="/security" className="hover:text-[#F20B78] transition-colors">Security</Link>
          </div>
        </FadeUp>
      </div>

      <Dialog open={!!legal} onOpenChange={(o) => { if (!o) setLegal(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden rounded-2xl bg-white border-slate-200 font-sans">
          {legal && (
            <>
              <DialogHeader className="p-6 border-b border-slate-100 bg-slate-50/70 text-left">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFF0F6] border border-[#F20B78]/20 text-[#C80D62] text-[11px] font-bold mb-2">
                      <ShieldCheck className="w-3 h-3 text-[#F20B78]" />
                      <span>{LEGAL_DOCUMENTS[legal].badge}</span>
                    </div>
                    <DialogTitle className="text-xl font-extrabold text-[#101B49]">
                      {LEGAL_DOCUMENTS[legal].title}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-[#475569] mt-1">
                      Last Updated: {LEGAL_DOCUMENTS[legal].lastUpdated} • WebMyDrive ({COMPANY_CONFIG.companyName})
                    </DialogDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 text-xs font-bold gap-1 hidden sm:flex rounded-full border-slate-200 text-[#101B49]"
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

              <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm text-[#334155] leading-relaxed">
                {LEGAL_DOCUMENTS[legal].sections.map((sec) => (
                  <div key={sec.id} className="space-y-2">
                    <h3 className="font-extrabold text-[#101B49] text-sm flex items-center gap-2">
                      <span className="w-1.5 h-4 bg-[#F20B78] rounded-full" />
                      <span>{sec.title}</span>
                    </h3>
                    {sec.paragraphs.map((p, i) => (
                      <p key={i} className="text-xs sm:text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                        {p}
                      </p>
                    ))}
                    {sec.bullets && (
                      <ul className="space-y-1.5 pt-1 pl-1">
                        {sec.bullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-[#101B49] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#F20B78] shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-[#475569]">
                <span>Inquiries: {COMPANY_CONFIG.supportEmail}</span>
                <Button
                  size="sm"
                  onClick={() => {
                    const docKey = legal;
                    setLegal(null);
                    navigate(`/${docKey}`);
                  }}
                  className="bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#0EA5E9] text-white rounded-full text-xs font-bold px-4"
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
