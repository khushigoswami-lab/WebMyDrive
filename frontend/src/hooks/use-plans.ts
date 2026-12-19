import { useQuery } from "@tanstack/react-query";
import { getApiUrl } from "@/lib/api";

export type BillingPeriod = "monthly" | "quarterly" | "yearly";

export interface Plan {
  id: string;
  name: string;
  storage: string;
  price: string;
  monthlyPrice: number;
  quarterlyTotal: number;   // billed every 3 months
  quarterlyPerMonth: number;
  yearlyPerMonth: number;   // priceINR / 12
  yearlyTotal: number;      // priceINR (annual total)
  yearlyPrice: number;      // kept for Pricing component compat (= yearlyTotal)
  discount?: string;
  quarterlyDiscount?: string;
  coupon?: string;
  isBestSeller?: boolean;
  planFeatures: string[];   // plan-specific features from DB
}

function formatStorageGB(gb: number): string {
  if (gb >= 1000) {
    const divisor = gb % 1024 === 0 ? 1024 : 1000;
    return `${Number((gb / divisor).toFixed(2))} TB Combined Storage`;
  }
  return `${gb} GB Combined Storage`;
}

/** Charge amount for the selected billing period (pre-GST). */
export function planAmountForPeriod(plan: Plan, period: BillingPeriod): number {
  if (period === "yearly") return plan.yearlyTotal;
  if (period === "quarterly") return plan.quarterlyTotal;
  return plan.monthlyPrice;
}

/** Equivalent monthly rate shown on cards. */
export function planDisplayPerMonth(plan: Plan, period: BillingPeriod): number {
  if (period === "yearly") return plan.yearlyPerMonth;
  if (period === "quarterly") return plan.quarterlyPerMonth;
  return plan.monthlyPrice;
}

export function usePlans() {
  return useQuery({
    queryKey: ["plans"],
    queryFn: async (): Promise<Plan[]> => {
      const res = await fetch(getApiUrl("/user/plans"));
      if (!res.ok) throw new Error("fetch failed");
      const data = await res.json();
      const raw: any[] = Array.isArray(data) ? data : (data.plans ?? []);

      return raw
        .filter(p => p.isActive !== 0 && p.isActive !== false)
        .map(plan => {
          const monthly: number = Number(plan.priceMonthlyINR) || Number(plan.price) || 0;
          const rawPriceINR = Number(plan.priceINR) || 0;
          // If priceINR < monthly it was entered as per-month-annually; otherwise it's annual total
          const annualTotal: number = rawPriceINR > 0
            ? (rawPriceINR < monthly ? rawPriceINR * 12 : rawPriceINR)
            : monthly * 12;
          const yearlyPerMonth = Math.round(annualTotal / 12);
          const storageGB: number = Number(plan.storageGB) || 0;

          // Quarterly: use DB field if present, else ~10% off 3× monthly (between monthly & annual)
          const rawQuarterly = Number(plan.priceQuarterlyINR) || 0;
          const quarterlyTotal = rawQuarterly > 0
            ? rawQuarterly
            : Math.round(monthly * 3 * 0.9);
          const quarterlyPerMonth = Math.round(quarterlyTotal / 3);

          // Parse plan-specific custom features
          const planFeatures: string[] = [];
          if (plan.features) {
            try {
              const feats = JSON.parse(plan.features);
              if (Array.isArray(feats)) {
                feats.forEach((f: any) => {
                  const label = typeof f === "string" ? f : (f.label ?? "");
                  if (label) planFeatures.push(label);
                });
              }
            } catch { /* ignore */ }
          }

          // Discount % from price difference vs monthly
          const discountPct = monthly > 0 && yearlyPerMonth < monthly
            ? Math.round((1 - yearlyPerMonth / monthly) * 100)
            : 0;
          const quarterlyDiscountPct = monthly > 0 && quarterlyPerMonth < monthly
            ? Math.round((1 - quarterlyPerMonth / monthly) * 100)
            : 0;

          // Coupon from features text
          let coupon = "";
          const joined = planFeatures.join(" ");
          const couponMatch = joined.match(/Coupon:\s*(\w+)/i);
          if (couponMatch) coupon = couponMatch[1];
          const isBestSeller = /best\s*seller/i.test(joined);

          return {
            id: String(plan.id),
            name: plan.name,
            storage: formatStorageGB(storageGB),
            price: `₹${yearlyPerMonth}`,
            monthlyPrice: monthly,
            quarterlyTotal,
            quarterlyPerMonth,
            yearlyPerMonth,
            yearlyTotal: annualTotal,
            yearlyPrice: annualTotal,
            discount: discountPct > 0 ? `${discountPct}% OFF` : undefined,
            quarterlyDiscount: quarterlyDiscountPct > 0 ? `${quarterlyDiscountPct}% OFF` : undefined,
            coupon: coupon || undefined,
            isBestSeller,
            planFeatures,
          };
        });
    },
  });
}
