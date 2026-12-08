import { Navigate, useSearchParams } from "react-router-dom";
import { Handshake, Briefcase, Wallet, UserPlus } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { usePermissions, ModuleKey } from "@/contexts/PermissionsContext";
import { useUser } from "@/contexts/UserContext";
import Distributors from "./Distributors";
import DistributorApplications from "./DistributorApplications";
import DistributorPayoutsAdmin from "./DistributorPayoutsAdmin";
import AssignDistributor from "./AssignDistributor";

interface HubTab {
  value: string;
  label: string;
  module: ModuleKey;
  icon: typeof Handshake;
  render: () => React.ReactNode;
}

const HUB_TABS: HubTab[] = [
  {
    value: "distributors",
    label: "Distributors",
    module: "distributors",
    icon: Handshake,
    render: () => <Distributors embedded />,
  },
  {
    value: "applications",
    label: "Applications",
    module: "distributorApplications",
    icon: Briefcase,
    render: () => <DistributorApplications embedded />,
  },
  {
    value: "payouts",
    label: "Payouts",
    module: "distributorPayouts",
    icon: Wallet,
    render: () => <DistributorPayoutsAdmin embedded />,
  },
  {
    value: "assign",
    label: "Assign Distributor",
    module: "assignDistributor",
    icon: UserPlus,
    render: () => <AssignDistributor embedded />,
  },
];

export default function DistributorsHub() {
  const { can } = usePermissions();
  const { user } = useUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const isSuperAdmin = (user?.role ?? "").toUpperCase() === "SUPERADMIN";

  const visibleTabs = HUB_TABS.filter((tab) => isSuperAdmin || can(tab.module, "view"));
  if (visibleTabs.length === 0) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const requestedTab = searchParams.get("tab") || "";
  const activeTab = visibleTabs.some((t) => t.value === requestedTab)
    ? requestedTab
    : visibleTabs[0].value;

  const handleTabChange = (nextTab: string) => {
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  return (
    <div className="p-6 space-y-6 max-w-[1600px] mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Distributors</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Manage your reseller partner network, applications, commission payouts, and assignments
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <TabsList className="w-full justify-start h-auto p-1.5 bg-muted/50 border border-border rounded-xl mb-6 flex flex-wrap gap-1">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm"
              >
                <Icon className="w-3.5 h-3.5" /> {tab.label}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {visibleTabs.map((tab) => (
          <TabsContent key={tab.value} value={tab.value}>
            {tab.render()}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
