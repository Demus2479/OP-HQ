import { useState } from "react";
import {
  useListStages, useCreateStage, useUpdateStage, useDeleteStage,
  getListStagesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pencil, Trash2, Plus, Check, X, GripVertical } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PRESET_COLORS = [
  "#6B7280", "#EF4444", "#F97316", "#EAB308", "#22C55E",
  "#14B8A6", "#3B82F6", "#8B5CF6", "#EC4899", "#06B6D4",
];

interface StageRowProps {
  stage: { id: number; name: string; color: string; order: number };
  onSaved: () => void;
}

function StageRow({ stage, onSaved }: StageRowProps) {
  const qc = useQueryClient();
  const updateStage = useUpdateStage();
  const deleteStage = useDeleteStage();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(stage.name);
  const [color, setColor] = useState(stage.color);
  const [showPicker, setShowPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function save() {
    try {
      await updateStage.mutateAsync({ id: stage.id, data: { name: draft.trim() || stage.name, color } });
      qc.invalidateQueries({ queryKey: getListStagesQueryKey() });
      setEditing(false);
      setShowPicker(false);
      onSaved();
    } catch {
      toast.error("Failed to save stage");
    }
  }

  async function handleDelete() {
    try {
      await deleteStage.mutateAsync({ id: stage.id });
      qc.invalidateQueries({ queryKey: getListStagesQueryKey() });
      toast.success("Stage deleted");
    } catch {
      toast.error("Failed to delete stage — it may still have items");
    }
  }

  return (
    <div className="flex items-center gap-3 py-2.5 px-3 rounded-lg border border-transparent hover:border-slate-200 hover:bg-slate-50 group transition-colors">
      <GripVertical className="h-4 w-4 text-slate-300 cursor-grab flex-shrink-0" />

      {/* Color swatch */}
      <div className="relative flex-shrink-0">
        <button
          onClick={() => { setShowPicker(!showPicker); setEditing(true); }}
          className="w-5 h-5 rounded-full border-2 border-white shadow-sm ring-1 ring-slate-200 hover:ring-slate-400 transition-all"
          style={{ backgroundColor: color }}
          title="Change colour"
        />
        {showPicker && (
          <div className="absolute left-0 top-7 z-20 bg-white border border-slate-200 rounded-xl shadow-lg p-3 w-44">
            <div className="grid grid-cols-5 gap-2">
              {PRESET_COLORS.map(c => (
                <button
                  key={c}
                  onClick={() => { setColor(c); setShowPicker(false); }}
                  className={cn(
                    "w-6 h-6 rounded-full border-2 transition-all",
                    color === c ? "border-slate-800 scale-110" : "border-transparent hover:scale-105",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <input
              type="color"
              value={color}
              onChange={e => setColor(e.target.value)}
              className="mt-2 w-full h-7 rounded border border-slate-200 cursor-pointer"
            />
          </div>
        )}
      </div>

      {/* Name */}
      {editing ? (
        <input
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") save(); if (e.key === "Escape") { setEditing(false); setShowPicker(false); } }}
          className="flex-1 text-sm border-b-2 border-red-400 focus:outline-none bg-transparent"
          autoFocus
        />
      ) : (
        <span className="flex-1 text-sm text-slate-800">{stage.name}</span>
      )}

      {/* Actions */}
      {editing ? (
        <div className="flex items-center gap-1">
          <button onClick={save} className="p-1 rounded hover:bg-green-100 text-green-600 transition-colors">
            <Check className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => { setEditing(false); setDraft(stage.name); setColor(stage.color); setShowPicker(false); }} className="p-1 rounded hover:bg-slate-100 text-slate-400 transition-colors">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={() => { setEditing(true); setDraft(stage.name); }} className="p-1 rounded hover:bg-slate-100 text-slate-400 transition-colors">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button onClick={handleDelete} className="text-[11px] px-2 py-0.5 rounded bg-red-600 text-white hover:bg-red-700">Delete</button>
              <button onClick={() => setConfirmDelete(false)} className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 hover:bg-slate-200">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className="p-1 rounded hover:bg-red-50 text-slate-400 hover:text-red-600 transition-colors">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface StageManagerProps {
  open: boolean;
  onClose: () => void;
}

export function StageManager({ open, onClose }: StageManagerProps) {
  const qc = useQueryClient();
  const { data: stages = [] } = useListStages();
  const createStage = useCreateStage();

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#6B7280");
  const [addingNew, setAddingNew] = useState(false);

  async function handleCreate() {
    if (!newName.trim()) return;
    try {
      await createStage.mutateAsync({ data: { name: newName.trim(), color: newColor, order: stages.length } });
      qc.invalidateQueries({ queryKey: getListStagesQueryKey() });
      toast.success("Stage created");
      setNewName("");
      setNewColor("#6B7280");
      setAddingNew(false);
    } catch {
      toast.error("Failed to create stage");
    }
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Manage Stages</DialogTitle>
          <p className="text-xs text-slate-500 mt-0.5">Edit, reorder, or delete pipeline stages. Changes apply across all boards.</p>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-0.5 py-1">
          {stages.map(stage => (
            <StageRow key={stage.id} stage={stage} onSaved={() => {}} />
          ))}
        </div>

        {/* Add new stage */}
        {addingNew ? (
          <div className="border-t border-slate-100 pt-3 space-y-3">
            <div className="flex items-center gap-3">
              <div className="relative flex-shrink-0">
                <button
                  className="w-5 h-5 rounded-full border-2 border-white shadow-sm ring-1 ring-slate-200"
                  style={{ backgroundColor: newColor }}
                />
              </div>
              <Input
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handleCreate(); if (e.key === "Escape") setAddingNew(false); }}
                placeholder="Stage name..."
                className="flex-1 h-8 text-sm"
                autoFocus
              />
            </div>
            <div className="grid grid-cols-10 gap-1.5">
              {PRESET_COLORS.map(c => (
                <button
                  key={c}
                  onClick={() => setNewColor(c)}
                  className={cn(
                    "w-6 h-6 rounded-full border-2 transition-all",
                    newColor === c ? "border-slate-800 scale-110" : "border-transparent hover:scale-105",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex gap-2">
              <Button onClick={handleCreate} disabled={!newName.trim() || createStage.isPending} className="bg-red-700 hover:bg-red-800 h-8 text-xs flex-1">
                {createStage.isPending ? "Creating..." : "Create Stage"}
              </Button>
              <Button variant="outline" onClick={() => setAddingNew(false)} className="h-8 text-xs">Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="border-t border-slate-100 pt-3">
            <button
              onClick={() => setAddingNew(true)}
              className="flex items-center gap-2 text-sm text-slate-500 hover:text-red-600 transition-colors px-3 py-2 rounded-lg hover:bg-red-50 w-full"
            >
              <Plus className="h-4 w-4" />
              Add new stage
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
