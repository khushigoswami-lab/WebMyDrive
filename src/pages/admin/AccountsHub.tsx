import { useMemo } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Users as UsersIcon, Download, ArrowLeftRight } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { usePermissions, type ModuleKey } from "@/contexts/PermissionsContext";
import { useUser } from "@/contexts/UserContext";
import Users from "./Users";
import ImportUsers from "./ImportUsers";
import ChangePlan from "./ChangePlan";

interface HubTab {
  id: "accounts" | "import" | "change-plan";
  label: string;
  module: ModuleKey;
  icon: typeof UsersIcon;
  render: () => JSX.Element;
}

const HUB_TABS: HubTab[] = [
  {
    id: "accounts",
    label: "All Accounts",
    module: "users",
    icon: UsersIcon,
    render: () => <Users embedded />,
  },
  {
    id: "import",
    label: "Import Users",
    module: "importUsers",
    icon: Download,
    render: () => <ImportUsers embedded />,
  },
  {
    id: "change-plan",
    label: "Change Plan",
    module: "changePlan",
    icon: ArrowLeftRight,
    render: () => <ChangePlan embedded />,
  },
];

export default function AccountsHub() {
  const { can } = usePermissions();
  const { user } = useUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const isSuperAdmin = (user?.role ?? "").toUpperCase() === "SUPERADMIN";

  const visibleTabs = useMemo(
    () => HUB_TABS.filter((tab) => isSuperAdmin || can(tab.module, "view")),
    [isSuperAdmin, can]
  );

  if (visibleTabs.length === 0) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const requestedTab = searchParams.get("tab") || "";
  const activeTab = visibleTabs.some((t) => t.id === requestedTab)
    ? requestedTab
    : visibleTabs[0].id;

  const handleTabChange = (nextTab: string) => {
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  return (
    <div className="p-6 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Accounts
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage domain users, Google Workspace imports, and subscription plan changes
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
                <Icon className="w-3.5 h-3.5" /> {tab.label}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {visibleTabs.map((tab) => (
          <TabsContent key={tab.id} value={tab.id}>
            {tab.render()}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
