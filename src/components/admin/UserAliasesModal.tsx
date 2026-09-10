import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, AtSign, Plus, Trash2, Edit2, Download, Check, AlertCircle,
  Loader2, Mail, ExternalLink, ShieldCheck,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

interface Alias {
  id: number;
  userId: number;
  aliasEmail: string;
  createdAt: string;
  updatedAt?: string;
}

interface UserAliasesModalProps {
  open: boolean;
  user: {
    id: number;
    name: string | null;
    email: string;
  } | null;
  onClose: () => void;
}

export default function UserAliasesModal({ open, user, onClose }: UserAliasesModalProps) {
  const [aliases, setAliases] = useState<Alias[]>([]);
  const [loading, setLoading] = useState(false);

  // Add alias form state
  const [newAliasPrefix, setNewAliasPrefix] = useState("");
  const [domainPart, setDomainPart] = useState("webmydrive.com");
  const [adding, setAdding] = useState(false);

  // Edit alias state
  const [editingAlias, setEditingAlias] = useState<Alias | null>(null);
  const [editAliasValue, setEditAliasValue] = useState("");
  const [updating, setUpdating] = useState(false);

  // Delete confirm state
  const [deleteConfirmAlias, setDeleteConfirmAlias] = useState<Alias | null>(null);
  const [deleting, setDeleting] = useState(false);

  const userDomain = user ? user.email.split("@")[1] || "webmydrive.com" : "webmydrive.com";

  const fetchAliases = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.get(`/admin/users/${user.id}/aliases`);
      setAliases(res.aliases || []);
    } catch (err: any) {
      toast.error(err.message || "Failed to load aliases");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (open && user) {
      fetchAliases();
      setDomainPart(userDomain);
      setNewAliasPrefix("");
      setEditingAlias(null);
      setDeleteConfirmAlias(null);
    }
  }, [open, user, userDomain, fetchAliases]);

  if (!open || !user) return null;

  const handleAddAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrefix = newAliasPrefix.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (!cleanPrefix) {
      toast.error("Please enter an alias username");
      return;
    }

    const fullAlias = `${cleanPrefix}@${domainPart.trim().toLowerCase()}`;
    if (fullAlias === user.email.toLowerCase()) {
      toast.error("Alias cannot be identical to the primary email address");
      return;
    }

    setAdding(true);
    try {
      const res = await api.post(`/admin/users/${user.id}/aliases`, {
        aliasEmail: fullAlias,
      });
      toast.success(res.message || `Alias ${fullAlias} added successfully`);
      if (res.googleSynced) {
        toast.info("Alias also synchronized to Google Workspace");
      }
      setNewAliasPrefix("");
      fetchAliases();
    } catch (err: any) {
      toast.error(err.message || "Failed to create alias");
    } finally {
      setAdding(false);
    }
  };

  const handleStartEdit = (alias: Alias) => {
    setEditingAlias(alias);
    setEditAliasValue(alias.aliasEmail);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAlias) return;
    const clean = editAliasValue.trim().toLowerCase();
    if (!clean || !clean.includes("@")) {
      toast.error("Please enter a valid email address for the alias");
      return;
    }
    if (clean === editingAlias.aliasEmail.toLowerCase()) {
      setEditingAlias(null);
      return;
    }

    setUpdating(true);
    try {
      const res = await api.put(`/admin/users/${user.id}/aliases/${editingAlias.id}`, {
        newAliasEmail: clean,
      });
      toast.success(res.message || "Alias updated successfully");
      if (res.googleSynced) {
        toast.info("Updated in Google Workspace");
      }
      setEditingAlias(null);
      fetchAliases();
    } catch (err: any) {
      toast.error(err.message || "Failed to update alias");
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmAlias) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/admin/users/${user.id}/aliases/${deleteConfirmAlias.id}`);
      toast.success(res.message || "Alias deleted successfully");
      setDeleteConfirmAlias(null);
      fetchAliases();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete alias");
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    const apiUrl = import.meta.env.VITE_ADMIN_API_URL || import.meta.env.VITE_API_URL || "";
    const token = sessionStorage.getItem("wmd_admin_token") || localStorage.getItem("wmd_admin_token") || "";
    const url = `${apiUrl}/api/admin/users/${user.id}/aliases/export`;

    // Fetch with authorization header and download blob
    fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error("Export failed");
        return res.blob();
      })
      .then((blob) => {
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = downloadUrl;
        a.download = `aliases_${user.email.split("@")[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(downloadUrl);
        toast.success("Alias list exported successfully");
      })
      .catch(() => {
        toast.error("Could not export aliases CSV");
      });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border bg-surface-2/40 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <AtSign className="w-5 h-5 text-primary" /> Email Aliases & Alternative IDs
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Primary Account: <span className="font-mono text-foreground font-semibold">{user.email}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={aliases.length === 0}
              className="text-xs border-border gap-1.5 h-8"
              title="Export aliases to CSV"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
            <button
              onClick={onClose}
              className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface-3 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Add New Alias Section */}
          <div className="bg-surface-2/60 rounded-xl p-4 border border-border space-y-3">
            <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-primary" /> Add Alternative Email / Alias
            </h3>
            <form onSubmit={handleAddAlias} className="flex flex-col sm:flex-row gap-2 items-center">
              <div className="flex items-center flex-1 w-full bg-card rounded-md border border-border px-2.5 h-9 focus-within:ring-1 focus-within:ring-primary">
                <Input
                  value={newAliasPrefix}
                  onChange={(e) => setNewAliasPrefix(e.target.value)}
                  placeholder="alias-username"
                  className="border-0 bg-transparent h-full p-0 text-sm font-mono shadow-none focus-visible:ring-0"
                />
                <span className="text-muted-foreground font-mono text-xs font-semibold px-1">@</span>
                <select
                  value={domainPart}
                  onChange={(e) => setDomainPart(e.target.value)}
                  className="bg-transparent border-0 text-xs text-foreground font-mono focus:outline-none cursor-pointer pr-1"
                >
                  <option value={userDomain}>{userDomain}</option>
                  {userDomain !== "webmydrive.com" && <option value="webmydrive.com">webmydrive.com</option>}
                </select>
              </div>
              <Button
                type="submit"
                disabled={adding || !newAliasPrefix.trim()}
                className="bg-primary hover:bg-primary/90 text-white text-xs h-9 px-4 shrink-0 gap-1.5 w-full sm:w-auto"
              >
                {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                {adding ? "Adding..." : "Add Alias"}
              </Button>
            </form>
            <p className="text-[11px] text-muted-foreground">
              Emails sent to this alias will be delivered directly to <span className="font-mono text-foreground">{user.email}</span>.
            </p>
          </div>

          {/* Aliases List Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Configured Aliases ({aliases.length})
              </h3>
            </div>

            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center text-muted-foreground gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <p className="text-xs">Loading aliases...</p>
              </div>
            ) : aliases.length === 0 ? (
              <div className="py-10 border border-dashed border-border rounded-xl text-center p-6 space-y-2 bg-surface-2/20">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center mx-auto text-primary">
                  <AtSign className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-foreground">No aliases configured</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Add an alternative email address above to receive emails at multiple addresses under this account.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-border overflow-hidden bg-card">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border bg-surface-2/60 text-[11px] font-semibold text-muted-foreground uppercase">
                      <th className="px-4 py-2.5 text-left">Alias Address</th>
                      <th className="px-4 py-2.5 text-left">Created</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aliases.map((alias) => {
                      const isEditingThis = editingAlias?.id === alias.id;
                      return (
                        <tr
                          key={alias.id}
                          className="border-b border-border last:border-0 hover:bg-surface-2/30 transition-colors"
                        >
                          <td className="px-4 py-3">
                            {isEditingThis ? (
                              <form onSubmit={handleSaveEdit} className="flex items-center gap-2">
                                <Input
                                  value={editAliasValue}
                                  onChange={(e) => setEditAliasValue(e.target.value)}
                                  className="h-8 text-xs font-mono bg-surface-2 border-border"
                                  autoFocus
                                />
                                <Button
                                  type="submit"
                                  size="sm"
                                  disabled={updating}
                                  className="h-8 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                                >
                                  {updating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setEditingAlias(null)}
                                  className="h-8 px-2 text-xs"
                                >
                                  <X className="w-3 h-3" />
                                </Button>
                              </form>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-foreground">
                                  {alias.aliasEmail}
                                </span>
                                <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-medium">
                                  Active
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                            {alias.createdAt
                              ? formatDistanceToNow(new Date(alias.createdAt), { addSuffix: true })
                              : "—"}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleStartEdit(alias)}
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                title="Edit alias"
                              >
                                <Edit2 className="w-3 h-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleteConfirmAlias(alias)}
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500"
                                title="Delete alias"
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border bg-surface-2/40 flex items-center justify-between shrink-0">
          <p className="text-[11px] text-muted-foreground flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Aliases route automatically to the Google Workspace mailbox.
          </p>
          <Button variant="outline" size="sm" onClick={onClose} className="border-border text-xs">
            Done
          </Button>
        </div>
      </motion.div>

      {/* Delete Alias Confirmation Dialog */}
      <AlertDialog
        open={!!deleteConfirmAlias}
        onOpenChange={(o) => !o && setDeleteConfirmAlias(null)}
      >
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">Delete Alias?</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground space-y-2">
              <p>
                Are you sure you want to remove the alias{" "}
                <span className="font-mono font-semibold text-foreground">
                  {deleteConfirmAlias?.aliasEmail}
                </span>
                ?
              </p>
              <p className="text-xs text-red-500">
                Emails sent to this alias address will no longer be delivered to {user.email}.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-surface-2 border-border text-xs">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white text-xs"
            >
              {deleting ? "Deleting..." : "Delete Alias"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
