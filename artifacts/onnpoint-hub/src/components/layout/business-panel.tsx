import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Briefcase, X, Plus, Trash2, Check, CalendarPlus, RefreshCw, Star, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useListTeamMembers } from "@workspace/api-client-react";
import { toast } from "sonner";
import { format, parseISO, addDays, differenceInCalendarDays } from "date-fns";

const API = import.meta.env.VITE_API_URL ?? "";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS = MONTH_NAMES.map((label, i) => ({ label, value: i + 1 }));
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

const LEAVE_COLORS: Record<string, string> = {
  approved: "#15803d",
  pending: "#c2410c",
};

const PRIORITY_META: Record<string, { label: string; color: string }> = {
  high: { label: "High", color: "text-red-600" },
  normal: { label: "Normal", color: "text-slate-500" },
  low: { label: "Low", color: "text-slate-400" },
};

const DATE_COLORS = [
  { label: "Red", value: "#b91c1c" },
  { label: "Blue", value: "#1d4ed8" },
  { label: "Green", value: "#15803d" },
  { label: "Orange", value: "#c2410c" },
  { label: "Purple", value: "#7e22ce" },
  { label: "Teal", value: "#0f766e" },
];

// ─── API helpers ─────────────────────────────────────────────────────────────

function useFetch<T>(key: string[], url: string) {
  return useQuery<T>({
    queryKey: key,
    queryFn: async () => {
      const r = await fetch(`${API}${url}`);
      if (!r.ok) throw new Error("Failed");
      return r.json();
    },
  });
}

function usePost(key: string[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ url, body }: { url: string; body: object }) => {
      const r = await fetch(`${API}${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error("Failed");
      return r.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
}

function useDelete(key: string[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (url: string) => {
      const r = await fetch(`${API}${url}`, { method: "DELETE" });
      if (!r.ok) throw new Error("Failed");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
}

function usePatch(key: string[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ url, body }: { url: string; body: object }) => {
      const r = await fetch(`${API}${url}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error("Failed");
      return r.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
}

async function addToCalendar(body: object): Promise<void> {
  const r = await fetch(`${API}/api/calendar-entries`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("Failed");
}

// ─── Annual Leave Tab ────────────────────────────────────────────────────────

interface LeaveEntry { id: number; person_name: string; start_date: string; end_date: string; status: string; notes: string | null; }

function LeaveTab() {
  const { data: leave = [], isLoading } = useFetch<LeaveEntry[]>(["annual-leave"], "/api/annual-leave");
  const { data: team } = useListTeamMembers();
  const post = usePost(["annual-leave"]);
  const del = useDelete(["annual-leave"]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ personName: "", startDate: "", endDate: "", status: "approved", notes: "" });

  async function handleAdd() {
    if (!form.personName || !form.startDate || !form.endDate) { toast.error("Name and dates are required"); return; }
    try {
      await post.mutateAsync({ url: "/api/annual-leave", body: { personName: form.personName, startDate: form.startDate, endDate: form.endDate, status: form.status, notes: form.notes || undefined } });
      toast.success("Annual leave recorded");
      setShowForm(false);
      setForm({ personName: "", startDate: "", endDate: "", status: "approved", notes: "" });
    } catch { toast.error("Failed to record leave"); }
  }

  async function handleAddToCalendar(entry: LeaveEntry) {
    const days = differenceInCalendarDays(parseISO(entry.end_date), parseISO(entry.start_date)) + 1;
    try {
      await addToCalendar({
        title: `${entry.person_name} – Annual Leave`,
        startDate: entry.start_date,
        endDate: entry.end_date,
        color: "#c2410c",
        notes: entry.notes || undefined,
      });
      toast.success(`Added ${days}-day leave to calendar`);
    } catch { toast.error("Failed to add to calendar"); }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Record and track annual leave for the team.</p>
        <Button size="sm" className="bg-red-700 hover:bg-red-800 h-7 text-xs" onClick={() => setShowForm(v => !v)}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Add
        </Button>
      </div>

      {showForm && (
        <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 grid gap-3">
          <div className="grid gap-1.5">
            <Label className="text-xs">Person</Label>
            <Select value={form.personName} onValueChange={v => setForm(f => ({ ...f, personName: v }))}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select team member…" />
              </SelectTrigger>
              <SelectContent>
                {team?.map(m => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}
                <SelectItem value="_custom">Other…</SelectItem>
              </SelectContent>
            </Select>
            {form.personName === "_custom" && (
              <Input className="h-8 text-xs mt-1" placeholder="Enter name" onChange={e => setForm(f => ({ ...f, personName: e.target.value }))} />
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1.5">
              <Label className="text-xs">Start</Label>
              <Input type="date" className="h-8 text-xs" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} />
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">End</Label>
              <Input type="date" className="h-8 text-xs" value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label className="text-xs">Status</Label>
            <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="pending">Pending Approval</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label className="text-xs">Notes <span className="text-slate-400 font-normal">(optional)</span></Label>
            <Textarea className="text-xs" rows={2} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>
          <div className="flex gap-2 justify-end">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button size="sm" className="h-7 text-xs bg-red-700 hover:bg-red-800" onClick={handleAdd} disabled={post.isPending}>Save</Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">{[...Array(2)].map((_, i) => <div key={i} className="h-14 bg-slate-100 animate-pulse rounded-lg" />)}</div>
      ) : leave.length === 0 ? (
        <div className="text-center py-8 text-slate-400 text-sm">No leave recorded yet</div>
      ) : (
        <div className="space-y-2">
          {leave.map(entry => {
            const days = differenceInCalendarDays(parseISO(entry.end_date), parseISO(entry.start_date)) + 1;
            const isApproved = entry.status === "approved";
            return (
              <div key={entry.id} className="bg-white border border-slate-200 rounded-lg p-3 flex items-start gap-2">
                <div className="flex-shrink-0 mt-0.5">
                  <div className="h-2.5 w-2.5 rounded-full mt-1" style={{ backgroundColor: isApproved ? "#15803d" : "#c2410c" }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium text-slate-800 truncate">{entry.person_name}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${isApproved ? "bg-green-100 text-green-700" : "bg-orange-100 text-orange-700"}`}>
                      {isApproved ? "Approved" : "Pending"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {format(parseISO(entry.start_date), "d MMM")} → {format(parseISO(entry.end_date), "d MMM yyyy")} · {days} {days === 1 ? "day" : "days"}
                  </p>
                  {entry.notes && <p className="text-xs text-slate-400 truncate mt-0.5">{entry.notes}</p>}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={() => handleAddToCalendar(entry)} className="p-1 rounded text-slate-300 hover:text-blue-600 hover:bg-blue-50 transition-colors" title="Add to Calendar">
                    <CalendarPlus className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={async () => { await del.mutateAsync(`/api/annual-leave/${entry.id}`); toast.success("Removed"); }} className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors" title="Delete">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Todos Tab ───────────────────────────────────────────────────────────────

interface TodoEntry { id: number; title: string; done: boolean; priority: string; due_date: string | null; notes: string | null; }

function TodosTab() {
  const { data: todos = [], isLoading } = useFetch<TodoEntry[]>(["business-todos"], "/api/business-todos");
  const post = usePost(["business-todos"]);
  const patch = usePatch(["business-todos"]);
  const del = useDelete(["business-todos"]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", priority: "normal", dueDate: "", notes: "" });

  async function handleAdd() {
    if (!form.title.trim()) { toast.error("Title is required"); return; }
    try {
      await post.mutateAsync({ url: "/api/business-todos", body: { title: form.title, priority: form.priority, dueDate: form.dueDate || undefined, notes: form.notes || undefined } });
      toast.success("Todo added");
      setShowForm(false);
      setForm({ title: "", priority: "normal", dueDate: "", notes: "" });
    } catch { toast.error("Failed to add todo"); }
  }

  async function handleToggle(entry: TodoEntry) {
    try {
      await patch.mutateAsync({ url: `/api/business-todos/${entry.id}`, body: { done: !entry.done } });
    } catch { toast.error("Failed to update"); }
  }

  async function handleAddToCalendar(entry: TodoEntry) {
    if (!entry.due_date) { toast.info("Set a due date first to add to calendar"); return; }
    try {
      await addToCalendar({
        title: entry.title,
        startDate: entry.due_date,
        endDate: entry.due_date,
        color: entry.priority === "high" ? "#b91c1c" : entry.priority === "low" ? "#475569" : "#1d4ed8",
        notes: entry.notes || undefined,
      });
      toast.success("Added to calendar");
    } catch { toast.error("Failed to add to calendar"); }
  }

  const pending = todos.filter(t => !t.done);
  const done = todos.filter(t => t.done);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">{pending.length} pending · {done.length} done</p>
        <Button size="sm" className="bg-red-700 hover:bg-red-800 h-7 text-xs" onClick={() => setShowForm(v => !v)}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Add
        </Button>
      </div>

      {showForm && (
        <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 grid gap-3">
          <div className="grid gap-1.5">
            <Label className="text-xs">Task</Label>
            <Input className="h-8 text-xs" placeholder="e.g. Renew professional indemnity insurance" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1.5">
              <Label className="text-xs">Priority</Label>
              <Select value={form.priority} onValueChange={v => setForm(f => ({ ...f, priority: v }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">Due Date <span className="text-slate-400">(opt)</span></Label>
              <Input type="date" className="h-8 text-xs" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label className="text-xs">Notes <span className="text-slate-400">(optional)</span></Label>
            <Textarea className="text-xs" rows={2} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>
          <div className="flex gap-2 justify-end">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button size="sm" className="h-7 text-xs bg-red-700 hover:bg-red-800" onClick={handleAdd} disabled={post.isPending}>Save</Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-10 bg-slate-100 animate-pulse rounded-lg" />)}</div>
      ) : todos.length === 0 ? (
        <div className="text-center py-8 text-slate-400 text-sm">No tasks yet</div>
      ) : (
        <div className="space-y-1.5">
          {pending.map(entry => (
            <TodoItem key={entry.id} entry={entry} onToggle={handleToggle} onDelete={async () => { await del.mutateAsync(`/api/business-todos/${entry.id}`); }} onCalendar={handleAddToCalendar} />
          ))}
          {done.length > 0 && (
            <div className="pt-2">
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1.5 px-1">Completed</p>
              {done.map(entry => (
                <TodoItem key={entry.id} entry={entry} onToggle={handleToggle} onDelete={async () => { await del.mutateAsync(`/api/business-todos/${entry.id}`); }} onCalendar={handleAddToCalendar} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TodoItem({ entry, onToggle, onDelete, onCalendar }: { entry: TodoEntry; onToggle: (e: TodoEntry) => void; onDelete: () => void; onCalendar: (e: TodoEntry) => void; }) {
  const pm = PRIORITY_META[entry.priority] || PRIORITY_META.normal;
  return (
    <div className={`flex items-start gap-2 p-2.5 rounded-lg border transition-colors ${entry.done ? "bg-slate-50 border-slate-100" : "bg-white border-slate-200"}`}>
      <button onClick={() => onToggle(entry)} className={`flex-shrink-0 mt-0.5 h-4 w-4 rounded border flex items-center justify-center transition-colors ${entry.done ? "bg-green-600 border-green-600" : "border-slate-300 hover:border-red-500"}`}>
        {entry.done && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}
      </button>
      <div className="flex-1 min-w-0">
        <p className={`text-sm leading-snug ${entry.done ? "line-through text-slate-400" : "text-slate-800"}`}>{entry.title}</p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className={`text-[10px] font-medium ${pm.color}`}>{pm.label}</span>
          {entry.due_date && <span className="text-[10px] text-slate-400">{format(parseISO(entry.due_date), "d MMM yyyy")}</span>}
        </div>
      </div>
      <div className="flex items-center gap-1 flex-shrink-0">
        <button onClick={() => onCalendar(entry)} className="p-1 rounded text-slate-300 hover:text-blue-600 hover:bg-blue-50 transition-colors" title="Add to Calendar">
          <CalendarPlus className="h-3.5 w-3.5" />
        </button>
        <button onClick={onDelete} className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors" title="Delete">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

// ─── Important Dates Tab ──────────────────────────────────────────────────────

interface ImportantDate { id: number; title: string; month: number; day: number; is_recurring: boolean; color: string; notes: string | null; }

function ImportantDatesTab() {
  const { data: dates = [], isLoading } = useFetch<ImportantDate[]>(["important-dates"], "/api/important-dates");
  const post = usePost(["important-dates"]);
  const del = useDelete(["important-dates"]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", month: "1", day: "1", isRecurring: true, color: "#b91c1c", notes: "" });

  async function handleAdd() {
    if (!form.title.trim()) { toast.error("Title is required"); return; }
    try {
      await post.mutateAsync({ url: "/api/important-dates", body: { title: form.title, month: Number(form.month), day: Number(form.day), isRecurring: form.isRecurring, color: form.color, notes: form.notes || undefined } });
      toast.success("Important date saved");
      setShowForm(false);
      setForm({ title: "", month: "1", day: "1", isRecurring: true, color: "#b91c1c", notes: "" });
    } catch { toast.error("Failed to save date"); }
  }

  async function handleAddToCalendar(entry: ImportantDate) {
    const year = new Date().getFullYear();
    const mm = String(entry.month).padStart(2, "0");
    const dd = String(entry.day).padStart(2, "0");
    const dateStr = `${year}-${mm}-${dd}`;
    try {
      await addToCalendar({
        title: entry.title,
        startDate: dateStr,
        endDate: dateStr,
        color: entry.color,
        notes: entry.notes ? `${entry.is_recurring ? "Recurring annually. " : ""}${entry.notes}` : entry.is_recurring ? "Recurring annually." : undefined,
      });
      toast.success(`Added ${format(new Date(year, entry.month - 1, entry.day), "d MMM yyyy")} to calendar`);
    } catch { toast.error("Failed to add to calendar"); }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">Key business dates, deadlines and anniversaries.</p>
        <Button size="sm" className="bg-red-700 hover:bg-red-800 h-7 text-xs" onClick={() => setShowForm(v => !v)}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Add
        </Button>
      </div>

      {showForm && (
        <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 grid gap-3">
          <div className="grid gap-1.5">
            <Label className="text-xs">Title</Label>
            <Input className="h-8 text-xs" placeholder="e.g. Company Anniversary, Tax Return Deadline" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1.5">
              <Label className="text-xs">Month</Label>
              <Select value={form.month} onValueChange={v => setForm(f => ({ ...f, month: v }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{MONTHS.map(m => <SelectItem key={m.value} value={String(m.value)}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">Day</Label>
              <Select value={form.day} onValueChange={v => setForm(f => ({ ...f, day: v }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-48">{DAYS.map(d => <SelectItem key={d} value={String(d)}>{d}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setForm(f => ({ ...f, isRecurring: !f.isRecurring }))}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors ${form.isRecurring ? "bg-red-50 border-red-200 text-red-700" : "bg-white border-slate-200 text-slate-500"}`}
            >
              <RefreshCw className="h-3 w-3" />
              {form.isRecurring ? "Recurring annually" : "One-time only"}
            </button>
          </div>
          <div className="grid gap-1.5">
            <Label className="text-xs">Colour</Label>
            <div className="flex gap-2 flex-wrap">
              {DATE_COLORS.map(c => (
                <button
                  key={c.value}
                  onClick={() => setForm(f => ({ ...f, color: c.value }))}
                  className="h-6 w-6 rounded-full border-2 transition-transform hover:scale-110"
                  style={{ backgroundColor: c.value, borderColor: form.color === c.value ? c.value : "transparent", outline: form.color === c.value ? `2px solid ${c.value}` : "none", outlineOffset: "2px" }}
                  title={c.label}
                />
              ))}
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label className="text-xs">Notes <span className="text-slate-400">(optional)</span></Label>
            <Textarea className="text-xs" rows={2} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>
          <div className="flex gap-2 justify-end">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button size="sm" className="h-7 text-xs bg-red-700 hover:bg-red-800" onClick={handleAdd} disabled={post.isPending}>Save</Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-12 bg-slate-100 animate-pulse rounded-lg" />)}</div>
      ) : dates.length === 0 ? (
        <div className="text-center py-8 text-slate-400 text-sm">No important dates yet</div>
      ) : (
        <div className="space-y-2">
          {dates.map(entry => (
            <div key={entry.id} className="bg-white border border-slate-200 rounded-lg p-3 flex items-start gap-2">
              <div className="flex-shrink-0 mt-1">
                <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-medium text-slate-800 truncate">{entry.title}</span>
                  {entry.is_recurring && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400 font-medium">
                      <RefreshCw className="h-2.5 w-2.5" /> Recurring
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {MONTH_NAMES[entry.month - 1]} {entry.day}{entry.is_recurring ? " (every year)" : ""}
                </p>
                {entry.notes && <p className="text-xs text-slate-400 truncate mt-0.5">{entry.notes}</p>}
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button onClick={() => handleAddToCalendar(entry)} className="p-1 rounded text-slate-300 hover:text-blue-600 hover:bg-blue-50 transition-colors" title="Add to Calendar (this year)">
                  <CalendarPlus className="h-3.5 w-3.5" />
                </button>
                <button onClick={async () => { await del.mutateAsync(`/api/important-dates/${entry.id}`); toast.success("Removed"); }} className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors" title="Delete">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main Panel ───────────────────────────────────────────────────────────────

type Tab = "leave" | "todos" | "dates";

const TABS: { id: Tab; label: string }[] = [
  { id: "leave", label: "Annual Leave" },
  { id: "todos", label: "To-Do List" },
  { id: "dates", label: "Important Dates" },
];

export function BusinessPanel() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("leave");

  return (
    <>
      {/* Trigger button */}
      <button
        onClick={() => setOpen(v => !v)}
        className={`relative p-1.5 rounded-full transition-colors ${open ? "bg-red-100 text-red-700" : "text-slate-400 hover:bg-slate-100"}`}
        title="Business Management"
      >
        <Briefcase className="h-4 w-4" />
      </button>

      {/* Slide-in panel */}
      {open && (
        <>
          {/* Backdrop */}
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />

          {/* Panel */}
          <div className="fixed top-12 right-0 bottom-0 z-50 w-96 bg-white border-l border-slate-200 shadow-2xl flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50 shrink-0">
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-red-700" />
                <span className="text-sm font-semibold text-slate-800">Business Management</span>
              </div>
              <button onClick={() => setOpen(false)} className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-slate-200 shrink-0">
              {TABS.map(t => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex-1 py-2.5 text-xs font-medium transition-colors border-b-2 -mb-px ${tab === t.id ? "border-red-700 text-red-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4">
              {tab === "leave" && <LeaveTab />}
              {tab === "todos" && <TodosTab />}
              {tab === "dates" && <ImportantDatesTab />}
            </div>
          </div>
        </>
      )}
    </>
  );
}
