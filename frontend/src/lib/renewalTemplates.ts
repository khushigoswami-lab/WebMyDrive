export type RenewalTemplateCode = "T0" | "T1" | "T2" | "T3" | "T4" | "T5" | "T6";

export interface RenewalTemplate {
  code: RenewalTemplateCode;
  label: string;
  daysBefore: number;
  body: string;
}

export const RENEWAL_TEMPLATE_VARIABLES = [
  { key: "{{firstName}}", label: "First Name" },
  { key: "{{name}}", label: "Full Name" },
  { key: "{{email}}", label: "Email" },
  { key: "{{plan}}", label: "Plan" },
  { key: "{{renewalDate}}", label: "Renewal Date" },
  { key: "{{days}}", label: "Remaining Days" },
  { key: "{{daysLeft}}", label: "Days Left (Number)" },
  { key: "{{storageUsed}}", label: "Storage Used" },
  { key: "{{storageLimit}}", label: "Storage Limit" },
  { key: "{{sharedDrives}}", label: "Shared Drives" },
  { key: "{{loginLink}}", label: "Login Link" },
  { key: "{{paymentLink}}", label: "Payment Link" },
  { key: "{{upgradeLink}}", label: "Upgrade Plan Link" },
  { key: "{{renewLink}}", label: "Renew Link" },
  { key: "{{reactivateLink}}", label: "Reactivate Link" },
  { key: "{{reactivationCharges}}", label: "Reactivation Charges" },
  { key: "{{passwordInstructions}}", label: "Password Instructions" },
  { key: "{{amountPaid}}", label: "Amount Paid" },
  { key: "{{paymentDate}}", label: "Payment Date" },
  { key: "{{invoiceLink}}", label: "Invoice PDF Link" },
  { key: "{{supportDetails}}", label: "Support Details" },
] as const;

export const DEFAULT_WHATSAPP_SUPPORT_DETAILS = "+91 9825027360";

export const DEFAULT_WHATSAPP_REACTIVATION_FEE = 500;

const T1_T2_BODY =
  "Hi {{firstName}},\n\n" +
  "A friendly reminder that your WebMyDrive subscription is due for renewal in *{{daysLeft}} days*:\n\n" +
  "• Email ID: {{email}}\n" +
  "• Plan: *{{plan}}*\n" +
  "• Current Storage (Including Shared Drives): {{storageUsed}} out of {{storageLimit}}\n" +
  "• Renewal: {{days}}\n" +
  "• Expiry Date: *{{renewalDate}}*\n\n" +
  "*Renew Online:* {{renewLink}}\n\n" +
  "Need Help? Call / Whatsapp us on {{supportDetails}}";

const T3_T4_BODY =
  "Hi {{firstName}},\n\n" +
  "Your WebMyDrive subscription is due for renewal in *{{daysLeft}} days*.\n\n" +
  "• Email ID: {{email}}\n" +
  "• Plan: *{{plan}}*\n" +
  "• Current Storage (Including Shared Drives): {{storageUsed}} out of {{storageLimit}}\n" +
  "• Renewal: {{days}}\n" +
  "• Expiry Date: *{{renewalDate}}*\n\n" +
  "⚠️ *Important:* A reactivation fee of *{{reactivationCharges}}* will apply after expiry.\n\n" +
  "*Renew Online:* {{renewLink}}\n\n" +
  "Need Help? Call / WhatsApp us on {{supportDetails}}";

export const DEFAULT_RENEWAL_TEMPLATES: RenewalTemplate[] = [
  {
    code: "T0",
    label: "Account Overview",
    daysBefore: 0,
    body:
      "Hi {{firstName}},\n\n" +
      "We're excited to introduce the *WebMyDrive Customer Portal* — a simpler way to manage your WebMyDrive subscription, all in one place!\n\n" +
      "*Your Current Subscription:*\n" +
      "• Email ID: {{email}}\n" +
      "• Plan: *{{plan}}*\n" +
      "• Storage Used (My Drive + Shared Drives): {{storageUsed}} out of {{storageLimit}}\n" +
      "• Expiry Date: *{{renewalDate}}*\n\n" +
      "*What you can do on the portal:*\n" +
      "• Track real-time storage usage\n" +
      "• Renew, upgrade or downgrade your plan\n" +
      "• View & download GST invoices\n" +
      "• Refer friends & earn wallet credits\n" +
      "• Manage your account and subscription\n\n" +
      "*Login Details:*\n" +
      "• Username: {{email}}\n" +
      "• Password: {{passwordInstructions}}\n\n" +
      "*Login & Explore:* {{loginLink}}\n\n" +
      "Need help? Call / WhatsApp us on {{supportDetails}}\n\n" +
      "Thank you for being a part of WebMyDrive!",
  },
  {
    code: "T1",
    label: "30 Days Notice",
    daysBefore: 30,
    body: T1_T2_BODY,
  },
  {
    code: "T2",
    label: "15 Days Reminder",
    daysBefore: 15,
    body: T1_T2_BODY,
  },
  {
    code: "T3",
    label: "7 Days Reminder",
    daysBefore: 7,
    body: T3_T4_BODY,
  },
  {
    code: "T4",
    label: "3 Days Urgent",
    daysBefore: 3,
    body: T3_T4_BODY,
  },
  {
    code: "T5",
    label: "T+1 Reactivation",
    daysBefore: -1,
    body:
      "Hi {{firstName}},\n\n" +
      "Your WebMyDrive subscription has *expired* and requires *reactivation*.\n\n" +
      "• Email ID: {{email}}\n" +
      "• Plan: *{{plan}}*\n" +
      "• Storage Used (My Drive + Shared Drives): {{storageUsed}} out of {{storageLimit}}\n" +
      "• Expiry Date: {{renewalDate}}\n\n" +
      "⚠️ *Important:* A reactivation fee of *{{reactivationCharges}}* has been added to your renewal amount.\n\n" +
      "*Reactivate Online:* {{reactivateLink}}\n\n" +
      "Need help? Call / WhatsApp us on {{supportDetails}}",
  },
  {
    code: "T6",
    label: "Successfully Payment",
    daysBefore: 0,
    body:
      "Hi {{firstName}},\n\n" +
      "Your WebMyDrive subscription payment is confirmed. Please find your updated subscription details below:\n\n" +
      "• Email ID: {{email}}\n" +
      "• Plan: {{plan}}\n" +
      "• Storage Used (My Drive + Shared Drives): {{storageUsed}} out of {{storageLimit}}\n" +
      "• Expiry Date: {{renewalDate}}\n" +
      "• Amount Paid: ₹{{amountPaid}}\n" +
      "• Payment Date: {{paymentDate}}\n\n" +
      "📎 Your GST invoice is attached to this message.\n\n" +
      "Manage Your Account: {{loginLink}}\n\n" +
      "Need help? Call / WhatsApp us on {{supportDetails}}\n\n" +
      "Thank you for choosing WebMyDrive!",
  },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 GB";
  const tb = bytes / (1024 ** 4);
  if (tb >= 1) return `${tb.toFixed(2)} TB`;
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 ** 2);
  return `${mb.toFixed(1)} MB`;
}

/**
 * Picks the best matching R1-R6 template based on remaining days until renewal.
 * Sorts templates by daysBefore ascending and selects the tightest threshold
 * that is >= daysUntilRenewal (falling back to the largest threshold if beyond max).
 */
export function pickRenewalTemplateForDays(
  templates: RenewalTemplate[],
  daysUntilRenewal?: number | null
): RenewalTemplate {
  const all = templates.length > 0 ? templates : DEFAULT_RENEWAL_TEMPLATES;
  const reminderOnly = all.filter((t) => t.code !== "T0" && t.code !== "T6");
  const list = reminderOnly.length > 0 ? reminderOnly : all;
  const sortedAsc = [...list].sort((a, b) => a.daysBefore - b.daysBefore);
  if (daysUntilRenewal === null || daysUntilRenewal === undefined) {
    return sortedAsc[sortedAsc.length - 1];
  }
  const match = sortedAsc.find((t) => daysUntilRenewal <= t.daysBefore);
  return match || sortedAsc[sortedAsc.length - 1];
}

export interface RenewalTemplateUserContext {
  firstName?: string | null;
  name?: string | null;
  email?: string | null;
  plan?: string | null;
  renewalDate?: string | null;
  daysUntilRenewal?: number | null;
  storageUsed?: number | null;
  storageLimit?: number | null;
  storageUsedText?: string | null;
  storageLimitText?: string | null;
  sharedDrivesCount?: number | null;
  loginLink?: string | null;
  paymentLink?: string | null;
  upgradeLink?: string | null;
  renewLink?: string | null;
  reactivateLink?: string | null;
  reactivationCharges?: number | string | null;
  passwordInstructions?: string | null;
  amountPaid?: number | string | null;
  paymentDate?: string | null;
  invoiceLink?: string | null;
  supportDetails?: string | null;
}

export function renderRenewalTemplate(
  body: string,
  user: RenewalTemplateUserContext,
  originOverride?: string
): string {
  const origin =
    originOverride ||
    (typeof window !== "undefined" ? window.location.origin : "https://webmydrive.com");

  const renewalDate = user.renewalDate
    ? new Date(user.renewalDate).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "upcoming";

  let days = "upcoming";
  if (user.daysUntilRenewal !== null && user.daysUntilRenewal !== undefined) {
    if (user.daysUntilRenewal < 0) {
      const ov = Math.abs(user.daysUntilRenewal);
      days = ov === 1 ? "expired 1 day ago (T+1)" : `${ov} days overdue`;
    } else if (user.daysUntilRenewal === 0) {
      days = "due today";
    } else if (user.daysUntilRenewal === 1) {
      days = "1 day away";
    } else {
      days = `${user.daysUntilRenewal} days away`;
    }
  }

  const baseRenew = user.renewLink || user.paymentLink || `${origin}/renew`;
  const reactivateUrl =
    user.reactivateLink ||
    (baseRenew.includes("?") ? `${baseRenew}&reactivate=1` : `${baseRenew}?reactivate=1`);
  const feeNum = Number(user.reactivationCharges ?? DEFAULT_WHATSAPP_REACTIVATION_FEE);
  const feeValue = Number.isFinite(feeNum) ? feeNum : DEFAULT_WHATSAPP_REACTIVATION_FEE;
  const feeFormatted = feeValue.toLocaleString("en-IN");
  const feeLabel = `₹${feeFormatted} + GST`;
  const amountPaidRaw =
    user.amountPaid !== null && user.amountPaid !== undefined && user.amountPaid !== ""
      ? String(user.amountPaid).replace(/^₹\s*/, "")
      : "—";
  const paymentDateFormatted = user.paymentDate
    ? new Date(user.paymentDate).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

  const firstName =
    (user.firstName || "").trim() ||
    (user.name || "").trim().split(/\s+/)[0] ||
    "there";

  const daysLeft =
    user.daysUntilRenewal !== null && user.daysUntilRenewal !== undefined
      ? String(Math.max(0, user.daysUntilRenewal))
      : "0";

  const replacements: Record<string, string> = {
    "{{firstName}}": firstName,
    "{{firstname}}": firstName,
    "{{name}}": user.name || "there",
    "{{email}}": user.email || "",
    "{{plan}}": user.plan || "Cloud Storage",
    "{{renewalDate}}": renewalDate,
    "{{days}}": days,
    "{{daysLeft}}": daysLeft,
    "{{storageUsed}}": user.storageUsedText || formatBytes(user.storageUsed || 0),
    "{{storageLimit}}": user.storageLimitText || formatBytes(user.storageLimit || 0),
    "{{sharedDrives}}": String(user.sharedDrivesCount || 0),
    "{{loginLink}}": user.loginLink || `${origin}/login`,
    "{{paymentLink}}": user.paymentLink || `${origin}/user/billing`,
    "{{upgradeLink}}": user.upgradeLink || `${origin}/user/plans`,
    "{{renewLink}}": baseRenew,
    "{{reactivateLink}}": reactivateUrl,
    "{{reactivationLink}}": reactivateUrl,
    "{{reactivationCharges}}": feeLabel,
    "{{reactivationFee}}": feeFormatted,
    "{{passwordInstructions}}":
      user.passwordInstructions || "Use your registered password or click Forgot Password",
    "{{amountPaid}}": amountPaidRaw,
    "{{paymentDate}}": paymentDateFormatted,
    "{{invoiceLink}}": user.invoiceLink || `${origin}/user/billing`,
    "{{supportDetails}}": user.supportDetails || DEFAULT_WHATSAPP_SUPPORT_DETAILS,
  };

  let out = body;
  for (const [token, val] of Object.entries(replacements)) {
    out = out.split(token).join(val);
  }
  return out;
}
