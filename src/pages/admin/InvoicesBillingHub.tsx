import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Receipt, CreditCard, ShieldCheck } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { usePermissions, type ModuleKey } from "@/contexts/PermissionsContext";
import { useUser } from "@/contexts/UserContext";
import AdminInvoices from "./AdminInvoices";
import Billing from "./Billing";
import PaymentAudit from "./PaymentAudit";

interface HubTab {
  id: "invoices" | "orders" | "payment-audit";
  label: string;
  module: ModuleKey;
  icon: typeof Receipt;
}

const HUB_TABS: HubTab[] = [
  { id: "invoices", label: "Invoices", module: "invoices", icon: Receipt },
  { id: "orders", label: "Orders", module: "orders", icon: CreditCard },
  { id: "payment-audit", label: "Payment Audit", module: "assignDistributor", icon: ShieldCheck },
];

export default function InvoicesBillingHub() {
  const { can } = usePermissions();
  const { user } = useUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const isSuperAdmin = (user?.role ?? "").toUpperCase() === "SUPERADMIN";

  const visibleTabs = useMemo(
    () => HUB_TABS.filter((tab) => isSuperAdmin || can(tab.module, "view")),
    [isSuperAdmin, can]
  );

  const requestedTab = searchParams.get("tab") || "";
  // AdminInvoices reads ?tab=gaps&renewalYear=NONE directly; keep `invoices` active in the hub.
  const normalizedTab = requestedTab === "gaps" ? "invoices" : requestedTab;

  const activeTab = useMemo(() => {
    if (visibleTabs.some((t) => t.id === normalizedTab)) {
      return normalizedTab;
    }
    return visibleTabs[0]?.id ?? "invoices";
  }, [visibleTabs, normalizedTab]);

  const handleTabChange = (nextTab: string) => {
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  if (visibleTabs.length === 0) {
    return null;
  }

  return (
    <div className="p-6 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Invoices &amp; Billing
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage customer invoices, order history, and payment reconciliation audits
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <TabsList className="w-full justify-start h-auto p-1.5 bg-muted/50 border border-border rounded-xl mb-6 flex flex-wrap gap-1">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className="gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {visibleTabs.some((t) => t.id === "invoices") && (
          <TabsContent value="invoices">
            <AdminInvoices embedded />
          </TabsContent>
        )}
        {visibleTabs.some((t) => t.id === "orders") && (
          <TabsContent value="orders">
            <Billing embedded />
          </TabsContent>
        )}
        {visibleTabs.some((t) => t.id === "payment-audit") && (
          <TabsContent value="payment-audit">
            <PaymentAudit embedded />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
