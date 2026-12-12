import { Star, Quote, CheckCircle2, Building2, Sparkles } from "lucide-react";
import { FadeUp, StaggerContainer, StaggerItem, ParallaxElement } from "@/components/animations";

interface Testimonial {
  name: string;
  role: string;
  company: string;
  city: string;
  avatarBg: string;
  initials: string;
  quote: string;
  highlight: string;
  metric: string;
}

const testimonials: Testimonial[] = [
  {
    name: "Rajesh Kothari",
    role: "Founder & Creative Director",
    company: "PixelForge Media",
    city: "Mumbai",
    avatarBg: "bg-blue-600",
    initials: "RK",
    quote:
      "Managing 40 TB of multi-camera 4K video rushes used to cost our studio a fortune in overseas dollar credit card bills. Switching to WebMyDrive saved us ₹2.4 Lakhs a year, while our editors continue using native WebMyDrive Drive without learning any new software.",
    highlight: "Massive Cost Savings",
    metric: "Saved ₹2.4L / yr",
  },
  {
    name: "Pooja Iyer",
    role: "Head of Engineering",
    company: "CloudMatrix Labs",
    city: "Bengaluru",
    avatarBg: "bg-indigo-600",
    initials: "PI",
    quote:
      "The instant GST tax invoice generator is an absolute gamechanger for our accounting department. We claim the full 18% Input Tax Credit on every subscription renewal. Uptime has been a rock-solid 100% over the last 9 months.",
    highlight: "18% GST Input Credit",
    metric: "100% Verified Uptime",
  },
  {
    name: "Vikramaditya Rathore",
    role: "Lead Colorist & Cinematographer",
    company: "CineCraft Studios",
    city: "Jaipur",
    avatarBg: "bg-emerald-600",
    initials: "VR",
    quote:
      "I deliver 50 GB to 100 GB ProRes masters to directors every single week. The direct peering upload speeds are lightning fast, and client share links with expiry dates make delivery seamless and ultra-professional.",
    highlight: "Blazing Upload Speeds",
    metric: "100 GB+ Deliveries",
  },
  {
    name: "Kavita Desai",
    role: "Managing Partner",
    company: "Desai & Co Legal Advisors",
    city: "Ahmedabad",
    avatarBg: "bg-purple-600",
    initials: "KD",
    quote:
      "When we migrated 12 TB of sensitive case files and archives, WebMyDrive's technical team guided us with zero downtime. Knowing our data is encrypted with AES-256 and backed by responsive local WhatsApp support gives us total confidence.",
    highlight: "White-Glove Support",
    metric: "Zero-Downtime Migration",
  },
];

export function Testimonials() {
  return (
    <section className="py-24 bg-gradient-to-b from-white via-slate-50/50 to-white relative overflow-hidden">
      {/* Background ambient lighting with subtle parallax */}
      <ParallaxElement speed={0.15} className="absolute top-1/3 right-1/4 w-[500px] h-[500px] bg-blue-100/20 rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <FadeUp threshold="top 85%" className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold tracking-wide uppercase shadow-sm mb-4">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>Real Customer Experiences</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight mb-5 font-display">
            Loved by high-output{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 bg-clip-text text-transparent">
              studios & teams
            </span>
          </h2>
          <p className="text-lg text-slate-600 leading-relaxed">
            Discover why creative directors, tech founders, and IT leaders rely on WebMyDrive for their high-capacity cloud workflows.
          </p>

          {/* Social Proof Rating Bar */}
          <div className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-slate-200 shadow-sm">
            <div className="flex text-amber-400">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className="w-4 h-4 fill-amber-400" />
              ))}
            </div>
            <span className="text-xs font-bold text-slate-900">4.9 / 5.0 Rating</span>
            <span className="text-slate-300">•</span>
            <span className="text-xs text-slate-500 font-medium">Over 1,200+ Verified Subscribers in India</span>
          </div>
        </FadeUp>

        {/* Testimonials Grid with Staggered Entrance */}
        <StaggerContainer
          stagger={0.1}
          threshold="top 85%"
          className="grid grid-cols-1 md:grid-cols-2 gap-6"
        >
          {testimonials.map((t, idx) => (
            <StaggerItem
              key={idx}
              className="rounded-3xl bg-white border border-slate-200/90 p-7 sm:p-8 shadow-lg shadow-slate-200/40 hover:shadow-xl hover:border-blue-300 transition-all duration-300 flex flex-col justify-between group"
            >
              <div>
                {/* Card Top: Metric Badge & Rating */}
                <div className="flex items-center justify-between gap-2 mb-6">
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700">
                    {t.metric}
                  </span>
                  <div className="flex text-amber-400">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                    ))}
                  </div>
                </div>

                {/* Quote Text */}
                <p className="text-slate-700 text-sm sm:text-base leading-relaxed mb-6 italic">
                  "{t.quote}"
                </p>
              </div>

              {/* Author Row */}
              <div className="pt-5 border-t border-slate-100 flex items-center gap-3.5">
                <div
                  className={`w-11 h-11 rounded-2xl ${t.avatarBg} text-white font-bold flex items-center justify-center text-sm shadow-md shrink-0`}
                >
                  {t.initials}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="font-bold text-slate-900 text-sm truncate">
                      {t.name}
                    </p>
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    {t.role} • <span className="font-medium text-slate-700">{t.company}</span> ({t.city})
                  </p>
                </div>
              </div>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}
