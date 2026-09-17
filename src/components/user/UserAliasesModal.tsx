import { useState, useEffect } from "react";
import { AtSign, Plus, Trash2, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useUser } from "@/contexts/UserContext";
import { APP_DOMAIN } from "@/lib/api-config";

interface AliasItem {
  id: number;
  aliasEmail: string;
  createdAt?: string;
}

interface UserAliasesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function UserAliasesModal({ open, onOpenChange }: UserAliasesModalProps) {
  const { user } = useUser();
  const [aliases, setAliases] = useState<AliasItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [newAliasName, setNewAliasName] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (open) {
      fetchAliases();
      setNewAliasName("");
    }
  }, [open]);

  const fetchAliases = async () => {
    setLoading(true);
    try {
      const res = await api.get("/user/aliases");
      setAliases(Array.isArray(res) ? res : res.aliases || []);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  const handleAddAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    const handle = newAliasName.trim().toLowerCase();
    if (!handle) return;

    const fullAlias = handle.includes("@") ? handle : `${handle}@${APP_DOMAIN}`;

    setAdding(true);
    try {
      const res = await api.post("/user/aliases", { aliasEmail: fullAlias });
      toast.success(res.message || "Alias added successfully!");
      setNewAliasName("");
      fetchAliases();
    } catch (err: any) {
      toast.error(err.message || "Failed to add alias");
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveAlias = async (id: number) => {
    try {
      await api.delete(`/user/aliases/${id}`);
      toast.success("Alias removed");
      setAliases((prev) => prev.filter((a) => a.id !== id));
    } catch (err: any) {
      toast.error(err.message || "Failed to remove alias");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <AtSign className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-foreground">Email Aliases</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Secondary addresses delivering directly into your primary inbox.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs">
          {/* Add Alias Form */}
          <form onSubmit={handleAddAlias} className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Add New Alias</Label>
            <div className="flex gap-2">
              <div className="flex-1 relative flex items-center">
                <Input
                  value={newAliasName}
                  onChange={(e) => setNewAliasName(e.target.value)}
                  placeholder="marketing"
                  disabled={adding}
                  className="h-8 text-xs font-mono pr-24"
                  required
                />
                <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none font-mono">
                  @{APP_DOMAIN}
                </span>
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={adding || !newAliasName.trim()}
                className="h-8 text-xs gap-1 px-3 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
              >
                {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Add
              </Button>
            </div>
          </form>

          {/* Existing Aliases List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Active Aliases ({aliases.length})</span>
              <span>Primary: {user?.email}</span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-6 text-xs text-muted-foreground gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading aliases...
              </div>
            ) : aliases.length === 0 ? (
              <div className="p-4 text-center rounded-lg border border-dashed border-border text-muted-foreground">
                <p className="text-xs font-medium">No secondary aliases yet</p>
                <p className="text-[11px] mt-0.5">Add an alias above to receive emails at multiple addresses.</p>
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {aliases.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-surface-2 border border-border/80 text-xs"
                  >
                    <span className="font-mono text-foreground font-medium truncate pr-2">
                      {a.aliasEmail}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleRemoveAlias(a.id)}
                      className="h-6 w-6 p-0 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                      title="Remove alias"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
