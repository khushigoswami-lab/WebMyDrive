import { useState, useEffect } from "react";
import { Menu, X, ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WmdLogo } from "@/components/WmdLogo";
import { useNavigate, useLocation } from "react-router-dom";

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToPricing = () => {
    const base = import.meta.env.BASE_URL;
    if (location.pathname === "/") {
      window.history.replaceState(null, "", `${base}pricing`);
      document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" });
    } else {
      navigate("/");
      setTimeout(() => {
        window.history.replaceState(null, "", `${base}pricing`);
        document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" });
      }, 350);
    }
  };

  const scrollToSection = (id: string) => {
    const base = import.meta.env.BASE_URL;
    if (location.pathname === "/" || location.pathname === `/${id}`) {
      window.history.replaceState(null, "", `${base}${id}`);
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    } else {
      navigate("/");
      setTimeout(() => {
        window.history.replaceState(null, "", `${base}${id}`);
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }, 350);
    }
  };

  const navLinks = [
    { name: "Features", onClick: () => scrollToSection("features") },
    { name: "How It Works", onClick: () => scrollToSection("how-it-works") },
    { name: "Pricing", onClick: scrollToPricing },
    { name: "FAQ", onClick: () => scrollToSection("faq") },
    { name: "Contact", onClick: () => scrollToSection("contact") },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-40 transition-all duration-300 px-3 sm:px-6 lg:px-8 pt-3">
      <nav
        className={`max-w-7xl mx-auto transition-all duration-300 rounded-2xl ${
          scrolled
            ? "bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800/90 shadow-[0_8px_32px_rgba(0,0,0,0.08)] px-5 py-2.5"
            : "bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl border border-slate-200/70 dark:border-slate-800/70 shadow-sm px-5 py-3.5"
        }`}
      >
        <div className="flex justify-between items-center">
          <div
            className="flex items-center gap-2 cursor-pointer transition-transform hover:scale-[1.02]"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <WmdLogo size="sm" />
          </div>

          {/* Desktop Nav Links */}
          <div className="hidden md:flex items-center gap-1 lg:gap-2">
            {navLinks.map((link) => (
              <button
                key={link.name}
                onClick={link.onClick}
                className="px-3.5 py-1.5 rounded-full text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-primary hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-all bg-transparent border-0 cursor-pointer"
              >
                {link.name}
              </button>
            ))}
          </div>

          {/* Action CTAs */}
          <div className="hidden md:flex items-center gap-3">
            <Button
              variant="ghost"
              className="rounded-full px-5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-950 hover:bg-slate-100/90 dark:hover:bg-slate-800/90 transition-all"
              onClick={() => navigate('/login')}
            >
              Login
            </Button>

            <Button
              className="bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-600 text-white hover:opacity-95 rounded-full px-6 py-2 text-sm font-bold shadow-[0_4px_16px_rgba(37,99,235,0.3)] hover:shadow-[0_6px_22px_rgba(37,99,235,0.45)] hover:scale-[1.03] transition-all flex items-center gap-1.5"
              onClick={scrollToPricing}
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-200" />
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            className="md:hidden p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Nav Dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2 animate-in fade-in slide-in-from-top-2 duration-200">
            {navLinks.map((link) => (
              <button
                key={link.name}
                onClick={() => {
                  setMobileMenuOpen(false);
                  link.onClick?.();
                }}
                className="px-4 py-2.5 rounded-xl text-left text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
              >
                {link.name}
              </button>
            ))}

            <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                variant="outline"
                className="w-full rounded-xl border-slate-300 dark:border-slate-700 text-sm font-semibold"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/login');
                }}
              >
                Login
              </Button>

              <Button
                className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 text-white text-sm font-bold shadow-md"
                onClick={() => {
                  setMobileMenuOpen(false);
                  scrollToPricing();
                }}
              >
                Get Started
              </Button>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
