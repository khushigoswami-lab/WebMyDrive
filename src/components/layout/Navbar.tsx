import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Menu,
  X,
  ArrowRight,
  ChevronDown,
  ShieldCheck,
  Sparkles,
  HardDrive,
  Smartphone,
} from "lucide-react";
import { WmdLogo } from "@/components/WmdLogo";
import { useNavigate, useLocation } from "react-router-dom";
import { smoothScrollTo } from "@/lib/animations/lenis";

interface NavItem {
  id: string;
  label: string;
  hasDropdown?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: "how-it-works", label: "How It Works" },
  { id: "features", label: "Features", hasDropdown: true },
  { id: "pricing", label: "Pricing" },
  { id: "faq", label: "FAQ" },
  { id: "contact", label: "Contact" },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);

  const featuresRef = useRef<HTMLDivElement>(null);
  const hoverTimeoutRef = useRef<number | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 15);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (featuresRef.current && !featuresRef.current.contains(e.target as Node)) {
        setFeaturesOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setFeaturesOpen(false);
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleFeaturesEnter = () => {
    if (hoverTimeoutRef.current) window.clearTimeout(hoverTimeoutRef.current);
    setFeaturesOpen(true);
    setHoveredNav("features");
  };

  const handleFeaturesLeave = () => {
    hoverTimeoutRef.current = window.setTimeout(() => {
      setFeaturesOpen(false);
      setHoveredNav((prev) => (prev === "features" ? null : prev));
    }, 120);
  };

  const scrollToSection = (id: string) => {
    setFeaturesOpen(false);
    setMobileMenuOpen(false);
    if (location.pathname === "/") {
      if (window.location.hash) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }
      const el = document.getElementById(id);
      if (el) {
        smoothScrollTo(el, { offset: -72, duration: 1.1 });
      } else {
        smoothScrollTo(0, { duration: 0.9 });
      }
    } else {
      navigate("/", { state: { scrollTo: id } });
    }
  };

  const scrollToPricing = () => scrollToSection("pricing");

  const featureItems = [
    {
      title: "Safe & Private Vault",
      desc: "Client-side 256-bit encryption & zero tracking",
      icon: ShieldCheck,
      color: "text-[#F20B78]",
      bg: "bg-pink-50",
    },
    {
      title: "Original Quality Preservation",
      desc: "Full 4K RAW photos and videos with zero compression",
      icon: Sparkles,
      color: "text-[#159DEB]",
      bg: "bg-sky-50",
    },
    {
      title: "Flexible Storage Capacity",
      desc: "Scalable cloud pools from 500GB up to 100TB",
      icon: HardDrive,
      color: "text-[#FFB323]",
      bg: "bg-amber-50",
    },
    {
      title: "Multi-Platform Access",
      desc: "Seamless synchronization on Web, iOS, Android & Desktop",
      icon: Smartphone,
      color: "text-[#8B32F5]",
      bg: "bg-purple-50",
    },
  ];

  const springTransition = shouldReduceMotion
    ? { duration: 0.15 }
    : { type: "spring" as const, stiffness: 420, damping: 32 };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 pointer-events-none ${scrolled ? "pt-2.5 sm:pt-3" : "pt-3 sm:pt-4 lg:pt-5"
        }`}
    >
      <div className="w-full max-w-[960px] xl:max-w-[1020px] mx-auto px-4 sm:px-6">
        {/* ── Clean Floating Capsule Rounded Navbar ── */}
        <div
          className={`relative pointer-events-auto rounded-full transition-all duration-300 ${scrolled
              ? "bg-white/98 backdrop-blur-xl border border-slate-200/90 shadow-[0_10px_30px_-8px_rgba(16,27,73,0.12),0_2px_8px_rgba(16,27,73,0.04)] px-4 sm:px-5 lg:px-6 py-2"
              : "bg-white/95 backdrop-blur-md border border-slate-200/75 shadow-[0_8px_24px_-6px_rgba(16,27,73,0.08),0_2px_6px_rgba(16,27,73,0.03)] px-4 sm:px-5 lg:px-6 py-2"
            }`}
        >
          <div className="flex items-center justify-between gap-3 lg:gap-4">
            {/* ── Left: Official Logo (Fits cleanly inside capsule with breathing room) ── */}
            <div className="flex items-center shrink-0">
              <div
                className="flex items-center cursor-pointer transition-transform duration-200 hover:scale-[1.02] shrink-0"
                role="button"
                tabIndex={0}
                aria-label="WebMyDrive Home"
                onClick={() => {
                  if (location.pathname === "/") {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  } else {
                    navigate("/");
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (location.pathname === "/") {
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    } else {
                      navigate("/");
                    }
                  }
                }}
              >
                <WmdLogo size="header" />
              </div>
            </div>

            {/* ── Center: Desktop Navigation Links (Single-line, smooth hover pill) ── */}
            <nav
              aria-label="Primary Navigation"
              onMouseLeave={() => setHoveredNav(null)}
              className="hidden md:flex items-center gap-0.5 lg:gap-1.5 xl:gap-2"
            >
              {NAV_ITEMS.map((item) => {
                const isHovered =
                  hoveredNav === item.id ||
                  (item.hasDropdown && featuresOpen);

                if (item.hasDropdown) {
                  return (
                    <div
                      key={item.id}
                      className="relative"
                      ref={featuresRef}
                      onMouseEnter={handleFeaturesEnter}
                      onMouseLeave={handleFeaturesLeave}
                    >
                      <button
                        type="button"
                        onClick={() => setFeaturesOpen((prev) => !prev)}
                        aria-expanded={featuresOpen}
                        className={`relative z-10 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[15px] lg:text-[15.5px] xl:text-[16px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-200 bg-transparent border-0 cursor-pointer ${isHovered ? "text-[#F20B78]" : "text-[#101B49]"
                          }`}
                      >
                        {isHovered && (
                          <motion.span
                            layoutId="navbar-hover-pill"
                            transition={springTransition}
                            className="absolute inset-0 rounded-full bg-pink-50/80 -z-10"
                          />
                        )}
                        <span>{item.label}</span>
                        <ChevronDown
                          aria-hidden="true"
                          className={`w-4 h-4 transition-transform duration-200 ${featuresOpen
                              ? "rotate-180 text-[#F20B78]"
                              : "text-[#101B49]"
                            }`}
                          strokeWidth={2.3}
                        />
                      </button>

                      {/* ── Clean Features Dropdown ── */}
                      <AnimatePresence>
                        {featuresOpen && (
                          <motion.div
                            key="features-dropdown"
                            initial={{ opacity: 0, y: 8, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.98 }}
                            transition={{ duration: 0.16 }}
                            className="absolute top-full left-1/2 -translate-x-1/2 pt-3 w-80 z-50"
                          >
                            <div className="rounded-2xl bg-white p-3 shadow-[0_20px_48px_-12px_rgba(16,27,73,0.18)] border border-slate-100 ring-1 ring-black/5">
                              <div className="space-y-1">
                                {featureItems.map((feat, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => scrollToSection("features")}
                                    className="w-full flex items-start gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors text-left border-0 bg-transparent cursor-pointer"
                                  >
                                    <div
                                      className={`w-8 h-8 rounded-lg ${feat.bg} flex items-center justify-center shrink-0 mt-0.5`}
                                    >
                                      <feat.icon
                                        aria-hidden="true"
                                        className={`w-4 h-4 ${feat.color}`}
                                      />
                                    </div>
                                    <div>
                                      <div className="text-xs font-bold text-[#101B49]">
                                        {feat.title}
                                      </div>
                                      <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                                        {feat.desc}
                                      </div>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setHoveredNav(item.id)}
                    onFocus={() => setHoveredNav(item.id)}
                    onClick={() => scrollToSection(item.id)}
                    className={`relative z-10 px-3.5 py-2 rounded-full text-[15px] lg:text-[15.5px] xl:text-[16px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-200 bg-transparent border-0 cursor-pointer ${isHovered ? "text-[#F20B78]" : "text-[#101B49]"
                      }`}
                  >
                    {isHovered && (
                      <motion.span
                        layoutId="navbar-hover-pill"
                        transition={springTransition}
                        className="absolute inset-0 rounded-full bg-pink-50/80 -z-10"
                      />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* ── Right: Action Buttons (Single-line, never wraps) ── */}
            <div className="hidden md:flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="px-5 xl:px-6 rounded-full border border-[#CBD5E1] bg-white text-[#101B49] font-bold text-[14.5px] xl:text-[15.5px] whitespace-nowrap shrink-0 hover:bg-slate-50 hover:border-slate-400 transition-all cursor-pointer shadow-[0_2px_8px_rgba(16,27,73,0.04)] h-10 xl:h-11 flex items-center justify-center"
              >
                Login
              </button>

              <button
                type="button"
                onClick={scrollToPricing}
                className="group px-5 xl:px-6 rounded-full bg-gradient-to-r from-[#F20B78] via-[#9B2DEF] to-[#159DEB] text-white font-bold text-[14.5px] xl:text-[15.5px] whitespace-nowrap shrink-0 shadow-[0_6px_20px_rgba(242,11,120,0.3)] hover:shadow-[0_8px_26px_rgba(242,11,120,0.42)] hover:scale-[1.02] active:scale-[0.99] transition-all flex items-center gap-2 cursor-pointer border-0 h-10 xl:h-11 justify-center"
              >
                <span>Get Started</span>
                <ArrowRight
                  className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                  strokeWidth={2.4}
                />
              </button>
            </div>

            {/* ── Mobile Menu Button ── */}
            <button
              type="button"
              className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer border-0 bg-transparent shrink-0"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6" />
              ) : (
                <Menu className="w-6 h-6" />
              )}
            </button>
          </div>
        </div>

        {/* ── Mobile Navigation Drawer ── */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              key="mobile-menu"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="md:hidden pointer-events-auto mt-2.5 pb-4 pt-3 border border-slate-200/80 bg-white/98 backdrop-blur-xl rounded-3xl px-4 shadow-xl flex flex-col gap-1.5"
            >
              <button
                type="button"
                onClick={() => scrollToSection("how-it-works")}
                className="px-4 py-2.5 text-left text-sm font-semibold text-[#101B49] hover:bg-slate-50 rounded-full transition-colors border-0 bg-transparent cursor-pointer"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("features")}
                className="px-4 py-2.5 text-left text-sm font-semibold text-[#101B49] hover:bg-slate-50 rounded-full transition-colors border-0 bg-transparent cursor-pointer flex items-center justify-between"
              >
                <span>Features</span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={scrollToPricing}
                className="px-4 py-2.5 text-left text-sm font-semibold text-[#101B49] hover:bg-slate-50 rounded-full transition-colors border-0 bg-transparent cursor-pointer"
              >
                Pricing
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("faq")}
                className="px-4 py-2.5 text-left text-sm font-semibold text-[#101B49] hover:bg-slate-50 rounded-full transition-colors border-0 bg-transparent cursor-pointer"
              >
                FAQ
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("contact")}
                className="px-4 py-2.5 text-left text-sm font-semibold text-[#101B49] hover:bg-slate-50 rounded-full transition-colors border-0 bg-transparent cursor-pointer"
              >
                Contact
              </button>

              <div className="grid grid-cols-2 gap-2.5 mt-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate("/login");
                  }}
                  className="w-full py-2.5 rounded-full border border-slate-300 text-sm font-semibold text-[#101B49] bg-white hover:bg-slate-50 transition-colors text-center cursor-pointer"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    scrollToPricing();
                  }}
                  className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#F20B78] to-[#159DEB] text-white text-sm font-bold shadow-md text-center cursor-pointer border-0"
                >
                  Get Started →
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
