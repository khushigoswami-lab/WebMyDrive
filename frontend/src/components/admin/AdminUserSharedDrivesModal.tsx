import React, { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  FolderOpen, Loader2, RefreshCw, ExternalLink,
  Plus, Users, X, Info, HardDrive, Mail, Trash2
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { getGoogleAppAuthUrl } from "@/lib/utils";

interface AdminUserSharedDrivesModalProps {
  open: boolean;
  user: any | null;
  onClose: () => void;
  onSynced?: () => void;
}

interface SharedDriveItem {
  id: string;
  name: string;
  createdTime: string;
  storageUsed: number;
  activeBytes?: number;
  trashBytes?: number;
  fileCount: number;
  folderCount?: number;
  trashCount?: number;
  totalItems?: number;
  itemLimit?: number;
  quotaPercent?: number;
}

interface StorageData {
  used: number;
  limit: number;
  breakdown: {
    drive: number;
    driveTrash: number;
    mail: number;
  };
  source: "google" | "db";
  email?: string;
}

function formatBytes(bytes?: number): string {
  if (!bytes) return "0 B";
  const tb = bytes / (1024 ** 4);
  if (tb >= 1) return tb.toFixed(2) + " TB";
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return gb.toFixed(2) + " GB";
  const mb = bytes / (1024 ** 2);
  if (mb >= 1) return mb.toFixed(1) + " MB";
  const kb = bytes / 1024;
  if (kb >= 1) return kb.toFixed(1) + " KB";
  return bytes + " B";
}

function formatDate(dt?: string): string {
  if (!dt) return "—";
  try {
    return new Date(dt).toLocaleDateString("en-IN", {
      year: "numeric", month: "short", day: "numeric",
    });
  } catch { return dt; }
}

function StorageRing({ used, limit }: { used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(used / limit, 1) : 0;
  const r = 52;
  const circ = 2 * Math.PI * r;
  const dash = pct * circ;
  const color = pct > 0.9 ? "#ef4444" : pct > 0.7 ? "#f59e0b" : "#3b82f6";

  return (
    <div className="flex flex-col items-center gap-3">
      <svg width="128" height="128" className="-rotate-90">
        <circle cx="64" cy="64" r={r} fill="none" stroke="currentColor" strokeWidth="10" className="text-muted/30" />
        <circle
          cx="64" cy="64" r={r} fill="none"
          stroke={color} strokeWidth="10"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          style={{ transition: "stroke-dasharray 0.5s ease" }}
        />
      </svg>
      <div className="text-center -mt-2">
        <p className="text-lg font-bold text-foreground">{formatBytes(used)}</p>
        <p className="text-xs text-muted-foreground">of {limit > 0 ? formatBytes(limit) : "—"}</p>
      </div>
    </div>
  );
}

export default function AdminUserSharedDrivesModal({
  open,
  user,
  onClose,
  onSynced,
}: AdminUserSharedDrivesModalProps) {
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [storageData, setStorageData] = useState<StorageData | null>(null);
  const [sharedDrives, setSharedDrives] = useState<SharedDriveItem[]>([]);
  const [workspaceEmail, setWorkspaceEmail] = useState<string | null>(null);

  // Create Drive Sub-modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newDriveName, setNewDriveName] = useState("");
  const [driveMembers, setDriveMembers] = useState<{ email: string; role: string }[]>([]);
  const [memberInputEmail, setMemberInputEmail] = useState("");
  const [memberInputRole, setMemberInputRole] = useState("fileOrganizer");
  const [creatingDrive, setCreatingDrive] = useState(false);

  useEffect(() => {
    if (open && user?.id) {
      loadUserData(user.id);
    }
  }, [open, user]);

  const loadUserData = async (userId: number) => {
    setLoading(true);
    try {
      const [storageRes, drivesRes] = await Promise.all([
        api.get(`/admin/users/${userId}/storage`).catch(() => null),
        api.get(`/admin/users/${userId}/shared-drives`).catch(() => null),
      ]);

      if (storageRes) {
        setStorageData(storageRes);
        if (storageRes.email) setWorkspaceEmail(storageRes.email);
      }
      if (drivesRes) {
        setSharedDrives(drivesRes.drives || []);
        if (drivesRes.email) setWorkspaceEmail(drivesRes.email);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to load user storage and shared drives data");
    } finally {
      setLoading(false);
    }
  };

  const handleSyncLiveStorage = async () => {
    if (!user?.id) return;
    setSyncing(true);
    try {
      const res: any = await api.post(`/admin/users/${user.id}/sync-storage`, {});
      if (res && res.success === false) {
        toast.error(res.error || "Failed to sync live storage");
        return;
      }
      const driveCount =
        res?.sharedDrivesCount ?? (Array.isArray(res?.drives) ? res.drives.length : 0);
      const driveStorage = res?.sharedDrivesStorage ?? 0;
      const totalUsed = res?.storageUsed ?? 0;
      toast.success(
        `Synced ${driveCount} shared ${driveCount === 1 ? "drive" : "drives"} (${formatBytes(driveStorage)}) • Total storage ${formatBytes(totalUsed)}`
      );
      await loadUserData(user.id);
      onSynced?.();
    } catch (err: any) {
      toast.error(err?.message || "Failed to sync live storage");
    } finally {
      setSyncing(false);
    }
  };

  const handleAddMember = () => {
    const email = memberInputEmail.trim();
    if (!email || !email.includes("@") || !email.includes(".")) {
      toast.error("Please enter a valid email address");
      return;
    }
    if (driveMembers.some(m => m.email.toLowerCase() === email.toLowerCase())) {
      toast.error("Member already added to the list");
      return;
    }
    setDriveMembers(prev => [...prev, { email, role: memberInputRole }]);
    setMemberInputEmail("");
    setMemberInputRole("fileOrganizer");
  };

  const handleCreateSharedDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    const name = newDriveName.trim();
    if (!name) {
      toast.error("Please enter a drive name");
      return;
    }

    let finalMembers = [...driveMembers];
    const pendingEmail = memberInputEmail.trim();
    if (pendingEmail && pendingEmail.includes("@") && pendingEmail.includes(".")) {
      if (!finalMembers.some(m => m.email.toLowerCase() === pendingEmail.toLowerCase())) {
        finalMembers.push({ email: pendingEmail, role: memberInputRole });
      }
    }

    setCreatingDrive(true);
    try {
      const res = await api.post(`/admin/users/${user.id}/shared-drives`, {
        name,
        members: finalMembers,
      });
      if (res.drive) {
        setSharedDrives(prev => [res.drive, ...prev]);
      }
      toast.success(res.message || "Shared drive created successfully!");
      setCreateOpen(false);
      setNewDriveName("");
      setDriveMembers([]);
      setMemberInputEmail("");
    } catch (err: any) {
      toast.error(err.message || "Failed to create shared drive");
    } finally {
      setCreatingDrive(false);
    }
  };

  const totalSharedStorage = sharedDrives.reduce((acc, d) => acc + (d.storageUsed || 0), 0);
  const totalActiveBytes = sharedDrives.reduce((acc, d) => acc + (d.activeBytes ?? d.storageUsed ?? 0), 0);
  const totalTrashBytes = sharedDrives.reduce((acc, d) => acc + (d.trashBytes ?? 0), 0);
  const totalItemsCount = sharedDrives.reduce((acc, d) => acc + (d.totalItems ?? d.fileCount ?? 0), 0);
  const sharedLimit = (storageData?.limit && storageData.limit > 0) ? storageData.limit : (500 * 1024 * 1024 * 1024);

  return (
    <Dialog open={open} onOpenChange={openState => !openState && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto bg-card border-border">
        <DialogHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border/60 pb-4 pr-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                <FolderOpen className="w-4 h-4" />
              </div>
              <DialogTitle className="text-lg sm:text-xl font-bold text-foreground">
                Shared Drives & Storage
              </DialogTitle>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                Superadmin View
              </span>
            </div>
            <DialogDescription className="text-xs text-muted-foreground">
              Inspecting storage usage and collaborative Shared Drives for{" "}
              <span className="font-semibold text-foreground">{user?.email || "User"}</span>
            </DialogDescription>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 h-8 text-xs"
              onClick={handleSyncLiveStorage}
              disabled={syncing || loading || !user?.id}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync Live Storage"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 h-8 text-xs"
              onClick={() => user?.id && loadUserData(user.id)}
              disabled={loading || syncing}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              size="sm"
              className="gap-1.5 h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
              onClick={() => {
                setNewDriveName("");
                setDriveMembers([]);
                setMemberInputEmail("");
                setCreateOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              New Shared Drive
            </Button>
          </div>
        </DialogHeader>

        {loading && !storageData ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Loading storage and shared drive details...</p>
          </div>
        ) : (
          <div className="space-y-6 pt-2">
            {/* User Metadata Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-border/80 bg-surface-2/60 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold">
                  {(user?.name || user?.email || "U").charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-semibold text-foreground">{user?.name || "User"}</p>
                  <p className="text-muted-foreground">{user?.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {workspaceEmail && (
                  <div className="text-right">
                    <p className="text-[10px] text-muted-foreground">Google Workspace</p>
                    <p className="font-medium text-foreground">{workspaceEmail}</p>
                  </div>
                )}
              </div>
            </div>

            {/* 1. Personal Storage Usage Card (Attachment 2 visual layout) */}
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-3 border-b border-border/50">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-semibold">User Storage Usage</CardTitle>
                  {storageData?.source === "google" && (
                    <span className="text-emerald-600 dark:text-emerald-400 text-xs font-medium">● Live data</span>
                  )}
                </div>
                <CardDescription className="text-xs">
                  Storage consumed across personal Google Workspace (Drive, Mail, Photos).
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                <div className="flex flex-col sm:flex-row items-center gap-10">
                  <StorageRing used={storageData?.used ?? 0} limit={storageData?.limit ?? 0} />
                  <div className="grid grid-cols-3 gap-4 flex-1 w-full">
                    {[
                      { label: "Drive Files",   icon: "📁", bytes: storageData?.breakdown?.drive ?? 0 },
                      { label: "Mail & Photos", icon: "📧", bytes: storageData?.breakdown?.mail ?? 0 },
                      { label: "Trash",         icon: "🗑️", bytes: storageData?.breakdown?.driveTrash ?? 0 },
                    ].map(item => (
                      <div key={item.label} className="rounded-lg border border-border bg-surface-2 p-4 text-center">
                        <div className="text-2xl mb-1">{item.icon}</div>
                        <p className="text-xs text-muted-foreground">{item.label}</p>
                        <p className="text-sm font-semibold text-foreground mt-0.5">{formatBytes(item.bytes)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 2. Shared Drives Storage Card (Attachment 2 visual layout) */}
            <Card className="border-border shadow-sm">
              <CardHeader className="pb-3 border-b border-border/50">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-semibold">Shared Drives Storage</CardTitle>
                  <span className="text-emerald-600 dark:text-emerald-400 text-xs font-medium">● Live data</span>
                </div>
                <CardDescription className="text-xs">
                  Collaborative Shared Drives storage usage and file capacity.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5 space-y-6">
                <div className="flex flex-col sm:flex-row items-center gap-10">
                  <StorageRing used={totalSharedStorage} limit={sharedLimit} />
                  <div className="grid grid-cols-3 gap-4 flex-1 w-full">
                    <div className="rounded-lg border border-border bg-surface-2 p-4 text-center">
                      <div className="text-2xl mb-1">📁</div>
                      <p className="text-xs text-muted-foreground">Drive Files</p>
                      <p className="text-sm font-semibold text-foreground mt-0.5">{formatBytes(totalActiveBytes)}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface-2 p-4 text-center">
                      <div className="text-2xl mb-1">🗂️</div>
                      <p className="text-xs text-muted-foreground">Shared Drives</p>
                      <p className="text-sm font-semibold text-foreground mt-0.5">
                        {sharedDrives.length} {sharedDrives.length === 1 ? "Drive" : "Drives"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface-2 p-4 text-center">
                      <div className="text-2xl mb-1">🗑️</div>
                      <p className="text-xs text-muted-foreground">Trash</p>
                      <p className="text-sm font-semibold text-foreground mt-0.5">{formatBytes(totalTrashBytes)}</p>
                    </div>
                  </div>
                </div>

                {/* Individual Shared Drives Breakdown */}
                {sharedDrives.length > 0 && (
                  <div className="mt-8 pt-6 border-t border-border/60 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm font-semibold text-foreground">
                          Active Shared Drives ({sharedDrives.length})
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          Capacity breakdown against the Google 400,000 item limit
                        </p>
                      </div>
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="text-xs gap-1.5 h-8 text-primary hover:text-primary"
                      >
                        <a href={getGoogleAppAuthUrl("https://drive.google.com/drive/shared-drives", user?.email)} target="_blank" rel="noopener noreferrer">
                          <span>Open in Drive</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </Button>
                    </div>

                    <div className="space-y-3">
                      {sharedDrives.map(d => {
                        const totalItems = d.totalItems ?? d.fileCount;
                        const itemQuota = d.itemLimit ?? 400000;
                        const quotaPct = Math.min(100, Math.max(0.01, (totalItems / itemQuota) * 100));
                        return (
                          <div
                            key={d.id}
                            className="p-4 rounded-xl border border-border bg-card hover:border-primary/40 transition-all space-y-3.5 shadow-xs"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                                  <FolderOpen className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="text-sm font-semibold text-foreground truncate">{d.name}</h4>
                                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                      Shared Drive
                                    </span>
                                  </div>
                                  <p className="text-xs text-muted-foreground mt-0.5">Created {formatDate(d.createdTime)}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <Button asChild size="sm" variant="outline" className="gap-1.5 h-8 text-xs">
                                  <a
                                    href={getGoogleAppAuthUrl(`https://drive.google.com/drive/folders/${d.id}`, user?.email)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <span>Open in Drive</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </Button>
                              </div>
                            </div>

                            {/* Storage & Item Breakdown Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                              <div className="rounded-lg border border-border/80 bg-surface-2/60 p-3">
                                <p className="text-[11px] font-medium text-muted-foreground">Total Storage Used</p>
                                <p className="text-base font-bold text-foreground mt-0.5">{formatBytes(d.storageUsed)}</p>
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  Active: <span className="text-foreground font-medium">{formatBytes(d.activeBytes ?? d.storageUsed)}</span>
                                  {d.trashBytes ? ` • Bin: ${formatBytes(d.trashBytes)}` : ""}
                                </p>
                              </div>
                              <div className="rounded-lg border border-border/80 bg-surface-2/60 p-3">
                                <p className="text-[11px] font-medium text-muted-foreground">Total Items</p>
                                <p className="text-base font-bold text-foreground mt-0.5">{totalItems.toLocaleString()}</p>
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  {d.fileCount.toLocaleString()} files {d.folderCount ? `• ${d.folderCount.toLocaleString()} folders` : ""}
                                  {d.trashCount ? ` • ${d.trashCount.toLocaleString()} in bin` : ""}
                                </p>
                              </div>
                              <div className="rounded-lg border border-border/80 bg-surface-2/60 p-3">
                                <div className="flex items-center justify-between">
                                  <p className="text-[11px] font-medium text-muted-foreground">Google 400k Quota</p>
                                  <span className="text-[10px] font-semibold text-muted-foreground">{quotaPct.toFixed(2)}%</span>
                                </div>
                                <Progress value={quotaPct} className="h-1.5 mt-2 bg-surface-3 [&>div]:bg-primary" />
                                <p className="text-[10px] text-muted-foreground mt-1.5">
                                  {totalItems.toLocaleString()} / 400,000 items
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        <DialogFooter className="border-t border-border/60 pt-4">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>

      {/* Superadmin Create Shared Drive Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-primary" /> Create Shared Drive for User
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Create a Google Shared Drive associated with {user?.email} and add initial members.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSharedDrive} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Shared Drive Name *</Label>
              <Input
                placeholder="e.g. Marketing Team & Brand Assets"
                value={newDriveName}
                onChange={e => setNewDriveName(e.target.value)}
                required
                className="bg-surface-2 border-border"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Add Members (Optional)</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="collaborator@company.com"
                  value={memberInputEmail}
                  onChange={e => setMemberInputEmail(e.target.value)}
                  type="email"
                  className="bg-surface-2 border-border text-xs flex-1"
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddMember();
                    }
                  }}
                />
                <select
                  value={memberInputRole}
                  onChange={e => setMemberInputRole(e.target.value)}
                  className="bg-surface-2 border border-border rounded-lg text-xs px-2.5 py-1 text-foreground focus:outline-none"
                >
                  <option value="organizer">Manager</option>
                  <option value="fileOrganizer">Content Manager</option>
                  <option value="writer">Contributor</option>
                  <option value="commenter">Commenter</option>
                  <option value="reader">Viewer</option>
                </select>
                <Button type="button" size="sm" variant="secondary" onClick={handleAddMember} className="shrink-0 text-xs">
                  Add
                </Button>
              </div>

              {driveMembers.length > 0 && (
                <div className="max-h-32 overflow-y-auto space-y-1.5 p-2 rounded-lg border border-border/80 bg-surface-2/60">
                  {driveMembers.map((m, i) => (
                    <div key={i} className="flex items-center justify-between text-xs py-1 px-2 rounded bg-surface-3/80">
                      <div className="truncate mr-2">
                        <span className="font-medium text-foreground">{m.email}</span>
                        <span className="text-[10px] text-muted-foreground ml-2 uppercase">({m.role})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDriveMembers(prev => prev.filter((_, idx) => idx !== i))}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter className="pt-3 border-t border-border">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)} disabled={creatingDrive}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={creatingDrive} className="gap-2">
                {creatingDrive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                {creatingDrive ? "Creating..." : "Create Drive"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
