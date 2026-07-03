import React, { useState } from "react";
import {
  useListStages, useListClients, useMoveItem, useCreateItem,
  getListItemsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ItemDrawer } from "@/components/pipeline/item-drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ChevronDown, ChevronRight, Plus, CalendarDays, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "bg-red-100 text-red-700",
  high: "bg-orange-100 text-orange-700",
  medium: "bg-amber-100 text-amber-700",
  low: "bg-blue-100 text-blue-700",
};

type Item = {
  id: number;
  title: string;
  stageId: number;
  stageName?: string | null;
  stageColor?: string | null;
  clientId?: number | null;
  clientName?: string | null;
  valueGbp?: number | string | null;
  dueDate?: string | null;
  priority?: string | null;
  siteAddress?: string | null;
  planningRef?: string | null;
  assignees?: { id: string; name: string }[];
  serviceNames?: string[];
  subtaskCount?: number;
  subtaskCompletedCount?: number;
};

interface StageGroup {
  stageIds: number[];
  label?: string;
}

interface ProjectTableProps {
  items: Item[];
  stageGroups?: StageGroup[];
  pageStageIds: number[];
  defaultNewStageId?: number;
  emptyMessage?: string;
}

export function ProjectTable({
  items,
  pageStageIds,
  defaultNewStageId,
  emptyMessage = "No items yet",
}: ProjectTableProps) {
  const queryClient = useQueryClient();
  const { data: stages } = useListStages();
  const { data: clients } = useListClients();
  const moveItem = useMoveItem();
  const createItem = useCreateItem();

  const [collapsedStages, setCollapsedStages] = useState<Set<number>>(new Set());
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createStageId, setCreateStageId] = useState<number | null>(null);
  const [createForm, setCreateForm] = useState({ title: "", clientId: "", priority: "", valueGbp: "" });

  const pageStages = stages?.filter(s => pageStageIds.includes(s.id)) ?? [];

  function toggleStage(id: number) {
    setCollapsedStages(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function handleStageChange(itemId: number, newStageId: number) {
    try {
      await moveItem.mutateAsync({ data: { stageId: newStageId }, params: { id: itemId } });
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
    } catch {
      toast.error("Failed to move item");
    }
  }

  async function handleCreate() {
    if (!createForm.title.trim()) { toast.error("Title is required"); return; }
    const stageId = createStageId ?? defaultNewStageId ?? pageStageIds[0];
    try {
      await createItem.mutateAsync({
        data: {
          title: createForm.title,
          stageId,
          clientId: createForm.clientId ? Number(createForm.clientId) : undefined,
          priority: createForm.priority || undefined,
          valueGbp: createForm.valueGbp || undefined,
        } as Parameters<typeof createItem.mutateAsync>[0]["data"],
      });
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
      toast.success("Item created");
      setShowCreate(false);
      setCreateForm({ title: "", clientId: "", priority: "", valueGbp: "" });
    } catch {
      toast.error("Failed to create item");
    }
  }

  const allStageIds = stages?.map(s => s.id) ?? [];

  if (pageStages.length === 0) {
    return <div className="text-slate-400 text-sm py-10 text-center">{emptyMessage}</div>;
  }

  return (
    <>
      <div className="flex-1 overflow-auto">
        <table className="w-full text-sm border-collapse min-w-[900px]">
          <thead className="sticky top-0 z-10">
            <tr className="bg-white border-b-2 border-slate-200">
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide w-8"></th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide min-w-[240px]">Title</th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide w-36">Client</th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide w-44">Status</th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide w-28">Value</th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide w-28">Due Date</th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide w-24">Priority</th>
              <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wide w-32">Site</th>
              <th className="w-8"></th>
            </tr>
          </thead>
          <tbody>
            {pageStages.map(stage => {
              const stageItems = items.filter(i => i.stageId === stage.id);
              const isCollapsed = collapsedStages.has(stage.id);
              const totalValue = stageItems.reduce((s, i) => s + (i.valueGbp ? Number(i.valueGbp) : 0), 0);

              return (
                <React.Fragment key={`stage-group-${stage.id}`}>
                  {/* Group header */}
                  <tr className="bg-slate-50 border-y border-slate-200">
                    <td colSpan={9}>
                      <div className="flex items-center gap-3 px-4 py-2.5">
                        <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: stage.color }} />
                        <button
                          onClick={() => toggleStage(stage.id)}
                          className="flex items-center gap-2 font-semibold text-slate-800 hover:text-slate-900 transition-colors"
                        >
                          {isCollapsed
                            ? <ChevronRight className="h-4 w-4 text-slate-400" />
                            : <ChevronDown className="h-4 w-4 text-slate-400" />
                          }
                          {stage.name}
                        </button>
                        <span className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-medium">{stageItems.length}</span>
                        {totalValue > 0 && (
                          <span className="text-xs text-slate-500 ml-auto pr-2">£{totalValue.toLocaleString("en-GB")}</span>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Item rows */}
                  {!isCollapsed && stageItems.map((item, idx) => (
                    <tr
                      key={item.id}
                      data-testid={`row-item-${item.id}`}
                      className={`group border-b border-slate-100 hover:bg-red-50/40 transition-colors cursor-pointer ${idx % 2 === 0 ? "bg-white" : "bg-slate-50/30"}`}
                    >
                      {/* Left stage color bar */}
                      <td className="w-1 p-0">
                        <div className="w-1 h-full min-h-[44px]" style={{ backgroundColor: stage.color + "60" }} />
                      </td>

                      {/* Title */}
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setSelectedItemId(item.id)}
                            className="font-medium text-slate-900 hover:text-red-700 transition-colors text-left leading-tight line-clamp-2"
                          >
                            {item.title}
                          </button>
                          <button
                            onClick={() => setSelectedItemId(item.id)}
                            className="opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                          >
                            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                          </button>
                        </div>
                        {item.serviceNames && item.serviceNames.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {item.serviceNames.slice(0, 2).map(svc => (
                              <span key={svc} className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">{svc}</span>
                            ))}
                            {item.serviceNames.length > 2 && (
                              <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-400 rounded">+{item.serviceNames.length - 2}</span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Client */}
                      <td className="px-4 py-2.5">
                        <span className="text-slate-600 text-sm truncate block max-w-[140px]">{item.clientName ?? <span className="text-slate-300">—</span>}</span>
                      </td>

                      {/* Status — inline stage selector */}
                      <td className="px-4 py-2.5" onClick={e => e.stopPropagation()}>
                        <Select
                          value={String(item.stageId)}
                          onValueChange={v => handleStageChange(item.id, Number(v))}
                        >
                          <SelectTrigger className="h-7 text-xs border-0 bg-transparent hover:bg-slate-100 px-2 gap-1 focus:ring-0 w-auto max-w-[170px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: item.stageColor ?? "#6B7280" }} />
                              <span className="truncate">{item.stageName}</span>
                            </div>
                          </SelectTrigger>
                          <SelectContent>
                            {stages?.map(s => (
                              <SelectItem key={s.id} value={String(s.id)}>
                                <div className="flex items-center gap-2">
                                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }} />
                                  {s.name}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>

                      {/* Value */}
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-slate-800">
                          {item.valueGbp != null ? `£${Number(item.valueGbp).toLocaleString("en-GB")}` : <span className="text-slate-300">—</span>}
                        </span>
                      </td>

                      {/* Due Date */}
                      <td className="px-4 py-2.5">
                        {item.dueDate
                          ? <span className="flex items-center gap-1 text-slate-600"><CalendarDays className="h-3 w-3 text-slate-400" />{format(new Date(item.dueDate), "dd MMM yy")}</span>
                          : <span className="text-slate-300">—</span>
                        }
                      </td>

                      {/* Priority */}
                      <td className="px-4 py-2.5">
                        {item.priority
                          ? <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium capitalize ${PRIORITY_COLORS[item.priority] ?? ""}`}>{item.priority}</span>
                          : <span className="text-slate-300">—</span>
                        }
                      </td>

                      {/* Site */}
                      <td className="px-4 py-2.5">
                        <span className="text-xs text-slate-500 truncate block max-w-[130px]" title={item.siteAddress ?? undefined}>
                          {item.siteAddress ?? <span className="text-slate-300">—</span>}
                        </span>
                      </td>

                      {/* Open */}
                      <td className="px-2 py-2.5">
                        <button
                          onClick={() => setSelectedItemId(item.id)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-slate-200 text-slate-400"
                          title="Open detail"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}

                  {/* Add row */}
                  {!isCollapsed && (
                    <tr key={`add-${stage.id}`} className="border-b border-slate-100">
                      <td></td>
                      <td colSpan={8} className="px-4 py-1.5">
                        <button
                          onClick={() => { setCreateStageId(stage.id); setShowCreate(true); }}
                          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-red-600 transition-colors py-1"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add item
                        </button>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>

        {pageStages.every(s => items.filter(i => i.stageId === s.id).length === 0) && (
          <div className="text-center py-16 text-slate-400">
            <p className="text-sm">{emptyMessage}</p>
          </div>
        )}
      </div>

      <ItemDrawer itemId={selectedItemId} onClose={() => setSelectedItemId(null)} />

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              New Item
              {createStageId && stages && (
                <span className="ml-2 text-sm font-normal text-slate-500">
                  in {stages.find(s => s.id === createStageId)?.name}
                </span>
              )}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label>Title</Label>
              <Input
                placeholder="Project title..."
                value={createForm.title}
                onChange={e => setCreateForm(f => ({ ...f, title: e.target.value }))}
                onKeyDown={e => e.key === "Enter" && handleCreate()}
                data-testid="input-item-title"
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label>Client</Label>
                <Select value={createForm.clientId} onValueChange={v => setCreateForm(f => ({ ...f, clientId: v }))}>
                  <SelectTrigger><SelectValue placeholder="No client" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">None</SelectItem>
                    {clients?.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Value (£)</Label>
                <Input type="number" placeholder="0" value={createForm.valueGbp} onChange={e => setCreateForm(f => ({ ...f, valueGbp: e.target.value }))} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Priority</Label>
              <Select value={createForm.priority} onValueChange={v => setCreateForm(f => ({ ...f, priority: v }))}>
                <SelectTrigger><SelectValue placeholder="No priority" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="urgent">Urgent</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button className="bg-red-700 hover:bg-red-800" onClick={handleCreate} disabled={createItem.isPending} data-testid="button-create-item">
                {createItem.isPending ? "Creating..." : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
