export type RenewalTemplateCode = "R1" | "R2" | "R3" | "R4" | "R5" | "R6";

export interface RenewalTemplate {
  code: RenewalTemplateCode;
  label: string;
  daysBefore: number;
  body: string;
}

export const RENEWAL_TEMPLATE_VARIABLES = [
  { key: "{{name}}", label: "Name" },
  { key: "{{email}}", label: "Email" },
  { key: "{{plan}}", label: "Plan" },
  { key: "{{renewalDate}}", label: "Renewal Date" },
  { key: "{{days}}", label: "Remaining Days" },
  { key: "{{storageUsed}}", label: "Storage Used" },
  { key: "{{storageLimit}}", label: "Storage Limit" },
  { key: "{{sharedDrives}}", label: "Shared Drives" },
  { key: "{{loginLink}}", label: "Login Link" },
  { key: "{{paymentLink}}", label: "Payment Link" },
  { key: "{{upgradeLink}}", label: "Upgrade Plan Link" },
  { key: "{{renewLink}}", label: "Renew Link" },
] as const;

export const DEFAULT_RENEWAL_TEMPLATES: RenewalTemplate[] = [
  {
    code: "R1",
    label: "Early Heads-Up",
    daysBefore: 90,
    body:
      "Hello {{name}}! 👋\n" +
      "This is WebMyDrive Support with an early heads-up regarding your *{{plan}}* plan ({{email}}).\n\n" +
      "Your plan is scheduled for renewal on *{{renewalDate}}* ({{days}}).\n" +
      "📊 Current Storage: {{storageUsed}} / {{storageLimit}}\n" +
      "📁 Active Shared Drives: {{sharedDrives}}\n\n" +
      "🔐 Login to your account: {{loginLink}}\n" +
      "💳 Payment / Renewal link: {{paymentLink}}\n" +
      "⬆️ Upgrade your plan: {{upgradeLink}}\n\n" +
      "Let us know if you need any changes to your storage before renewal!",
  },
  {
    code: "R2",
    label: "Friendly Reminder",
    daysBefore: 60,
    body:
      "Hello {{name}}! 👋\n" +
      "Friendly reminder from WebMyDrive Support: your *{{plan}}* plan ({{email}}) is due for renewal on *{{renewalDate}}* ({{days}}).\n\n" +
      "📊 Storage Usage: {{storageUsed}} / {{storageLimit}}\n" +
      "📁 Shared Drives: {{sharedDrives}} Active\n\n" +
      "🔐 Login: {{loginLink}}\n" +
      "💳 Payment / Renewal: {{paymentLink}}\n" +
      "⬆️ Upgrade Plan: {{upgradeLink}}\n\n" +
      "Reply here if you'd like us to share a renewal quote!",
  },
  {
    code: "R3",
    label: "Plan & Storage Review",
    daysBefore: 45,
    body:
      "Hello {{name}}, 👋\n" +
      "Your WebMyDrive *{{plan}}* subscription ({{email}}) will renew on *{{renewalDate}}* ({{days}}).\n\n" +
      "📊 Storage Used: {{storageUsed}} / {{storageLimit}}\n" +
      "📁 Shared Drives: {{sharedDrives}} Active\n\n" +
      "If you're planning to renew or upgrade your storage capacity for the next term:\n" +
      "🔐 Login: {{loginLink}}\n" +
      "💳 Payment / Renewal: {{paymentLink}}\n" +
      "⬆️ Upgrade Plan: {{upgradeLink}}\n\n" +
      "Happy to help if you have any questions!",
  },
  {
    code: "R4",
    label: "1-Month Notice",
    daysBefore: 30,
    body:
      "Hello {{name}}, 👋\n" +
      "Renewal Notice from WebMyDrive Support!\n\n" +
      "Your *{{plan}}* plan ({{email}}) is due for renewal on *{{renewalDate}}* ({{days}}).\n" +
      "📊 Storage Usage: {{storageUsed}} / {{storageLimit}}\n" +
      "📁 Shared Drives: {{sharedDrives}} Active\n\n" +
      "Please complete your renewal to avoid any last-minute interruption:\n" +
      "🔐 Login: {{loginLink}}\n" +
      "💳 Payment / Renewal: {{paymentLink}}\n" +
      "⬆️ Upgrade Plan: {{upgradeLink}}\n\n" +
      "Let us know if you need an invoice or assistance!",
  },
  {
    code: "R5",
    label: "Urgent Reminder",
    daysBefore: 15,
    body:
      "⚠️ Urgent Renewal Reminder — WebMyDrive\n\n" +
      "Hello {{name}},\n" +
      "Your *{{plan}}* plan ({{email}}) is expiring soon on *{{renewalDate}}* ({{days}}).\n\n" +
      "📊 Current Storage: {{storageUsed}} / {{storageLimit}}\n" +
      "📁 Active Shared Drives: {{sharedDrives}}\n\n" +
      "Please renew at your earliest convenience to ensure uninterrupted access to your data and Shared Drives:\n" +
      "🔐 Login: {{loginLink}}\n" +
      "💳 Payment / Renewal: {{paymentLink}}\n" +
      "⬆️ Upgrade Plan: {{upgradeLink}}\n\n" +
      "Reply to this message if you need immediate assistance!",
  },
  {
    code: "R6",
    label: "Suspended / Expired",
    daysBefore: 0,
    body:
      "🚨 Account Suspended Notice — WebMyDrive\n\n" +
      "Hello {{name}},\n" +
      "Your *{{plan}}* plan ({{email}}) expired on *{{renewalDate}}* ({{days}}) and your account is currently *suspended*.\n\n" +
      "📊 Storage Usage: {{storageUsed}} / {{storageLimit}}\n" +
      "📁 Shared Drives: {{sharedDrives}} Active\n\n" +
      "Please complete your renewal immediately to reactivate your account and restore access to your data and Shared Drives:\n" +
      "🔐 Login: {{loginLink}}\n" +
      "💳 Payment / Renewal: {{paymentLink}}\n" +
      "⬆️ Upgrade Plan: {{upgradeLink}}\n\n" +
      "Need help completing payment? Reply here and our team will assist right away.",
  },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 GB";
  const gb = bytes / (1024 ** 3);
  if (gb >= 1000) return `${(gb / 1024).toFixed(2)} TB`;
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
  const list = templates.length > 0 ? templates : DEFAULT_RENEWAL_TEMPLATES;
  const sortedAsc = [...list].sort((a, b) => a.daysBefore - b.daysBefore);
  if (daysUntilRenewal === null || daysUntilRenewal === undefined) {
    return sortedAsc[sortedAsc.length - 1];
  }
  const match = sortedAsc.find((t) => daysUntilRenewal <= t.daysBefore);
  return match || sortedAsc[sortedAsc.length - 1];
}

export interface RenewalTemplateUserContext {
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
      days = `${Math.abs(user.daysUntilRenewal)} days overdue`;
    } else if (user.daysUntilRenewal === 0) {
      days = "due today";
    } else {
      days = `in ${user.daysUntilRenewal} days`;
    }
  }

  const replacements: Record<string, string> = {
    "{{name}}": user.name || "there",
    "{{email}}": user.email || "",
    "{{plan}}": user.plan || "Cloud Storage",
    "{{renewalDate}}": renewalDate,
    "{{days}}": days,
    "{{storageUsed}}": user.storageUsedText || formatBytes(user.storageUsed || 0),
    "{{storageLimit}}": user.storageLimitText || formatBytes(user.storageLimit || 0),
    "{{sharedDrives}}": String(user.sharedDrivesCount || 0),
    "{{loginLink}}": user.loginLink || `${origin}/login`,
    "{{paymentLink}}": user.paymentLink || `${origin}/user/billing`,
    "{{upgradeLink}}": user.upgradeLink || `${origin}/user/plans`,
    "{{renewLink}}": `${origin}/user/plans`,
  };

  let out = body;
  for (const [token, val] of Object.entries(replacements)) {
    out = out.split(token).join(val);
  }
  return out;
}
