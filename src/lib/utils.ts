import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  } else {
    // Fallback for non-HTTPS environments like local dev IPs
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-999999px";
    textArea.style.top = "-999999px";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    return new Promise((resolve, reject) => {
      try {
        const copied = document.execCommand('copy');
        if (copied) {
          resolve();
        } else {
          reject(new Error('Copy failed'));
        }
      } catch (error) {
        reject(error);
      } finally {
        textArea.remove();
      }
    });
  }
}

/**
 * Safely format a date string or timestamp using Intl / Date, never throwing RangeError.
 */
export function safeFormatDate(dateVal?: any, fallback = "—"): string {
  if (!dateVal) return fallback;
  try {
    const raw = String(dateVal);
    const clean = raw.includes(" ") && !raw.includes("T") ? raw.replace(" ", "T") : raw;
    const d = new Date(clean);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return fallback;
  }
}

/**
 * Safely format date and time without throwing on invalid input.
 */
export function safeFormatDateTime(dateVal?: any, fallback = "—"): string {
  if (!dateVal) return fallback;
  try {
    const raw = String(dateVal);
    const clean = raw.includes(" ") && !raw.includes("T") ? raw.replace(" ", "T") : raw;
    const d = new Date(clean);
    if (isNaN(d.getTime())) return fallback;
    return d.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return fallback;
  }
}

/**
 * Safely format distance to now without throwing on invalid dates.
 */
export function safeDistanceToNow(dateVal?: any, fallback = "—"): string {
  if (!dateVal) return fallback;
  try {
    const raw = String(dateVal);
    const clean = raw.includes(" ") && !raw.includes("T") ? raw.replace(" ", "T") : raw;
    const d = new Date(clean);
    if (isNaN(d.getTime())) return fallback;
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (Math.abs(diffSec) < 60) return "just now";
    const diffMin = Math.floor(Math.abs(diffSec) / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDays = Math.floor(diffHr / 24);
    if (diffDays < 30) return `${diffDays}d ago`;
    const diffMonths = Math.floor(diffDays / 30);
    if (diffMonths < 12) return `${diffMonths}mo ago`;
    const diffYears = Math.floor(diffMonths / 12);
    return `${diffYears}y ago`;
  } catch {
    return fallback;
  }
}

/**
 * Safely formats any numeric input to a locale string without throwing TypeError.
 */
export function safeToLocale(val: any, locale = "en-IN", options?: Intl.NumberFormatOptions): string {
  if (val === null || val === undefined) return "0";
  const num = typeof val === "number" ? val : parseFloat(String(val).replace(/[^0-9.-]/g, ""));
  if (isNaN(num)) return "0";
  return num.toLocaleString(locale, options);
}

/**
 * Format bytes into human readable B, KB, MB, GB, TB
 */
export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const tb = bytes / (1024 ** 4);
  if (tb >= 1) return tb.toFixed(2) + " TB";
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return gb.toFixed(2) + " GB";
  const mb = bytes / (1024 ** 2);
  if (mb >= 1) return mb.toFixed(1) + " MB";
  const kb = bytes / 1024;
  if (kb >= 1) return kb.toFixed(1) + " KB";
  return bytes + " B";
}

/**
 * Generates an authentication URL for any Google App (Drive, Gmail, Docs, etc.) targeting
 * the user's specific WebMyDrive account.
 *
 * Uses Google's AddSession endpoint with the specific user email and authuser continue parameter.
 * - If the account is NOT logged in: Google shows the Sign-In / First-time setup ("Welcome to your new account") screen
 *   with the WebMyDrive email pre-filled, without silently falling back to whatever personal Google account is active in the browser.
 * - If the account IS already logged in: Google opens the destination directly under that account.
 */
export function getGoogleAppAuthUrl(targetUrl: string, targetEmail?: string | null): string {
  const cleanUrl = targetUrl?.trim() || "https://drive.google.com";
  const email = targetEmail?.trim();
  if (!email) {
    return `https://accounts.google.com/AddSession?continue=${encodeURIComponent(cleanUrl)}`;
  }
  const sep = cleanUrl.includes("?") ? "&" : "?";
  const continueWithAuth = `${cleanUrl}${sep}authuser=${encodeURIComponent(email)}`;
  return `https://accounts.google.com/AddSession?Email=${encodeURIComponent(email)}&continue=${encodeURIComponent(continueWithAuth)}`;
}


