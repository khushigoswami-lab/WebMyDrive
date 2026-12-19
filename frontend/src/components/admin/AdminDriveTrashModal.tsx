import React, { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Trash2, Loader2, RefreshCw, Undo2,
  FolderOpen, FileText, ExternalLink,
} from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface AdminDriveTrashModalProps {
  open: boolean;
  user: any | null;
  onClose: () => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes) return "0 B";
  const tb = bytes / (1024 ** 4);
  if (tb >= 1) return tb.toFixed(2) + " TB";
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return gb.toFixed(2) + " GB";
  const mb = bytes / (1024 ** 2);
  if (mb >= 1) return mb.toFixed(1) + " MB";
  return (bytes / 1024).toFixed(0) + " KB";
}

function formatDate(dt?: string): string {
  if (!dt) return "—";
  try {
    return new Date(dt).toLocaleString("en-IN", {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch { return dt; }
}

export default function AdminDriveTrashModal({
  open,
  user,
  onClose,
}: AdminDriveTrashModalProps) {
  const [files, setFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    if (open && user?.id) {
      setFiles([]);
      fetchTrash(user.id);
    }
  }, [open, user]);

  const fetchTrash = async (userId: number) => {
    setLoading(true);
    try {
      const res = await api.get(`/admin/users/${userId}/drive-trash`);
      if (res.success) {
        setFiles(res.files || []);
      } else {
        toast.error(res.error || "Could not retrieve Drive trash files");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to load trash files");
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async (fileId: string, fileName: string) => {
    if (!user?.id) return;
    setRestoringId(fileId);
    try {
      const res = await api.post(`/admin/users/${user.id}/drive-trash/restore`, { fileId });
      if (res.success) {
        toast.success(`"${fileName}" restored back to Google Drive!`);
        setFiles(prev => prev.filter(f => f.id !== fileId));
      } else {
        toast.error(res.error || "Failed to restore file");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to restore file");
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[650px] bg-card border-border">
        <DialogHeader className="pb-2 border-b border-border/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold text-foreground">
                  Drive Bin Recovery
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Task 36 • Recover deleted Google Drive files for {user?.email}
                </DialogDescription>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => user?.id && fetchTrash(user.id)}
              disabled={loading}
              className="h-7 text-xs gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </DialogHeader>

        <div className="py-2">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 px-4 text-center space-y-2 bg-surface-2/40 rounded-xl border border-dashed border-border">
              <div className="w-12 h-12 rounded-xl bg-muted/50 text-muted-foreground flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-foreground">Bin is Empty</p>
              <p className="text-xs text-muted-foreground max-w-sm">
                No deleted items found in this user's Google Drive trash.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-border overflow-hidden max-h-[360px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface-2/80 text-muted-foreground uppercase text-[10px] font-semibold tracking-wider sticky top-0 border-b border-border z-10 backdrop-blur-xs">
                  <tr>
                    <th className="px-4 py-2.5">File Name</th>
                    <th className="px-3 py-2.5">Size</th>
                    <th className="px-3 py-2.5">Deleted</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {files.map((file) => (
                    <tr key={file.id} className="hover:bg-surface-2/40 transition-colors">
                      <td className="px-4 py-2.5 font-medium text-foreground">
                        <div className="flex items-center gap-2">
                          {file.isFolder ? (
                            <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                          )}
                          <span className="truncate max-w-[200px] sm:max-w-[280px]" title={file.name}>
                            {file.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">
                        {file.size ? formatBytes(file.size) : (file.isFolder ? "Folder" : "—")}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">
                        {file.trashedTime ? formatDate(file.trashedTime) : (file.modifiedTime ? formatDate(file.modifiedTime) : "Recent")}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1.5 border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-600 hover:text-emerald-700"
                          disabled={restoringId === file.id}
                          onClick={() => handleRestore(file.id, file.name)}
                        >
                          {restoringId === file.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Undo2 className="w-3.5 h-3.5" />
                          )}
                          Restore
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2 border-t border-border/60">
          <Button variant="outline" onClick={onClose} className="text-xs h-8">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
