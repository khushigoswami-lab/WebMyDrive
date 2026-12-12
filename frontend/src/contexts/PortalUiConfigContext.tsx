import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from "react";
import { api } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";

export type AccountClickAction = "invoices" | "portal" | "edit" | "none";

export interface PortalUiConfig {
  accounts: {
    showInvoiceKpiStrip: boolean;
    showNeedsAttachFilter: boolean;
    showSourceFilter: boolean;
    showStorageColumn: boolean;
    showPlanRenewalColumn: boolean;
    showSharedDrivesColumn: boolean;
    showInvoicesColumn: boolean;
    showFollowupColumn: boolean;
    showStatusColumn: boolean;
    showFollowupToggleBtn: boolean;
    accountClickAction: AccountClickAction;
    pageSize: number;
  };
  invoices: {
    showKpiCards: boolean;
    defaultGroupByRenewal: boolean;
    customerClickOpensModal: boolean;
    confirmBeforeDelete: boolean;
  };
  transactionsModal: {
    showKpiCards: boolean;
    defaultGroupByRenewal: boolean;
    confirmBeforeDelete: boolean;
  };
}

export const DEFAULT_PORTAL_UI_CONFIG: PortalUiConfig = {
  accounts: {
    showInvoiceKpiStrip: true,
    showNeedsAttachFilter: true,
    showSourceFilter: true,
    showStorageColumn: true,
    showPlanRenewalColumn: true,
    showSharedDrivesColumn: true,
    showInvoicesColumn: true,
    showFollowupColumn: false,
    showStatusColumn: true,
    showFollowupToggleBtn: true,
    accountClickAction: "invoices",
    pageSize: 20,
  },
  invoices: {
    showKpiCards: true,
    defaultGroupByRenewal: false,
    customerClickOpensModal: true,
    confirmBeforeDelete: true,
  },
  transactionsModal: {
    showKpiCards: true,
    defaultGroupByRenewal: true,
    confirmBeforeDelete: true,
  },
};

export function mergePortalUiConfig(raw: any): PortalUiConfig {
  if (!raw || typeof raw !== "object") {
    return {
      accounts: { ...DEFAULT_PORTAL_UI_CONFIG.accounts },
      invoices: { ...DEFAULT_PORTAL_UI_CONFIG.invoices },
      transactionsModal: { ...DEFAULT_PORTAL_UI_CONFIG.transactionsModal },
    };
  }
  return {
    accounts: {
      ...DEFAULT_PORTAL_UI_CONFIG.accounts,
      ...(raw.accounts && typeof raw.accounts === "object" ? raw.accounts : {}),
    },
    invoices: {
      ...DEFAULT_PORTAL_UI_CONFIG.invoices,
      ...(raw.invoices && typeof raw.invoices === "object" ? raw.invoices : {}),
    },
    transactionsModal: {
      ...DEFAULT_PORTAL_UI_CONFIG.transactionsModal,
      ...(raw.transactionsModal && typeof raw.transactionsModal === "object"
        ? raw.transactionsModal
        : {}),
    },
  };
}

interface PortalUiConfigContextValue {
  uiConfig: PortalUiConfig;
  loading: boolean;
  saveUiConfig: (next: PortalUiConfig) => Promise<void>;
  hydrateUiConfig: (raw: any) => void;
  reloadUiConfig: () => void;
}

const PortalUiContext = createContext<PortalUiConfigContextValue>({
  uiConfig: DEFAULT_PORTAL_UI_CONFIG,
  loading: false,
  saveUiConfig: async () => {},
  hydrateUiConfig: () => {},
  reloadUiConfig: () => {},
});

export function PortalUiConfigProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const [uiConfig, setUiConfig] = useState<PortalUiConfig>(DEFAULT_PORTAL_UI_CONFIG);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);

  const role = (user?.role ?? "").toUpperCase();
  const isAdminSession = role === "ADMIN" || role === "SUPERADMIN";

  useEffect(() => {
    if (!isAdminSession) return;
    let cancelled = false;
    setLoading(true);
    api
      .get("/admin/config?type=PORTAL_UI_SETTINGS")
      .then((data: any) => {
        if (!cancelled && data && typeof data === "object") {
          setUiConfig(mergePortalUiConfig(data));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdminSession, tick]);

  const hydrateUiConfig = useCallback((raw: any) => {
    if (raw && typeof raw === "object") {
      setUiConfig(mergePortalUiConfig(raw));
    }
  }, []);

  const saveUiConfig = useCallback(async (next: PortalUiConfig) => {
    const merged = mergePortalUiConfig(next);
    await api.post("/admin/config", {
      type: "PORTAL_UI_SETTINGS",
      data: merged,
    });
    setUiConfig(merged);
  }, []);

  return (
    <PortalUiContext.Provider
      value={{
        uiConfig,
        loading,
        saveUiConfig,
        hydrateUiConfig,
        reloadUiConfig: () => setTick((t) => t + 1),
      }}
    >
      {children}
    </PortalUiContext.Provider>
  );
}

export function usePortalUiConfig() {
  return useContext(PortalUiContext);
}
