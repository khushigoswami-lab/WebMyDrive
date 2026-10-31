import { COMPANY_CONFIG } from "@/lib/api-config";

// Migration tool URL — can be overridden via VITE_MIGRATION_TOOL_URL in environment
export const MIGRATION_TOOL_URL =
  import.meta.env.VITE_MIGRATION_TOOL_URL ||
  `mailto:${COMPANY_CONFIG.supportEmail}?subject=Assisted%20Cloud%20Storage%20Migration%20Request`;
