import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ShieldCheck,
  HardDrive,
  CheckCircle2,
  FolderOpen,
  Image,
  Film,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Heart,
  Mail,
  Video,
  FileText,
  FileSpreadsheet,
  Presentation,
  Calendar,
  Contact,
  ArrowRightLeft,
  Star,
  Trash2,
  Clock,
  Users2,
  ExternalLink,
  RefreshCw,
  LayoutDashboard,
  Package,
  Users,
  CreditCard,
  History,
  Settings,
  Baby,
  AlertCircle,
  Volume2,
  Gem,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { WmdLogo } from "@/components/WmdLogo";

// ── Photos App Icon ────────────────────────────────────────────────────────
function PhotosAppIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 12C12 8.686 9.314 6 6 6C6 9.314 8.686 12 12 12Z" fill="#EA4335" />
      <path d="M12 12C15.314 12 18 9.314 18 6C18 9.314 15.314 12 12 12Z" fill="#FBBC04" />
      <path d="M12 12C12 15.314 14.686 18 18 18C18 14.686 15.314 12 12 12Z" fill="#34A853" />
      <path d="M12 12C8.686 12 6 14.686 6 18C6 14.686 8.686 12 12 12Z" fill="#4285F4" />
    </svg>
  );
}

// ── Real WebMyDrive Workspace Apps ──────────────────────────────────────────
const REAL_WORKSPACE_APPS = [
  { label: "Cloud Drive", desc: "Cloud storage", icon: FolderOpen, color: "text-blue-600", bgColor: "bg-blue-50 dark:bg-blue-950/50", border: "border-blue-200 dark:border-blue-900" },
  { label: "Gmail", desc: "Business email", icon: Mail, color: "text-red-500", bgColor: "bg-red-50 dark:bg-red-950/50", border: "border-red-200 dark:border-red-900" },
  { label: "Photos", desc: "Photos & memories", icon: Image, color: "text-rose-500", bgColor: "bg-rose-50 dark:bg-rose-950/50", border: "border-rose-200 dark:border-rose-900" },
  { label: "Meet", desc: "Video calls", icon: Video, color: "text-emerald-600", bgColor: "bg-emerald-50 dark:bg-emerald-950/50", border: "border-emerald-200 dark:border-emerald-900" },
  { label: "Docs", desc: "Word documents", icon: FileText, color: "text-blue-600", bgColor: "bg-blue-50 dark:bg-blue-950/50", border: "border-blue-200 dark:border-blue-900" },
  { label: "Sheets", desc: "Spreadsheets", icon: FileSpreadsheet, color: "text-emerald-500", bgColor: "bg-emerald-50 dark:bg-emerald-950/50", border: "border-emerald-200 dark:border-emerald-900" },
  { label: "Slides", desc: "Presentations", icon: Presentation, color: "text-amber-500", bgColor: "bg-amber-50 dark:bg-amber-950/50", border: "border-amber-200 dark:border-amber-900" },
  { label: "Calendar", desc: "Schedule & events", icon: Calendar, color: "text-purple-500", bgColor: "bg-purple-50 dark:bg-purple-950/50", border: "border-purple-200 dark:border-purple-900" },
  { label: "Contacts", desc: "Address book", icon: Contact, color: "text-cyan-600", bgColor: "bg-cyan-50 dark:bg-cyan-950/50", border: "border-cyan-200 dark:border-cyan-900" },
];

const REAL_DRIVE_SHORTCUTS = [
  { label: "Recent Files", desc: "Jump straight to your latest uploads", icon: Clock },
  { label: "Shared with Me", desc: "Files and folders shared by colleagues", icon: Users2 },
  { label: "Starred", desc: "Important starred assets and projects", icon: Star },
  { label: "Trash Management", desc: "Recover or clean up deleted files", icon: Trash2 },
];

// ── Hero Slide View Items (Deep Emotional Connection & Real Life Stories) ──────────
const HERO_SLIDES = [
  {
    id: "child-memories",
    badgeIcon: Heart,
    badgeText: "Cherished Moments That Pass Too Fast",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60",
    gradientColor: "from-rose-500 via-pink-600 to-purple-600",
    headlinePart1: "Do you ever miss",
    headlineGradient: "your child's little years?",
    description:
      "Tiny steps, messy birthdays, and bedtime giggles pass in the blink of an eye. Keep every precious milestone safely preserved in 100% original crystal clarity.",
    vignette: {
      type: "polaroid",
      tag: "Baby's First Steps & Birthday Smiles",
      stat1: "1,420 Photos",
      stat2: "86 4K Videos",
      badge: "Original 4K · 0% Compressed",
      borderColor: "border-rose-200/90 dark:border-rose-900/60",
      bgColor: "bg-gradient-to-r from-rose-50/90 via-pink-50/60 to-amber-50/70 dark:from-rose-950/40 dark:via-pink-950/20 dark:to-slate-900",
    },
    quote: "Storage is cheap. Recreating a lost childhood moment is impossible.",
    ctaText: "Preserve Childhood Memories",
    secondaryCtaText: "View 500GB - 50TB Plans",
    secondaryAction: "pricing",
  },
  {
    id: "storage-panic",
    badgeIcon: AlertCircle,
    badgeText: "The Moment Every Camera Freezes",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60",
    gradientColor: "from-amber-500 via-orange-600 to-rose-600",
    headlinePart1: "Which memory will you delete",
    headlineGradient: "to make room today?",
    description:
      "Never miss blowing out birthday candles or a surprise reunion. Keep 500 GB to 50 TB ready so you never have to delete yesterday's memories just to capture today's.",
    vignette: {
      type: "alert_solution",
      tag: "The Birthday Candle Dilemma",
      alertText: "Cannot Take Photo · Storage Almost Full",
      solutionText: "WebMyDrive Cloud: 500 GB to 50 TB Active",
      badge: "100% Moments Captured · 0 Memories Sacrificed",
      borderColor: "border-amber-200/90 dark:border-amber-900/60",
      bgColor: "bg-gradient-to-r from-amber-50/90 via-orange-50/60 to-rose-50/70 dark:from-amber-950/40 dark:via-orange-950/20 dark:to-slate-900",
    },
    quote: "Never sacrifice yesterday's memories just to capture today's.",
    ctaText: "End Storage Panic Forever",
    secondaryCtaText: "Explore Cloud Plans",
    secondaryAction: "pricing",
  },
  {
    id: "parents-family",
    badgeIcon: Users,
    badgeText: "The Voices You Never Want to Forget",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900/60",
    gradientColor: "from-indigo-600 via-blue-600 to-sky-600",
    headlinePart1: "Years from now, their voice & smile",
    headlineGradient: "will mean everything to you.",
    description:
      "Old voice notes from mom, dinner-table laughter, and festival celebrations become priceless with time. Give them a forever cloud vault that never fades.",
    vignette: {
      type: "audio_note",
      tag: "Family Heritage & Voice Archives",
      stat1: "Mom & Dad's 30th Anniversary Message",
      stat2: "Diwali Family Dinner (4K)",
      badge: "Encrypted Cloud Vault · Safe for Generations",
      borderColor: "border-indigo-200/90 dark:border-indigo-900/60",
      bgColor: "bg-gradient-to-r from-indigo-50/90 via-blue-50/60 to-sky-50/70 dark:from-indigo-950/40 dark:via-blue-950/20 dark:to-slate-900",
    },
    quote: "A 5-second video of your parents laughing is worth more than any hard drive.",
    ctaText: "Safeguard Family Treasures",
    secondaryCtaText: "How WebMyDrive Works",
    secondaryAction: "how-it-works",
  },
  {
    id: "weddings-milestones",
    badgeIcon: Gem,
    badgeText: "Days That Only Happen Once in a Lifetime",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60",
    gradientColor: "from-amber-500 via-rose-600 to-purple-600",
    headlinePart1: "The day you married your best friend",
    headlineGradient: "only happens once in a lifetime.",
    description:
      "Store full 4K wedding films and thousands of high-res photos safe and untouched for the next 50 years — ready for your silver and golden anniversaries.",
    vignette: {
      type: "wedding_vault",
      tag: "Wedding Ceremony & Reception 4K Master",
      stat1: "1,250 RAW Uncompressed Photos",
      stat2: "4K 60fps Master Film (84.5 GB)",
      badge: "Permanent Cloud Vault · Ready for your 50th Anniversary",
      borderColor: "border-rose-200/90 dark:border-rose-900/60",
      bgColor: "bg-gradient-to-r from-rose-50/90 via-amber-50/60 to-purple-50/70 dark:from-rose-950/40 dark:via-amber-950/20 dark:to-slate-900",
    },
    quote: "True love is timeless. Your wedding memories deserve to be too.",
    ctaText: "Protect Wedding Memories",
    secondaryCtaText: "Get Started Now",
    secondaryAction: "pricing",
  },
];

export function Hero() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [activePortalTab, setActivePortalTab] = useState<"apps" | "shortcuts">("apps");

  // Auto-advance slide view every 5.5 seconds when not hovering
  useEffect(() => {
    if (isHovered) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [isHovered]);

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  const slide = HERO_SLIDES[currentSlide];

  return (
    <section className="relative pt-32 pb-10 sm:pt-36 md:pt-40 md:pb-12 lg:pt-44 overflow-hidden bg-gradient-to-b from-slate-50 via-white to-rose-50/20 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      {/* Background Lighting Meshes with Warm Sunset & Sky Aura */}
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-tr from-rose-500/10 via-amber-400/15 to-blue-500/15 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-1/4 -left-48 w-96 h-96 bg-rose-400/15 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-1/3 -right-48 w-96 h-96 bg-sky-500/15 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Grid pattern overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f01a_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f01a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* ── Slide View: Replaces Massive Static Text Here (User Request) ── */}
        <div
          className="text-center max-w-3xl mx-auto flex flex-col items-center mb-8 md:mb-10 relative"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Subtle Carousel Navigation Buttons (Left/Right) for Desktop */}
          <button
            onClick={prevSlide}
            aria-label="Previous slide"
            className="hidden lg:flex absolute -left-10 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:scale-105 shadow-2xs transition-all z-20 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={nextSlide}
            aria-label="Next slide"
            className="hidden lg:flex absolute -right-10 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:scale-105 shadow-2xs transition-all z-20 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* Animated Slide Content */}
          <div className="w-full min-h-[290px] sm:min-h-[260px] flex flex-col items-center justify-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={slide.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="flex flex-col items-center w-full"
              >
                {/* Announcement / Emotional Badge */}
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border shadow-2xs mb-3 cursor-pointer group transition-all backdrop-blur-md ${slide.badgeColor}`}
                  onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
                >
                  <slide.badgeIcon className="w-3 h-3 fill-current" />
                  <span className="text-xs font-semibold">{slide.badgeText}</span>
                  <span className="opacity-75 group-hover:translate-x-0.5 transition-transform text-xs">→</span>
                </div>

                {/* Main Headline */}
                <h1 className="text-2xl sm:text-4xl lg:text-[40px] font-extrabold leading-[1.2] mb-2.5 tracking-tight text-slate-900 dark:text-white max-w-2xl">
                  {slide.headlinePart1} <br className="hidden sm:inline" />
                  <span className={`bg-gradient-to-r ${slide.gradientColor} bg-clip-text text-transparent`}>
                    {slide.headlineGradient}
                  </span>
                </h1>

                {/* Subtitle */}
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mb-3 max-w-xl mx-auto leading-relaxed">
                  {slide.description}
                </p>

                {/* Distinct Visual Memory Vignette Card */}
                <div className={`w-full max-w-md sm:max-w-lg mx-auto mb-2.5 p-2 sm:p-2.5 rounded-xl border ${slide.vignette.borderColor} ${slide.vignette.bgColor} backdrop-blur-md shadow-2xs transition-all`}>
                  {slide.vignette.type === "polaroid" && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-300/40">
                          <Baby className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{slide.vignette.tag}</span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold">
                              Original 4K
                            </span>
                          </p>
                          <p className="text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            {slide.vignette.stat1} · {slide.vignette.stat2} · Never Compressed
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-rose-700 dark:text-rose-300 bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-lg border border-rose-200/60 dark:border-rose-900/50 shrink-0">
                        <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                        <span>Safe Forever</span>
                      </div>
                    </div>
                  )}

                  {slide.vignette.type === "alert_solution" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                      <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-400/30 flex items-center gap-2">
                        <span className="text-xs">⚠️</span>
                        <div className="min-w-0">
                          <p className="text-[9px] font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wider">Phone Alert</p>
                          <p className="text-[11px] font-semibold text-rose-950 dark:text-rose-200 truncate">Cannot Take Photo · Storage Full</p>
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-400/40 flex items-center gap-2">
                        <span className="text-xs">✨</span>
                        <div className="min-w-0">
                          <p className="text-[9px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">With WebMyDrive</p>
                          <p className="text-[11px] font-semibold text-emerald-950 dark:text-emerald-200 truncate">500 GB - 50 TB · 0 Sacrificed</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {slide.vignette.type === "audio_note" && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-300/40">
                          <Volume2 className="w-4 h-4 animate-pulse" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {slide.vignette.stat1}
                          </p>
                          <p className="text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            {slide.vignette.stat2} · Heritage Vault
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-lg border border-indigo-200/60 dark:border-indigo-900/50 shrink-0">
                        <ShieldCheck className="w-3 h-3 text-indigo-600" />
                        <span>Priceless Heritage</span>
                      </div>
                    </div>
                  )}

                  {slide.vignette.type === "wedding_vault" && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-300/40">
                          <Gem className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {slide.vignette.tag}
                          </p>
                          <p className="text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            {slide.vignette.stat1} · {slide.vignette.stat2}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-rose-700 dark:text-rose-300 bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-lg border border-rose-200/60 dark:border-rose-900/50 shrink-0">
                        <Sparkles className="w-3 h-3 text-amber-500" />
                        <span>50-Year Vault</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Emotional Callout Quote */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-400/25 text-amber-950 dark:text-amber-200 text-[11px] sm:text-xs font-medium italic mb-3.5">
                  <span>💬</span>
                  <span>"{slide.quote}"</span>
                </div>

                {/* CTA Group */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                  <Button
                    size="sm"
                    className={`w-full sm:w-auto h-9 sm:h-10 px-5 rounded-xl bg-gradient-to-r ${slide.gradientColor} text-white font-bold text-xs sm:text-sm shadow-xs hover:scale-[1.01] transition-all flex items-center justify-center gap-1.5 group cursor-pointer`}
                    onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
                  >
                    <span>{slide.ctaText}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full sm:w-auto h-9 sm:h-10 px-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md text-slate-800 dark:text-slate-200 font-bold text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                    onClick={() => {
                      const targetId = slide.secondaryAction || "pricing";
                      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    {slide.secondaryCtaText}
                  </Button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Slide Indicator Bar & Mobile Nav Controls */}
          <div className="flex items-center justify-center gap-3 mt-4 sm:mt-5">
            <button
              onClick={prevSlide}
              aria-label="Previous slide"
              className="lg:hidden w-7 h-7 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300 shadow-2xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {/* Dots */}
            <div className="flex items-center gap-1.5">
              {HERO_SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentSlide(idx)}
                  aria-label={`Jump to slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    currentSlide === idx
                      ? "w-6 bg-blue-600 dark:bg-blue-400 shadow-2xs"
                      : "w-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300"
                  }`}
                />
              ))}
            </div>

            <button
              onClick={nextSlide}
              aria-label="Next slide"
              className="lg:hidden w-7 h-7 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300 shadow-2xs"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* ── Real WebMyDrive User Portal Dashboard View (Point 5) ── */}
        <div className="relative max-w-5xl mx-auto">
          {/* Ambient Glow behind the Browser */}
          <div className="absolute -inset-1 bg-gradient-to-r from-blue-600/20 via-sky-500/20 to-indigo-600/20 rounded-3xl blur-2xl pointer-events-none -z-10" />

          {/* Mock Browser Container */}
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.12)] overflow-hidden">
            {/* Top Browser Bar */}
            <div className="px-4 py-3 bg-slate-100/80 dark:bg-slate-900/80 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-400 inline-block" />
                <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" />
                <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block" />
                <div className="ml-3 px-3 py-1 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60 text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5 hidden sm:flex">
                  <span className="text-emerald-500">🔒</span>
                  <span>test.webmydrive.com/user/dashboard</span>
                </div>
              </div>

              {/* Status pill */}
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Portal View · Workspace Active</span>
              </div>
            </div>

            {/* Portal Body with Real Sidebar and Real Dashboard */}
            <div className="grid grid-cols-1 md:grid-cols-4 min-h-[460px]">
              {/* Left Real Portal Sidebar */}
              <div className="hidden md:flex flex-col justify-between p-4 bg-slate-50/70 dark:bg-slate-900/40 border-r border-slate-200/70 dark:border-slate-800/70">
                <div className="space-y-4">
                  {/* Brand inside portal */}
                  <div className="px-2 py-1">
                    <WmdLogo size="sm" />
                  </div>

                  {/* Nav items matching real portal */}
                  <div className="space-y-1">
                    {[
                      { label: "Dashboard", icon: LayoutDashboard, active: true },
                      { label: "Plans", icon: Package, active: false },
                      { label: "Referrals", icon: Users, active: false },
                      { label: "Billing", icon: CreditCard, active: false },
                      { label: "Audit Logs", icon: History, active: false },
                      { label: "Settings", icon: Settings, active: false },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-default ${
                          item.active
                            ? "bg-blue-600 text-white shadow-sm shadow-blue-500/30"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <item.icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* User Profile Pill at bottom of sidebar */}
                <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5 shadow-xs">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    RS
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">Rahul Sharma</p>
                    <p className="text-[10px] text-slate-500 truncate">rahul@webmydrive.com</p>
                  </div>
                </div>
              </div>

              {/* Main Dashboard Workspace Content */}
              <div className="md:col-span-3 p-4 sm:p-6 flex flex-col justify-between space-y-5 bg-white/50 dark:bg-slate-950/50">
                {/* User Greeting & Plan Banner */}
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-sky-50/80 dark:from-blue-950/30 dark:via-indigo-950/20 dark:to-sky-950/30 border border-blue-200/60 dark:border-blue-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Welcome back, Rahul</span>
                      <span className="text-base">👋</span>
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Workspace: <strong className="text-slate-800 dark:text-slate-200">rahul@webmydrive.com</strong> · Plan:{" "}
                      <span className="text-blue-600 dark:text-blue-400 font-semibold">1 TB Cloud Workspace</span> · Status:{" "}
                      <span className="text-emerald-600 font-semibold">Active</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 shadow-2xs">
                      <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                      <span>Refresh (1/3)</span>
                    </div>
                  </div>
                </div>

                {/* 3 Real User Stats Cards (Storage, 2FA, Migration) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Storage Used Card */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-500">Storage Used</span>
                      <HardDrive className="w-4 h-4 text-rose-500" />
                    </div>
                    <div className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                      342.80 GB
                    </div>
                    {/* Progress Bar */}
                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden mb-2">
                      <div className="bg-gradient-to-r from-rose-500 via-pink-500 to-blue-500 h-full w-[34.2%] rounded-full" />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>of 1.00 TB (34.2%)</span>
                      <span className="text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer">
                        Drive Quota <ExternalLink className="w-2.5 h-2.5" />
                      </span>
                    </div>
                  </div>

                  {/* 2-Step Verification Card */}
                  <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-300/60 dark:border-emerald-800/40 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">2-Step Verification</span>
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                      Protected
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                      2-Step Verification is active. Backup codes & security keys configured.
                    </p>
                  </div>

                  {/* Link / Migrate Account Card */}
                  <div
                    onClick={() => document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" })}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs cursor-pointer hover:border-blue-400 transition-colors"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-500">Link Your Account</span>
                      <ArrowRightLeft className="w-4 h-4 text-blue-600" />
                    </div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white mb-1">
                      Link or Migrate Account?
                    </p>
                    <p className="text-[11px] text-blue-600 hover:underline flex items-center gap-1">
                      Contact Support <ArrowRight className="w-2.5 h-2.5" />
                    </p>
                  </div>
                </div>

                {/* Workspace Apps & Drive Quick Access View */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                  {/* View Tabs */}
                  <div className="flex items-center justify-between mb-3 border-b border-slate-200/70 dark:border-slate-800 pb-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setActivePortalTab("apps")}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          activePortalTab === "apps"
                            ? "bg-blue-600 text-white"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
                        }`}
                      >
                        Workspace Apps (9)
                      </button>
                      <button
                        onClick={() => setActivePortalTab("shortcuts")}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          activePortalTab === "shortcuts"
                            ? "bg-blue-600 text-white"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/60"
                        }`}
                      >
                        Drive Quick Shortcuts
                      </button>
                    </div>

                    <span className="text-[11px] font-semibold text-slate-400 hidden sm:inline">
                      Integrated Cloud Suite
                    </span>
                  </div>

                  {activePortalTab === "apps" ? (
                    <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-3 gap-2.5">
                      {REAL_WORKSPACE_APPS.map((app) => (
                        <div
                          key={app.label}
                          className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 flex flex-col items-center justify-center text-center shadow-2xs hover:border-blue-300 transition-all cursor-default"
                        >
                          <div className={`w-8 h-8 rounded-lg ${app.bgColor} ${app.border} border flex items-center justify-center mb-1.5`}>
                            <app.icon className={`w-4 h-4 ${app.color}`} />
                          </div>
                          <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate w-full">
                            {app.label}
                          </p>
                          <p className="text-[9px] text-slate-500 truncate w-full">{app.desc}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {REAL_DRIVE_SHORTCUTS.map((item) => (
                        <div
                          key={item.label}
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 flex items-center gap-3 shadow-2xs hover:border-blue-300 transition-all cursor-default"
                        >
                          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0">
                            <item.icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.label}</p>
                            <p className="text-[10px] text-slate-500 truncate">{item.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Bottom Trust Line inside Card */}
                <div className="p-3 rounded-xl bg-gradient-to-r from-blue-500/10 via-sky-500/10 to-indigo-500/10 border border-blue-200/60 dark:border-blue-900/40 flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="font-semibold text-[11px] sm:text-xs">
                      Enterprise Cloud Infrastructure · Dedicated Storage Space
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 hidden sm:inline">Self-Service Portal</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}