import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  UserPlus, Trash2, KeyRound, Shield, Loader2, X, UserCircle2, Search,
} from "lucide-react";
import AdminRightsModal, { ADMIN_MODULE_OPTIONS } from "@/components/admin/AdminRightsModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
  AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { safeDistanceToNow } from "@/lib/utils";
import { APP_DOMAIN } from "@/lib/api-config";


interface PortalUser {
  id: number;
  name: string | null;
  email: string;
  role: string;
  createdAt: string;
  isDisabled?: boolean;
  deletedAt?: string | null;
  rights?: Record<string, any> | null;
  permissions?: Record<string, string> | null;
  portalOnly?: boolean;
  viewOnly?: boolean;
  expiresAt?: string | null;
}

function formatExpiryBadge(val?: string | null): { expired: boolean; label: string; title: string } | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T23:59:59` : trimmed;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return { expired: false, label: `Expires ${trimmed}`, title: `Expires ${trimmed}` };
  }
  const expired = parsed.getTime() < Date.now();
  const formatted = parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return {
    expired,
    label: expired ? "Expired" : `Expires ${formatted}`,
    title: expired ? `Expired on ${formatted}` : `Access expires on ${formatted}`,
  };
}

// ── Add Admin Modal ───────────────────────────────────────────────────────────
function AddAdminModal({ open, onClose, onCreated }: {
  open: boolean;
  onClose: () => void;
  onCreated: (user: PortalUser, password: string) => void;
}) {
  const [name, setName] = useState("");
  const [viewOnly, setViewOnly] = useState(true);
  const [portalOnly, setPortalOnly] = useState(true);
  const [portalEmail, setPortalEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [pageScope, setPageScope] = useState<"all" | "specific">("all");
  const [selectedModules, setSelectedModules] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const email = portalOnly
    ? portalEmail.trim().toLowerCase()
    : username.trim().toLowerCase() + "@" + APP_DOMAIN;

  const handleSelectMode = (isViewOnlyMode: boolean) => {
    setViewOnly(isViewOnlyMode);
    setPortalOnly(isViewOnlyMode);
  };

  const toggleModule = (key: string) => {
    setSelectedModules((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (portalOnly) {
      if (!portalEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(portalEmail.trim())) {
        toast.error("Please enter a valid email address");
        return;
      }
    } else if (!username.trim()) {
      toast.error("Username is required");
      return;
    }
    if (viewOnly && pageScope === "specific" && selectedModules.length === 0) {
      toast.error("Please select at least 1 allowed page");
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        name,
        email,
        password: password || undefined,
        role: "ADMIN",
        portalOnly,
        viewOnly,
        ...(expiresAt ? { expiresAt } : {}),
        ...(viewOnly && pageScope === "specific" ? { allowedModules: selectedModules } : {}),
      };
      const res = await api.post("/admin/users", payload);
      const created: PortalUser = res.user || {
        id: Date.now(),
        name: name || email,
        email,
        role: "ADMIN",
        createdAt: new Date().toISOString(),
        portalOnly,
        viewOnly,
        expiresAt: expiresAt || null,
      };
      toast.success(`Support admin created — password: ${res.plainPassword ?? "(see below)"}`);
      onCreated(created, res.plainPassword ?? "");
      setName("");
      setUsername("");
      setPortalEmail("");
      setPassword("");
      setExpiresAt("");
      setPageScope("all");
      setSelectedModules([]);
      setViewOnly(true);
      setPortalOnly(true);
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to create admin");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-card rounded-2xl shadow-xl border border-border w-full max-w-md mx-4 p-6 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-bold text-foreground">Add Support Admin</h2>
            <p className="text-sm text-muted-foreground">Creates an ADMIN-role portal account</p>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-muted-foreground hover:text-foreground rounded-lg hover:bg-surface-3">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Access Mode</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1.5">
              <button
                type="button"
                onClick={() => handleSelectMode(true)}
                aria-pressed={viewOnly}
                className={`text-left p-2.5 rounded-xl border transition-all ${
                  viewOnly
                    ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
                    : "border-border bg-surface-2/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-foreground">Portal View-Only (Temporary Audit)</span>
                </div>
                <p className="text-[10px] text-primary font-medium mt-0.5">Recommended • Read-only access</p>
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode(false)}
                aria-pressed={!viewOnly}
                className={`text-left p-2.5 rounded-xl border transition-all ${
                  !viewOnly
                    ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
                    : "border-border bg-surface-2/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="text-xs font-semibold text-foreground block">Standard Support Admin</span>
                <p className="text-[10px] text-muted-foreground mt-0.5">Configurable rights &amp; workspace</p>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <label htmlFor="admin-portal-only" className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                id="admin-portal-only"
                type="checkbox"
                checked={portalOnly}
                onChange={e => setPortalOnly(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
              />
              <div>
                <span className="text-xs font-semibold text-foreground block">
                  Portal-Only Email (No Google Workspace email created)
                </span>
                {portalOnly && (
                  <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                    Uses this permanent email for portal login only. No temporary Google Workspace email is created or suspended on removal.
                  </p>
                )}
              </div>
            </label>
          </div>

          <div>
            <Label htmlFor="admin-full-name" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Full Name</Label>
            <Input id="admin-full-name" value={name} onChange={e => setName(e.target.value)} placeholder="Full name" className="mt-1" />
          </div>

          {portalOnly ? (
            <div>
              <Label htmlFor="admin-portal-email" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email</Label>
              <Input
                id="admin-portal-email"
                type="email"
                value={portalEmail}
                onChange={e => setPortalEmail(e.target.value)}
                placeholder="e.g. hername@gmail.com or name@company.com"
                className="mt-1"
                required
              />
            </div>
          ) : (
            <div>
              <Label htmlFor="admin-username" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Username</Label>
              <div className="flex mt-1">
                <Input
                  id="admin-username"
                  value={username}
                  onChange={e => setUsername(e.target.value.replace(/[@\s]/g, ""))}
                  placeholder="dhwani.panchal"
                  className="rounded-r-none flex-1"
                  required
                />
                <span className="flex items-center px-3 bg-muted border border-l-0 border-input rounded-r-md text-sm text-muted-foreground select-none">
                  @{APP_DOMAIN}
                </span>
              </div>
            </div>
          )}

          {viewOnly && (
            <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Allowed Pages
                </Label>
                {pageScope === "specific" && (
                  <span className="text-[11px] font-medium text-primary">
                    {selectedModules.length} selected
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPageScope("all")}
                  aria-pressed={pageScope === "all"}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                    pageScope === "all"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All Pages (View Only)
                </button>
                <button
                  type="button"
                  onClick={() => setPageScope("specific")}
                  aria-pressed={pageScope === "specific"}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                    pageScope === "specific"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Specific Pages Only
                </button>
              </div>
              {pageScope === "specific" && (
                <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pt-1 pr-1">
                  {ADMIN_MODULE_OPTIONS.map((mod) => {
                    const checked = selectedModules.includes(mod.key);
                    return (
                      <label
                        key={mod.key}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-xs cursor-pointer select-none transition-colors ${
                          checked
                            ? "border-primary/40 bg-primary/5 text-foreground font-medium"
                            : "border-border/60 bg-card/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModule(mod.key)}
                          className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary shrink-0"
                        />
                        <span className="truncate">{mod.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div>
            <Label htmlFor="admin-expires-at" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Access Expires On (Optional)</Label>
            <Input
              id="admin-expires-at"
              type="date"
              value={expiresAt}
              onChange={e => setExpiresAt(e.target.value)}
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor="admin-password" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Password (Optional)</Label>
            <Input id="admin-password" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Leave blank to auto-generate" className="mt-1" autoComplete="new-password" />
          </div>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving} className="flex-1 bg-primary hover:bg-primary/90 text-white">
              {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Creating...</> : "Create Admin"}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function PortalUsers({ embedded = false }: { embedded?: boolean }) {
  const [users, setUsers] = useState<PortalUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PortalUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resettingId, setResettingId] = useState<number | null>(null);
  const [rightsTarget, setRightsTarget] = useState<PortalUser | null>(null);

  const filtered = useMemo(() => {
    if (!search.trim()) return users;
    const q = search.toLowerCase().trim();
    return users.filter(u =>
      (u.name ?? "").toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      String(u.id).includes(q) ||
      u.createdAt.toLowerCase().includes(q)
    );
  }, [users, search]);

  useEffect(() => {
    api.get("/admin/users?limit=500&skip=0")
      .then(data => {
        const all: PortalUser[] = data.users || [];
        setUsers(all.filter(u => u.role === "ADMIN" && !u.deletedAt && !u.isDisabled));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleCreated = (user: PortalUser) => {
    setUsers(prev => [user, ...prev]);
  };

  const handleResetPassword = async (user: PortalUser) => {
    setResettingId(user.id);
    try {
      const res = await api.post(`/admin/users/${user.id}/reset-password`, {});
      toast.success(`New password for ${user.email}: ${res.plainPassword}`, { duration: 10000 });
    } catch (err: any) {
      toast.error(err.message || "Failed to reset password");
    } finally {
      setResettingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/users/${deleteTarget.id}`);
      setUsers(prev => prev.filter(u => u.id !== deleteTarget.id));
      toast.success(`${deleteTarget.email} deleted`);
      setDeleteTarget(null);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={embedded ? "space-y-5" : "p-6 space-y-6"}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className={embedded ? "text-lg font-bold tracking-tight text-foreground" : "text-2xl font-bold tracking-tight text-foreground"}>Portal Users</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Support &amp; view-only admin accounts with configurable module permissions
          </p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search on any basis: name, email, ID..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 pr-8 h-9 text-xs"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <Button onClick={() => setShowAdd(true)} className="shrink-0 gap-2 bg-primary hover:bg-primary/90 text-primary-foreground h-9 text-xs">
            <UserPlus className="w-4 h-4" /> Add Admin
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border overflow-hidden">
        {/* Header row */}
        <div className="grid grid-cols-[1fr_160px_180px] bg-muted/60 border-b border-border">
          <div className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Account</div>
          <div className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Joined</div>
          <div className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider text-right">Actions</div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
              <UserCircle2 className="w-6 h-6 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium text-foreground">{search ? "No support admins match your search" : "No support admins yet"}</p>
            <p className="text-xs text-muted-foreground">{search ? "Try searching with a different term" : "Click 'Add Admin' to create the first one"}</p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {filtered.map((user, i) => {
              const isViewOnly = Boolean(user.viewOnly ?? user.rights?.viewOnly);
              const isPortalOnly = Boolean(user.portalOnly ?? user.rights?.portalOnly);
              const expiryBadge = formatExpiryBadge(user.expiresAt ?? user.rights?.expiresAt);

              return (
              <motion.div
                key={user.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, height: 0 }}
                className={`grid grid-cols-[1fr_160px_180px] items-center border-b border-border last:border-0 ${i % 2 === 0 ? "bg-card" : "bg-muted/20"}`}
              >
                <div className="px-4 py-3.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium text-foreground">{user.name || "—"}</p>
                    {isViewOnly && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25">
                        View-Only
                      </span>
                    )}
                    {isPortalOnly && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/25">
                        Portal-Only
                      </span>
                    )}
                    {expiryBadge && (
                      <span
                        title={expiryBadge.title}
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          expiryBadge.expired
                            ? "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25"
                            : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25"
                        }`}
                      >
                        {expiryBadge.label}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
                <div className="px-4 py-3.5 text-xs text-muted-foreground">
                  {safeDistanceToNow(user.createdAt)}
                </div>
                <div className="px-4 py-3.5 flex items-center justify-end gap-2">
                  <Button
                    size="sm" variant="outline"
                    className="h-7 gap-1.5 text-xs text-primary hover:text-primary hover:bg-primary/10 border-primary/30 font-medium"
                    onClick={() => setRightsTarget(user)}
                    title="Manage rights and module permissions"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Rights & Perms
                  </Button>
                  <Button
                    size="sm" variant="outline"
                    className="h-7 gap-1.5 text-xs"
                    disabled={resettingId === user.id}
                    onClick={() => handleResetPassword(user)}
                  >
                    {resettingId === user.id
                      ? <Loader2 className="w-3 h-3 animate-spin" />
                      : <KeyRound className="w-3 h-3" />
                    }
                    Reset Pwd
                  </Button>
                  <Button
                    size="sm" variant="outline"
                    className="h-7 w-7 p-0 text-red-400 hover:text-red-500 hover:bg-red-500/10 border-border"
                    onClick={() => setDeleteTarget(user)}
                    title="Delete admin"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      {/* Add modal */}
      <AnimatePresence>
        {showAdd && (
          <AddAdminModal
            open={showAdd}
            onClose={() => setShowAdd(false)}
            onCreated={(u, _pwd) => handleCreated(u)}
          />
        )}
      </AnimatePresence>

      {/* Admin Rights Modal */}
      <AnimatePresence>
        {rightsTarget && (
          <AdminRightsModal
            open={!!rightsTarget}
            user={rightsTarget}
            onClose={() => setRightsTarget(null)}
          />
        )}
      </AnimatePresence>

      {/* Delete confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Admin Account</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground space-y-1.5">
              <span>Permanently delete {deleteTarget?.email}? This cannot be undone.</span>
              {(deleteTarget?.portalOnly || deleteTarget?.rights?.portalOnly) && (
                <span className="block text-xs text-primary font-medium">
                  Removes portal admin login only — will not touch Google Workspace.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleDelete}
            >
              {deleting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
