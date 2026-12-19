import { describe, it, expect } from "vitest";
import {
  DEFAULT_RENEWAL_TEMPLATES,
  renderRenewalTemplate,
} from "@/lib/renewalTemplates";

describe("renewalTemplates", () => {
  const sampleUser = {
    name: "Viral Shah",
    email: "viral@edgecom.co.in",
    plan: "Pro 1 TB",
    renewalDate: "2026-12-17",
    daysUntilRenewal: 7,
    storageUsedText: "120 GB",
    storageLimitText: "1 TB",
    renewLink: "https://webmydrive.com/r/abc",
    reactivateLink: "https://webmydrive.com/r/abc?reactivate=1",
    reactivationCharges: 500,
    supportDetails: "+91 9825027360",
  };

  it("renders T1 and T2 with firstName, *{{daysLeft}} days*, Renew Online, and Need Help", () => {
    for (const [code, days] of [
      ["T1", 30],
      ["T2", 15],
    ] as const) {
      const tpl = DEFAULT_RENEWAL_TEMPLATES.find((t) => t.code === code)!;
      const rendered = renderRenewalTemplate(tpl.body, {
        ...sampleUser,
        daysUntilRenewal: days,
      });

      expect(rendered).toContain("Hi Viral,");
      expect(rendered).toContain(
        `A friendly reminder that your WebMyDrive subscription is due for renewal in *${days} days*:`
      );
      expect(rendered).toContain("• Email ID: viral@edgecom.co.in");
      expect(rendered).toContain("• Plan: *Pro 1 TB*");
      expect(rendered).toContain("• Current Storage (Including Shared Drives): 120 GB out of 1 TB");
      expect(rendered).toContain(`• Renewal: ${days} days away`);
      expect(rendered).toContain("• Expiry Date: *17 Dec 2026*");
      expect(rendered).toContain("*Renew Online:* https://webmydrive.com/r/abc");
      expect(rendered).toContain("Need Help? Call / Whatsapp us on +91 9825027360");
    }
  });

  it("renders T3 (7 days) and T4 (3 days) with *{{daysLeft}} days*, Important reactivation fee warning, and WhatsApp support", () => {
    for (const [code, days] of [
      ["T3", 7],
      ["T4", 3],
    ] as const) {
      const tpl = DEFAULT_RENEWAL_TEMPLATES.find((t) => t.code === code)!;
      const rendered = renderRenewalTemplate(tpl.body, {
        ...sampleUser,
        daysUntilRenewal: days,
      });

      expect(rendered).toContain("Hi Viral,");
      expect(rendered).toContain(
        `Your WebMyDrive subscription is due for renewal in *${days} days*.`
      );
      expect(rendered).toContain("• Email ID: viral@edgecom.co.in");
      expect(rendered).toContain("• Plan: *Pro 1 TB*");
      expect(rendered).toContain("• Current Storage (Including Shared Drives): 120 GB out of 1 TB");
      expect(rendered).toContain(`• Renewal: ${days} days away`);
      expect(rendered).toContain("• Expiry Date: *17 Dec 2026*");
      expect(rendered).toContain("⚠️ *Important:* A reactivation fee of *₹500 + GST* will apply after expiry.");
      expect(rendered).toContain("*Renew Online:* https://webmydrive.com/r/abc");
      expect(rendered).toContain("Need Help? Call / WhatsApp us on +91 9825027360");
    }
  });

  it("renders T5 (T+1) with expired notice, reactivation fee, and Reactivate Online", () => {
    const t5 = DEFAULT_RENEWAL_TEMPLATES.find((t) => t.code === "T5")!;
    const rendered = renderRenewalTemplate(t5.body, { ...sampleUser, daysUntilRenewal: -1 });

    expect(rendered).toContain("Hi Viral,");
    expect(rendered).toContain("Your WebMyDrive subscription has *expired* and requires *reactivation*.");
    expect(rendered).toContain("• Email ID: viral@edgecom.co.in");
    expect(rendered).toContain("• Plan: *Pro 1 TB*");
    expect(rendered).toContain("• Storage Used (My Drive + Shared Drives): 120 GB out of 1 TB");
    expect(rendered).toContain("• Expiry Date: 17 Dec 2026");
    expect(rendered).toContain("⚠️ *Important:* A reactivation fee of *₹500 + GST* has been added to your renewal amount.");
    expect(rendered).toContain("*Reactivate Online:* https://webmydrive.com/r/abc?reactivate=1");
    expect(rendered).toContain("Need help? Call / WhatsApp us on +91 9825027360");
  });

  it("prefers explicit firstName over full name when provided", () => {
    const t1 = DEFAULT_RENEWAL_TEMPLATES.find((t) => t.code === "T1")!;
    const rendered = renderRenewalTemplate(t1.body, {
      ...sampleUser,
      firstName: "Aarav",
      name: "Aarav Patel",
    });
    expect(rendered.startsWith("Hi Aarav,")).toBe(true);
  });

  it("renders T0 with Customer Portal details and password instructions", () => {
    const t0 = DEFAULT_RENEWAL_TEMPLATES.find((t) => t.code === "T0")!;
    const rendered = renderRenewalTemplate(t0.body, sampleUser, "https://webmydrive.com");

    expect(rendered).toContain("Hi Viral,");
    expect(rendered).toContain("*WebMyDrive Customer Portal*");
    expect(rendered).toContain("• Email ID: viral@edgecom.co.in");
    expect(rendered).toContain("• Plan: *Pro 1 TB*");
    expect(rendered).toContain("• Storage Used (My Drive + Shared Drives): 120 GB out of 1 TB");
    expect(rendered).toContain("• Expiry Date: *17 Dec 2026*");
    expect(rendered).toContain("• Username: viral@edgecom.co.in");
    expect(rendered).toContain("• Password: Use your registered password or click Forgot Password");
    expect(rendered).toContain("*Login & Explore:* https://webmydrive.com/login");
    expect(rendered).toContain("Need help? Call / WhatsApp us on +91 9825027360");
  });

  it("renders T6 payment confirmation with amountPaid and paymentDate", () => {
    const t6 = DEFAULT_RENEWAL_TEMPLATES.find((t) => t.code === "T6")!;
    const rendered = renderRenewalTemplate(
      t6.body,
      {
        ...sampleUser,
        amountPaid: "1,180",
        paymentDate: "2026-12-19",
      },
      "https://webmydrive.com"
    );

    expect(rendered).toContain("Hi Viral,");
    expect(rendered).toContain("• Amount Paid: ₹1,180");
    expect(rendered).toContain("• Payment Date: 19 Dec 2026");
    expect(rendered).toContain("Manage Your Account: https://webmydrive.com/login");
    expect(rendered).toContain("Need help? Call / WhatsApp us on +91 9825027360");
  });
});
