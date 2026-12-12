import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  XCircle,
  Lock,
  Upload,
  Loader2,
  Check,
  Wallet,
  Building2,
  FileText,
  UserCheck,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getApiUrl } from "@/lib/api";
import { APP_DOMAIN } from "@/lib/api-config";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { FadeUp } from "@/components/animations";

type Eligibility =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "ok"; planName?: string; storage?: number }
  | { status: "blocked"; reason: "no_account" | "no_plan" | "plan_too_small" | "invalid_email"; planName?: string };

export default function ResellPage() {
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, []);

  const [accountEmail, setAccountEmail] = useState("");
  const [elig, setElig] = useState<Eligibility>({ status: "idle" });
  const [f, setF] = useState({
    firstName: "",
    lastName: "",
    whatsapp: "",
    recoveryEmail: "",
    companyName: "",
    entityType: "INDIVIDUAL",
    gstin: "",
    panNumber: "",
    aadharNumber: "",
    addressLine1: "",
    addressLine2: "",
    area: "",
    city: "",
    state: "",
    teamSize: "1-5",
    accountantName: "",
    accountantPhone: "",
    accountantEmail: "",
    bankAccountHolder: "",
    bankName: "",
    bankAccountNumber: "",
    bankAccountNumberConfirm: "",
    bankIfscCode: "",
    bankAccountType: "SAVINGS",
    upiId: "",
  });
  const [isGstRegistered, setIsGstRegistered] = useState(false);
  const [panFile, setPanFile] = useState<File | null>(null);
  const [aadharFile, setAadharFile] = useState<File | null>(null);
  const [gstFile, setGstFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function checkEligibility() {
    const raw = accountEmail.trim().toLowerCase();
    if (!raw) return;
    const email = raw.includes("@") ? raw : `${raw}@${APP_DOMAIN}`;
    setElig({ status: "checking" });
    try {
      const res = await fetch(getApiUrl(`/distributor/check-eligibility?email=${encodeURIComponent(email)}`));
      const data = await res.json();
      if (data.eligible) setElig({ status: "ok", planName: data.planName, storage: data.storage });
      else setElig({ status: "blocked", reason: data.reason, planName: data.planName });
    } catch {
      setElig({ status: "blocked", reason: "no_account" });
    }
  }

  const gateOk = elig.status === "ok";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!gateOk) {
      toast.error("Please verify your WebMyDrive account first.");
      return;
    }
    if (!panFile || !aadharFile) {
      toast.error("PAN and Aadhar document uploads are required.");
      return;
    }
    if (panFile.size > 5 * 1024 * 1024 || aadharFile.size > 5 * 1024 * 1024) {
      toast.error("Each document must be 5 MB or less.");
      return;
    }
    if (isGstRegistered) {
      const gstin = f.gstin.trim().toUpperCase();
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
        toast.error("Please enter a valid GSTIN (e.g. 27AAPFU0939F1ZV).");
        return;
      }
      if (!gstFile) {
        toast.error("GST certificate upload is required when GST registered.");
        return;
      }
      if (gstFile.size > 5 * 1024 * 1024) {
        toast.error("GST certificate must be 5 MB or less.");
        return;
      }
    }
    if (f.bankAccountNumber !== f.bankAccountNumberConfirm) {
      toast.error("Account numbers do not match.");
      return;
    }
    const ifscPattern = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    if (!ifscPattern.test(f.bankIfscCode.toUpperCase())) {
      toast.error("Please enter a valid IFSC code (e.g. HDFC0001234).");
      return;
    }
    setIsSubmitting(true);
    try {
      const fd = new FormData();
      const rawAcc = accountEmail.trim().toLowerCase();
      fd.append("accountEmail", rawAcc.includes("@") ? rawAcc : `${rawAcc}@${APP_DOMAIN}`);
      Object.entries(f).forEach(([k, v]) => {
        if (k === "bankAccountNumberConfirm") return;
        if (k === "bankIfscCode") {
          fd.append(k, v.toUpperCase());
          return;
        }
        if (k === "gstin") {
          fd.append(k, isGstRegistered ? v.trim().toUpperCase() : "");
          return;
        }
        fd.append(k, v);
      });
      fd.append("panFile", panFile);
      fd.append("aadharFile", aadharFile);
      if (isGstRegistered && gstFile) fd.append("gstFile", gstFile);
      const res = await fetch(getApiUrl("/distributor/apply"), { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Submission failed");
      setSubmitted(true);
      window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
    } catch (err: any) {
      toast.error(err.message || "Submission failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col font-sans selection:bg-[#F20B78]/20 selection:text-[#F20B78] bg-transparent overflow-x-hidden">
      {/* ── Brand Hero Background Image Layer ── */}
      <div className="fixed inset-0 pointer-events-none select-none z-0 overflow-hidden">
        <img
          src="/hero_background.png"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-bottom"
          loading="eager"
        />
        {/* Vibrant Ambient Glow Meshes matching theme */}
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[1100px] h-[500px] bg-gradient-to-tr from-blue-400/25 via-sky-300/30 to-indigo-400/25 rounded-full blur-3xl" />
        <div className="absolute top-1/4 -left-32 w-96 h-96 bg-pink-400/25 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -right-32 w-96 h-96 bg-cyan-400/25 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-rose-400/25 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-blue-500/25 rounded-full blur-3xl" />
        {/* Tech grid pattern overlay */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f030_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f030_1px,transparent_1px)] bg-[size:4rem_4rem]" />
      </div>

      <Navbar />

      <main className="relative z-10 flex-1 pt-28 sm:pt-32 pb-24">
        {/* Form Container or Success View */}
        <section className="max-w-3xl mx-auto px-4 sm:px-6">
          {submitted ? (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-3xl p-8 sm:p-12 border border-slate-200/90 shadow-lg text-center"
            >
              <div className="w-16 h-16 bg-emerald-500/10 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <Check className="w-9 h-9" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-3">
                Distributor Application Received
              </h2>
              <p className="text-slate-600 text-sm sm:text-base mb-6 max-w-lg mx-auto leading-relaxed">
                Thank you for applying to become an authorized WebMyDrive distributor. Your application and KYC documents have been submitted to partner operations.
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 mb-8 text-left max-w-md mx-auto text-xs sm:text-sm text-slate-600 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Next Steps:
                </div>
                <p>• Our onboarding compliance team will review your details within <strong>72 hours</strong>.</p>
                <p>• Once verified, your distributor portal access and referral promo code will be activated.</p>
                <p>• A confirmation email has been dispatched to <strong>{accountEmail}</strong>.</p>
              </div>
              <Button
                onClick={() => (window.location.href = "/")}
                className="h-11 px-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md"
              >
                Return to Homepage
              </Button>
            </motion.div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-8">
              <FadeUp>
                <div className="text-center mb-10">
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-2">
                    Become a WebMyDrive Distributor
                  </h1>
                  <p className="text-slate-500 text-sm max-w-md mx-auto">
                    Complete the verification and onboarding application below.
                  </p>
                </div>
              </FadeUp>

              {/* Step 1: Account Gate */}
              <Card
                number="1"
                icon={UserCheck}
                title="Verify WebMyDrive Account"
                subtitle="Distributors must hold an active qualifying 50 TB+ WebMyDrive account."
              >
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1 flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-500/10 transition-all h-12 overflow-hidden">
                    <input
                      type="text"
                      placeholder="Enter your username"
                      value={accountEmail}
                      onChange={(e) => {
                        setAccountEmail(e.target.value.trim());
                        setElig({ status: "idle" });
                      }}
                      onBlur={checkEligibility}
                      className="flex-1 min-w-0 h-full pl-3.5 pr-2 bg-transparent text-slate-900 text-base font-semibold outline-none placeholder:text-slate-400 placeholder:font-normal font-sans"
                      required
                    />
                    {!accountEmail.includes("@") && (
                      <span className="h-full px-3.5 bg-slate-100 text-slate-500 font-medium text-xs sm:text-sm border-l border-slate-200 flex items-center select-none shrink-0 pointer-events-none font-sans">
                        @{APP_DOMAIN}
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={checkEligibility}
                    disabled={elig.status === "checking"}
                    className="h-12 px-6 rounded-xl border-slate-300 font-semibold shrink-0 hover:bg-slate-50"
                  >
                    {elig.status === "checking" ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin mr-2" /> Verifying…
                      </>
                    ) : (
                      "Verify Account"
                    )}
                  </Button>
                </div>
                <EligibilityBanner elig={elig} />
              </Card>

              {/* Form Gated Sections */}
              <fieldset disabled={!gateOk} className={cn(!gateOk && "opacity-60 pointer-events-none select-none transition-opacity")}>
                <div className="space-y-8">
                  {/* Step 2: Contact Info */}
                  <Card number="2" icon={Building2} title="Primary Contact Details" subtitle="Who will be the primary point of contact for distributor operations?">
                    <Grid2>
                      <Input
                        required
                        placeholder="First Name"
                        value={f.firstName}
                        onChange={(e) => setF({ ...f, firstName: e.target.value })}
                        className="h-11 border-slate-200 rounded-xl"
                      />
                      <Input
                        required
                        placeholder="Last Name"
                        value={f.lastName}
                        onChange={(e) => setF({ ...f, lastName: e.target.value })}
                        className="h-11 border-slate-200 rounded-xl"
                      />
                      <Phone label="WhatsApp Mobile Number *" value={f.whatsapp} onChange={(v) => setF({ ...f, whatsapp: v })} required />
                      <Input
                        type="email"
                        placeholder="Secondary / Recovery Email"
                        value={f.recoveryEmail}
                        onChange={(e) => setF({ ...f, recoveryEmail: e.target.value })}
                        className="h-11 border-slate-200 rounded-xl"
                      />
                    </Grid2>
                  </Card>

                  {/* Step 3: Company & Business Structure */}
                  <Card number="3" icon={Building2} title="Company & Business Structure" subtitle="Information about your business or freelancing practice.">
                    <div className="space-y-5">
                      <Grid2>
                        <Input
                          required
                          placeholder="Company / Agency / Trade Name"
                          value={f.companyName}
                          onChange={(e) => setF({ ...f, companyName: e.target.value })}
                          className="h-11 border-slate-200 rounded-xl"
                        />
                        <div>
                          <select
                            required
                            className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                            value={f.entityType}
                            onChange={(e) => setF({ ...f, entityType: e.target.value })}
                          >
                            <option value="INDIVIDUAL">Individual / Freelancer</option>
                            <option value="PROPRIETOR">Sole Proprietorship</option>
                            <option value="PARTNERSHIP">Partnership Firm</option>
                            <option value="LLP">Limited Liability Partnership (LLP)</option>
                            <option value="PVT_LTD">Private Limited / One Person Company (OPC)</option>
                          </select>
                        </div>
                      </Grid2>

                      <div className="pt-2">
                        <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2">
                          Business / Operational Address
                        </label>
                        <div className="space-y-3">
                          <Input
                            required
                            placeholder="Address Line 1"
                            value={f.addressLine1}
                            onChange={(e) => setF({ ...f, addressLine1: e.target.value })}
                            className="h-11 border-slate-200 rounded-xl"
                          />
                          <Input
                            placeholder="Address Line 2 (Optional)"
                            value={f.addressLine2}
                            onChange={(e) => setF({ ...f, addressLine2: e.target.value })}
                            className="h-11 border-slate-200 rounded-xl"
                          />
                          <Grid2>
                            <Input
                              placeholder="Area / Locality"
                              value={f.area}
                              onChange={(e) => setF({ ...f, area: e.target.value })}
                              className="h-11 border-slate-200 rounded-xl"
                            />
                            <Input
                              required
                              placeholder="City"
                              value={f.city}
                              onChange={(e) => setF({ ...f, city: e.target.value })}
                              className="h-11 border-slate-200 rounded-xl"
                            />
                          </Grid2>
                          <Grid2>
                            <Input
                              required
                              placeholder="State"
                              value={f.state}
                              onChange={(e) => setF({ ...f, state: e.target.value })}
                              className="h-11 border-slate-200 rounded-xl"
                            />
                            <div>
                              <select
                                className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                                value={f.teamSize}
                                onChange={(e) => setF({ ...f, teamSize: e.target.value })}
                              >
                                <option value="1-5">Team Size: 1 – 5 people</option>
                                <option value="6-20">Team Size: 6 – 20 people</option>
                                <option value="21-50">Team Size: 21 – 50 people</option>
                                <option value="50+">Team Size: 50+ people</option>
                              </select>
                            </div>
                          </Grid2>
                        </div>
                      </div>
                    </div>
                  </Card>

                  {/* Step 4: Identity & KYC Documents */}
                  <Card number="4" icon={FileText} title="Identity, Tax & KYC Documents" subtitle="Government identity verification for partner legal compliance.">
                    <div className="space-y-5">
                      <Grid2>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">PAN Number *</label>
                          <Input
                            required
                            placeholder="ABCDE1234F"
                            value={f.panNumber}
                            onChange={(e) => setF({ ...f, panNumber: e.target.value.toUpperCase() })}
                            maxLength={10}
                            className="h-11 border-slate-200 rounded-xl uppercase font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Aadhar Number *</label>
                          <Input
                            required
                            placeholder="12-digit Aadhar Number"
                            value={f.aadharNumber}
                            onChange={(e) => setF({ ...f, aadharNumber: e.target.value.replace(/\D/g, "") })}
                            maxLength={12}
                            className="h-11 border-slate-200 rounded-xl font-mono"
                          />
                        </div>
                      </Grid2>

                      <Grid2>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">PAN Card Document *</label>
                          <FileInput label="Upload PAN (PDF/JPG/PNG, ≤ 5 MB)" file={panFile} onChange={setPanFile} />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Aadhar Card Document *</label>
                          <FileInput label="Upload Aadhar (PDF/JPG/PNG, ≤ 5 MB)" file={aadharFile} onChange={setAadharFile} />
                        </div>
                      </Grid2>

                      {/* GST Details */}
                      <div className="pt-2 border-t border-slate-100">
                        <label className="flex items-center gap-2.5 cursor-pointer select-none py-2">
                          <input
                            type="checkbox"
                            checked={isGstRegistered}
                            onChange={(e) => setIsGstRegistered(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm font-semibold text-slate-800">
                            My business is registered under GST (Optional)
                          </span>
                        </label>
                        {isGstRegistered && (
                          <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                            <Grid2>
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">GSTIN *</label>
                                <Input
                                  placeholder="e.g. 24BBKPS5538M1Z0"
                                  value={f.gstin}
                                  onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })}
                                  maxLength={15}
                                  className="h-11 border-slate-200 rounded-xl uppercase font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1.5">GST Certificate *</label>
                                <FileInput label="Upload GST Certificate (≤ 5 MB)" file={gstFile} onChange={setGstFile} />
                              </div>
                            </Grid2>
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>

                  {/* Step 5: Bank Details */}
                  <Card number="5" icon={Wallet} title="Commission Settlement & Bank Details" subtitle="Bank account used for weekly commission transfers and payouts.">
                    <div className="space-y-4">
                      <Grid2>
                        <Input
                          required
                          placeholder="Account Beneficiary Name"
                          value={f.bankAccountHolder}
                          onChange={(e) => setF({ ...f, bankAccountHolder: e.target.value })}
                          className="h-11 border-slate-200 rounded-xl"
                        />
                        <Input
                          required
                          placeholder="Bank Name (e.g. HDFC Bank)"
                          value={f.bankName}
                          onChange={(e) => setF({ ...f, bankName: e.target.value })}
                          className="h-11 border-slate-200 rounded-xl"
                        />
                      </Grid2>
                      <Grid2>
                        <Input
                          required
                          placeholder="Bank Account Number"
                          value={f.bankAccountNumber}
                          onChange={(e) => setF({ ...f, bankAccountNumber: e.target.value.replace(/\D/g, "") })}
                          className="h-11 border-slate-200 rounded-xl font-mono"
                        />
                        <Input
                          required
                          placeholder="Confirm Account Number"
                          value={f.bankAccountNumberConfirm}
                          onChange={(e) => setF({ ...f, bankAccountNumberConfirm: e.target.value.replace(/\D/g, "") })}
                          className="h-11 border-slate-200 rounded-xl font-mono"
                        />
                      </Grid2>
                      <Grid2>
                        <Input
                          required
                          placeholder="IFSC Code (e.g. HDFC0001234)"
                          value={f.bankIfscCode}
                          onChange={(e) => setF({ ...f, bankIfscCode: e.target.value.toUpperCase() })}
                          maxLength={11}
                          className="h-11 border-slate-200 rounded-xl uppercase font-mono"
                        />
                        <select
                          className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                          value={f.bankAccountType}
                          onChange={(e) => setF({ ...f, bankAccountType: e.target.value })}
                        >
                          <option value="SAVINGS">Savings Account</option>
                          <option value="CURRENT">Current Account</option>
                        </select>
                      </Grid2>
                      <Input
                        placeholder="UPI ID (Optional, e.g. partner@okhdfcbank)"
                        value={f.upiId}
                        onChange={(e) => setF({ ...f, upiId: e.target.value })}
                        className="h-11 border-slate-200 rounded-xl"
                      />
                    </div>
                  </Card>
                </div>
              </fieldset>

              {/* Submit Section */}
              <div className="flex flex-col items-center gap-4 pt-4">
                <Button
                  type="submit"
                  disabled={!gateOk || isSubmitting}
                  className="w-full sm:w-80 h-13 bg-gradient-to-r from-blue-600 via-sky-600 to-indigo-600 hover:opacity-95 text-white font-bold text-base rounded-full shadow-lg hover:shadow-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> Submitting Application…
                    </>
                  ) : (
                    <>
                      <span>Submit Distributor Application</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </Button>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>256-bit encrypted. Documents reviewed manually within 72 hours.</span>
                </div>
              </div>
            </form>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}

function Card({
  number,
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  number: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <FadeUp>
      <div className="bg-white/90 backdrop-blur-xl rounded-2xl sm:rounded-3xl shadow-xl shadow-blue-950/5 border border-slate-200/80 p-6 sm:p-8">
        <div className="flex items-start gap-4 mb-6">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 font-bold shrink-0">
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 leading-snug">
              {number}. {title}
            </h2>
            {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed">{subtitle}</p>}
          </div>
        </div>
        {children}
      </div>
    </FadeUp>
  );
}

function Grid2({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>;
}

function Phone({
  label,
  value,
  onChange,
  required,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  return (
    <div className="flex gap-2">
      <div className="w-20 shrink-0">
        <div className="flex h-11 w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700">
          +91
        </div>
      </div>
      <Input
        placeholder={label ?? "Phone"}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        maxLength={10}
        required={required}
        className="h-11 border-slate-200 rounded-xl w-full"
      />
    </div>
  );
}

function FileInput({
  label,
  file,
  onChange,
}: {
  label: string;
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  return (
    <label className="flex h-11 items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-3 text-xs sm:text-sm text-slate-600 cursor-pointer hover:border-blue-400 hover:bg-blue-50/40 hover:text-blue-600 transition-colors">
      <Upload className="w-4 h-4 shrink-0 text-slate-400" />
      <span className="truncate font-medium">{file ? file.name : label}</span>
      <input
        type="file"
        accept=".pdf,image/jpeg,image/png"
        className="hidden"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
    </label>
  );
}

function EligibilityBanner({ elig }: { elig: Eligibility }) {
  if (elig.status === "idle") return null;
  if (elig.status === "checking")
    return (
      <div className="mt-3 flex items-center gap-2 text-sm text-slate-500 font-medium">
        <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> Verifying account eligibility…
      </div>
    );
  if (elig.status === "ok")
    return (
      <div className="mt-3 flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3 font-medium">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          Account verified & eligible {elig.planName ? `(Active on ${elig.planName})` : ""}. You may proceed with the application below.
        </span>
      </div>
    );
  const msg =
    {
      invalid_email: "Please enter a valid email address.",
      no_account: "No WebMyDrive account was found for this email address.",
      no_plan: "This account does not have an active storage subscription.",
      plan_too_small: `This account does not have the required 50 TB+ plan${
        elig.planName ? ` (currently on ${elig.planName})` : ""
      }.`,
    }[elig.reason] ?? "Account is not currently eligible.";

  return (
    <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
      <div className="flex items-start gap-2.5">
        <XCircle className="w-5 h-5 mt-0.5 shrink-0 text-amber-600" />
        <div className="flex-1">
          <div className="font-semibold text-slate-900">{msg}</div>
          <p className="text-xs text-amber-800 mt-1">
            WebMyDrive distributors must hold a 50 TB or higher plan to sell licenses under the authorized partner program.
          </p>
          <div className="mt-3">
            <a
              href={`${import.meta.env.BASE_URL}subscribe/cloud-storage-premium`}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-800 underline"
            >
              Subscribe to Cloud Storage – Premium (50 TB) →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
