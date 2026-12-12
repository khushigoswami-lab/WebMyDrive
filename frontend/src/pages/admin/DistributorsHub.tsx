import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Handshake, Briefcase, CreditCard, Users } from "lucide-react";
import { usePermissions, ModuleKey } from "@/contexts/PermissionsContext";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import Distributors from "./Distributors";
import DistributorApplications from "./DistributorApplications";
import DistributorPayoutsAdmin from "./DistributorPayoutsAdmin";
import AssignDistributor from "./AssignDistributor";

interface HubTab {
  id: string;
  label: string;
  module: ModuleKey;
  icon: React.ComponentType<{ className?: string }>;
}

const ALL_TABS: HubTab[] = [
  { id: "distributors", label: "Distributors", module: "distributors", icon: Handshake },
  { id: "applications", label: "Applications", module: "distributorApplications", icon: Briefcase },
  { id: "payouts", label: "Payouts", module: "distributorPayouts", icon: CreditCard },
  { id: "assign", label: "Assign Distributor", module: "assignDistributor", icon: Users },
];

export default function DistributorsHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isSuperAdmin, can } = usePermissions();
  const [pendingPayoutCount, setPendingPayoutCount] = useState(0);

  const visibleTabs = ALL_TABS.filter((t) => isSuperAdmin || can(t.module, "view"));
  const requested = searchParams.get("tab") || "";
  const activeTab =
    visibleTabs.find((t) => t.id === requested)?.id ||
    visibleTabs[0]?.id ||
    "distributors";

  useEffect(() => {
    if (!isSuperAdmin && !can("distributorPayouts", "view")) return;
    api
      .get("/admin/distributor-payouts")
      .then((res: any) => {
        const list = res?.payouts || [];
        setPendingPayoutCount(list.filter((p: any) => p.status === "PENDING").length);
      })
      .catch(() => {});
  }, [isSuperAdmin, can]);

  const selectTab = (id: string) => {
    setSearchParams(id === visibleTabs[0]?.id ? {} : { tab: id }, { replace: true });
  };

  return (
    <div className="p-6 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Distributors</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Manage distributor partners, applications, payout requests, and customer assignments
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface-2/80 border border-border/60 self-start lg:self-auto">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/60"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.id === "payouts" && pendingPayoutCount > 0 && (
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none",
                      isActive ? "bg-white/20 text-white" : "bg-amber-500 text-white"
                    )}
                  >
                    {pendingPayoutCount > 99 ? "99+" : pendingPayoutCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === "distributors" && <Distributors embedded />}
      {activeTab === "applications" && <DistributorApplications embedded />}
      {activeTab === "payouts" && <DistributorPayoutsAdmin embedded />}
      {activeTab === "assign" && <AssignDistributor embedded />}
    </div>
  );
}
