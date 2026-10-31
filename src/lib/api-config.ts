/**
 * Environment and API configuration
 * Adjust these URLs based on your deployment environment
 */

export const APP_DOMAIN = import.meta.env.VITE_APP_DOMAIN || "webmydrive.com";

export const COMPANY_CONFIG = {
  companyName: import.meta.env.VITE_COMPANY_NAME || "Technodoc Solutions",
  brandName: import.meta.env.VITE_BRAND_NAME || "WebMyDrive",
  supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || "support@technodoc.in",
  salesEmail: import.meta.env.VITE_SALES_EMAIL || "support@technodoc.in",
  phone: import.meta.env.VITE_SUPPORT_PHONE || "+91 98250 27360",
  phoneRaw: import.meta.env.VITE_SUPPORT_PHONE_RAW || "919825027360",
  whatsappUrl: import.meta.env.VITE_WHATSAPP_URL || "https://wa.me/919825027360",
  address: import.meta.env.VITE_COMPANY_ADDRESS || "Ahmedabad, Gujarat, India",
  domain: APP_DOMAIN,
};

export const API_CONFIG = {
  // Admin Console Backend
  ADMIN_API_URL: (() => {
    const url = import.meta.env.VITE_ADMIN_API_URL || "";
    if (!import.meta.env.DEV && (url.includes("localhost") || url.includes("127.0.0.1"))) {
      return "";
    }
    return url;
  })(),

  CLOUD_PLAN_MANAGER_URL: import.meta.env.VITE_CLOUD_PLAN_MANAGER_URL || (typeof window !== "undefined" ? window.location.origin : "https://webmydrive.com"),

  // Redirect destination after successful plan purchase
  PURCHASE_SUCCESS_REDIRECT: import.meta.env.VITE_PURCHASE_SUCCESS_REDIRECT || (typeof window !== "undefined" ? `${window.location.origin}/login` : "/login"),
};

export default API_CONFIG;
