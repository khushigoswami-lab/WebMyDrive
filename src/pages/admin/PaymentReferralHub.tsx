import { useSearchParams } from "react-router-dom";
import { ClipboardList, GitBranch } from "lucide-react";
import { cn } from "@/lib/utils";
import PaymentAudit from "./PaymentAudit";
import AssignReferral from "./AssignReferral";

const TABS = [
  { id: "payment-audit", label: "Payment Audit", icon: ClipboardList },
  { id: "assign-referral", label: "Assign Referral", icon: GitBranch },
] as const;

export default function PaymentReferralHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("tab") || "payment-audit";
  const activeTab = TABS.some((t) => t.id === requested) ? requested : "payment-audit";

  const selectTab = (id: string) => {
    setSearchParams(id === "payment-audit" ? {} : { tab: id }, { replace: true });
  };

  return (
    <div className="p-6 space-y-6 max-w-[1600px] mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Payment Audit &amp; Referrals</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Verify transaction audits and manage manual referral assignments
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-b border-border/60 pb-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                isActive
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-surface-2 text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "payment-audit" && <PaymentAudit embedded />}
      {activeTab === "assign-referral" && <AssignReferral embedded />}
    </div>
  );
}
