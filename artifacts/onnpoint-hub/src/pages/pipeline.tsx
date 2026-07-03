import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import {
  useListStages, useListItems, useCreateItem, useListClients,
  getListItemsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { DndContext, DragOverlay, closestCorners, useDraggable, useDroppable } from "@dnd-kit/core";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { ItemDrawer } from "@/components/pipeline/item-drawer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMoveItem } from "@workspace/api-client-react";
import { toast } from "sonner";
import { CalendarDays, GripVertical, Plus, User } from "lucide-react";
import { format, isPast, isWithinInterval, addDays } from "date-fns";

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "text-red-600 bg-red-50",
  high: "text-orange-600 bg-orange-50",
  medium: "text-amber-600 bg-amber-50",
  low: "text-blue-600 bg-blue-50",
};

function KanbanCard({ item, onClick }: { item: any; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id });
  const overdue = item.dueDate && isPast(new Date(item.dueDate)) && !item.stageName?.toLowerCase().includes("complet");
  const dueSoon = item.dueDate && !overdue && isWithinInterval(new Date(item.dueDate), { start: new Date(), end: addDays(new Date(), 7) });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onClick}
      data-testid={`card-item-${item.id}`}
      className={`bg-white rounded-md shadow-sm border cursor-pointer hover:shadow-md hover:border-teal-300 transition-all ${isDragging ? "opacity-40" : ""} ${overdue ? "border-red-200" : "border-slate-200"}`}
    >
      <div className="p-3">
        <div className="flex items-start justify-between gap-2 mb-2">
          <h4 className="font-medium text-slate-900 text-sm leading-tight line-clamp-2">{item.title}</h4>
          {item.priority && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium flex-shrink-0 capitalize ${PRIORITY_COLORS[item.priority] ?? ""}`}>
              {item.priority}
            </span>
          )}
        </div>
        {item.clientName && <p className="text-xs text-slate-500 mb-2">{item.clientName}</p>}
        {item.serviceNames?.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-2">
            {item.serviceNames.slice(0, 2).map((svc: string) => (
              <span key={svc} className="text-[10px] px-1.5 py-0.5 bg-teal-50 text-teal-700 rounded">{svc}</span>
            ))}
            {item.serviceNames.length > 2 && (
              <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">+{item.serviceNames.length - 2}</span>
            )}
          </div>
        )}
        <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1">
            {item.assignees?.slice(0, 3).map((a: any) => (
              <div key={a.id} className="h-5 w-5 rounded-full bg-teal-600 flex items-center justify-center text-[9px] text-white font-medium border border-white" title={a.name}>
                {a.name[0]}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {item.valueGbp != null && (
              <span className="text-xs font-semibold text-slate-700">£{Number(item.valueGbp).toLocaleString("en-GB")}</span>
            )}
            {item.dueDate && (
              <span className={`text-[10px] flex items-center gap-0.5 ${overdue ? "text-red-600 font-medium" : dueSoon ? "text-amber-600" : "text-slate-400"}`}>
                <CalendarDays className="h-3 w-3" />{format(new Date(item.dueDate), "dd MMM")}
              </span>
            )}
          </div>
        </div>
        {item.subtaskCount > 0 && (
          <div className="mt-1.5">
            <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
              <span>Tasks</span>
              <span>{item.subtaskCompletedCount}/{item.subtaskCount}</span>
            </div>
            <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-teal-500 rounded-full" style={{ width: `${(item.subtaskCompletedCount / item.subtaskCount) * 100}%` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function KanbanColumn({ stage, items, onCardClick }: { stage: any; items: any[]; onCardClick: (id: number) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const totalValue = items.reduce((sum: number, i: any) => sum + (i.valueGbp ? Number(i.valueGbp) : 0), 0);

  return (
    <div className={`w-72 flex flex-col bg-slate-100 rounded-lg max-h-full shrink-0 transition-colors ${isOver ? "bg-teal-50 ring-2 ring-teal-300" : ""}`}>
      <div className="p-3 border-b border-slate-200 sticky top-0 bg-inherit rounded-t-lg z-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: stage.color }} />
            <h3 className="font-semibold text-slate-800 text-sm">{stage.name}</h3>
          </div>
          <span className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">{items.length}</span>
        </div>
        {totalValue > 0 && <p className="text-xs text-slate-500 mt-1 ml-5">£{totalValue.toLocaleString("en-GB")}</p>}
      </div>
      <div ref={setNodeRef} className="p-2 overflow-y-auto flex-1 flex flex-col gap-2 min-h-[80px]">
        {items.map(item => (
          <KanbanCard key={item.id} item={item} onClick={() => onCardClick(item.id)} />
        ))}
      </div>
    </div>
  );
}

export default function PipelinePage() {
  const queryClient = useQueryClient();
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [createForm, setCreateForm] = useState({ title: "", stageId: "", clientId: "", priority: "", valueGbp: "" });

  const { data: stages } = useListStages();
  const { data: items } = useListItems();
  const { data: clients } = useListClients();
  const moveItem = useMoveItem();
  const createItem = useCreateItem();

  const activeItem = activeId ? items?.find(i => i.id === activeId) : null;

  function handleDragStart(e: DragStartEvent) {
    setActiveId(Number(e.active.id));
  }

  async function handleDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const { active, over } = e;
    if (!over || !active) return;
    const itemId = Number(active.id);
    const newStageId = Number(over.id);
    const item = items?.find(i => i.id === itemId);
    if (!item || item.stageId === newStageId) return;
    try {
      await moveItem.mutateAsync({ data: { stageId: newStageId }, params: { id: itemId } });
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
    } catch {
      toast.error("Failed to move item");
    }
  }

  async function handleCreate() {
    if (!createForm.title.trim() || !createForm.stageId) { toast.error("Title and stage required"); return; }
    try {
      await createItem.mutateAsync({
        data: {
          title: createForm.title,
          stageId: Number(createForm.stageId),
          clientId: createForm.clientId ? Number(createForm.clientId) : undefined,
          priority: createForm.priority || undefined,
          valueGbp: createForm.valueGbp || undefined,
        } as Parameters<typeof createItem.mutateAsync>[0]["data"]
      });
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
      toast.success("Item created");
      setShowCreate(false);
      setCreateForm({ title: "", stageId: "", clientId: "", priority: "", valueGbp: "" });
    } catch {
      toast.error("Failed to create item");
    }
  }

  return (
    <AppShell>
      <div className="flex flex-col h-full gap-4">
        <div className="flex items-center justify-between shrink-0">
          <h1 className="text-2xl font-bold text-slate-900">Pipeline</h1>
          <Button className="bg-teal-700 hover:bg-teal-800" onClick={() => setShowCreate(true)} data-testid="button-new-item">
            <Plus className="mr-2 h-4 w-4" /> New Item
          </Button>
        </div>

        <DndContext collisionDetection={closestCorners} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div className="flex-1 overflow-x-auto overflow-y-hidden">
            <div className="flex gap-4 h-full pb-4 items-start">
              {stages?.map(stage => {
                const stageItems = items?.filter(item => item.stageId === stage.id) ?? [];
                return (
                  <KanbanColumn
                    key={stage.id}
                    stage={stage}
                    items={stageItems}
                    onCardClick={id => setSelectedItemId(id)}
                  />
                );
              })}
            </div>
          </div>

          <DragOverlay>
            {activeItem ? (
              <div className="bg-white rounded-md shadow-xl border-2 border-teal-400 p-3 w-72 opacity-90">
                <p className="font-medium text-slate-900 text-sm">{activeItem.title}</p>
                {activeItem.clientName && <p className="text-xs text-slate-500 mt-1">{activeItem.clientName}</p>}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      <ItemDrawer itemId={selectedItemId} onClose={() => setSelectedItemId(null)} />

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>New Pipeline Item</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label>Title</Label>
              <Input placeholder="e.g. Drainage Design - Smith Site" value={createForm.title} onChange={e => setCreateForm(f => ({ ...f, title: e.target.value }))} data-testid="input-item-title" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label>Stage</Label>
                <Select value={createForm.stageId} onValueChange={v => setCreateForm(f => ({ ...f, stageId: v }))}>
                  <SelectTrigger data-testid="select-item-stage"><SelectValue placeholder="Select stage" /></SelectTrigger>
                  <SelectContent>{stages?.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Priority</Label>
                <Select value={createForm.priority} onValueChange={v => setCreateForm(f => ({ ...f, priority: v }))}>
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="urgent">Urgent</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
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
                <Input type="number" placeholder="0.00" value={createForm.valueGbp} onChange={e => setCreateForm(f => ({ ...f, valueGbp: e.target.value }))} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button className="bg-teal-700 hover:bg-teal-800" onClick={handleCreate} disabled={createItem.isPending} data-testid="button-create-item">
                {createItem.isPending ? "Creating..." : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
