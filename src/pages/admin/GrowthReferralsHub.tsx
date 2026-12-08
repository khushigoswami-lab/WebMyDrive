import { Navigate, useSearchParams } from "react-router-dom";
import { Gift, GitBranch, Tag } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { usePermissions, ModuleKey } from "@/contexts/PermissionsContext";
import { useUser } from "@/contexts/UserContext";
import ReferralEngine from "./ReferralEngine";
import AssignReferral from "./AssignReferral";
import Vouchers from "./Vouchers";

interface HubTab {
  value: string;
  label: string;
  module: ModuleKey;
  icon: typeof Gift;
  render: () => React.ReactNode;
}

const HUB_TABS: HubTab[] = [
  {
    value: "referral-engine",
    label: "Referral Engine",
    module: "referralEngine",
    icon: Gift,
    render: () => <ReferralEngine embedded />,
  },
  {
    value: "assign-referral",
    label: "Assign Referral",
    module: "assignDistributor",
    icon: GitBranch,
    render: () => <AssignReferral embedded />,
  },
  {
    value: "vouchers",
    label: "Vouchers",
    module: "vouchers",
    icon: Tag,
    render: () => <Vouchers embedded />,
  },
];

export default function GrowthReferralsHub() {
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
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Growth &amp; Referrals</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Configure referral programs, manual referral attribution, and promotional vouchers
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
