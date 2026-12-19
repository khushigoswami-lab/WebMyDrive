import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, RotateCcw, Save, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  DEFAULT_RENEWAL_TEMPLATES,
  RENEWAL_TEMPLATE_VARIABLES,
  RenewalTemplate,
  RenewalTemplateCode,
} from "@/lib/renewalTemplates";

interface RenewalTemplatesSettingsModalProps {
  open: boolean;
  onClose: () => void;
  templates: RenewalTemplate[];
  onSaved: (updated: RenewalTemplate[]) => void;
}

export default function RenewalTemplatesSettingsModal({
  open,
  onClose,
  templates,
  onSaved,
}: RenewalTemplatesSettingsModalProps) {
  const [drafts, setDrafts] = useState<RenewalTemplate[]>(DEFAULT_RENEWAL_TEMPLATES);
  const [activeCode, setActiveCode] = useState<RenewalTemplateCode>("T1");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const base = templates.length > 0 ? templates : DEFAULT_RENEWAL_TEMPLATES;
    setDrafts(base.map((t) => ({ ...t })));
  }, [open, templates]);

  const current = drafts.find((d) => d.code === activeCode) || drafts[0];

  const updateCurrent = (patch: Partial<RenewalTemplate>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.code === activeCode ? { ...d, ...patch } : d))
    );
  };

  const handleInsertVariable = (token: string) => {
    updateCurrent({
      body: current.body + (current.body.endsWith(" ") || current.body.endsWith("\n") ? "" : " ") + token,
    });
  };

  const handleResetDefaults = () => {
    setDrafts(DEFAULT_RENEWAL_TEMPLATES.map((t) => ({ ...t })));
    toast.info("Reset R1–R6 to default templates (click Save to apply)");
  };

  const handleSave = async () => {
    for (const d of drafts) {
      if (!d.label.trim()) {
        toast.error(`${d.code}: Label cannot be empty`);
        setActiveCode(d.code);
        return;
      }
      if (!d.body.trim()) {
        toast.error(`${d.code}: Message body cannot be empty`);
        setActiveCode(d.code);
        return;
      }
      if (Number.isNaN(Number(d.daysBefore))) {
        toast.error(`${d.code}: Days before renewal must be a number`);
        setActiveCode(d.code);
        return;
      }
    }

    setSaving(true);
    try {
      const res: any = await api.put("/admin/renewal-templates", {
        templates: drafts.map((d) => ({
          code: d.code,
          label: d.label.trim(),
          daysBefore: Number(d.daysBefore),
          body: d.body,
        })),
      });
      const updated = Array.isArray(res?.templates) ? res.templates : drafts;
      onSaved(updated);
      toast.success("Renewal WhatsApp templates (R1–R6) saved!");
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save templates");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-card border-border p-6 shadow-2xl rounded-2xl">
        <DialogHeader className="border-b border-border/60 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <DialogTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
                <Settings2 className="w-5 h-5 text-primary" />
                Configure Renewal WhatsApp Templates (R1–R6)
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-1">
                Customize remaining-day thresholds, labels, and message templates. Changes apply to all admins.
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetDefaults}
              className="h-8 text-xs gap-1.5 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </Button>
          </div>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* R1-R6 Tabs */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {drafts.map((tpl) => {
              const isSelected = tpl.code === activeCode;
              return (
                <button
                  key={tpl.code}
                  type="button"
                  onClick={() => setActiveCode(tpl.code)}
                  className={`px-2.5 py-2 rounded-lg border text-left transition-all cursor-pointer ${
                    isSelected
                      ? "bg-primary/15 border-primary text-primary ring-1 ring-primary/30"
                      : "bg-surface-2 border-border/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold">{tpl.code}</span>
                    <span className="text-[10px] font-semibold">{tpl.daysBefore}d</span>
                  </div>
                  <div className="text-[10px] truncate opacity-80 mt-0.5">{tpl.label}</div>
                </button>
              );
            })}
          </div>

          {/* Active Template Editor */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">
                {current.code} Label
              </label>
              <Input
                value={current.label}
                onChange={(e) => updateCurrent({ label: e.target.value })}
                placeholder="e.g. Early Heads-Up"
                className="bg-surface-2 border-border"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">
                Days Before Renewal
              </label>
              <Input
                type="number"
                value={current.daysBefore}
                onChange={(e) =>
                  updateCurrent({
                    daysBefore: e.target.value === "" ? 0 : parseInt(e.target.value, 10),
                  })
                }
                className="bg-surface-2 border-border"
              />
            </div>
          </div>

          {/* Variable Chips */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">
              Click to Insert Variable
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RENEWAL_TEMPLATE_VARIABLES.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => handleInsertVariable(v.key)}
                  className="px-2 py-1 rounded-md bg-surface-2 hover:bg-primary/10 border border-border/60 hover:border-primary/40 text-[11px] font-mono text-foreground transition-colors cursor-pointer"
                  title={v.label}
                >
                  {v.key}
                </button>
              ))}
            </div>
          </div>

          {/* Template Body */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">
              {current.code} Message Template
            </label>
            <Textarea
              value={current.body}
              onChange={(e) => updateCurrent({ body: e.target.value })}
              rows={10}
              className="bg-surface-2 border-border text-sm leading-relaxed resize-y"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSave} disabled={saving} className="gap-1.5">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Templates
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
