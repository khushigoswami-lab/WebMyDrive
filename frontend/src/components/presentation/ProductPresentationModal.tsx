import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Sparkles, Layers, UserCheck, ShieldCheck, Zap,
  Key, AtSign, ArrowRightLeft, UserX, RefreshCw,
  CreditCard, Award, ExternalLink, ChevronRight, CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_DOMAIN } from "@/lib/api-config";


interface ProductPresentationModalProps {
  open: boolean;
  onClose: () => void;
}

type TabType = "overview" | "webservices" | "provisioning" | "distributors" | "security";

export default function ProductPresentationModal({ open, onClose }: ProductPresentationModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>("overview");

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md p-4 sm:p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        className="bg-card rounded-2xl shadow-2xl border border-border w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border bg-gradient-to-r from-primary/10 via-surface-2 to-surface-2 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shadow-md shadow-primary/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                WebMyDrive System & Web Services Architecture
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Automated Google Workspace Cloud Resale & User Management Platform
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-muted-foreground hover:text-foreground rounded-xl hover:bg-surface-3 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-6 border-b border-border bg-surface-2/60 shrink-0 overflow-x-auto py-2">
          {[
            { id: "overview", label: "Overview & Stack", icon: Layers },
            { id: "webservices", label: "Web Services & IDs", icon: UserCheck },
            { id: "provisioning", label: "Automated Provisioning", icon: Zap },
            { id: "distributors", label: "Reseller & Distributor", icon: Award },
            { id: "security", label: "Security & Permissions", icon: ShieldCheck },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as TabType)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  active
                    ? "bg-primary text-white shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-surface-3"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {activeTab === "overview" && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="p-5 rounded-2xl bg-gradient-to-br from-primary/10 via-primary/5 to-transparent border border-primary/20 space-y-2">
                <span className="text-xs font-bold text-primary uppercase tracking-wider">What is WebMyDrive?</span>
                <h3 className="text-lg font-bold text-foreground">
                  Enterprise-grade Cloud Storage & Google Workspace Management Engine
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  WebMyDrive acts as an automated bridge between end-customers, reseller partners, and Google Workspace cloud infrastructure.
                  It powers subscription lifecycle, automated account generation, storage provisioning, billing, and complete user identity management.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-surface-2 border border-border space-y-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold text-xs">
                    UI
                  </div>
                  <h4 className="text-sm font-bold text-foreground">React Frontend</h4>
                  <p className="text-xs text-muted-foreground">
                    Modern Vite SPA built with TypeScript, Tailwind CSS, Radix UI (shadcn), and Framer Motion for responsive experiences.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-surface-2 border border-border space-y-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold text-xs">
                    API
                  </div>
                  <h4 className="text-sm font-bold text-foreground">PHP REST Backend</h4>
                  <p className="text-xs text-muted-foreground">
                    High-performance PHP API with JWT role-based authentication, rate limiting, and safe database abstraction.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-surface-2 border border-border space-y-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold text-xs">
                    GWS
                  </div>
                  <h4 className="text-sm font-bold text-foreground">Google Workspace SDK</h4>
                  <p className="text-xs text-muted-foreground">
                    Direct integration via Google Admin SDK & Drive API for live user provisioning, storage inspection, and OU routing.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "webservices" && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="border-b border-border pb-3">
                <h3 className="text-base font-bold text-foreground">User Management & Web Services Capabilities</h3>
                <p className="text-xs text-muted-foreground">Full support for all administrative account operations</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                  <div className="flex items-center gap-2 text-primary font-bold text-sm">
                    <ArrowRightLeft className="w-4 h-4" /> Rename ID & Domain Change
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Seamlessly renames the primary login address in the database and updates Google Workspace primary email. Automatically preserves the previous address as an alias so no emails bounce.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                  <div className="flex items-center gap-2 text-emerald-600 font-bold text-sm">
                    <Key className="w-4 h-4" /> Password Management & Reset
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Supports direct admin password assignment with bcrypt hashing, one-time security link generation (24h expiry), and Google Workspace password synchronization.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                  <div className="flex items-center gap-2 text-blue-600 font-bold text-sm">
                    <AtSign className="w-4 h-4" /> Aliases & Alternative Emails
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Full CRUD for email aliases using Google Directory API: create new alias, edit/replace alias, delete alias, and export all account aliases to CSV with one click.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                  <div className="flex items-center gap-2 text-amber-600 font-bold text-sm">
                    <UserX className="w-4 h-4" /> Suspend & Unsuspend / Restore
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Instant suspension blocks portal login, marks workspace status, and suspends the user in Google Workspace. Restore immediately re-enables all services safely.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                  <div className="flex items-center gap-2 text-red-600 font-bold text-sm">
                    <ShieldCheck className="w-4 h-4" /> 30-Day Soft Deletion & Reactivation
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Guards against accidental data loss: accounts enter a 30-day grace period with scheduled hard-delete. Can be reactivated anytime by admin or customer payment link.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-card border border-border space-y-2">
                  <div className="flex items-center gap-2 text-purple-600 font-bold text-sm">
                    <RefreshCw className="w-4 h-4" /> Profile & Recovery Updating
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Update user First Name, Last Name, Mobile Phone, and Recovery Email/Phone. Changes automatically sync to Google Workspace for account recovery.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "provisioning" && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="border-b border-border pb-3">
                <h3 className="text-base font-bold text-foreground">End-to-End Automated Provisioning Lifecycle</h3>
                <p className="text-xs text-muted-foreground">From checkout click to ready-to-use Google Workspace inbox</p>
              </div>

              <div className="space-y-3">
                {[
                  {
                    step: "1",
                    title: "Plan Selection & ID Choice",
                    desc: "Customer selects storage tier (e.g. 500GB Basic, 2TB Pro, 5TB Enterprise) and inputs desired @{APP_DOMAIN} or custom domain username.",
                  },
                  {
                    step: "2",
                    title: "Automated Payment Verification",
                    desc: "Payment processed via Zoho Payments / Razorpay. Backend receives HMAC-SHA256 verified webhook callback with transaction proof.",
                  },
                  {
                    step: "3",
                    title: "Google Workspace User Creation",
                    desc: "Google Admin SDK provisions user account, assigns storage quota, moves user into designated Organizational Unit (OU), and generates secure temporary credentials.",
                  },
                  {
                    step: "4",
                    title: "Automated GST Invoicing & Welcome Dispatch",
                    desc: "Zoho Books automatically creates and emails tax-compliant GST invoice. Server dispatches welcome email with sign-in instructions.",
                  },
                ].map((s) => (
                  <div key={s.step} className="flex items-start gap-4 p-4 rounded-xl bg-surface-2 border border-border">
                    <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {s.step}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-foreground">{s.title}</h4>
                      <p className="text-xs text-muted-foreground mt-1">{s.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === "distributors" && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="border-b border-border pb-3">
                <h3 className="text-base font-bold text-foreground">Multi-Tier Reseller & Distributor Network</h3>
                <p className="text-xs text-muted-foreground">Affiliate tracking, commissions, KYC verification, and digital wallet</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-surface-2 border border-border space-y-2">
                  <span className="text-xs font-bold text-yellow-600 bg-yellow-500/10 px-2 py-0.5 rounded">Starter Tier</span>
                  <h4 className="text-sm font-bold text-foreground">10% Commission</h4>
                  <p className="text-xs text-muted-foreground">
                    Initial reseller tier on sign-up. Basic commission earned on every customer purchase using referral code or link.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-surface-2 border border-border space-y-2">
                  <span className="text-xs font-bold text-slate-400 bg-slate-500/10 px-2 py-0.5 rounded">Silver Tier</span>
                  <h4 className="text-sm font-bold text-foreground">15% Commission</h4>
                  <p className="text-xs text-muted-foreground">
                    Automatic tier upgrade once revenue targets are reached. Includes custom promo code assignment and priority payouts.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-surface-2 border border-border space-y-2">
                  <span className="text-xs font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded">Gold Tier</span>
                  <h4 className="text-sm font-bold text-foreground">20% Commission</h4>
                  <p className="text-xs text-muted-foreground">
                    Top reseller tier with maximum margin, custom discount controls, and dedicated distributor account manager.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "security" && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="border-b border-border pb-3">
                <h3 className="text-base font-bold text-foreground">Security Architecture & Role Permissions</h3>
                <p className="text-xs text-muted-foreground">Role-based access control, encryption, and complete audit logging</p>
              </div>

              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-surface-2 border border-border flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-foreground">JWT Role Isolation</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Strict token segregation between SUPERADMIN, ADMIN, DISTRIBUTOR, and USER roles. Distributor tokens use negative ID space for isolation.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-surface-2 border border-border flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-foreground">Complete System Audit Trail</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Every administrative action (ID rename, password reset, alias modification, suspension, wallet adjustment) is recorded in the AuditLog table with IP and actor details.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-surface-2 border border-border flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-foreground">Credentials Isolation</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Google Service Account JSON keys and database credentials reside outside the public web root in private directories.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border bg-surface-2/40 flex items-center justify-between shrink-0">
          <p className="text-xs text-muted-foreground">
            WebMyDrive · Cloud Storage & Google Workspace Management Platform
          </p>
          <Button onClick={onClose} className="bg-primary hover:bg-primary/90 text-white text-xs">
            Close Presentation
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
