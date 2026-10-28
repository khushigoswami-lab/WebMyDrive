import { useState } from "react";
import { Link } from "react-router-dom";
import { Gift, Copy, Check, ExternalLink, Share2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useUser } from "@/contexts/UserContext";

interface UserReferralShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  creditBalance?: number;
  totalReferrals?: number;
}

export default function UserReferralShareModal({
  open,
  onOpenChange,
  creditBalance = 0,
  totalReferrals = 0,
}: UserReferralShareModalProps) {
  const { user } = useUser();
  const [copied, setCopied] = useState(false);

  const refCode = user?.referralCode || "";
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const refUrl = `${window.location.origin}${base}/ref/${refCode}`;

  const handleCopy = () => {
    if (!refCode) return;
    navigator.clipboard.writeText(refUrl);
    setCopied(true);
    toast.success("Referral link copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(
      `Get reliable cloud storage with WebMyDrive! Sign up using my referral link for an exclusive discount: ${refUrl}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-magenta/10 text-brand-magenta flex items-center justify-center">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-foreground">Share Your Referral Link</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Earn wallet credits for renewal every time a friend signs up.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          {/* Referral Link Box */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-foreground">Your Personal Referral Link</span>
            <div className="flex items-center gap-2 bg-surface-2 border border-border rounded-lg p-2">
              <span className="font-mono text-xs text-foreground truncate flex-1 select-all">
                {refCode ? refUrl : "Generating link..."}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={handleCopy}
                disabled={!refCode}
                className="h-7 text-xs gap-1 border-border shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 gap-2 p-3 bg-muted/30 border border-border rounded-xl">
            <div>
              <p className="text-[11px] text-muted-foreground">Total Referred</p>
              <p className="text-base font-bold text-foreground mt-0.5">{totalReferrals} users</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">Wallet Balance</p>
              <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                ₹{creditBalance.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Share shortcuts */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleShareWhatsApp}
              className="flex-1 h-8 text-xs gap-1.5 border-border"
            >
              <Share2 className="w-3.5 h-3.5 text-emerald-600" /> Share on WhatsApp
            </Button>
            <Link to="/user/referrals" onClick={() => onOpenChange(false)} className="flex-1">
              <Button size="sm" variant="secondary" className="w-full h-8 text-xs gap-1.5">
                Full History <ExternalLink className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
