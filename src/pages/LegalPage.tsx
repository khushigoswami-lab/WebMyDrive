import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { LEGAL_DOCUMENTS, LegalDocument } from "@/lib/legal-content";
import {
  ShieldCheck,
  FileText,
  Lock,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ArrowLeft,
  Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FadeUp } from "@/components/animations";

interface LegalPageProps {
  initialDoc?: "privacy" | "terms" | "security";
}

export default function LegalPage({ initialDoc = "privacy" }: LegalPageProps) {
  const location = useLocation();
  const navigate = useNavigate();

  // Determine doc from route or prop
  const getDocKey = (): "privacy" | "terms" | "security" => {
    if (location.pathname.includes("/terms")) return "terms";
    if (location.pathname.includes("/security")) return "security";
    if (location.pathname.includes("/privacy")) return "privacy";
    return initialDoc;
  };

  const [activeKey, setActiveKey] = useState<"privacy" | "terms" | "security">(getDocKey());

  useEffect(() => {
    setActiveKey(getDocKey());
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [location.pathname]);

  const doc: LegalDocument = LEGAL_DOCUMENTS[activeKey];

  const switchDoc = (key: "privacy" | "terms" | "security") => {
    setActiveKey(key);
    navigate(`/${key}`);
    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen flex flex-col font-sans selection:bg-blue-500/20 selection:text-blue-600 bg-slate-50/60">
      <Navbar />

      <main className="flex-1 pt-28 sm:pt-32 pb-24">
        {/* Document Header */}
        <FadeUp threshold="top 95%" className="bg-white border-b border-slate-200/80 pt-8 pb-10 px-4 sm:px-6 lg:px-8 shadow-sm">
          <div className="max-w-5xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <button
                onClick={() => navigate("/")}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-500 hover:text-blue-600 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> Back to Home
              </button>

              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrint}
                  className="rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 border-slate-200 gap-1.5 h-8 px-3"
                >
                  <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                </Button>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-bold mb-4">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>{doc.badge}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight mb-3">
              {doc.title}
            </h1>

            <p className="text-slate-600 text-sm sm:text-base max-w-3xl leading-relaxed mb-6">
              {doc.subtitle}
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-500 border-t border-slate-100 pt-4">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Last Updated: {doc.lastUpdated}</span>
              </div>
              <span>•</span>
              <span>Applies to: All Customers, Teams & Distributors</span>
            </div>

            {/* Document Switcher Tabs */}
            <div className="flex items-center gap-2 pt-6 overflow-x-auto">
              <button
                onClick={() => switchDoc("privacy")}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 flex items-center gap-2 border",
                  activeKey === "privacy"
                    ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200"
                )}
              >
                <FileText className="w-4 h-4" /> Privacy Policy
              </button>

              <button
                onClick={() => switchDoc("terms")}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 flex items-center gap-2 border",
                  activeKey === "terms"
                    ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200"
                )}
              >
                <FileText className="w-4 h-4" /> Terms of Service
              </button>

              <button
                onClick={() => switchDoc("security")}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 flex items-center gap-2 border",
                  activeKey === "security"
                    ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200"
                )}
              >
                <Lock className="w-4 h-4" /> Security & Compliance
              </button>
            </div>
          </div>
        </FadeUp>

        {/* Content Section with Table of Contents Sidebar */}
        <FadeUp threshold="top 90%" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
            {/* Quick Navigation Sidebar (Desktop) */}
            <aside className="hidden lg:block lg:col-span-1">
              <div className="sticky top-28 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Contents
                </h3>
                <nav className="space-y-1 text-xs">
                  {doc.sections.map((s, idx) => (
                    <a
                      key={s.id}
                      href={`#${s.id}`}
                      className="block px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition-colors leading-snug font-medium"
                    >
                      {s.title}
                    </a>
                  ))}
                </nav>
              </div>
            </aside>

            {/* Document Body */}
            <div className="lg:col-span-3 space-y-8">
              {doc.sections.map((section) => (
                <article
                  key={section.id}
                  id={section.id}
                  className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm scroll-mt-32"
                >
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 mb-4 pb-2 border-b border-slate-100 flex items-center gap-2">
                    <span className="w-1.5 h-5 bg-blue-600 rounded-full" />
                    <span>{section.title}</span>
                  </h2>

                  <div className="space-y-3.5 text-sm text-slate-600 leading-relaxed">
                    {section.paragraphs.map((p, idx) => (
                      <p key={idx} className="whitespace-pre-line">
                        {p}
                      </p>
                    ))}

                    {section.bullets && section.bullets.length > 0 && (
                      <ul className="mt-4 space-y-2.5 pt-2">
                        {section.bullets.map((bullet, bIdx) => (
                          <li key={bIdx} className="flex items-start gap-2.5 text-slate-700">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </article>
              ))}

              {/* Bottom Support Banner */}
              <div className="bg-gradient-to-r from-blue-900 to-indigo-950 text-white rounded-2xl p-6 sm:p-8 border border-blue-800 shadow-md">
                <h3 className="text-base sm:text-lg font-bold mb-2">Have a legal or privacy inquiry?</h3>
                <p className="text-blue-200 text-xs sm:text-sm mb-4 leading-relaxed">
                  Our compliance officer and operations desk are available to answer queries regarding our terms, GST invoicing, or data protection practices.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href="mailto:support@technodoc.in"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-blue-900 font-bold text-xs sm:text-sm hover:bg-blue-50 transition-colors shadow-sm"
                  >
                    Contact Legal Desk (support@technodoc.in)
                  </a>
                  <a
                    href="tel:+919825027360"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-blue-800/60 text-white border border-blue-600/40 text-xs sm:text-sm font-semibold hover:bg-blue-800 transition-colors"
                  >
                    +91 98250 27360
                  </a>
                </div>
              </div>
            </div>
          </div>
        </FadeUp>
      </main>

      <Footer />
    </div>
  );
}
