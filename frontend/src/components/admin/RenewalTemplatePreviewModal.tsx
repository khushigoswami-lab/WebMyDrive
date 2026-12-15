import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MessageSquare, RotateCcw, Send, Settings2 } from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_RENEWAL_TEMPLATES,
  RenewalTemplate,
  RenewalTemplateCode,
  RenewalTemplateUserContext,
  pickRenewalTemplateForDays,
  renderRenewalTemplate,
} from "@/lib/renewalTemplates";

interface RenewalTemplatePreviewModalProps {
  open: boolean;
  onClose: () => void;
  user: (RenewalTemplateUserContext & { phone?: string | null; recoveryPhone?: string | null }) | null;
  templates: RenewalTemplate[];
  onSent?: () => void;
  onOpenSettings?: () => void;
}

export default function RenewalTemplatePreviewModal({
  open,
  onClose,
  user,
  templates,
  onSent,
  onOpenSettings,
}: RenewalTemplatePreviewModalProps) {
  const activeTemplates = templates.length > 0 ? templates : DEFAULT_RENEWAL_TEMPLATES;
  const [selectedCode, setSelectedCode] = useState<RenewalTemplateCode>("R1");
  const [messageText, setMessageText] = useState("");
  const [phoneInput, setPhoneInput] = useState("");

  useEffect(() => {
    if (!open || !user) return;
    const auto = pickRenewalTemplateForDays(activeTemplates, user.daysUntilRenewal);
    setSelectedCode(auto.code);
    setMessageText(renderRenewalTemplate(auto.body, user));
    setPhoneInput(user.phone || user.recoveryPhone || "");
  }, [open, user, activeTemplates]);

  if (!user) return null;

  const handleSelectTemplate = (tpl: RenewalTemplate) => {
    setSelectedCode(tpl.code);
    setMessageText(renderRenewalTemplate(tpl.body, user));
  };

  const handleResetPreview = () => {
    const tpl = activeTemplates.find((t) => t.code === selectedCode) || activeTemplates[0];
    setMessageText(renderRenewalTemplate(tpl.body, user));
  };

  const handleOpenWhatsApp = () => {
    const rawNumber = phoneInput.replace(/[^0-9]/g, "");
    if (!rawNumber) {
      toast.error("Please enter a valid phone number");
      return;
    }
    if (!messageText.trim()) {
      toast.error("Message cannot be empty");
      return;
    }
    const waUrl = `https://wa.me/${rawNumber}?text=${encodeURIComponent(messageText)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    onSent?.();
    onClose();
  };

  const daysBadge =
    user.daysUntilRenewal === null || user.daysUntilRenewal === undefined
      ? "No renewal date"
      : user.daysUntilRenewal < 0
      ? `${Math.abs(user.daysUntilRenewal)}d overdue`
      : user.daysUntilRenewal === 0
      ? "Due today"
      : `${user.daysUntilRenewal}d left`;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-card border-border p-6 shadow-2xl rounded-2xl">
        <DialogHeader className="border-b border-border/60 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <DialogTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
                <MessageSquare className="w-5 h-5 text-emerald-600" />
                WhatsApp Renewal Message ({selectedCode})
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-1">
                {user.name || user.email} · {user.plan || "Cloud Storage"} ·{" "}
                <span className="font-semibold text-foreground">{daysBadge}</span>
              </DialogDescription>
            </div>
            {onOpenSettings && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="h-8 text-xs gap-1.5 shrink-0"
              >
                <Settings2 className="w-3.5 h-3.5" />
                Configure R1–R6
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Template Selector Pills */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-2">
              Select Template (auto-selected by remaining days)
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {activeTemplates.map((tpl) => {
                const isSelected = tpl.code === selectedCode;
                return (
                  <button
                    key={tpl.code}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30"
                        : "bg-surface-2 border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold">{tpl.code}</span>
                      <span className="text-[10px] opacity-80">{tpl.daysBefore}d</span>
                    </div>
                    <div className="text-[10px] truncate opacity-80 mt-0.5">{tpl.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phone Number */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">
              WhatsApp Number
            </label>
            <input
              type="text"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="e.g. +919876543210"
              className="w-full h-9 px-3 rounded-lg bg-surface-2 border border-border text-sm text-foreground focus:outline-none focus:border-primary"
            />
          </div>

          {/* Editable Preview */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Message Preview (Editable)
              </label>
              <button
                type="button"
                onClick={handleResetPreview}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset to {selectedCode}
              </button>
            </div>
            <Textarea
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              rows={11}
              className="bg-surface-2 border-border text-sm font-normal leading-relaxed resize-y"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleOpenWhatsApp}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              <Send className="w-4 h-4" />
              Open WhatsApp
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
