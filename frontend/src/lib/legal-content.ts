import { COMPANY_CONFIG } from "./api-config";

export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  id: "privacy" | "terms" | "security";
  title: string;
  subtitle: string;
  lastUpdated: string;
  badge: string;
  sections: LegalSection[];
}

export const LEGAL_DOCUMENTS: Record<"privacy" | "terms" | "security", LegalDocument> = {
  privacy: {
    id: "privacy",
    title: "Privacy Policy",
    subtitle: `How ${COMPANY_CONFIG.brandName} (${COMPANY_CONFIG.companyName}) collects, protects, and manages your personal and business data.`,
    lastUpdated: "November 2026",
    badge: "DPDP Act & Indian Law Compliant",
    sections: [
      {
        id: "intro",
        title: "1. Introduction & Overview",
        paragraphs: [
          `Welcome to ${COMPANY_CONFIG.brandName} ("Service", "Platform"), operated by ${COMPANY_CONFIG.companyName} ("Company", "we", "us", or "our"), based in Ahmedabad, Gujarat, India.`,
          `We are committed to safeguarding your privacy and ensuring the highest standards of data security. This Privacy Policy outlines our practices regarding the collection, storage, processing, and protection of personal and corporate information when you use our website (${COMPANY_CONFIG.domain}), cloud storage services, user portals, administrative consoles, and distributor programs.`,
          `By accessing or using ${COMPANY_CONFIG.brandName}, you acknowledge that you have read, understood, and agree to the terms described in this Privacy Policy.`,
        ],
      },
      {
        id: "data-collection",
        title: "2. Information We Collect",
        paragraphs: [
          "We collect only the information necessary to provision, bill, and secure your cloud storage services. The categories of data collected include:",
        ],
        bullets: [
          "Account & Profile Information: Full name, business or trade name, registered email address, and mobile/WhatsApp contact number.",
          "Billing & Tax Identification: Company billing address, State code, GSTIN (Goods and Services Tax Identification Number for Indian businesses claiming Input Tax Credit), and PAN.",
          "Payment Processing Metadata: Transaction reference IDs, invoice numbers, and payment status returned by our payment gateway (Zoho Payments). WebMyDrive never stores credit/debit card numbers, CVVs, or online banking passwords on its servers.",
          "Usage & Technical Logs: Storage quota utilization, workspace activity timestamps, bandwidth consumption, browser type, and IP addresses captured for security auditing and abuse prevention.",
          "Distributor / KYC Records: For partner onboarding, government-verified documents (PAN, Aadhar card, GST certificate) and settlement bank account details (Account number, IFSC code, account holder name) for commission disbursements.",
        ],
      },
      {
        id: "data-usage",
        title: "3. How We Use Collected Information",
        paragraphs: [
          "Your information is utilized strictly for legitimate business and operational purposes, including:",
        ],
        bullets: [
          "Provisioning and maintaining dedicated high-capacity cloud storage workspaces (500 GB to 50 TB+).",
          "Generating and dispatching compliant 18% GST tax invoices with Input Tax Credit (ITC) eligibility.",
          "Authenticating user logins, delivering two-factor authentication (2FA) verification codes, and alerting you to security events.",
          "Calculating and settling weekly distributor commission payouts and tracking referral tiers.",
          "Providing responsive customer support, resolving technical queries, and notifying you about renewal deadlines.",
          "Detecting and preventing fraudulent transactions, automated abuse, and violations of our Acceptable Use Policy.",
        ],
      },
      {
        id: "storage-security",
        title: "4. Data Storage, Confidentiality & Encryption",
        paragraphs: [
          "We implement enterprise-grade technical and organizational safeguards to ensure your data remains confidential and tamper-proof:",
        ],
        bullets: [
          "Zero-Knowledge & Private Storage: Your uploaded files and directories are completely private. WebMyDrive staff do not inspect, mine, or index your stored content for advertising or machine learning purposes.",
          "Encryption Standards: All stored files are secured with 256-bit Advanced Encryption Standard (AES) at rest. All communications between your device and our servers are protected using Transport Layer Security (TLS 1.3).",
          "Isolated Workspaces: Multi-tenant environments employ strict software and cryptographic boundaries, ensuring complete tenant isolation.",
          "Automated Redundancy: High-availability cloud infrastructure with continuous automated integrity checks to protect against data degradation.",
        ],
      },
      {
        id: "sharing-disclosure",
        title: "5. Information Sharing & Third-Party Disclosure",
        paragraphs: [
          `We uphold a strict NO-SALE policy. ${COMPANY_CONFIG.brandName} does not sell, rent, trade, or monetize your personal or business data to third-party advertisers or data brokers under any circumstances.`,
          "Data is shared strictly with essential operational partners who are contractually bound by confidentiality and data protection obligations:",
        ],
        bullets: [
          "Payment Processing: Zoho Payments (PCI-DSS Level 1 certified gateway) for processing Indian debit/credit cards, UPI, and Net Banking transactions.",
          "Transactional Notifications: Secure automated transactional email and SMS/WhatsApp relays for OTP delivery, billing receipts, and account notices.",
          "Legal & Statutory Obligations: We disclose information only when strictly mandated by applicable Indian laws, court orders, or authorized statutory law enforcement agencies.",
        ],
      },
      {
        id: "user-rights",
        title: "6. User Rights & Data Retention",
        paragraphs: [
          "Under Indian data protection standards, you retain complete authority over your information:",
        ],
        bullets: [
          "Right to Access: You can inspect your active plan details, storage quota, invoice history, and user settings at any time via the User Portal.",
          "Right to Correction: You may request updates to your billing details, company name, or contact information via account settings or support.",
          "Right to Deletion: You can delete files at any time. Upon account cancellation or explicit termination request, your storage workspace is permanently decommissioned following our standard grace period.",
          "Data Retention: Billing and GST invoice records are retained in compliance with Indian taxation and accounting statutory requirements.",
        ],
      },
      {
        id: "dpdp-compliance",
        title: "7. Digital Personal Data Protection (DPDP) Compliance",
        paragraphs: [
          `In alignment with the Digital Personal Data Protection Act (DPDP), 2023 of India, ${COMPANY_CONFIG.companyName} acts as a responsible Data Fiduciary. We adhere strictly to the principles of purpose limitation, data minimization, consent frameworks, and reasonable security safeguards for all Indian users.`,
        ],
      },
      {
        id: "grievance",
        title: "8. Grievance Officer & Contact Information",
        paragraphs: [
          `If you have questions, feedback, or concerns regarding your privacy or wish to exercise your data rights, please contact our designated Grievance Officer:`,
          `Entity: ${COMPANY_CONFIG.companyName} (${COMPANY_CONFIG.brandName})\nAddress: ${COMPANY_CONFIG.address}\nSupport Email: ${COMPANY_CONFIG.supportEmail}\nSupport Phone: ${COMPANY_CONFIG.phone}\nOperational Hours: Monday to Friday, 10:00 AM – 7:00 PM IST (Excluding Public Holidays)`,
        ],
      },
    ],
  },

  terms: {
    id: "terms",
    title: "Terms of Service",
    subtitle: `Terms and conditions governing your subscription, account usage, and enterprise cloud storage services provided by ${COMPANY_CONFIG.companyName}.`,
    lastUpdated: "November 2026",
    badge: "Official Service Agreement",
    sections: [
      {
        id: "acceptance",
        title: "1. Acceptance of Terms",
        paragraphs: [
          `These Terms of Service ("Terms") constitute a legally binding agreement between you ("Customer", "User", "you") and ${COMPANY_CONFIG.companyName} ("Company", "${COMPANY_CONFIG.brandName}", "we", "us"), governing your purchase, access, and use of our cloud storage subscriptions, website (${COMPANY_CONFIG.domain}), and related services.`,
          `By purchasing a subscription, activating an account, or using ${COMPANY_CONFIG.brandName}, you represent that you are at least 18 years of age and authorized to bind yourself or the organization you represent to these Terms. If you do not agree to these Terms, you must discontinue use immediately.`,
        ],
      },
      {
        id: "account-storage",
        title: "2. Cloud Storage Provisioning & Account Responsibility",
        paragraphs: [
          `${COMPANY_CONFIG.brandName} provides enterprise-grade high-capacity cloud storage plans ranging from 500 GB up to 50 TB+ on WebMyDrive Workspace infrastructure.`,
        ],
        bullets: [
          "Account Security: You are solely responsible for maintaining the confidentiality of your login credentials and passwords. You agree to immediately notify us of any unauthorized use or security compromise.",
          "Two-Factor Authentication: We strongly recommend enabling Two-Factor Authentication (2FA) for administrative and portal access to prevent credential misuse.",
          "Single License Policy: Each storage plan subscription is licensed for single-organization or individual use and may not be sub-licensed, resold, or shared across multiple independent commercial entities, except under the authorized Distributor Program.",
        ],
      },
      {
        id: "pricing-gst",
        title: "3. Pricing, Billing & 18% GST Tax Invoicing",
        paragraphs: [
          "All transactions on WebMyDrive are subject to transparent Indian pricing and statutory compliance:",
        ],
        bullets: [
          "Currency & Taxes: All prices are listed in Indian Rupees (INR). Subscriptions are subject to statutory 18% Goods and Services Tax (GST) as displayed at checkout.",
          "Input Tax Credit (ITC): Corporate and business customers providing a valid 15-character GSTIN will receive an automated, official B2B tax invoice containing SAC/HSN codes and digital authentication for Input Tax Credit claims.",
          "Billing Cycles: Subscriptions are billed in advance on either a monthly or yearly billing schedule as selected during purchase.",
          "Payment Processing: Payments are settled through authorized, PCI-compliant payment gateways (Zoho Payments). Successful transactions trigger immediate license provisioning.",
        ],
      },
      {
        id: "renewals-grace",
        title: "4. Renewals, Advance Extensions & Grace Periods",
        paragraphs: [
          "To ensure seamless business continuity for your stored files:",
        ],
        bullets: [
          "Advance Renewal Preservation: When you renew an active plan before its expiration date, the new subscription period is added directly to your existing expiration date. You never forfeit active prepaid days by renewing early.",
          "Expiry Notifications: Automated renewal reminders are sent to your registered email and WhatsApp prior to plan expiration.",
          "Grace Period & Data Safety: If a plan expires, your account enters a temporary grace period. Write access may be restricted, but stored files are safely held to allow timely renewal before storage volumes are scheduled for decommissioning.",
          "Plan Upgrades: You may upgrade your storage tier (e.g., from 1 TB to 5 TB or 50 TB) at any time through the customer portal with prorated adjustments.",
        ],
      },
      {
        id: "acceptable-use",
        title: "5. Acceptable Use Policy (AUP)",
        paragraphs: [
          "You agree to use WebMyDrive in full compliance with all applicable Indian and international laws. You strictly agree NOT to upload, store, share, or transmit:",
        ],
        bullets: [
          "Malware, ransomware, trojans, spyware, keyloggers, or software designed to compromise or exploit systems.",
          "Copyright-infringing materials, pirated media, cracked software, or content violating third-party intellectual property rights.",
          "Content that violates Indian cyber laws, defamatory material, fraudulent schemes, or illicit media.",
          "Automated scripts, scrapers, or excessive continuous API requests designed to overburden or degrade service infrastructure.",
          "Any material promoting illegal activities or threatening national cybersecurity.",
        ],
      },
      {
        id: "distributor-terms",
        title: "6. Distributor & Partner Terms",
        paragraphs: [
          "For approved participants in the WebMyDrive Distributor & Reseller Program:",
        ],
        bullets: [
          "Eligibility: Distributors must maintain an active qualifying WebMyDrive account (50 TB+) and submit verified KYC documentation (PAN, Aadhar, GSTIN).",
          "Commission Structure: Tiered commissions (Starter 20%, Silver 25%, Gold 30%, Platinum 35%) are calculated on net sales generated via registered distributor referral codes or portal links.",
          "Settlement & TDS: Payouts are reviewed manually and processed weekly via direct bank transfer (NEFT/RTGS/IMPS) or UPI. Payouts comply with Indian Income Tax TDS guidelines where applicable.",
        ],
      },
      {
        id: "sla-availability",
        title: "7. Service Availability & Maintenance",
        paragraphs: [
          `We target 99.9% uptime for cloud storage availability and administrative portals. While we employ resilient multi-server architecture with automated failover, scheduled maintenance windows may occasionally occur during off-peak hours with advance notification.`,
          `${COMPANY_CONFIG.brandName} shall not be held liable for disruptions resulting from external internet service provider failures, government telecommunication restrictions, or force majeure events.`,
        ],
      },
      {
        id: "limitation-liability",
        title: "8. Limitation of Liability & Disclaimers",
        paragraphs: [
          `To the maximum extent permitted by applicable Indian law, ${COMPANY_CONFIG.companyName} its directors, officers, and employees shall not be liable for any indirect, incidental, special, or consequential damages, including loss of profits, business interruption, or data loss arising from your use or inability to use the Service.`,
          `While we maintain high-availability encrypted cloud infrastructure, customers are advised to maintain independent offsite backups for mission-critical archives.`,
        ],
      },
      {
        id: "jurisdiction",
        title: "9. Governing Law & Jurisdiction",
        paragraphs: [
          `These Terms shall be governed by, interpreted, and construed in accordance with the laws of the Republic of India.`,
          `Any legal claim, dispute, or proceeding arising under or in connection with these Terms or the Service shall be subject to the exclusive jurisdiction of the competent courts located in Ahmedabad, Gujarat, India.`,
        ],
      },
      {
        id: "contact-support",
        title: "10. Customer Support & Inquiries",
        paragraphs: [
          `For billing inquiries, account support, or legal questions, please contact our team:`,
          `Entity: ${COMPANY_CONFIG.companyName}\nBrand: ${COMPANY_CONFIG.brandName}\nSupport Email: ${COMPANY_CONFIG.supportEmail}\nSupport Helpline: ${COMPANY_CONFIG.phone}\nHeadquarters: ${COMPANY_CONFIG.address}\nSupport Hours: Monday to Friday, 10:00 AM – 7:00 PM IST`,
        ],
      },
    ],
  },

  security: {
    id: "security",
    title: "Security & Compliance Overview",
    subtitle: `Enterprise data protection, encryption protocols, and Indian compliance standards implemented by ${COMPANY_CONFIG.brandName}.`,
    lastUpdated: "November 2026",
    badge: "Enterprise 256-Bit Protection",
    sections: [
      {
        id: "encryption",
        title: "1. Data Encryption at Rest & in Transit",
        paragraphs: [
          "Security is architected into every layer of the WebMyDrive infrastructure:",
        ],
        bullets: [
          "At-Rest Encryption: Stored volumes and file objects are encrypted using military-grade 256-bit Advanced Encryption Standard (AES-256).",
          "In-Transit Encryption: All incoming and outgoing data connections require Transport Layer Security (TLS 1.3), preventing eavesdropping, tampering, or man-in-the-middle attacks.",
          "Key Management: Encryption keys are managed within dedicated cryptographic key vaults with strict key rotation policies.",
        ],
      },
      {
        id: "authentication",
        title: "2. Identity, Access Control & 2FA",
        paragraphs: [
          "We enforce strict identity verification to safeguard your storage workspaces:",
        ],
        bullets: [
          "Two-Factor Authentication (2FA): Support for Time-based One-Time Passwords (TOTP) compatible with Google Authenticator, Microsoft Authenticator, and Authy.",
          "Role-Based Access Control (RBAC): Fine-grained administrative permissions for Superadmin, Operations Admin, and Portal Users.",
          "Tamper-Evident Audit Logging: Comprehensive immutable audit logs recording login attempts, plan changes, administrative actions, and IP addresses.",
        ],
      },
      {
        id: "infrastructure",
        title: "3. Infrastructure Resiliency & Backup",
        paragraphs: [
          "Our cloud storage architecture is built for maximum enterprise durability:",
        ],
        bullets: [
          "Automated Data Redundancy: Multi-server parity and distributed file storage protect against disk hardware failures.",
          "DDoS Mitigation: Intelligent edge protection filters volumetric distributed denial-of-service attacks before traffic reaches storage endpoints.",
          "Automated Database Snapshots: Daily encrypted database backups with point-in-time recovery capabilities.",
        ],
      },
      {
        id: "payment-compliance",
        title: "4. Payment & Indian Compliance Standards",
        paragraphs: [
          "Full adherence to Indian financial and cyber security standards:",
        ],
        bullets: [
          "PCI-DSS Level 1: All payment transactions are processed through certified Zoho Payments gateways. Zero cardholder data is stored on our systems.",
          "18% GST & Taxation: Fully compliant with the Central Goods and Services Tax (CGST) and State GST (SGST/IGST) frameworks.",
          "DPDP Act, 2023: Aligned with the provisions of India's Digital Personal Data Protection Act for responsible handling of personal data.",
        ],
      },
    ],
  },
};
