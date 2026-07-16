import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  useListStages, useListClients, useMoveItem, useCreateItem,
  useUpdateStage, useCreateStage, useDeleteStage, useReorderStages, useUpdateItem, useDeleteItem,
  useGetItemServices, useSetItemServices, useListServices, useGetSettings,
  getListItemsQueryKey, getListStagesQueryKey, getGetItemServicesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ItemDrawer } from "@/components/pipeline/item-drawer";
import {
  useBoardColumns, useCreateBoardColumn, useDeleteBoardColumn,
  useUpdateBoardColumn, usePatchItemCustomFields,
  type ColumnType, type StatusOption, type BoardColumn,
} from "@/hooks/use-board-columns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ChevronDown, ChevronRight, Plus, CalendarDays, ExternalLink,
  MoreHorizontal, Trash2, Pencil, Type, Hash, Calendar, CheckSquare,
  Link, Tag, Paperclip, Mail, Phone, MousePointerClick, List,
  X, GripVertical, MoveRight, Check, Copy, FileSignature, FileDown, Send,
} from "lucide-react";
import { generateQuotePdf, fetchLogoDataUrl } from "@/lib/generateQuotePdf";
import { generateInvoicePdf } from "@/lib/generateInvoicePdf";
import { SendQuoteDialog } from "@/components/projects/send-quote-dialog";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

const API = import.meta.env.VITE_API_URL ?? "";

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "bg-red-100 text-red-700",
  high: "bg-orange-100 text-orange-700",
  medium: "bg-amber-100 text-amber-700",
  low: "bg-blue-100 text-blue-700",
};

const BUILTIN_COL_KEYS = ["title", "client", "company", "clientEmail", "clientPhone", "status", "value", "dueDate", "priority", "site"] as const;
const BUILTIN_COL_CONFIG: Record<string, { defaultLabel: string; minWidth: string }> = {
  refNumber:   { defaultLabel: "Ref No.",      minWidth: "min-w-[120px]" },
  title:       { defaultLabel: "Title",        minWidth: "min-w-[240px]" },
  client:      { defaultLabel: "Client Name",  minWidth: "min-w-[130px]" },
  company:     { defaultLabel: "Company",      minWidth: "min-w-[130px]" },
  clientEmail: { defaultLabel: "Email",        minWidth: "min-w-[160px]" },
  clientPhone: { defaultLabel: "Phone",        minWidth: "min-w-[120px]" },
  status:      { defaultLabel: "Status",       minWidth: "min-w-[170px]" },
  value:       { defaultLabel: "Value",        minWidth: "min-w-[100px]" },
  dueDate:     { defaultLabel: "Due Date",     minWidth: "min-w-[110px]" },
  priority:    { defaultLabel: "Priority",     minWidth: "min-w-[90px]"  },
  site:        { defaultLabel: "Site Address", minWidth: "min-w-[140px]" },
};

const BOARD_COLUMN_PRESETS: Record<string, {
  builtins: string[];
  labels: Record<string, string>;
}> = {
  enquiries: {
    builtins: ["refNumber", "client", "company", "clientEmail", "clientPhone", "c1", "site", "c2"],
    labels: { refNumber: "Enquiry Number", client: "Client Name", company: "Company", clientEmail: "Email Address", clientPhone: "Phone Number", site: "Site Address" },
  },
  quotes: {
    builtins: ["refNumber", "client", "company", "clientEmail", "clientPhone", "site", "c3", "c4"],
    labels: { refNumber: "Quote No.", client: "Client Name", site: "Site Address" },
  },
  "live-projects": {
    builtins: ["refNumber", "site", "client", "company", "status", "value", "c5", "dueDate"],
    labels: { refNumber: "Project No.", site: "Site Address", client: "Client Name", status: "Project Status", value: "Total Fee", dueDate: "Project Due Date" },
  },
};

function getBoardLabel(boardType: string, key: string): string {
  return BOARD_COLUMN_PRESETS[boardType]?.labels[key] ?? BUILTIN_COL_CONFIG[key]?.defaultLabel ?? key;
}

const ALL_TYPES: { type: ColumnType; label: string; icon: React.ReactNode; needsOptions?: boolean }[] = [
  { type: "text",     label: "Text",        icon: <Type className="h-3.5 w-3.5" /> },
  { type: "number",   label: "Number",      icon: <Hash className="h-3.5 w-3.5" /> },
  { type: "date",     label: "Date",        icon: <Calendar className="h-3.5 w-3.5" /> },
  { type: "checkbox", label: "Checkbox",    icon: <CheckSquare className="h-3.5 w-3.5" /> },
  { type: "url",      label: "URL / Link",  icon: <Link className="h-3.5 w-3.5" /> },
  { type: "email",    label: "Email",       icon: <Mail className="h-3.5 w-3.5" /> },
  { type: "phone",    label: "Phone",       icon: <Phone className="h-3.5 w-3.5" /> },
  { type: "status",   label: "Status",      icon: <Tag className="h-3.5 w-3.5" />,    needsOptions: true },
  { type: "dropdown", label: "Dropdown",    icon: <List className="h-3.5 w-3.5" />,   needsOptions: true },
  { type: "file",     label: "File",        icon: <Paperclip className="h-3.5 w-3.5" /> },
  { type: "button",   label: "Button",      icon: <MousePointerClick className="h-3.5 w-3.5" />, needsOptions: true },
];

const TYPE_ICON: Record<ColumnType, React.ReactNode> = Object.fromEntries(
  ALL_TYPES.map(t => [t.type, t.icon])
) as Record<ColumnType, React.ReactNode>;

const STATUS_COLORS = [
  "#6B7280","#EF4444","#F97316","#EAB308","#22C55E",
  "#14B8A6","#3B82F6","#8B5CF6","#EC4899","#06B6D4",
];

type Item = {
  id: number; title: string; stageId: number;
  stageName?: string | null; stageColor?: string | null;
  clientId?: number | null; clientName?: string | null;
  valueGbp?: number | string | null; dueDate?: string | null;
  priority?: string | null; siteAddress?: string | null;
  customFields?: Record<string, unknown> | null;
  serviceNames?: string[];
};

// ── Custom cell renderer ─────────────────────────────────────────────────────
function CustomCell({ itemId, col, value, onSaved, readOnly }: {
  itemId: number; col: BoardColumn; value: unknown;
  onSaved: (v: unknown) => void;
  readOnly?: boolean;
}) {
  const { type, options } = col;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value ?? ""));
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) inputRef.current?.focus(); }, [editing]);

  function commit(val?: string) {
    setEditing(false);
    const raw = val ?? draft;
    const final =
      type === "number" ? (raw === "" ? null : Number(raw)) :
      type === "checkbox" ? Boolean(raw) :
      raw || null;
    onSaved(final);
  }

  if (type === "checkbox")
    return <input type="checkbox" checked={Boolean(value)} onChange={e => onSaved(e.target.checked)} className="h-4 w-4 accent-red-700 cursor-pointer" />;

  if (type === "status") {
    const opts = (options as StatusOption[]) ?? [];
    const current = opts.find(o => o.label === value);
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium cursor-pointer hover:opacity-80 transition-opacity"
            style={current ? { backgroundColor: current.color + "25", color: current.color } : { backgroundColor: "#f1f5f9", color: "#94a3b8" }}>
            {current?.label ?? <span className="text-slate-400">—</span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {opts.map(o => (
            <DropdownMenuItem key={o.label} onClick={() => onSaved(o.label)}>
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: o.color }} />{o.label}
              </span>
            </DropdownMenuItem>
          ))}
          {value && <><DropdownMenuSeparator /><DropdownMenuItem onClick={() => onSaved(null)} className="text-slate-400">Clear</DropdownMenuItem></>}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  if (type === "dropdown") {
    const opts = (options as string[]) ?? [];
    return (
      <Select value={String(value ?? "")} onValueChange={v => onSaved(v || null)}>
        <SelectTrigger className="h-7 text-xs border-0 bg-transparent hover:bg-slate-100 px-1.5 focus:ring-0 w-auto max-w-[160px]">
          <SelectValue placeholder={<span className="text-slate-300">—</span>} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">— None —</SelectItem>
          {opts.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  }

  if (type === "button") {
    const url = (options as string[])?.[0];
    const label = (options as string[])?.[1] ?? "Open";
    return url ? (
      <a href={url} target="_blank" rel="noopener noreferrer"
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-700 hover:bg-slate-800 text-white text-xs font-medium transition-colors">
        <MousePointerClick className="h-3 w-3" />{label}
      </a>
    ) : <span className="text-slate-300 text-xs">No URL</span>;
  }

  if (type === "email") {
    if (!editing) return value
      ? <a href={`mailto:${value}`} onClick={e => e.stopPropagation()} className="text-xs text-blue-600 hover:underline truncate block max-w-[150px]">{String(value)}</a>
      : <button onClick={() => { setDraft(""); setEditing(true); }} className="text-slate-300 text-xs hover:text-slate-400">—</button>;
    return <input ref={inputRef} type="email" value={draft} onChange={e => setDraft(e.target.value)} onBlur={() => commit()} onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }} className="w-full text-xs border border-red-400 rounded px-1.5 py-0.5 focus:outline-none bg-white" />;
  }

  if (type === "phone") {
    if (!editing) return value
      ? <a href={`tel:${value}`} onClick={e => e.stopPropagation()} className="text-xs text-blue-600 hover:underline truncate block max-w-[130px]">{String(value)}</a>
      : <button onClick={() => { setDraft(""); setEditing(true); }} className="text-slate-300 text-xs hover:text-slate-400">—</button>;
    return <input ref={inputRef} type="tel" value={draft} onChange={e => setDraft(e.target.value)} onBlur={() => commit()} onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }} className="w-full text-xs border border-red-400 rounded px-1.5 py-0.5 focus:outline-none bg-white" />;
  }

  if (type === "file") {
    const fileArr: { name: string; objectPath?: string }[] | null = (() => {
      if (Array.isArray(value)) return value as { name: string; objectPath?: string }[];
      if (typeof value === "string" && value.startsWith("[")) {
        try { return JSON.parse(value); } catch { return null; }
      }
      return null;
    })();

    if (fileArr) {
      return (
        <div className="flex items-center gap-1">
          <Paperclip className="h-3 w-3 text-slate-400 flex-shrink-0" />
          <span className="text-xs text-blue-600 truncate max-w-[110px]">{fileArr.length} file{fileArr.length !== 1 ? "s" : ""}</span>
        </div>
      );
    }

    if (readOnly) return <span className="text-slate-300 text-xs">—</span>;

    return value ? (
      <div className="flex items-center gap-1">
        <Paperclip className="h-3 w-3 text-slate-400 flex-shrink-0" />
        <span className="text-xs text-slate-600 truncate max-w-[110px]">{String(value)}</span>
        <button onClick={() => onSaved(null)} className="text-slate-300 hover:text-red-500"><X className="h-3 w-3" /></button>
      </div>
    ) : (
      <label className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 cursor-pointer transition-colors">
        <Paperclip className="h-3 w-3" /><span>Upload</span>
        <input type="file" className="hidden" onChange={e => { if (e.target.files?.[0]) onSaved(e.target.files[0].name); }} />
      </label>
    );
  }

  if (type === "url") {
    if (!editing) return value
      ? <a href={String(value)} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-xs text-blue-600 hover:underline truncate block max-w-[130px]">{String(value)}</a>
      : <button onClick={() => { setDraft(""); setEditing(true); }} className="text-slate-300 text-xs hover:text-slate-400">—</button>;
    return <input ref={inputRef} type="url" value={draft} onChange={e => setDraft(e.target.value)} onBlur={() => commit()} onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }} className="w-full text-xs border border-red-400 rounded px-1.5 py-0.5 focus:outline-none bg-white" />;
  }

  if (!editing) {
    const display = value == null || value === "" ? null :
      type === "date" ? format(new Date(String(value)), "dd MMM yy") : String(value);
    return (
      <button onClick={() => { setDraft(String(value ?? "")); setEditing(true); }}
        className="w-full text-left text-xs text-slate-700 hover:bg-slate-100 rounded px-1.5 py-0.5 min-h-[26px] truncate transition-colors">
        {display ?? <span className="text-slate-300">—</span>}
      </button>
    );
  }
  return (
    <input ref={inputRef} type={type === "number" ? "number" : type === "date" ? "date" : "text"}
      value={draft} onChange={e => setDraft(e.target.value)}
      onBlur={() => commit()} onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
      className="w-full text-xs border border-red-400 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-red-500 bg-white" />
  );
}

// ── Column header ────────────────────────────────────────────────────────────
interface ColDragProps {
  colKey: string;
  draggedColKey: string | null;
  dropBeforeColKey: string | null;
  onColDragStart: (key: string) => void;
  onColDragOver: (e: React.DragEvent, key: string) => void;
  onColDragLeave: () => void;
  onColDrop: (e: React.DragEvent, key: string) => void;
  onColDragEnd: () => void;
  colWidth?: number;
  onColResize: (key: string, width: number) => void;
}

function useResizeHandle(colKey: string, onColResize: (key: string, w: number) => void) {
  const thRef = useRef<HTMLTableCellElement>(null);
  const resizingRef = useRef(false);
  function onResizeMouseDown(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    resizingRef.current = true;
    const startX = e.clientX;
    const startWidth = thRef.current?.getBoundingClientRect().width ?? 100;
    function onMove(ev: MouseEvent) { onColResize(colKey, Math.max(60, startWidth + ev.clientX - startX)); }
    function onUp() {
      resizingRef.current = false;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    }
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }
  return { thRef, resizingRef, onResizeMouseDown };
}

function ColumnHeader({ col, boardType, colKey, draggedColKey, dropBeforeColKey, onColDragStart, onColDragOver, onColDragLeave, onColDrop, onColDragEnd, colWidth, onColResize }: { col: BoardColumn; boardType: string } & ColDragProps) {
  const deleteCol = useDeleteBoardColumn(boardType);
  const updateCol = useUpdateBoardColumn(boardType);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(col.name);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (renaming) inputRef.current?.select(); }, [renaming]);
  const { thRef, resizingRef, onResizeMouseDown } = useResizeHandle(colKey, onColResize);

  function commitRename() {
    setRenaming(false);
    if (draft.trim() && draft.trim() !== col.name)
      updateCol.mutate({ id: col.id, name: draft.trim() }, { onError: () => toast.error("Failed to rename") });
  }

  const isDropLeft = dropBeforeColKey === colKey;
  const isDropRight = dropBeforeColKey === `>${colKey}`;
  const isDragging = draggedColKey === colKey;

  return (
    <th
      ref={thRef}
      draggable
      onDragStart={e => { if (resizingRef.current) { e.preventDefault(); return; } onColDragStart(colKey); }}
      onDragOver={e => onColDragOver(e, colKey)}
      onDragLeave={onColDragLeave}
      onDrop={e => onColDrop(e, colKey)}
      onDragEnd={onColDragEnd}
      style={colWidth ? { width: colWidth, minWidth: colWidth } : undefined}
      className={cn(
        "relative text-left px-3 py-2.5 text-xs font-semibold text-slate-500 min-w-[130px] group/col border-l border-l-white cursor-grab active:cursor-grabbing select-none transition-all",
        isDragging && "opacity-40",
        isDropLeft && "border-l-2 border-red-500",
        isDropRight && "border-r-2 border-red-500",
      )}
    >
      <div className="flex items-center gap-1.5 pr-1">
        <GripVertical className="h-3 w-3 text-slate-300 opacity-0 group-hover/col:opacity-100 flex-shrink-0" />
        <span className="text-slate-400 flex-shrink-0">{TYPE_ICON[col.type]}</span>
        {renaming ? (
          <input ref={inputRef} value={draft} onChange={e => setDraft(e.target.value)}
            onBlur={commitRename} onKeyDown={e => { if (e.key === "Enter") commitRename(); if (e.key === "Escape") setRenaming(false); }}
            className="text-xs font-semibold border-b border-red-400 focus:outline-none bg-transparent w-20" />
        ) : (
          <span className="flex-1">{col.name}</span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="opacity-0 group-hover/col:opacity-100 transition-opacity p-0.5 rounded hover:bg-slate-200 text-slate-400 flex-shrink-0"
              onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="text-sm">
            <DropdownMenuItem onClick={() => { setDraft(col.name); setRenaming(true); }}>
              <Pencil className="h-3.5 w-3.5 mr-2" /> Rename
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-red-600"
              onClick={() => deleteCol.mutate(col.id, { onError: () => toast.error("Failed to delete") })}>
              <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete column
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div
        className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize opacity-0 group-hover/col:opacity-100 hover:bg-blue-300 hover:opacity-100 transition-colors rounded-r"
        onMouseDown={onResizeMouseDown}
        draggable={false}
        onClick={e => e.stopPropagation()}
      />
    </th>
  );
}

// ── Options editor (for status / dropdown / button) ─────────────────────────
function OptionsEditor({ type, options, onChange }: {
  type: ColumnType; options: string[] | StatusOption[];
  onChange: (o: string[] | StatusOption[]) => void;
}) {
  const [newLabel, setNewLabel] = useState("");
  const [newColor, setNewColor] = useState(STATUS_COLORS[0]);

  if (type === "status") {
    const opts = options as StatusOption[];
    return (
      <div className="space-y-2">
        <Label className="text-xs">Status options</Label>
        <div className="space-y-1.5 max-h-36 overflow-y-auto">
          {opts.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium" style={{ backgroundColor: o.color + "25", color: o.color }}>{o.label}</span>
              <button onClick={() => onChange(opts.filter((_, j) => j !== i))} className="ml-auto text-slate-300 hover:text-red-500"><X className="h-3 w-3" /></button>
            </div>
          ))}
        </div>
        <div className="flex gap-1">
          {STATUS_COLORS.map(c => (
            <button key={c} onClick={() => setNewColor(c)}
              className={cn("w-4 h-4 rounded-full border-2 transition-all", newColor === c ? "border-slate-600 scale-110" : "border-transparent")}
              style={{ backgroundColor: c }} />
          ))}
        </div>
        <div className="flex gap-2">
          <Input value={newLabel} onChange={e => setNewLabel(e.target.value)} placeholder="Option label..." className="h-7 text-xs flex-1"
            onKeyDown={e => { if (e.key === "Enter" && newLabel.trim()) { onChange([...opts, { label: newLabel.trim(), color: newColor }]); setNewLabel(""); } }} />
          <Button size="sm" className="h-7 text-xs px-2 bg-slate-700 hover:bg-slate-800"
            onClick={() => { if (newLabel.trim()) { onChange([...opts, { label: newLabel.trim(), color: newColor }]); setNewLabel(""); } }}>Add</Button>
        </div>
      </div>
    );
  }

  if (type === "dropdown") {
    const opts = options as string[];
    return (
      <div className="space-y-2">
        <Label className="text-xs">Dropdown options</Label>
        <div className="space-y-1 max-h-36 overflow-y-auto">
          {opts.map((o, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-slate-700">
              <span className="flex-1">{o}</span>
              <button onClick={() => onChange(opts.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-500"><X className="h-3 w-3" /></button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <Input value={newLabel} onChange={e => setNewLabel(e.target.value)} placeholder="Add option..." className="h-7 text-xs flex-1"
            onKeyDown={e => { if (e.key === "Enter" && newLabel.trim()) { onChange([...opts, newLabel.trim()]); setNewLabel(""); } }} />
          <Button size="sm" className="h-7 text-xs px-2 bg-slate-700 hover:bg-slate-800"
            onClick={() => { if (newLabel.trim()) { onChange([...opts, newLabel.trim()]); setNewLabel(""); } }}>Add</Button>
        </div>
      </div>
    );
  }

  if (type === "button") {
    const opts = options as string[];
    return (
      <div className="space-y-2">
        <div className="grid gap-1.5">
          <Label className="text-xs">Button URL</Label>
          <Input value={opts[0] ?? ""} onChange={e => onChange([e.target.value, opts[1] ?? "Open"])} placeholder="https://..." className="h-7 text-xs" />
        </div>
        <div className="grid gap-1.5">
          <Label className="text-xs">Button label</Label>
          <Input value={opts[1] ?? ""} onChange={e => onChange([opts[0] ?? "", e.target.value])} placeholder="Open" className="h-7 text-xs" />
        </div>
      </div>
    );
  }
  return null;
}

// ── Built-in column header (click to rename, stored in localStorage) ─────────
function BuiltinHeader({ id, defaultLabel, boardType, minWidth = "min-w-[100px]", colKey, draggedColKey, dropBeforeColKey, onColDragStart, onColDragOver, onColDragLeave, onColDrop, onColDragEnd, colWidth, onColResize }: {
  id: string; defaultLabel: string; boardType: string; minWidth?: string;
} & ColDragProps) {
  const storageKey = `col-labels-${boardType}`;
  const [label, setLabel] = useState(defaultLabel);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(label);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) inputRef.current?.select(); }, [editing]);
  const { thRef, resizingRef, onResizeMouseDown } = useResizeHandle(colKey, onColResize);

  function save() {
    const next = draft.trim() || defaultLabel;
    setLabel(next);
    setEditing(false);
    try {
      const existing = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
      localStorage.setItem(storageKey, JSON.stringify({ ...existing, [id]: next }));
    } catch {}
  }

  const isDropLeft = dropBeforeColKey === colKey;
  const isDropRight = dropBeforeColKey === `>${colKey}`;
  const isDragging = draggedColKey === colKey;

  return (
    <th
      ref={thRef}
      draggable
      onDragStart={e => { if (resizingRef.current) { e.preventDefault(); return; } onColDragStart(colKey); }}
      onDragOver={e => onColDragOver(e, colKey)}
      onDragLeave={onColDragLeave}
      onDrop={e => onColDrop(e, colKey)}
      onDragEnd={onColDragEnd}
      style={colWidth ? { width: colWidth, minWidth: colWidth } : undefined}
      className={cn(
        "relative text-left px-4 py-2.5 text-xs font-semibold text-slate-500 group/bh cursor-grab active:cursor-grabbing select-none transition-all border-l border-l-white",
        minWidth,
        isDragging && "opacity-40",
        isDropLeft && "border-l-2 border-red-500",
        isDropRight && "border-r-2 border-red-500",
      )}
    >
      {editing ? (
        <input
          ref={inputRef} value={draft} onChange={e => setDraft(e.target.value)}
          onBlur={save} onKeyDown={e => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
          className="text-xs font-semibold text-slate-500 border-b border-red-400 focus:outline-none bg-transparent w-full"
        />
      ) : (
        <button onClick={() => { setDraft(label); setEditing(true); }}
          className="flex items-center gap-1 hover:text-slate-700 transition-colors w-full text-left pr-1">
          <GripVertical className="h-3 w-3 text-slate-300 opacity-0 group-hover/bh:opacity-100 flex-shrink-0" />
          {label}
          <Pencil className="h-2.5 w-2.5 opacity-0 group-hover/bh:opacity-100 transition-opacity flex-shrink-0" />
        </button>
      )}
      <div
        className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize opacity-0 group-hover/bh:opacity-100 hover:bg-blue-300 hover:opacity-100 transition-colors rounded-r"
        onMouseDown={onResizeMouseDown}
        draggable={false}
        onClick={e => e.stopPropagation()}
      />
    </th>
  );
}

// ── Built-in item cell (inline editable) ────────────────────────────────────
function BuiltinCell({ type, value, onSave, options, placeholder = "—" }: {
  type: "text" | "number" | "date" | "select";
  value: string | number | null | undefined;
  onSave: (v: string | number | null) => void;
  options?: { value: string; label: string; color?: string }[];
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value ?? ""));
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing && type !== "select") inputRef.current?.focus(); }, [editing, type]);

  function commit(raw?: string) {
    setEditing(false);
    const v = raw ?? draft;
    if (type === "number") onSave(v === "" ? null : Number(v));
    else onSave(v || null);
  }

  if (type === "select" && options) {
    const current = options.find(o => o.value === String(value ?? ""));
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center gap-1.5 text-xs hover:bg-slate-100 rounded px-1.5 py-1 transition-colors w-full text-left min-h-[26px]">
            {current?.color && <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: current.color }} />}
            <span className={current ? "text-slate-700" : "text-slate-300"}>{current?.label ?? placeholder}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {options.map(o => (
            <DropdownMenuItem key={o.value} onClick={() => onSave(o.value || null)}>
              <div className="flex items-center gap-2">
                {o.color && <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: o.color }} />}
                {o.label}
              </div>
            </DropdownMenuItem>
          ))}
          {value && <><DropdownMenuSeparator /><DropdownMenuItem onClick={() => onSave(null)} className="text-slate-400">Clear</DropdownMenuItem></>}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  if (!editing) {
    let display: React.ReactNode = <span className="text-slate-300">{placeholder}</span>;
    if (value != null && value !== "") {
      if (type === "date") display = <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3 text-slate-400 flex-shrink-0" />{format(new Date(String(value)), "dd MMM yy")}</span>;
      else if (type === "number") display = `£${Number(value).toLocaleString("en-GB")}`;
      else display = String(value);
    }
    return (
      <button onClick={() => { setDraft(String(value ?? "")); setEditing(true); }}
        className="w-full text-left text-xs text-slate-700 hover:bg-slate-100 rounded px-1.5 py-1 min-h-[26px] truncate transition-colors block">
        {display}
      </button>
    );
  }

  return (
    <input
      ref={inputRef}
      type={type === "number" ? "number" : type === "date" ? "date" : "text"}
      value={draft}
      onChange={e => setDraft(e.target.value)}
      onBlur={() => commit()}
      onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }}
      className="w-full text-xs border border-red-400 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-red-500 bg-white"
    />
  );
}

// ── Sub-item rows — item services with Monday.com-style columns ───────────────
type SvcRow = { serviceId: number; serviceName: string; description: string; qty: string; unitPrice: string; };

function SubItemRows({ itemId, stageColor, totalCols, onTotalChange }: {
  itemId: number; stageColor: string; totalCols: number; onTotalChange?: (total: number) => void;
}) {
  const queryClient = useQueryClient();
  const { data: apiRows = [], isLoading } = useGetItemServices(itemId);
  const { data: catalog = [] } = useListServices();
  const setItemServices = useSetItemServices();

  const [rows, setRows] = useState<SvcRow[]>([]);
  const rowsRef = useRef<SvcRow[]>([]);
  // Keep catalog in a ref so it doesn't re-trigger the sync effect on every render
  const catalogRef = useRef(catalog);
  useEffect(() => { catalogRef.current = catalog; }, [catalog]);

  // Sync local rows only when API data changes (use catalogRef to avoid infinite loop)
  useEffect(() => {
    const mapped: SvcRow[] = apiRows.map(s => ({
      serviceId: s.serviceId,
      serviceName: s.serviceName,
      description: catalogRef.current.find(c => c.id === s.serviceId)?.description ?? "",
      qty: s.qty != null ? String(s.qty) : "1",
      unitPrice: s.unitPrice != null ? String(s.unitPrice) : "",
    }));
    setRows(mapped);
    rowsRef.current = mapped;
  }, [apiRows]); // eslint-disable-line react-hooks/exhaustive-deps

  async function persist(updated: SvcRow[]) {
    try {
      await setItemServices.mutateAsync({
        id: itemId,
        data: {
          services: updated.map(r => ({
            serviceId: r.serviceId,
            qty: parseFloat(r.qty) || 1,
            unitPrice: parseFloat(r.unitPrice) || 0,
          })),
        },
      });
      queryClient.invalidateQueries({ queryKey: getGetItemServicesQueryKey(itemId) });
      const newTotal = updated.reduce((s, r) => s + (parseFloat(r.qty) || 0) * (parseFloat(r.unitPrice) || 0), 0);
      onTotalChange?.(newTotal);
    } catch { toast.error("Failed to save services"); }
  }

  function updateRow(idx: number, field: "qty" | "unitPrice", value: string) {
    setRows(prev => {
      const next = prev.map((r, i) => i === idx ? { ...r, [field]: value } : r);
      rowsRef.current = next;
      return next;
    });
  }

  function removeRow(idx: number) {
    const updated = rowsRef.current.filter((_, i) => i !== idx);
    setRows(updated);
    rowsRef.current = updated;
    persist(updated);
  }

  function addService(serviceId: number) {
    if (rowsRef.current.find(r => r.serviceId === serviceId)) return;
    const svc = catalog.find(c => c.id === serviceId);
    if (!svc) return;
    const newRow: SvcRow = {
      serviceId: svc.id,
      serviceName: svc.name,
      description: svc.description ?? "",
      qty: "1",
      unitPrice: svc.defaultPrice ? String(parseFloat(String(svc.defaultPrice))) : "",
    };
    const updated = [...rowsRef.current, newRow];
    setRows(updated);
    rowsRef.current = updated;
    persist(updated);
  }

  const bgRow = `color-mix(in srgb, ${stageColor} 5%, white)`;
  const bgHead = `color-mix(in srgb, ${stageColor} 12%, white)`;
  const COLS = "20px minmax(0,2fr) minmax(0,2fr) 64px 110px 100px";

  const cellBase = "border-y border-slate-100";
  const subRowCls = "group/svc [&>td]:border-y [&>td]:border-slate-100 [&>td:first-child]:border-l [&>td:first-child]:rounded-l-xl [&>td:last-child]:border-r [&>td:last-child]:rounded-r-xl";
  const inputCls = "w-full text-xs text-right text-slate-700 bg-transparent border border-transparent hover:border-slate-200 focus:border-red-400 focus:outline-none rounded px-1 py-0.5 tabular-nums";

  const total = rows.reduce((s, r) => s + (parseFloat(r.qty) || 0) * (parseFloat(r.unitPrice) || 0), 0);

  return (
    <>
      {/* Column header */}
      <tr style={{ backgroundColor: bgHead }} className={subRowCls}>
        <td colSpan={totalCols} className={cn(cellBase, "pl-14 pr-4 py-1")}>
          <div className="grid items-center gap-3" style={{ gridTemplateColumns: COLS }}>
            <span />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Service</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Product Description</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 text-right">Qty</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 text-right">Unit Fee</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 text-right">Fee</span>
          </div>
        </td>
      </tr>

      {isLoading && (
        <tr><td colSpan={totalCols} className="pl-14 py-1.5 text-xs text-slate-400">Loading…</td></tr>
      )}

      {rows.map((row, idx) => {
        const fee = (parseFloat(row.qty) || 0) * (parseFloat(row.unitPrice) || 0);
        return (
          <tr key={`svc-${row.serviceId}`} style={{ backgroundColor: bgRow }} className={subRowCls}>
            <td colSpan={totalCols} className={cn(cellBase, "pl-14 pr-4 py-1.5")}>
              <div className="grid items-center gap-3" style={{ gridTemplateColumns: COLS }}>
                <button
                  onClick={() => removeRow(idx)}
                  className="opacity-0 group-hover/svc:opacity-100 transition-opacity text-slate-300 hover:text-red-500 p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-medium text-slate-800 truncate">{row.serviceName}</span>
                <span className="text-xs text-slate-500 truncate">{row.description || <span className="text-slate-300">—</span>}</span>
                <input
                  type="number"
                  value={row.qty}
                  min="0"
                  step="0.5"
                  className={inputCls}
                  onChange={e => updateRow(idx, "qty", e.target.value)}
                  onBlur={e => {
                    const updated = rowsRef.current.map((r, i) => i === idx ? { ...r, qty: e.target.value } : r);
                    persist(updated);
                  }}
                />
                <input
                  type="number"
                  value={row.unitPrice}
                  min="0"
                  step="0.01"
                  className={inputCls}
                  onChange={e => updateRow(idx, "unitPrice", e.target.value)}
                  onBlur={e => {
                    const updated = rowsRef.current.map((r, i) => i === idx ? { ...r, unitPrice: e.target.value } : r);
                    persist(updated);
                  }}
                />
                <span className="text-xs font-semibold text-slate-800 text-right tabular-nums">
                  {fee > 0 ? `£${fee.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : <span className="font-normal text-slate-300">—</span>}
                </span>
              </div>
            </td>
          </tr>
        );
      })}

      {/* Add service row */}
      <tr style={{ backgroundColor: bgRow }}
        className="group/addsvc [&>td]:border-y [&>td]:border-dashed [&>td]:border-slate-200 [&>td:first-child]:border-l [&>td:first-child]:rounded-l-xl [&>td:last-child]:border-r [&>td:last-child]:rounded-r-xl">
        <td colSpan={totalCols} className="pl-14 pr-4 py-1.5">
          <div className="flex items-center gap-2 opacity-0 group-hover/addsvc:opacity-100 transition-opacity">
            <Plus className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
            <select
              value=""
              onChange={e => { if (e.target.value) addService(Number(e.target.value)); }}
              className="text-xs text-slate-400 bg-transparent border-none outline-none cursor-pointer flex-1 hover:text-slate-600"
            >
              <option value="" disabled>Add service…</option>
              {catalog
                .filter(c => !rows.find(r => r.serviceId === c.id))
                .map(svc => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name}{svc.defaultPrice ? ` — £${Number(svc.defaultPrice).toFixed(2)}` : ""}
                  </option>
                ))}
            </select>
          </div>
        </td>
      </tr>

      {/* Total row */}
      {rows.length > 0 && (
        <tr style={{ backgroundColor: bgHead }} className={subRowCls}>
          <td colSpan={totalCols} className={cn(cellBase, "pl-14 pr-4 py-1")}>
            <div className="grid items-center gap-3" style={{ gridTemplateColumns: COLS }}>
              <span /><span /><span /><span />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 text-right">Total</span>
              <span className="text-xs font-bold text-red-700 text-right tabular-nums">
                £{total.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ── Main table ───────────────────────────────────────────────────────────────
interface ProjectTableProps {
  items: Item[];
  pageStageIds: number[];
  defaultNewStageId?: number;
  boardType: string;
  emptyMessage?: string;
  createTrigger?: number;
}

export function ProjectTable({ items, pageStageIds, defaultNewStageId, boardType, emptyMessage = "No items yet", createTrigger }: ProjectTableProps) {
  const queryClient = useQueryClient();
  const { data: stages } = useListStages();
  const { data: clients } = useListClients();
  const { data: settings } = useGetSettings();
  const moveItem = useMoveItem();
  const createItem = useCreateItem();
  const { data: customColumns = [] } = useBoardColumns(boardType);
  const createColumn = useCreateBoardColumn(boardType);
  const patchCustomFields = usePatchItemCustomFields();

  // UI state
  const updateStage = useUpdateStage();
  const createStage = useCreateStage();
  const deleteStage = useDeleteStage();
  const reorderStages = useReorderStages();
  const updateItem = useUpdateItem();
  const deleteItem = useDeleteItem();

  async function saveItemField(itemId: number, field: Record<string, unknown>) {
    try {
      await updateItem.mutateAsync({ id: itemId, data: field as Parameters<typeof updateItem.mutateAsync>[0]["data"] });
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
    } catch { toast.error("Failed to save"); }
  }

  async function handleBulkDelete() {
    if (!window.confirm(`Delete ${checkedIds.size} item${checkedIds.size > 1 ? "s" : ""}? This cannot be undone.`)) return;
    try {
      await Promise.all([...checkedIds].map(id => deleteItem.mutateAsync({ id })));
      setCheckedIds(new Set());
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
      toast.success(`Deleted ${checkedIds.size} item${checkedIds.size > 1 ? "s" : ""}`);
    } catch { toast.error("Failed to delete items"); }
  }

  async function handleBulkDuplicate() {
    const ids = [...checkedIds];
    try {
      await Promise.all(ids.map(id =>
        fetch(`/api/items/${id}/duplicate`, { method: "POST" }).then(r => { if (!r.ok) throw new Error(); })
      ));
      setCheckedIds(new Set());
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
      toast.success(`Duplicated ${ids.length} item${ids.length > 1 ? "s" : ""}`);
    } catch { toast.error("Failed to duplicate items"); }
  }

  const [collapsedStages, setCollapsedStages] = useState<Set<number>>(new Set());
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [drawerDefaultTab, setDrawerDefaultTab] = useState<"overview" | "invoices" | "subtasks" | "comments" | "attachments" | "activity" | undefined>(undefined);

  function openDrawerAtInvoices(itemId: number) {
    setDrawerDefaultTab("invoices");
    setSelectedItemId(itemId);
  }
  const [sendQuoteItem, setSendQuoteItem] = useState<{ id: number; title: string; email?: string; name?: string } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createStageId, setCreateStageId] = useState<number | null>(null);
  useEffect(() => { if (createTrigger && createTrigger > 0) setShowCreate(true); }, [createTrigger]);
  const [createForm, setCreateForm] = useState({ title: "", clientId: "", priority: "", valueGbp: "", contactName: "", contactEmail: "", contactPhone: "", contactCompany: "", siteAddress: "", description: "", dueDate: "", planningRef: "" });
  const [createSelectedServices, setCreateSelectedServices] = useState<number[]>([]);
  const { data: servicesCatalog = [] } = useListServices();
  const setItemServices = useSetItemServices();

  // Inline group name editing
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const groupNameInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editingGroupId !== null) groupNameInputRef.current?.select(); }, [editingGroupId]);

  // Add group
  const [addingGroup, setAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const newGroupInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (addingGroup) newGroupInputRef.current?.focus(); }, [addingGroup]);

  // Multi-select
  const [checkedIds, setCheckedIds] = useState<Set<number>>(new Set());

  // Expand/collapse sub-items
  const [expandedItemIds, setExpandedItemIds] = useState<Set<number>>(new Set());
  function toggleExpand(id: number) {
    setExpandedItemIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  // Row drag & drop
  const [draggedId, setDraggedId] = useState<number | null>(null);
  // dropIndicator: where the insertion line is shown
  // afterId = null → insert at top of the stage
  const [dropIndicator, setDropIndicator] = useState<{ stageId: number; afterId: number | null } | null>(null);

  // Group drag & drop (reorder groups)
  const [draggedGroupId, setDraggedGroupId] = useState<number | null>(null);
  const draggedGroupIdRef = useRef<number | null>(null); // synchronous ref so onDragOver sees latest value
  const [dropBeforeGroupId, setDropBeforeGroupId] = useState<number | "end" | null>(null);
  const groupHeaderRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());

  // Column widths — persisted in localStorage
  const colWidthStorageKey = `col-widths-${boardType}`;
  const [colWidths, setColWidths] = useState<Record<string, number>>(() => {
    try { return JSON.parse(localStorage.getItem(`col-widths-${boardType}`) ?? "{}"); } catch { return {}; }
  });
  function onColResize(key: string, width: number) {
    setColWidths(prev => {
      const next = { ...prev, [key]: width };
      try { localStorage.setItem(colWidthStorageKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  // Column drag & drop — order persisted in localStorage
  const colOrderStorageKey = `col-order-${boardType}`;
  const [colOrder, setColOrder] = useState<string[]>([]);
  const [draggedColKey, setDraggedColKey] = useState<string | null>(null);
  const [dropBeforeColKey, setDropBeforeColKey] = useState<string | null>(null);

  // Merge stored order with current columns (append any new ones, drop removed ones)
  const orderedColKeys = useMemo(() => {
    const preset = BOARD_COLUMN_PRESETS[boardType];
    const defaultBuiltins = preset ? preset.builtins : [...BUILTIN_COL_KEYS as readonly string[]];
    const presetSet = new Set(defaultBuiltins);
    const extraCustom = customColumns.map(c => `c${c.id}`).filter(k => !presetSet.has(k));
    const defaultKeys = [...defaultBuiltins, ...extraCustom];
    if (!colOrder.length) return defaultKeys;
    const validSet = new Set(defaultKeys);
    const filtered = colOrder.filter(k => validSet.has(k));
    const missing = defaultKeys.filter(k => !colOrder.includes(k));
    return [...filtered, ...missing];
  }, [colOrder, customColumns, boardType]);

  function onColDragStart(key: string) { setDraggedColKey(key); }

  function onColDragOver(e: React.DragEvent, key: string) {
    e.preventDefault();
    if (key === draggedColKey) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const isRightHalf = e.clientX >= rect.left + rect.width / 2;
    setDropBeforeColKey(isRightHalf ? `>${key}` : key);
  }

  function onColDragLeave() { setDropBeforeColKey(null); }
  function onColDragEnd() { setDraggedColKey(null); setDropBeforeColKey(null); }

  function onColDrop(e: React.DragEvent, key: string) {
    e.preventDefault();
    if (!draggedColKey || draggedColKey === key) { setDraggedColKey(null); setDropBeforeColKey(null); return; }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const isRightHalf = e.clientX >= rect.left + rect.width / 2;
    const newOrder = orderedColKeys.filter(k => k !== draggedColKey);
    const targetIdx = newOrder.indexOf(key);
    newOrder.splice(isRightHalf ? targetIdx + 1 : targetIdx, 0, draggedColKey);
    setColOrder(newOrder);
    try { localStorage.setItem(colOrderStorageKey, JSON.stringify(newOrder)); } catch {}
    setDraggedColKey(null);
    setDropBeforeColKey(null);
  }

  const colDragProps = (key: string): ColDragProps => ({
    colKey: key, draggedColKey, dropBeforeColKey,
    onColDragStart, onColDragOver, onColDragLeave, onColDrop, onColDragEnd,
    colWidth: colWidths[key],
    onColResize,
  });

  // Add column
  const [showAddCol, setShowAddCol] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColType, setNewColType] = useState<ColumnType>("text");
  const [newColOptions, setNewColOptions] = useState<string[] | StatusOption[]>([]);

  // Local optimistic custom field cache
  const [localFields, setLocalFields] = useState<Record<number, Record<string, unknown>>>({});

  const pageStages = stages?.filter(s => pageStageIds.includes(s.id)) ?? [];
  const visibleItems = items.filter(i => pageStageIds.includes(i.stageId));
  const allChecked = visibleItems.length > 0 && visibleItems.every(i => checkedIds.has(i.id));
  const someChecked = visibleItems.some(i => checkedIds.has(i.id));

  function toggleStage(id: number) {
    setCollapsedStages(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  function toggleCheck(id: number) {
    setCheckedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  function toggleAll() {
    if (allChecked) setCheckedIds(new Set());
    else setCheckedIds(new Set(visibleItems.map(i => i.id)));
  }

  async function saveGroupName(stageId: number) {
    const name = groupNameDraft.trim();
    setEditingGroupId(null);
    if (!name) return;
    try {
      await updateStage.mutateAsync({ id: stageId, data: { name } });
      queryClient.invalidateQueries({ queryKey: getListStagesQueryKey() });
    } catch { toast.error("Failed to rename group"); }
  }

  const creatingGroupRef = useRef(false);
  async function createNewGroup() {
    if (creatingGroupRef.current) return;
    const name = newGroupName.trim();
    if (!name) { setAddingGroup(false); return; }
    creatingGroupRef.current = true;
    try {
      await createStage.mutateAsync({ data: { name, color: "#6B7280", order: stages?.length ?? 0, boardType } as Parameters<typeof createStage.mutateAsync>[0]["data"] });
      queryClient.invalidateQueries({ queryKey: getListStagesQueryKey() });
      toast.success(`Group "${name}" created`);
    } catch { toast.error("Failed to create group"); }
    creatingGroupRef.current = false;
    setAddingGroup(false);
    setNewGroupName("");
  }

  async function handleStageChange(itemId: number, newStageId: number) {
    try {
      await moveItem.mutateAsync({ id: itemId, data: { stageId: newStageId } });
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
    } catch { toast.error("Failed to move item"); }
  }

  async function handleBulkMove(newStageId: number) {
    const ids = [...checkedIds];
    try {
      await Promise.all(ids.map(id => moveItem.mutateAsync({ id, data: { stageId: newStageId } })));
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
      toast.success(`Moved ${ids.length} item${ids.length !== 1 ? "s" : ""}`);
      setCheckedIds(new Set());
    } catch { toast.error("Failed to move items"); }
  }

  // Drag handlers
  function onDragStart(e: React.DragEvent, itemId: number) {
    setDraggedId(itemId);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(itemId));
  }

  function onDragEnd() {
    setDraggedId(null);
    setDropIndicator(null);
  }

  // Called on each item row — figure out if pointer is in top or bottom half
  function onRowDragOver(e: React.DragEvent, stageId: number, itemId: number, stageItemsSorted: { id: number }[]) {
    if (draggedGroupIdRef.current) return; // let event bubble to container for group drag
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const isTopHalf = e.clientY < rect.top + rect.height / 2;
    if (isTopHalf) {
      // insert above itemId → afterId = item before it, or null if first
      const idx = stageItemsSorted.findIndex(i => i.id === itemId);
      const afterId = idx > 0 ? stageItemsSorted[idx - 1].id : null;
      setDropIndicator({ stageId, afterId });
    } else {
      // insert below itemId → afterId = itemId
      setDropIndicator({ stageId, afterId: itemId });
    }
  }

  // Called on the stage group header — drop at end of that group
  function onStageHeaderDragOver(e: React.DragEvent, stageId: number) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    // Only activate header highlight when no row-level indicator is showing for this stage
    setDropIndicator(prev => prev?.stageId === stageId ? prev : { stageId, afterId: -1 }); // -1 = end sentinel
  }

  function onStageHeaderDragLeave(e: React.DragEvent) {
    setDropIndicator(prev => prev?.afterId === -1 ? null : prev);
  }

  async function executeReorder(id: number, stageId: number, afterId: number | null) {
    try {
      await fetch("/api/items/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, stageId, afterId }),
      });
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
    } catch { toast.error("Failed to reorder"); }
  }

  async function onRowDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    const id = draggedId ?? Number(e.dataTransfer.getData("text/plain"));
    const indicator = dropIndicator;
    setDraggedId(null);
    setDropIndicator(null);
    if (!id || !indicator) return;
    const afterId = indicator.afterId === -1 ? null : indicator.afterId;
    // If afterId happens to be the item itself, treat as no-op
    if (afterId === id) return;
    await executeReorder(id, indicator.stageId, afterId);
  }

  async function onStageHeaderDrop(e: React.DragEvent, stageId: number) {
    e.preventDefault();
    const id = draggedId ?? Number(e.dataTransfer.getData("text/plain"));
    setDraggedId(null);
    setDropIndicator(null);
    if (!id) return;
    // Drop on header = append at end of that stage
    const stageItemsSorted = items
      .filter(i => i.stageId === stageId && i.id !== id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const lastId = stageItemsSorted.length > 0 ? stageItemsSorted[stageItemsSorted.length - 1].id : null;
    await executeReorder(id, stageId, lastId);
  }

  // ── Group reorder drag handlers ──────────────────────────────────────────
  function onGroupDragStart(e: React.DragEvent, stageId: number) {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = "move";
    draggedGroupIdRef.current = stageId;
    setDraggedGroupId(stageId);
  }

  function onGroupHeaderDragOver(e: React.DragEvent, stageId: number) {
    const gid = draggedGroupIdRef.current;
    if (!gid || gid === stageId) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientY < rect.top + rect.height / 2) {
      setDropBeforeGroupId(stageId);
    } else {
      const idx = pageStages.findIndex(s => s.id === stageId);
      const next = pageStages[idx + 1];
      setDropBeforeGroupId(next ? next.id : "end");
    }
  }

  async function onGroupDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    const gid = draggedGroupIdRef.current;
    const before = dropBeforeGroupId;
    draggedGroupIdRef.current = null;
    setDraggedGroupId(null);
    setDropBeforeGroupId(null);
    if (!gid || before === null) return;
    const sorted = [...pageStages];
    const dragged = sorted.find(s => s.id === gid);
    if (!dragged) return;
    const without = sorted.filter(s => s.id !== gid);
    const newOrder = before === "end"
      ? [...without, dragged]
      : (() => { const i = without.findIndex(s => s.id === before); return i === -1 ? [...without, dragged] : [...without.slice(0, i), dragged, ...without.slice(i)]; })();
    try {
      await reorderStages.mutateAsync({ data: { stageIds: newOrder.map(s => s.id) } });
      queryClient.invalidateQueries({ queryKey: getListStagesQueryKey() });
    } catch { toast.error("Failed to reorder groups"); }
  }

  async function handleCreate() {
    const stageId = createStageId ?? defaultNewStageId ?? pageStageIds[0];
    let title: string;
    let extraPayload: Record<string, unknown> = {};

    if (boardType === "enquiries") {
      if (!createForm.contactName.trim()) { toast.error("Contact name is required"); return; }
      const name = createForm.contactName.trim();
      const company = createForm.contactCompany.trim();
      title = company ? `${name} — ${company}` : name;
      const customFields: Record<string, unknown> = { contactName: name };
      if (createForm.contactEmail.trim()) customFields.contactEmail = createForm.contactEmail.trim().toLowerCase();
      if (createForm.contactPhone.trim()) customFields.contactPhone = createForm.contactPhone.trim();
      if (company) customFields.contactCompany = company;
      extraPayload = { customFields, siteAddress: createForm.siteAddress.trim() || null };
    } else {
      if (!createForm.siteAddress.trim() && !createForm.title.trim()) { toast.error("Site address is required"); return; }
      title = createForm.siteAddress.trim() || createForm.title.trim();
      const customFields: Record<string, unknown> = {};
      if (createForm.contactName.trim()) customFields.contactName = createForm.contactName.trim();
      if (createForm.contactEmail.trim()) customFields.contactEmail = createForm.contactEmail.trim().toLowerCase();
      if (createForm.contactPhone.trim()) customFields.contactPhone = createForm.contactPhone.trim();
      if (createForm.contactCompany.trim()) customFields.contactCompany = createForm.contactCompany.trim();
      extraPayload = {
        siteAddress: createForm.siteAddress.trim() || null,
        description: createForm.description.trim() || null,
        dueDate: createForm.dueDate || null,
        planningRef: createForm.planningRef.trim() || null,
        customFields: Object.keys(customFields).length > 0 ? customFields : undefined,
      };
    }

    try {
      const item = await createItem.mutateAsync({
        data: {
          title, stageId,
          clientId: createForm.clientId ? Number(createForm.clientId) : undefined,
          priority: createForm.priority || undefined,
          valueGbp: createForm.valueGbp || undefined,
          ...extraPayload,
        } as any,
      });
      if (createSelectedServices.length > 0) {
        await setItemServices.mutateAsync({ id: (item as any).id, data: { serviceIds: createSelectedServices } as any });
      }
      queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
      toast.success("Item created");
      setShowCreate(false);
      setCreateSelectedServices([]);
      setCreateForm({ title: "", clientId: "", priority: "", valueGbp: "", contactName: "", contactEmail: "", contactPhone: "", contactCompany: "", siteAddress: "", description: "", dueDate: "", planningRef: "" });
    } catch { toast.error("Failed to create item"); }
  }

  async function handleAddColumn() {
    if (!newColName.trim()) { toast.error("Column name required"); return; }
    await createColumn.mutateAsync(
      { name: newColName.trim(), type: newColType, options: newColOptions as unknown[] },
      { onError: () => toast.error("Failed to add column") },
    );
    toast.success(`Column "${newColName}" added`);
    setShowAddCol(false);
    setNewColName("");
    setNewColType("text");
    setNewColOptions([]);
  }

  function handleCustomFieldSave(item: Item, colId: number, value: unknown) {
    const key = String(colId);
    const existing = (item.customFields as Record<string, unknown>) ?? {};
    const merged = { ...existing, ...localFields[item.id], [key]: value };
    setLocalFields(prev => ({ ...prev, [item.id]: merged }));
    patchCustomFields.mutate({ itemId: item.id, customFields: merged }, { onError: () => toast.error("Failed to save") });
  }

  function getCustomValue(item: Item, col: { id: number; name: string }): unknown {
    const key = String(col.id);
    const fields = (item.customFields as Record<string, unknown>) ?? {};
    return localFields[item.id]?.[key] ?? fields[key] ?? fields[col.name] ?? null;
  }

  const typeInfo = ALL_TYPES.find(t => t.type === newColType);
  // total cols = checkbox + grip + colour bar + 8 data cols + custom
  const totalCols = 11 + customColumns.length;

  if (pageStages.length === 0)
    return <div className="text-slate-400 text-sm py-10 text-center">{emptyMessage}</div>;

  return (
    <div className="flex flex-col flex-1 overflow-hidden relative">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-100 bg-white shrink-0">
        <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer select-none group/sa">
          <input
            type="checkbox"
            checked={allChecked}
            ref={el => { if (el) el.indeterminate = someChecked && !allChecked; }}
            onChange={toggleAll}
            className="h-3.5 w-3.5 accent-red-700 cursor-pointer rounded"
          />
          <span className="group-hover/sa:text-slate-700 transition-colors">Select all</span>
        </label>
        <div className="w-px h-4 bg-slate-200" />
        <button onClick={() => setShowAddCol(true)}
          className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-600 transition-colors px-3 py-1.5 rounded-md border border-slate-200 hover:border-red-300 hover:bg-red-50 bg-white">
          <Plus className="h-3.5 w-3.5" /> Add column
        </button>
        {someChecked && (
          <span className="ml-auto text-xs text-slate-600 font-medium">
            {checkedIds.size} selected
          </span>
        )}
      </div>

      {/* Scrollable table */}
      <div
        className="flex-1 overflow-auto"
        onDragOver={e => {
          if (!draggedGroupIdRef.current) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const mouseY = e.clientY;
          let found: number | "end" = "end";
          for (const s of pageStages) {
            if (s.id === draggedGroupIdRef.current) continue;
            const el = groupHeaderRefs.current.get(s.id);
            if (!el) continue;
            const rect = el.getBoundingClientRect();
            if (mouseY < rect.top + rect.height / 2) { found = s.id; break; }
          }
          setDropBeforeGroupId(found);
        }}
        onDrop={e => { if (draggedGroupIdRef.current) onGroupDrop(e); }}
      >
        <table className="min-w-full text-sm border-separate" style={{ borderSpacing: '0 4px' }}>

          <tbody>
            {pageStages.map(stage => {
              const stageItems = items.filter(i => i.stageId === stage.id);
              const isCollapsed = collapsedStages.has(stage.id);
              const totalValue = stageItems.reduce((s, i) => s + (i.valueGbp ? Number(i.valueGbp) : 0), 0);

              const isHeaderDropTarget = dropIndicator?.stageId === stage.id && dropIndicator?.afterId === -1;

              return (
                <React.Fragment key={`sg-${stage.id}`}>
                  {/* Group drop indicator — above this group */}
                  {dropBeforeGroupId === stage.id && (
                    <tr className="pointer-events-none">
                      <td colSpan={totalCols} className="p-0 pb-0.5">
                        <div className="h-0.5 bg-blue-400 mx-2 rounded-full shadow" />
                      </td>
                    </tr>
                  )}
                  {/* Group header — drop zone + inline rename */}
                  <tr
                    ref={el => { if (el) groupHeaderRefs.current.set(stage.id, el); else groupHeaderRefs.current.delete(stage.id); }}
                    className={`transition-colors group/hdr${draggedGroupId === stage.id ? " opacity-40" : ""}`}
                    style={{ backgroundColor: isHeaderDropTarget ? '#fee2e2' : `color-mix(in srgb, ${stage.color} 20%, #f1f5f9)` }}
                    onDragOver={e => { if (!draggedGroupIdRef.current) onStageHeaderDragOver(e, stage.id); }}
                    onDragLeave={e => { if (!draggedGroupIdRef.current) onStageHeaderDragLeave(e); }}
                    onDrop={e => { if (!draggedGroupIdRef.current) onStageHeaderDrop(e, stage.id); }}
                  >
                    <td colSpan={totalCols} className="rounded-xl px-0 py-0 overflow-hidden">
                      <div className="flex items-center gap-3 px-4 py-2">
                        {/* Drag handle */}
                        <div
                          className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 flex-shrink-0 transition-colors"
                          draggable
                          onDragStart={e => onGroupDragStart(e, stage.id)}
                          onDragEnd={() => { draggedGroupIdRef.current = null; setDraggedGroupId(null); setDropBeforeGroupId(null); }}
                          title="Drag to reorder group"
                        >
                          <GripVertical className="h-4 w-4" />
                        </div>
                        <label
                          className="w-3 h-3 rounded-sm flex-shrink-0 cursor-pointer ring-1 ring-black/10 hover:ring-2 hover:ring-black/20 transition-shadow"
                          style={{ backgroundColor: stage.color }}
                          title="Change group colour"
                        >
                          <input
                            type="color"
                            value={stage.color}
                            className="sr-only"
                            onChange={async e => {
                              try {
                                await updateStage.mutateAsync({ id: stage.id, data: { color: e.target.value } });
                                queryClient.invalidateQueries({ queryKey: getListStagesQueryKey() });
                              } catch { toast.error("Failed to update colour"); }
                            }}
                          />
                        </label>
                        <button onClick={() => toggleStage(stage.id)} className="text-slate-400 hover:text-slate-600 flex-shrink-0 transition-colors">
                          {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>

                        {/* Inline editable group name */}
                        {editingGroupId === stage.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              ref={groupNameInputRef}
                              value={groupNameDraft}
                              onChange={e => setGroupNameDraft(e.target.value)}
                              onBlur={() => saveGroupName(stage.id)}
                              onKeyDown={e => {
                                if (e.key === "Enter") saveGroupName(stage.id);
                                if (e.key === "Escape") setEditingGroupId(null);
                              }}
                              className="font-semibold text-slate-800 text-sm bg-white border-b-2 border-red-500 focus:outline-none px-1 py-0 min-w-[80px] max-w-[300px]"
                              style={{ width: `${Math.max(groupNameDraft.length, 4)}ch` }}
                            />
                            <button onClick={() => saveGroupName(stage.id)} className="text-green-600 hover:text-green-700 p-0.5">
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button onClick={() => setEditingGroupId(null)} className="text-slate-400 hover:text-slate-600 p-0.5">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => { setEditingGroupId(stage.id); setGroupNameDraft(stage.name); }}
                            className="group/name flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-900 transition-colors"
                            title="Click to rename group"
                          >
                            {stage.name}
                            <Pencil className="h-3 w-3 text-slate-400 opacity-0 group-hover/name:opacity-100 transition-opacity" />
                          </button>
                        )}

                        <span className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-medium">{stageItems.length}</span>
                        {isHeaderDropTarget && draggedId && (
                          <span className="text-xs text-red-600 font-medium ml-1 flex items-center gap-1">
                            <MoveRight className="h-3.5 w-3.5" /> Drop to move here
                          </span>
                        )}
                        <span className="ml-auto" />
                        <button
                          onClick={async () => {
                            if (stageItems.length > 0) {
                              if (!confirm(`"${stage.name}" has ${stageItems.length} item${stageItems.length !== 1 ? "s" : ""}. Delete the group and all its items?`)) return;
                            } else {
                              if (!confirm(`Delete group "${stage.name}"?`)) return;
                            }
                            try {
                              await deleteStage.mutateAsync({ id: stage.id });
                              queryClient.invalidateQueries({ queryKey: getListStagesQueryKey() });
                              queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
                              toast.success("Group deleted");
                            } catch { toast.error("Failed to delete group"); }
                          }}
                          className="opacity-0 group-hover/hdr:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity text-slate-400 active:text-red-500 hover:text-red-500 p-1 rounded hover:bg-red-50 active:bg-red-50 flex-shrink-0 mr-1"
                          title="Delete group"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>

                  {/* Per-group column labels */}
                  {!isCollapsed && (
                    <tr className="[&>th]:border-l [&>th]:border-l-white" style={{ backgroundColor: `color-mix(in srgb, ${stage.color} 10%, #f8fafc)` }}>
                      <td className="w-8 px-2 py-1" />
                      <td className="w-4 p-0" />
                      <td className="w-1 p-0" />
                      {orderedColKeys.map(key => {
                        if (key in BUILTIN_COL_CONFIG) {
                          const cfg = BUILTIN_COL_CONFIG[key];
                          return <BuiltinHeader key={key} id={key} defaultLabel={getBoardLabel(boardType, key)} boardType={boardType} minWidth={cfg.minWidth} {...colDragProps(key)} />;
                        }
                        const col = customColumns.find(c => `c${c.id}` === key);
                        if (col) return <ColumnHeader key={key} col={col} boardType={boardType} {...colDragProps(key)} />;
                        return null;
                      })}
                    </tr>
                  )}

                  {/* Top-of-group drop indicator (insert before first item) */}
                  {!isCollapsed && draggedId && dropIndicator?.stageId === stage.id && dropIndicator?.afterId === null && (
                    <tr key={`di-top-${stage.id}`} className="pointer-events-none">
                      <td colSpan={totalCols} className="p-0">
                        <div className="h-0.5 bg-red-500 mx-2 rounded-full shadow-sm" />
                      </td>
                    </tr>
                  )}

                  {/* Item rows */}
                  {!isCollapsed && stageItems.map((item, idx) => {
                    const isChecked = checkedIds.has(item.id);
                    const isDragging = draggedId === item.id;
                    const showIndicatorAfter = draggedId &&
                      dropIndicator?.stageId === stage.id &&
                      dropIndicator?.afterId === item.id;
                    return (
                      <React.Fragment key={item.id}>
                      <tr
                        draggable
                        onDragStart={e => onDragStart(e, item.id)}
                        onDragEnd={onDragEnd}
                        onDragOver={e => onRowDragOver(e, stage.id, item.id, stageItems)}
                        onDrop={onRowDrop}
                        className={cn(
                          "group transition-colors",
                          "[&>td]:border-y [&>td:first-child]:border-l [&>td:first-child]:rounded-l-xl [&>td:last-child]:border-r [&>td:last-child]:rounded-r-xl [&>td+td]:border-l [&>td+td]:border-l-white",
                          isDragging
                            ? "opacity-40 [&>td]:border-slate-200/40"
                            : isChecked
                            ? "[&>td]:border-red-200"
                            : "[&>td]:border-slate-200/70",
                        )}
                        style={
                          isDragging ? undefined :
                          isChecked ? { backgroundColor: '#fef2f2' } :
                          { backgroundColor: `color-mix(in srgb, ${stage.color} 8%, white)` }
                        }
                      >
                        {/* Checkbox */}
                        <td className="w-8 px-2 py-2.5" onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleCheck(item.id)}
                            className="h-3.5 w-3.5 accent-red-700 cursor-pointer rounded"
                          />
                        </td>

                        {/* Drag handle */}
                        <td className="w-4 p-0 cursor-grab active:cursor-grabbing">
                          <div className="flex items-center justify-center h-full px-0.5 py-3 opacity-0 group-hover:opacity-100 transition-opacity text-slate-300 hover:text-slate-500">
                            <GripVertical className="h-4 w-4" />
                          </div>
                        </td>

                        {/* Colour bar */}
                        <td className="w-1 p-0">
                          <div className="w-1 min-h-[44px]" style={{ backgroundColor: stage.color + "80" }} />
                        </td>

                        {/* Data cells — rendered in column order */}
                        {orderedColKeys.map(key => {
                          if (key === "refNumber") return (
                            <td key="refNumber" className="px-2 py-1.5 min-w-[140px]">
                              <div className="flex items-center gap-1">
                                {boardType !== "enquiries" && (
                                  <button
                                    onClick={e => { e.stopPropagation(); toggleExpand(item.id); }}
                                    className="flex-shrink-0 text-slate-400 hover:text-slate-700 transition-colors p-0.5 rounded"
                                    title={expandedItemIds.has(item.id) ? "Collapse" : "Expand fee lines"}
                                  >
                                    {expandedItemIds.has(item.id) ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                  </button>
                                )}
                                {(item as any).refNumber
                                  ? <span className="text-xs font-mono font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">{(item as any).refNumber}</span>
                                  : <span className="text-xs text-slate-300">—</span>}
                                <ExternalLink
                                  onClick={() => setSelectedItemId(item.id)}
                                  className="h-3.5 w-3.5 text-slate-400 flex-shrink-0 cursor-pointer hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                                />
                                {boardType === "quotes" && (<>
                                  <button
                                    title="Download Fee Proposal"
                                    onClick={async e => {
                                      e.stopPropagation();
                                      const clientObj = clients?.find(c => c.id === item.clientId);
                                      const serviceRows = (item as unknown as { serviceNames?: string[] }).serviceNames ?? [];
                                      const settingsAny = settings as unknown as Record<string, string>;
                                      const logoDataUrl = settingsAny?.logoUrl
                                        ? await fetchLogoDataUrl(settingsAny.logoUrl, API)
                                        : undefined;
                                      const pdf = generateQuotePdf({
                                        projectTitle: item.siteAddress || item.title,
                                        clientName: clientObj?.name,
                                        clientEmail: clientObj?.email ?? undefined,
                                        clientAddress: clientObj?.address ?? undefined,
                                        siteAddress: item.siteAddress ?? undefined,
                                        planningRef: (item as any).planningRef ?? undefined,
                                        dueDate: item.dueDate ?? undefined,
                                        description: (item as any).description ?? undefined,
                                        notes: (item as any).notes ?? undefined,
                                        services: serviceRows.map(n => ({ name: n, qty: 1, unitPrice: 0, lineTotal: 0 })),
                                        valueGbp: item.valueGbp ? Number(item.valueGbp) : null,
                                        companyName: settings?.companyName,
                                        tagline: (settings as unknown as Record<string,string>)?.tagline ?? undefined,
                                        legalEntityName: (settings as unknown as Record<string,string>)?.legalEntityName ?? undefined,
                                        companyAddress: settings?.address ?? undefined,
                                        companyPhone: settings?.phone ?? undefined,
                                        companyEmail: settings?.email ?? undefined,
                                        companyWebsite: settings?.website ?? undefined,
                                        vatNumber: settings?.vatNumber ?? undefined,
                                        defaultPaymentTerms: settings?.defaultPaymentTerms ?? undefined,
                                        logoDataUrl,
                                      });
                                      pdf.save(`quote-${(item.siteAddress || item.title).slice(0, 30).replace(/\s+/g, "-")}.pdf`);
                                    }}
                                    className="flex-shrink-0 p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors opacity-0 group-hover:opacity-100"
                                  >
                                    <FileDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    title="Send Quote"
                                    onClick={e => {
                                      e.stopPropagation();
                                      const clientObj = clients?.find(c => c.id === item.clientId);
                                      setSendQuoteItem({ id: item.id, title: item.siteAddress || item.title, email: clientObj?.email ?? undefined, name: clientObj?.name ?? undefined });
                                    }}
                                    className="flex-shrink-0 p-1 rounded hover:bg-blue-50 text-slate-400 hover:text-blue-600 transition-colors opacity-0 group-hover:opacity-100"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                  </button>
                                </>)}
                                {boardType === "live-projects" && (<>
                                  <button
                                    title="Download Invoice"
                                    onClick={async e => {
                                      e.stopPropagation();
                                      try {
                                        const resp = await fetch(`${API}/api/items/${item.id}/invoices`);
                                        const invs: any[] = await resp.json();
                                        if (!invs.length) {
                                          toast.info("No invoices yet — open the project and go to the Invoices tab to raise one.");
                                          openDrawerAtInvoices(item.id);
                                          return;
                                        }
                                        const inv = invs[0];
                                        const clientObj = clients?.find(c => c.id === (inv.clientId ?? item.clientId));
                                        const settingsAny = settings as unknown as Record<string, string>;
                                        const logoDataUrl = settingsAny?.logoUrl
                                          ? await fetchLogoDataUrl(settingsAny.logoUrl, API)
                                          : undefined;
                                        const pdf = generateInvoicePdf({
                                          invoiceNumber: inv.invoiceNumber,
                                          issueDate: inv.issueDate ?? undefined,
                                          dueDate: inv.dueDate ?? undefined,
                                          clientName: clientObj?.name,
                                          clientEmail: clientObj?.email ?? undefined,
                                          clientAddress: clientObj?.address ?? undefined,
                                          projectTitle: item.siteAddress || item.title,
                                          siteAddress: item.siteAddress ?? undefined,
                                          lineItems: (inv.lineItems ?? []).map((li: any) => ({
                                            description: li.description,
                                            qty: Number(li.qty),
                                            unitPrice: Number(li.unitPrice),
                                            lineTotal: Number(li.lineTotal),
                                          })),
                                          subtotal: Number(inv.subtotal ?? 0),
                                          vatRate: Number(inv.vatRate ?? 20),
                                          vatAmount: Number(inv.vatAmount ?? 0),
                                          total: Number(inv.total ?? 0),
                                          notes: inv.notes ?? undefined,
                                          paymentTerms: inv.paymentTerms ?? undefined,
                                          companyName: settings?.companyName,
                                          tagline: settingsAny?.tagline ?? undefined,
                                          legalEntityName: settingsAny?.legalEntityName ?? undefined,
                                          companyAddress: settings?.address ?? undefined,
                                          companyPhone: settings?.phone ?? undefined,
                                          companyEmail: settings?.email ?? undefined,
                                          companyWebsite: settings?.website ?? undefined,
                                          vatNumber: settings?.vatNumber ?? undefined,
                                          bankDetails: settingsAny?.bankDetails ?? undefined,
                                          logoDataUrl,
                                        });
                                        pdf.save(`invoice-${inv.invoiceNumber}-${(item.siteAddress || item.title).slice(0, 25).replace(/\s+/g, "-")}.pdf`);
                                      } catch {
                                        toast.error("Failed to download invoice");
                                      }
                                    }}
                                    className="flex-shrink-0 p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors opacity-0 group-hover:opacity-100"
                                  >
                                    <FileDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    title="Send Invoice"
                                    onClick={async e => {
                                      e.stopPropagation();
                                      try {
                                        const resp = await fetch(`${API}/api/items/${item.id}/invoices`);
                                        const invs: any[] = await resp.json();
                                        if (!invs.length) {
                                          toast.info("No invoices yet — open the project and go to the Invoices tab to raise one.");
                                          openDrawerAtInvoices(item.id);
                                          return;
                                        }
                                        const inv = invs[0];
                                        const sendResp = await fetch(`${API}/api/invoices/${inv.id}/send`, {
                                          method: "POST",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({}),
                                        });
                                        if (!sendResp.ok) {
                                          const err = await sendResp.json().catch(() => ({}));
                                          toast.error((err as any).error || "Failed to send invoice");
                                          return;
                                        }
                                        toast.success(`Invoice ${inv.invoiceNumber} sent successfully`);
                                      } catch {
                                        toast.error("Failed to send invoice");
                                      }
                                    }}
                                    className="flex-shrink-0 p-1 rounded hover:bg-blue-50 text-slate-400 hover:text-blue-600 transition-colors opacity-0 group-hover:opacity-100"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                  </button>
                                </>)}
                              </div>
                            </td>
                          );
                          if (key === "title") return (
                            <td key="title" className="px-2 py-1.5">
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={e => { e.stopPropagation(); toggleExpand(item.id); }}
                                  className="flex-shrink-0 text-slate-400 hover:text-slate-700 transition-colors p-0.5 rounded"
                                  title={expandedItemIds.has(item.id) ? "Collapse sub-items" : "Expand sub-items"}
                                >
                                  {expandedItemIds.has(item.id)
                                    ? <ChevronDown className="h-3.5 w-3.5" />
                                    : <ChevronRight className="h-3.5 w-3.5" />}
                                </button>
                                <div className="flex-1 min-w-0">
                                  <BuiltinCell type="text" value={item.title} onSave={v => saveItemField(item.id, { title: v ?? item.title })} />
                                </div>
                                <ExternalLink onClick={() => setSelectedItemId(item.id)}
                                  className="h-3.5 w-3.5 text-slate-400 flex-shrink-0 cursor-pointer hover:text-red-600 transition-colors" />
                                {boardType === "quotes" && (item as any).latestQuoteStatus === "viewed" && (
                                  <span title="Client has opened the quote link" className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-blue-600 border border-blue-200 flex-shrink-0">
                                    <MousePointerClick className="h-2.5 w-2.5" /> Viewed
                                  </span>
                                )}
                                {boardType === "quotes" && (<>
                                  <button
                                    title="Download Fee Proposal"
                                    onClick={async e => {
                                      e.stopPropagation();
                                      const clientObj = clients?.find(c => c.id === item.clientId);
                                      const serviceRows = (item as unknown as { serviceNames?: string[] }).serviceNames ?? [];
                                      const settingsAny = settings as unknown as Record<string, string>;
                                      const logoDataUrl = settingsAny?.logoUrl
                                        ? await fetchLogoDataUrl(settingsAny.logoUrl, API)
                                        : undefined;
                                      const pdf = generateQuotePdf({
                                        projectTitle: item.title,
                                        clientName: clientObj?.name,
                                        clientEmail: clientObj?.email ?? undefined,
                                        clientAddress: clientObj?.address ?? undefined,
                                        siteAddress: item.siteAddress ?? undefined,
                                        planningRef: (item as any).planningRef ?? undefined,
                                        dueDate: item.dueDate ?? undefined,
                                        description: (item as any).description ?? undefined,
                                        notes: (item as any).notes ?? undefined,
                                        services: serviceRows.map(n => ({ name: n, qty: 1, unitPrice: 0, lineTotal: 0 })),
                                        valueGbp: item.valueGbp ? Number(item.valueGbp) : null,
                                        companyName: settings?.companyName,
                                        tagline: (settings as unknown as Record<string,string>)?.tagline ?? undefined,
                                        legalEntityName: (settings as unknown as Record<string,string>)?.legalEntityName ?? undefined,
                                        companyAddress: settings?.address ?? undefined,
                                        companyPhone: settings?.phone ?? undefined,
                                        companyEmail: settings?.email ?? undefined,
                                        companyWebsite: settings?.website ?? undefined,
                                        vatNumber: settings?.vatNumber ?? undefined,
                                        defaultPaymentTerms: settings?.defaultPaymentTerms ?? undefined,
                                        logoDataUrl,
                                      });
                                      pdf.save(`quote-${item.title.slice(0, 30).replace(/\s+/g, "-")}.pdf`);
                                    }}
                                    className="flex-shrink-0 p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors"
                                  >
                                    <FileDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    title="Send Quote"
                                    onClick={e => {
                                      e.stopPropagation();
                                      const clientObj = clients?.find(c => c.id === item.clientId);
                                      setSendQuoteItem({ id: item.id, title: item.title, email: clientObj?.email ?? undefined, name: clientObj?.name ?? undefined });
                                    }}
                                    className="flex-shrink-0 p-1 rounded hover:bg-blue-50 text-slate-400 hover:text-blue-600 transition-colors"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                  </button>
                                </>)}
                              </div>
                            </td>
                          );
                          if (key === "client") {
                            const cf = item.customFields as Record<string, unknown> | null;
                            const contactName = cf?.contactName as string | undefined;
                            return (
                              <td key="client" className="px-2 py-2" onClick={e => e.stopPropagation()}>
                                {item.clientId || !contactName ? (
                                  <BuiltinCell type="select" value={String(item.clientId ?? "")}
                                    onSave={v => saveItemField(item.id, { clientId: v ? Number(v) : null })}
                                    options={[{ value: "", label: "No client" }, ...(clients?.map(c => ({ value: String(c.id), label: c.name })) ?? [])]}
                                  />
                                ) : (
                                  <span className="text-xs text-slate-700 truncate block max-w-[130px]">{contactName}</span>
                                )}
                              </td>
                            );
                          }
                          if (key === "company") {
                            const cl = clients?.find(c => c.id === item.clientId);
                            const cf = item.customFields as Record<string, unknown> | null;
                            const company = cl?.company || (cf?.contactCompany as string | undefined);
                            return (
                              <td key="company" className="px-2 py-2 min-w-[130px]">
                                {company
                                  ? <span className="text-xs text-slate-700 truncate block max-w-[130px]">{company}</span>
                                  : <span className="text-slate-300 text-xs">—</span>}
                              </td>
                            );
                          }
                          if (key === "clientEmail") {
                            const cl = clients?.find(c => c.id === item.clientId);
                            const cf = item.customFields as Record<string, unknown> | null;
                            const email = cl?.email || (cf?.contactEmail as string | undefined);
                            return (
                              <td key="clientEmail" className="px-2 py-2 min-w-[160px]">
                                {email
                                  ? <a href={`mailto:${email}`} onClick={e => e.stopPropagation()} className="text-xs text-blue-600 hover:underline truncate block max-w-[160px]">{email}</a>
                                  : <span className="text-slate-300 text-xs">—</span>}
                              </td>
                            );
                          }
                          if (key === "clientPhone") {
                            const cl = clients?.find(c => c.id === item.clientId);
                            const cf = item.customFields as Record<string, unknown> | null;
                            const phone = cl?.phone || (cf?.contactPhone as string | undefined);
                            return (
                              <td key="clientPhone" className="px-2 py-2 min-w-[120px]">
                                {phone
                                  ? <a href={`tel:${phone}`} onClick={e => e.stopPropagation()} className="text-xs text-blue-600 hover:underline truncate block max-w-[120px]">{phone}</a>
                                  : <span className="text-slate-300 text-xs">—</span>}
                              </td>
                            );
                          }
                          if (key === "status") return (
                            <td key="status" className="px-2 py-2" onClick={e => e.stopPropagation()}>
                              <BuiltinCell type="select" value={String(item.stageId)}
                                onSave={v => v && handleStageChange(item.id, Number(v))}
                                options={stages?.map(s => ({ value: String(s.id), label: s.name, color: s.color })) ?? []}
                              />
                            </td>
                          );
                          if (key === "value") return (
                            <td key="value" className="px-2 py-2">
                              <BuiltinCell type="number" value={item.valueGbp != null ? Number(item.valueGbp) : null}
                                onSave={v => saveItemField(item.id, { valueGbp: v })} />
                            </td>
                          );
                          if (key === "dueDate") return (
                            <td key="dueDate" className="px-2 py-2">
                              <BuiltinCell type="date" value={item.dueDate ? item.dueDate.slice(0, 10) : null}
                                onSave={v => saveItemField(item.id, { dueDate: v })} />
                            </td>
                          );
                          if (key === "priority") return (
                            <td key="priority" className="px-2 py-2" onClick={e => e.stopPropagation()}>
                              <BuiltinCell type="select" value={item.priority ?? ""}
                                onSave={v => saveItemField(item.id, { priority: v })}
                                options={[
                                  { value: "", label: "None" },
                                  { value: "urgent", label: "Urgent", color: "#EF4444" },
                                  { value: "high",   label: "High",   color: "#F97316" },
                                  { value: "medium", label: "Medium", color: "#EAB308" },
                                  { value: "low",    label: "Low",    color: "#3B82F6" },
                                ]}
                              />
                            </td>
                          );
                          if (key === "site") return (
                            <td key="site" className="px-2 py-2">
                              <BuiltinCell type="text" value={item.siteAddress ?? null}
                                onSave={v => saveItemField(item.id, { siteAddress: v })} placeholder="—" />
                            </td>
                          );
                          const col = customColumns.find(c => `c${c.id}` === key);
                          if (col) return (
                            <td key={key} className="px-3 py-2 border-l border-slate-100 min-w-[130px]">
                              <CustomCell col={col} itemId={item.id} value={getCustomValue(item, col)} onSaved={v => handleCustomFieldSave(item, col.id, v)} readOnly={col.type === "file" && boardType === "enquiries"} />
                            </td>
                          );
                          return null;
                        })}
                      </tr>
                      {/* Drop indicator line below this row */}
                      {showIndicatorAfter && (
                        <tr className="pointer-events-none">
                          <td colSpan={totalCols} className="p-0">
                            <div className="h-0.5 bg-red-500 mx-2 rounded-full shadow-sm" />
                          </td>
                        </tr>
                      )}
                      {/* Sub-items (Monday.com-style expandable children) */}
                      {expandedItemIds.has(item.id) && (
                        <SubItemRows
                          itemId={item.id}
                          stageColor={stage.color ?? "#64748b"}
                          totalCols={totalCols}
                          onTotalChange={total => saveItemField(item.id, { valueGbp: total })}
                        />
                      )}
                      </React.Fragment>
                    );
                  })}

                  {/* Add item row */}
                  {!isCollapsed && (
                    <tr className="border-b border-slate-100 group/addrow">
                      <td colSpan={3} />
                      <td colSpan={totalCols - 3} className="px-4 py-1.5">
                        <button onClick={() => { setCreateStageId(stage.id); setShowCreate(true); }}
                          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-red-600 transition-colors py-1 opacity-0 group-hover/addrow:opacity-100">
                          <Plus className="h-3.5 w-3.5" /> Add item
                        </button>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}

            {/* Group drop indicator — after all groups */}
            {dropBeforeGroupId === "end" && (
              <tr className="pointer-events-none">
                <td colSpan={totalCols} className="p-0 pb-0.5">
                  <div className="h-0.5 bg-blue-400 mx-2 rounded-full shadow" />
                </td>
              </tr>
            )}

            {/* Add group row — bottom of table */}
            <tr>
              <td colSpan={totalCols} className="px-4 pt-2 pb-4">
                {addingGroup ? (
                  <div className="flex items-center gap-2 mt-1">
                    <div className="w-3 h-3 rounded-sm bg-slate-400 flex-shrink-0" />
                    <input
                      ref={newGroupInputRef}
                      value={newGroupName}
                      onChange={e => setNewGroupName(e.target.value)}
                      onBlur={createNewGroup}
                      onKeyDown={e => { if (e.key === "Enter") createNewGroup(); if (e.key === "Escape") { setAddingGroup(false); setNewGroupName(""); } }}
                      placeholder="Group name..."
                      className="text-sm font-semibold text-slate-800 bg-white border-b-2 border-red-500 focus:outline-none px-1 py-0 w-48"
                    />
                    <button onClick={createNewGroup} className="text-green-600 hover:text-green-700 p-0.5">
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={() => { setAddingGroup(false); setNewGroupName(""); }} className="text-slate-400 hover:text-slate-600 p-0.5">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setAddingGroup(true)}
                    className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-red-600 transition-colors py-1 mt-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add group
                  </button>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Bulk action bar */}
      {someChecked && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 bg-slate-900 text-white rounded-xl px-4 py-2.5 shadow-2xl border border-slate-700">
          <span className="text-sm font-medium text-slate-200 whitespace-nowrap">
            {checkedIds.size} selected
          </span>
          <div className="h-4 w-px bg-slate-600" />
          {boardType === "enquiries" && (() => {
            const firstQuoteStage = stages?.find(s => s.boardType === "quotes");
            if (!firstQuoteStage) return null;
            return (
              <button
                onClick={() => handleBulkMove(firstQuoteStage.id)}
                className="flex items-center gap-1.5 text-sm text-blue-300 hover:text-blue-200 transition-colors font-medium whitespace-nowrap"
              >
                <FileSignature className="h-4 w-4" /> Convert to Quote
              </button>
            );
          })()}
          {boardType === "enquiries" && stages?.find(s => s.boardType === "quotes") && <div className="h-4 w-px bg-slate-600" />}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-1.5 text-sm text-white hover:text-red-300 transition-colors font-medium whitespace-nowrap">
                <MoveRight className="h-4 w-4" /> Move to stage
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" className="mb-2">
              {stages?.map(s => (
                <DropdownMenuItem key={s.id} onClick={() => handleBulkMove(s.id)}>
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }} />
                    {s.name}
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="h-4 w-px bg-slate-600" />
          <button
            onClick={handleBulkDuplicate}
            className="flex items-center gap-1.5 text-sm text-white hover:text-blue-300 transition-colors font-medium whitespace-nowrap"
          >
            <Copy className="h-4 w-4" /> Duplicate
          </button>
          <div className="h-4 w-px bg-slate-600" />
          <button
            onClick={handleBulkDelete}
            className="flex items-center gap-1.5 text-sm text-white hover:text-red-400 transition-colors font-medium whitespace-nowrap"
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
          <div className="h-4 w-px bg-slate-600" />
          <button onClick={() => setCheckedIds(new Set())} className="text-slate-400 hover:text-white transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Send Quote dialog */}
      {sendQuoteItem && (
        <SendQuoteDialog
          open={!!sendQuoteItem}
          onClose={() => setSendQuoteItem(null)}
          itemId={sendQuoteItem.id}
          itemTitle={sendQuoteItem.title}
          prefillEmail={sendQuoteItem.email}
          prefillName={sendQuoteItem.name}
        />
      )}

      {/* Item drawer */}
      <ItemDrawer itemId={selectedItemId} onClose={() => { setSelectedItemId(null); setDrawerDefaultTab(undefined); }} defaultTab={drawerDefaultTab} />

      {/* Create item dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className={boardType === "quotes" ? "max-w-2xl max-h-[90vh] overflow-y-auto" : "max-w-md"}>
          <DialogHeader>
            <DialogTitle>
              {boardType === "enquiries" ? "New Enquiry" : boardType === "quotes" ? "New Quote" : "New Item"}
              {createStageId && stages && <span className="ml-2 text-sm font-normal text-slate-500">in {stages.find(s => s.id === createStageId)?.name}</span>}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            {boardType === "enquiries" ? (<>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label>Contact Name <span className="text-red-500">*</span></Label>
                  <Input placeholder="e.g. Mr Smith" value={createForm.contactName} onChange={e => setCreateForm(f => ({ ...f, contactName: e.target.value }))} autoFocus />
                </div>
                <div className="grid gap-1.5">
                  <Label>Company</Label>
                  <Input placeholder="e.g. Smith Ltd" value={createForm.contactCompany} onChange={e => setCreateForm(f => ({ ...f, contactCompany: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label>Email</Label>
                  <Input type="email" placeholder="email@example.com" value={createForm.contactEmail} onChange={e => setCreateForm(f => ({ ...f, contactEmail: e.target.value }))} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Phone</Label>
                  <Input type="tel" placeholder="07700 900 000" value={createForm.contactPhone} onChange={e => setCreateForm(f => ({ ...f, contactPhone: e.target.value }))} />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Site Address</Label>
                <Input placeholder="e.g. 14 High Street, Birmingham" value={createForm.siteAddress} onChange={e => setCreateForm(f => ({ ...f, siteAddress: e.target.value }))} onKeyDown={e => e.key === "Enter" && handleCreate()} />
              </div>
            </>) : boardType === "quotes" ? (<>
              {/* Site & Project */}
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide -mb-2">Site Details</p>
              <div className="grid gap-1.5">
                <Label>Site Address <span className="text-red-500">*</span></Label>
                <Input placeholder="e.g. 14 High Street, Birmingham" value={createForm.siteAddress} onChange={e => setCreateForm(f => ({ ...f, siteAddress: e.target.value }))} autoFocus />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label>Planning Ref</Label>
                  <Input placeholder="e.g. 22/01234/FUL" value={createForm.planningRef} onChange={e => setCreateForm(f => ({ ...f, planningRef: e.target.value }))} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Due Date</Label>
                  <Input type="date" value={createForm.dueDate} onChange={e => setCreateForm(f => ({ ...f, dueDate: e.target.value }))} />
                </div>
              </div>

              {/* Client */}
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide -mb-2">Client</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label>Existing Client</Label>
                  <Select value={createForm.clientId} onValueChange={v => setCreateForm(f => ({ ...f, clientId: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select client…" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">None</SelectItem>
                      {clients?.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label>Contact Name</Label>
                  <Input placeholder="e.g. Mr Smith" value={createForm.contactName} onChange={e => setCreateForm(f => ({ ...f, contactName: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label>Contact Email</Label>
                  <Input type="email" placeholder="email@example.com" value={createForm.contactEmail} onChange={e => setCreateForm(f => ({ ...f, contactEmail: e.target.value }))} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Contact Phone</Label>
                  <Input type="tel" placeholder="07700 900 000" value={createForm.contactPhone} onChange={e => setCreateForm(f => ({ ...f, contactPhone: e.target.value }))} />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Company</Label>
                <Input placeholder="e.g. Smith Ltd" value={createForm.contactCompany} onChange={e => setCreateForm(f => ({ ...f, contactCompany: e.target.value }))} />
              </div>

              {/* Quote Details */}
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide -mb-2">Quote Details</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-1.5">
                  <Label>Quote Value (£)</Label>
                  <Input type="number" placeholder="0.00" value={createForm.valueGbp} onChange={e => setCreateForm(f => ({ ...f, valueGbp: e.target.value }))} />
                </div>
                <div className="grid gap-1.5">
                  <Label>Priority</Label>
                  <Select value={createForm.priority} onValueChange={v => setCreateForm(f => ({ ...f, priority: v }))}>
                    <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">None</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="low">Low</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Scope of Works — Services</Label>
                <p className="text-xs text-slate-400 -mt-1">Click to select, or add custom notes below.</p>
                <div className="flex flex-wrap gap-2 p-3 rounded-md border border-input bg-background min-h-[60px]">
                  {servicesCatalog.map((s: any) => {
                    const selected = createSelectedServices.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setCreateSelectedServices(prev =>
                          selected ? prev.filter(id => id !== s.id) : [...prev, s.id]
                        )}
                        className={cn(
                          "px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
                          selected
                            ? "bg-red-700 text-white border-red-700"
                            : "bg-white text-slate-600 border-slate-200 hover:border-red-400 hover:text-red-700"
                        )}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Additional Notes</Label>
                <Textarea placeholder="Any custom scope, special requirements, or notes…" value={createForm.description} onChange={e => setCreateForm(f => ({ ...f, description: e.target.value }))} className="min-h-[72px]" />
              </div>
            </>) : (<>
              <div className="grid gap-1.5">
                <Label>Site Address <span className="text-red-500">*</span></Label>
                <Input placeholder="e.g. 14 High Street, Birmingham" value={createForm.siteAddress} onChange={e => setCreateForm(f => ({ ...f, siteAddress: e.target.value }))} autoFocus onKeyDown={e => e.key === "Enter" && handleCreate()} />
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
            </>)}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button className="bg-red-700 hover:bg-red-800" onClick={handleCreate} disabled={createItem.isPending}>
                {createItem.isPending ? "Creating..." : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add column dialog */}
      <Dialog open={showAddCol} onOpenChange={v => { setShowAddCol(v); if (!v) { setNewColName(""); setNewColType("text"); setNewColOptions([]); } }}>
        <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Add column</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label>Column name</Label>
              <Input placeholder="e.g. Planning Ref, Contact..." value={newColName} onChange={e => setNewColName(e.target.value)}
                onKeyDown={e => e.key === "Enter" && !typeInfo?.needsOptions && handleAddColumn()} autoFocus />
            </div>
            <div className="grid gap-1.5">
              <Label>Type</Label>
              <div className="grid grid-cols-2 gap-1.5">
                {ALL_TYPES.map(t => (
                  <button key={t.type}
                    onClick={() => { setNewColType(t.type); setNewColOptions(t.type === "button" ? ["", "Open"] : []); }}
                    className={cn("flex items-center gap-2 rounded-lg border-2 py-2 px-3 text-xs font-medium transition-colors text-left",
                      newColType === t.type ? "border-red-600 bg-red-50 text-red-700" : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50")}>
                    {t.icon}<span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>
            {typeInfo?.needsOptions && (
              <OptionsEditor type={newColType} options={newColOptions} onChange={setNewColOptions} />
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowAddCol(false)}>Cancel</Button>
              <Button className="bg-red-700 hover:bg-red-800" onClick={handleAddColumn} disabled={createColumn.isPending}>
                {createColumn.isPending ? "Adding..." : "Add column"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
