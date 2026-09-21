import { Facebook, Twitter, Linkedin, Instagram, ShieldCheck, CheckCircle2, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { WmdLogo } from "@/components/WmdLogo";

export function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-8 mb-16">
          {/* Brand & Mission Column */}
          <div className="lg:col-span-2 pr-0 lg:pr-8">
            <div className="flex items-center gap-2 mb-5 cursor-pointer" onClick={scrollToTop}>
              <WmdLogo size="md" />
            </div>

            <p className="text-slate-400 text-sm leading-relaxed mb-6 max-w-sm">
              High-performance, enterprise-grade cloud storage integrated seamlessly into the Google Workspace ecosystem. Built for Indian businesses with local compliance, INR billing, and instant GST invoices.
            </p>

            {/* Trust Badges */}
            <div className="flex flex-wrap items-center gap-3 mb-8 text-xs font-semibold text-slate-400">
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                ISO 27001 Certified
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

          {/* Column 1: Storage Plans */}
          <div>
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-5">
              Storage Plans
            </h4>
            <ul className="space-y-3 text-sm text-slate-400">
              <li>
                <button
                  onClick={() => scrollToSection("pricing")}
                  className="hover:text-blue-400 transition-colors text-left"
                >
                  1 TB Starter Cloud
                </button>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("pricing")}
                  className="hover:text-blue-400 transition-colors text-left"
                >
                  2 TB Professional Tier
                </button>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("pricing")}
                  className="hover:text-blue-400 transition-colors text-left"
                >
                  5 TB Studio Capacity
                </button>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("pricing")}
                  className="hover:text-blue-400 transition-colors text-left"
                >
                  10 TB+ Enterprise Scale
                </button>
              </li>
              <li>
                <Link
                  to="/activate"
                  className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
                >
                  <span>Activate Order Key</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Ecosystem & Reseller */}
          <div>
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-5">
              Partners & Business
            </h4>
            <ul className="space-y-3 text-sm text-slate-400">
              <li>
                <Link to="/resell" className="text-emerald-400 hover:text-emerald-300 transition-colors font-medium">
                  Become a Distributor
                </Link>
              </li>
              <li>
                <button
                  onClick={() => scrollToSection("features")}
                  className="hover:text-blue-400 transition-colors text-left"
                >
                  Google Workspace Synergy
                </button>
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
                <Link to="/login" className="hover:text-blue-400 transition-colors">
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
                  href="mailto:support@technodoc.in"
                  className="hover:text-blue-400 transition-colors"
                >
                  support@technodoc.in
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-200 transition-colors">
                  Privacy Policy
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-200 transition-colors">
                  Terms of Service
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            &copy; {new Date().getFullYear()} WebMyDrive • TechnoDoc Services. All rights reserved.
          </p>

          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-emerald-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>All Cloud Clusters Operational (99.99% SLA)</span>
          </div>

          <div className="flex items-center gap-5">
            <a href="#" className="hover:text-slate-400 transition-colors">Privacy</a>
            <span>•</span>
            <a href="#" className="hover:text-slate-400 transition-colors">Terms</a>
            <span>•</span>
            <a href="#" className="hover:text-slate-400 transition-colors">Security</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
