import { useState, useMemo } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { useListItems, useListClients } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, ChevronLeft, ChevronRight, Trash2, CalendarDays, X } from "lucide-react";
import { toast } from "sonner";
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval,
  isSameMonth, isToday, addMonths, subMonths, parseISO, isBefore, isAfter,
  addDays, differenceInCalendarDays,
} from "date-fns";

const API = import.meta.env.VITE_API_URL ?? "";

const PROJECT_COLORS = [
  { label: "Red", value: "#b91c1c" },
  { label: "Blue", value: "#1d4ed8" },
  { label: "Green", value: "#15803d" },
  { label: "Orange", value: "#c2410c" },
  { label: "Purple", value: "#7e22ce" },
  { label: "Teal", value: "#0f766e" },
  { label: "Slate", value: "#475569" },
];

interface CalendarEntry {
  id: number;
  item_id: number | null;
  title: string;
  start_date: string;
  end_date: string;
  color: string;
  notes: string | null;
}

function useCalendarEntries(month: string) {
  return useQuery<CalendarEntry[]>({
    queryKey: ["calendar-entries", month],
    queryFn: async () => {
      const r = await fetch(`${API}/api/calendar-entries?month=${month}`);
      if (!r.ok) throw new Error("Failed to fetch");
      return r.json();
    },
  });
}

function useCreateEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: object) => {
      const r = await fetch(`${API}/api/calendar-entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error("Failed");
      return r.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["calendar-entries"] }),
  });
}

function useDeleteEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`${API}/api/calendar-entries/${id}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Failed");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["calendar-entries"] }),
  });
}

export default function CalendarPage() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [showCreate, setShowCreate] = useState(false);
  const [prefillDate, setPrefillDate] = useState<string>("");
  const [selectedEntry, setSelectedEntry] = useState<CalendarEntry | null>(null);

  const monthKey = format(currentMonth, "yyyy-MM");
  const { data: entries = [], isLoading } = useCalendarEntries(monthKey);
  const { data: items } = useListItems();
  const { data: clients } = useListClients();
  const createEntry = useCreateEntry();
  const deleteEntry = useDeleteEntry();

  const [form, setForm] = useState({
    mode: "project" as "project" | "custom",
    itemId: "",
    customTitle: "",
    startDate: "",
    days: "1",
    color: "#b91c1c",
    notes: "",
  });

  function openCreate(dateStr?: string) {
    setPrefillDate(dateStr || "");
    setForm(f => ({
      ...f,
      mode: "project",
      itemId: "",
      customTitle: "",
      startDate: dateStr || format(new Date(), "yyyy-MM-dd"),
      days: "1",
      color: "#b91c1c",
      notes: "",
    }));
    setShowCreate(true);
  }

  async function handleCreate() {
    const days = Math.max(1, Number(form.days) || 1);
    const startDate = form.startDate;
    if (!startDate) { toast.error("Start date is required"); return; }
    const endDate = format(addDays(parseISO(startDate), days - 1), "yyyy-MM-dd");

    let title = form.customTitle.trim();
    let itemId: number | undefined;

    if (form.mode === "project") {
      if (!form.itemId) { toast.error("Select a project"); return; }
      const item = items?.find(i => String(i.id) === form.itemId);
      if (!item) { toast.error("Project not found"); return; }
      title = (item as any).siteAddress || item.title;
      itemId = item.id;
    } else {
      if (!title) { toast.error("Title is required"); return; }
    }

    try {
      await createEntry.mutateAsync({ itemId, title, startDate, endDate, color: form.color, notes: form.notes || undefined });
      toast.success("Added to calendar");
      setShowCreate(false);
    } catch {
      toast.error("Failed to add to calendar");
    }
  }

  async function handleDelete(id: number) {
    try {
      await deleteEntry.mutateAsync(id);
      toast.success("Removed from calendar");
      setSelectedEntry(null);
    } catch {
      toast.error("Failed to remove");
    }
  }

  const weeks = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    const days = eachDayOfInterval({ start: calStart, end: calEnd });
    const result: Date[][] = [];
    for (let i = 0; i < days.length; i += 7) result.push(days.slice(i, i + 7));
    return result;
  }, [currentMonth]);

  function entriesForWeek(weekDays: Date[]): { entry: CalendarEntry; startCol: number; span: number }[] {
    const weekStart = weekDays[0];
    const weekEnd = weekDays[6];
    const result: { entry: CalendarEntry; startCol: number; span: number }[] = [];
    for (const entry of entries) {
      const eStart = parseISO(entry.start_date);
      const eEnd = parseISO(entry.end_date);
      if (isAfter(eStart, weekEnd) || isBefore(eEnd, weekStart)) continue;
      const clampedStart = isBefore(eStart, weekStart) ? weekStart : eStart;
      const clampedEnd = isAfter(eEnd, weekEnd) ? weekEnd : eEnd;
      const startCol = differenceInCalendarDays(clampedStart, weekStart);
      const span = differenceInCalendarDays(clampedEnd, clampedStart) + 1;
      const continuesLeft = isBefore(eStart, weekStart);
      const continuesRight = isAfter(eEnd, weekEnd);
      result.push({ entry, startCol, span, ...(continuesLeft ? { continuesLeft: true } : {}), ...(continuesRight ? { continuesRight: true } : {}) } as any);
    }
    return result;
  }

  const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <AppShell>
      <div className="flex flex-col h-full gap-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setCurrentMonth(m => subMonths(m, 1))}
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 transition-colors"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h1 className="text-xl font-bold text-slate-900 min-w-[200px] text-center">
              {format(currentMonth, "MMMM yyyy")}
            </h1>
            <button
              onClick={() => setCurrentMonth(m => addMonths(m, 1))}
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 transition-colors"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <button
              onClick={() => setCurrentMonth(new Date())}
              className="px-3 py-1.5 text-sm rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
            >
              Today
            </button>
          </div>
          <Button className="bg-red-700 hover:bg-red-800" onClick={() => openCreate()}>
            <Plus className="mr-2 h-4 w-4" /> Add to Calendar
          </Button>
        </div>

        {/* Calendar grid */}
        <div className="flex-1 bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col">
          {/* Day headers */}
          <div className="grid grid-cols-7 border-b border-slate-200">
            {DAY_LABELS.map(d => (
              <div key={d} className="py-2 text-center text-xs font-semibold text-slate-500 uppercase tracking-wide">
                {d}
              </div>
            ))}
          </div>

          {/* Weeks */}
          {isLoading ? (
            <div className="flex-1 flex items-center justify-center text-slate-400">
              <CalendarDays className="h-8 w-8 animate-pulse" />
            </div>
          ) : (
            <div className="flex-1 flex flex-col divide-y divide-slate-100">
              {weeks.map((weekDays, wi) => {
                const weekEntries = entriesForWeek(weekDays);
                return (
                  <div key={wi} className="flex-1 relative min-h-[100px]">
                    {/* Day number cells */}
                    <div className="grid grid-cols-7 h-full divide-x divide-slate-100">
                      {weekDays.map((day, di) => {
                        const inMonth = isSameMonth(day, currentMonth);
                        const today = isToday(day);
                        const dayStr = format(day, "yyyy-MM-dd");
                        return (
                          <div
                            key={di}
                            className={`relative pt-1 pb-1 px-1 cursor-pointer group transition-colors hover:bg-slate-50 ${!inMonth ? "bg-slate-50/50" : ""}`}
                            onClick={() => openCreate(dayStr)}
                          >
                            <div className="flex justify-between items-start">
                              <span
                                className={`inline-flex items-center justify-center h-6 w-6 rounded-full text-xs font-medium transition-colors
                                  ${today ? "bg-red-700 text-white" : inMonth ? "text-slate-700" : "text-slate-300"}
                                `}
                              >
                                {format(day, "d")}
                              </span>
                              <button
                                className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-600 transition-colors p-0.5 rounded"
                                onClick={e => { e.stopPropagation(); openCreate(dayStr); }}
                                title="Add event"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Event bars — absolutely positioned */}
                    <div className="absolute inset-0 pointer-events-none top-7 px-0">
                      {weekEntries.map(({ entry, startCol, span, ...rest }, ei) => {
                        const continuesLeft = (rest as any).continuesLeft;
                        const continuesRight = (rest as any).continuesRight;
                        const left = `calc(${(startCol / 7) * 100}% + 2px)`;
                        const width = `calc(${(span / 7) * 100}% - 4px)`;
                        return (
                          <div
                            key={`${entry.id}-${wi}`}
                            className="pointer-events-auto absolute flex items-center cursor-pointer group/bar"
                            style={{
                              left,
                              width,
                              top: `${ei * 22}px`,
                              height: "20px",
                            }}
                            onClick={e => { e.stopPropagation(); setSelectedEntry(entry); }}
                          >
                            <div
                              className="w-full h-full flex items-center px-1.5 text-white text-[11px] font-medium overflow-hidden gap-1 hover:brightness-90 transition-all"
                              style={{
                                backgroundColor: entry.color,
                                borderRadius: continuesLeft ? "0 4px 4px 0" : continuesRight ? "4px 0 0 4px" : "4px",
                              }}
                            >
                              <span className="truncate leading-none">{entry.title}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add to Calendar dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add to Calendar</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            {/* Mode toggle */}
            <div className="flex rounded-lg border border-slate-200 overflow-hidden">
              {(["project", "custom"] as const).map(m => (
                <button
                  key={m}
                  onClick={() => setForm(f => ({ ...f, mode: m }))}
                  className={`flex-1 py-2 text-sm font-medium transition-colors ${form.mode === m ? "bg-red-700 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
                >
                  {m === "project" ? "From a Project" : "Custom Entry"}
                </button>
              ))}
            </div>

            {form.mode === "project" ? (
              <div className="grid gap-1.5">
                <Label>Project</Label>
                <Select value={form.itemId} onValueChange={v => {
                  const item = items?.find(i => String(i.id) === v);
                  const cl = clients?.find(c => c.id === item?.clientId);
                  const autoColor = "#b91c1c";
                  setForm(f => ({ ...f, itemId: v, color: autoColor }));
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a project…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {items?.map(i => (
                      <SelectItem key={i.id} value={String(i.id)}>
                        {(i as any).siteAddress || i.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="grid gap-1.5">
                <Label>Title</Label>
                <Input
                  placeholder="e.g. Team Training Day"
                  value={form.customTitle}
                  onChange={e => setForm(f => ({ ...f, customTitle: e.target.value }))}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label>Start Date</Label>
                <Input
                  type="date"
                  value={form.startDate}
                  onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Duration (days)</Label>
                <Input
                  type="number"
                  min="1"
                  placeholder="1"
                  value={form.days}
                  onChange={e => setForm(f => ({ ...f, days: e.target.value }))}
                />
              </div>
            </div>

            {form.startDate && Number(form.days) > 0 && (
              <p className="text-xs text-slate-500 -mt-1">
                Spans <span className="font-medium text-slate-700">{format(parseISO(form.startDate), "d MMM")}</span>
                {Number(form.days) > 1 && (
                  <> → <span className="font-medium text-slate-700">{format(addDays(parseISO(form.startDate), Number(form.days) - 1), "d MMM yyyy")}</span></>
                )}
                {Number(form.days) === 1 && <span className="font-medium text-slate-700"> · 1 day</span>}
                {Number(form.days) > 1 && <span className="text-slate-400"> · {form.days} days</span>}
              </p>
            )}

            <div className="grid gap-1.5">
              <Label>Colour</Label>
              <div className="flex gap-2 flex-wrap">
                {PROJECT_COLORS.map(c => (
                  <button
                    key={c.value}
                    onClick={() => setForm(f => ({ ...f, color: c.value }))}
                    className="h-7 w-7 rounded-full border-2 transition-transform hover:scale-110"
                    style={{
                      backgroundColor: c.value,
                      borderColor: form.color === c.value ? "currentColor" : "transparent",
                      outline: form.color === c.value ? `2px solid ${c.value}` : "none",
                      outlineOffset: "2px",
                    }}
                    title={c.label}
                  />
                ))}
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label>Notes <span className="text-slate-400 font-normal">(optional)</span></Label>
              <Textarea
                placeholder="Any notes about this calendar entry…"
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button
                className="bg-red-700 hover:bg-red-800"
                onClick={handleCreate}
                disabled={createEntry.isPending}
              >
                {createEntry.isPending ? "Adding…" : "Add to Calendar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Entry detail popover */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={() => setSelectedEntry(null)}>
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 p-5 w-72 relative" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => setSelectedEntry(null)}
              className="absolute top-3 right-3 text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 mb-3">
              <div className="h-3 w-3 rounded-full flex-shrink-0" style={{ backgroundColor: selectedEntry.color }} />
              <h3 className="font-semibold text-slate-900 text-sm leading-snug">{selectedEntry.title}</h3>
            </div>
            <p className="text-xs text-slate-500 mb-1">
              <span className="font-medium text-slate-700">{format(parseISO(selectedEntry.start_date), "d MMM yyyy")}</span>
              {selectedEntry.start_date !== selectedEntry.end_date && (
                <> → <span className="font-medium text-slate-700">{format(parseISO(selectedEntry.end_date), "d MMM yyyy")}</span></>
              )}
            </p>
            {(() => {
              const days = differenceInCalendarDays(parseISO(selectedEntry.end_date), parseISO(selectedEntry.start_date)) + 1;
              return <p className="text-xs text-slate-400 mb-3">{days} {days === 1 ? "day" : "days"}</p>;
            })()}
            {selectedEntry.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 rounded-md p-2 mb-3">{selectedEntry.notes}</p>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-full text-red-600 border-red-200 hover:bg-red-50"
              onClick={() => handleDelete(selectedEntry.id)}
              disabled={deleteEntry.isPending}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Remove from Calendar
            </Button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
