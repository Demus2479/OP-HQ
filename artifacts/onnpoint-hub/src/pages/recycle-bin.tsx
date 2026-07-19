import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Trash2, RotateCcw, AlertTriangle, PackageOpen } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow, parseISO } from "date-fns";

const API = import.meta.env.VITE_API_URL ?? "";

type BinItem = {
  id: number;
  title: string;
  refNumber?: string | null;
  stageName?: string | null;
  stageColor?: string | null;
  boardType?: string | null;
  clientName?: string | null;
  deletedAt: string;
  expiresAt: string;
};

const boardTypeLabel: Record<string, string> = {
  enquiries: "Enquiry",
  quotes: "Quote",
  "live-projects": "Live Project",
};

const boardTypeBadge: Record<string, string> = {
  enquiries: "bg-blue-100 text-blue-700",
  quotes: "bg-purple-100 text-purple-700",
  "live-projects": "bg-green-100 text-green-700",
};

function useBinItems() {
  return useQuery<BinItem[]>({
    queryKey: ["bin"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/bin`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load bin");
      return res.json();
    },
  });
}

function useRestoreItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${API}/api/bin/${id}/restore`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to restore item");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bin"] });
      qc.invalidateQueries({ queryKey: ["listItems"] });
    },
  });
}

function useDeletePermanent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${API}/api/bin/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete permanently");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bin"] }),
  });
}

export default function RecycleBinPage() {
  const { data: items = [], isLoading } = useBinItems();
  const restore = useRestoreItem();
  const deletePerm = useDeletePermanent();
  const [confirming, setConfirming] = useState<number | null>(null);

  async function handleRestore(item: BinItem) {
    try {
      await restore.mutateAsync(item.id);
      toast.success(`"${item.title}" restored`);
    } catch {
      toast.error("Failed to restore item");
    }
  }

  async function handleDeletePermanent(item: BinItem) {
    if (confirming !== item.id) {
      setConfirming(item.id);
      return;
    }
    try {
      await deletePerm.mutateAsync(item.id);
      toast.success(`"${item.title}" permanently deleted`);
      setConfirming(null);
    } catch {
      toast.error("Failed to permanently delete item");
    }
  }

  return (
    <AppShell>
      <div className="grid gap-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Trash2 className="h-6 w-6 text-slate-400" />
            Recycle Bin
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Deleted items are kept for 30 days then permanently removed. You can restore them at any time before that.
          </p>
        </div>

        {isLoading ? (
          <div className="grid gap-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-20 bg-slate-100 animate-pulse rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-20">
            <PackageOpen className="h-12 w-12 mx-auto mb-3 text-slate-200" />
            <p className="font-medium text-slate-600">Recycle bin is empty</p>
            <p className="text-sm text-slate-400 mt-1">Deleted items will appear here for 30 days.</p>
          </div>
        ) : (
          <div className="grid gap-2">
            {items.map((item) => {
              const deletedAgo = formatDistanceToNow(parseISO(item.deletedAt), { addSuffix: true });
              const expiresIn = formatDistanceToNow(parseISO(item.expiresAt), { addSuffix: true });
              const isExpiringSoon =
                new Date(item.expiresAt).getTime() - Date.now() < 3 * 24 * 60 * 60 * 1000;
              const isPendingConfirm = confirming === item.id;

              return (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-slate-900 truncate">{item.title}</p>
                      {item.refNumber && (
                        <span className="text-xs text-slate-400 font-mono shrink-0">{item.refNumber}</span>
                      )}
                      {item.boardType && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${boardTypeBadge[item.boardType] ?? "bg-slate-100 text-slate-600"}`}
                        >
                          {boardTypeLabel[item.boardType] ?? item.boardType}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                      {item.clientName && (
                        <span className="text-xs text-slate-500">{item.clientName}</span>
                      )}
                      {item.stageName && (
                        <span className="text-xs text-slate-400">Stage: {item.stageName}</span>
                      )}
                      <span className="text-xs text-slate-400">Deleted {deletedAgo}</span>
                      <span className={`text-xs flex items-center gap-1 ${isExpiringSoon ? "text-red-600 font-medium" : "text-slate-400"}`}>
                        {isExpiringSoon && <AlertTriangle className="h-3 w-3" />}
                        Expires {expiresIn}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-3 text-xs gap-1.5"
                      onClick={() => handleRestore(item)}
                      disabled={restore.isPending}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore
                    </Button>
                    {isPendingConfirm ? (
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          className="h-8 px-3 text-xs bg-red-700 hover:bg-red-800 gap-1"
                          onClick={() => handleDeletePermanent(item)}
                          disabled={deletePerm.isPending}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Confirm
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-xs"
                          onClick={() => setConfirming(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-slate-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() => handleDeletePermanent(item)}
                        title="Permanently delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
