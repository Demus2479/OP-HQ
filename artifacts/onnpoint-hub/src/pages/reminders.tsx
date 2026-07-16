import { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Bell, Check, Trash2, Plus, ExternalLink, Clock, AlertCircle } from "lucide-react";
import { format, isToday, isPast, isFuture, startOfDay } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const API = import.meta.env.VITE_API_URL ?? "";

interface Reminder {
  id: number;
  itemId: number | null;
  title: string;
  dueAt: string;
  notes: string | null;
  completed: boolean;
  createdBy: string | null;
  createdAt: string;
  itemTitle?: string | null;
  clientName?: string | null;
}

type Section = { label: string; items: Reminder[]; emptyMsg: string; icon: React.ReactNode };

export default function RemindersPage() {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [form, setForm] = useState({ title: "", date: format(new Date(), "yyyy-MM-dd"), time: format(new Date(Date.now() + 3600000), "HH:mm"), notes: "" });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const r = await fetch(`${API}/api/reminders`, { credentials: "include" });
      if (r.ok) setReminders(await r.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleComplete = async (id: number, completed: boolean) => {
    setReminders(rs => rs.map(r => r.id === id ? { ...r, completed } : r));
    try {
      await fetch(`${API}/api/reminders/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed }),
      });
    } catch {
      toast.error("Failed to update reminder");
      load();
    }
  };

  const handleDelete = async (id: number) => {
    setReminders(rs => rs.filter(r => r.id !== id));
    try {
      await fetch(`${API}/api/reminders/${id}`, { method: "DELETE", credentials: "include" });
    } catch {
      toast.error("Failed to delete reminder");
      load();
    }
  };

  const handleAdd = async () => {
    if (!form.title.trim() || !form.date || !form.time) return;
    setSaving(true);
    try {
      const dueAt = new Date(`${form.date}T${form.time}`).toISOString();
      const r = await fetch(`${API}/api/reminders`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: form.title.trim(), dueAt, notes: form.notes || null }),
      });
      if (!r.ok) throw new Error();
      const newReminder = await r.json();
      setReminders(rs => [...rs, newReminder]);
      setForm({ title: "", date: format(new Date(), "yyyy-MM-dd"), time: format(new Date(Date.now() + 3600000), "HH:mm"), notes: "" });
      setShowAddDialog(false);
      toast.success("Reminder created");
    } catch {
      toast.error("Failed to create reminder");
    } finally {
      setSaving(false);
    }
  };

  const active = reminders.filter(r => !r.completed);
  const completed = reminders.filter(r => r.completed);

  const now = new Date();
  const todayStart = startOfDay(now);

  const overdue = active.filter(r => isPast(new Date(r.dueAt)) && !isToday(new Date(r.dueAt)));
  const today   = active.filter(r => isToday(new Date(r.dueAt)));
  const upcoming= active.filter(r => isFuture(new Date(r.dueAt)) && !isToday(new Date(r.dueAt)));

  const sections: Section[] = [
    { label: "Overdue", items: overdue, emptyMsg: "", icon: <AlertCircle className="h-3.5 w-3.5 text-red-500" /> },
    { label: "Today", items: today, emptyMsg: "Nothing due today", icon: <Clock className="h-3.5 w-3.5 text-amber-500" /> },
    { label: "Upcoming", items: upcoming, emptyMsg: "No upcoming reminders", icon: <Bell className="h-3.5 w-3.5 text-slate-400" /> },
  ];

  const ReminderRow = ({ r, dim }: { r: Reminder; dim?: boolean }) => (
    <div className={`flex items-start gap-3 py-3 px-4 border-b border-slate-100 last:border-0 group ${dim ? "opacity-50" : ""}`}>
      <button
        onClick={() => handleComplete(r.id, !r.completed)}
        className={`mt-0.5 h-4.5 w-4.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
          r.completed ? "bg-green-500 border-green-500 text-white" : "border-slate-300 hover:border-green-400"
        }`}
        style={{ minWidth: 18, minHeight: 18 }}
      >
        {r.completed && <Check className="h-3 w-3" />}
      </button>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium text-slate-900 ${r.completed ? "line-through text-slate-400" : ""}`}>{r.title}</p>
        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
          <span className={`text-xs ${isPast(new Date(r.dueAt)) && !r.completed ? "text-red-500 font-medium" : "text-slate-400"}`}>
            {format(new Date(r.dueAt), "EEE d MMM, h:mm a")}
          </span>
          {r.itemTitle && (
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <ExternalLink className="h-2.5 w-2.5" /> {r.itemTitle}{r.clientName ? ` — ${r.clientName}` : ""}
            </span>
          )}
        </div>
        {r.notes && <p className="text-xs text-slate-500 mt-1">{r.notes}</p>}
      </div>
      <button
        onClick={() => handleDelete(r.id)}
        className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all shrink-0 mt-0.5"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  return (
    <AppShell>
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Reminders</h1>
            <p className="text-sm text-slate-500 mt-0.5">{active.length} pending · {completed.length} completed</p>
          </div>
          <Button onClick={() => setShowAddDialog(true)} className="bg-red-700 hover:bg-red-800 text-white gap-2">
            <Plus className="h-4 w-4" /> Add Reminder
          </Button>
        </div>

        {loading ? (
          <div className="text-center py-16 text-slate-400 text-sm">Loading…</div>
        ) : (
          <div className="space-y-4">
            {sections.map(sec => (
              (sec.items.length > 0 || sec.label === "Today") && (
                <div key={sec.label} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className={`flex items-center gap-2 px-4 py-2.5 border-b border-slate-100 ${sec.label === "Overdue" ? "bg-red-50" : "bg-slate-50"}`}>
                    {sec.icon}
                    <span className={`text-xs font-semibold uppercase tracking-wide ${sec.label === "Overdue" ? "text-red-600" : "text-slate-500"}`}>{sec.label}</span>
                    <span className="ml-auto text-xs text-slate-400">{sec.items.length}</span>
                  </div>
                  {sec.items.length === 0 ? (
                    <p className="text-sm text-slate-400 px-4 py-3">{sec.emptyMsg}</p>
                  ) : (
                    sec.items.map(r => <ReminderRow key={r.id} r={r} />)
                  )}
                </div>
              )
            ))}

            {/* Completed toggle */}
            {completed.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <button
                  onClick={() => setShowCompleted(s => !s)}
                  className="w-full flex items-center gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50 hover:bg-slate-100 transition-colors"
                >
                  <Check className="h-3.5 w-3.5 text-green-500" />
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Completed</span>
                  <span className="ml-auto text-xs text-slate-400">{completed.length}</span>
                  <span className="text-xs text-slate-400">{showCompleted ? "▲" : "▼"}</span>
                </button>
                {showCompleted && completed.map(r => <ReminderRow key={r.id} r={r} dim />)}
              </div>
            )}

            {active.length === 0 && !loading && (
              <div className="text-center py-16 text-slate-400">
                <Bell className="h-10 w-10 mx-auto mb-3 opacity-30" />
                <p className="text-sm font-medium">No pending reminders</p>
                <p className="text-xs mt-1">Add a reminder to stay on track</p>
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Bell className="h-4 w-4 text-red-600" /> New Reminder</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <div>
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Title</label>
              <Input
                autoFocus
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Call client back"
                className="mt-1"
                onKeyDown={e => e.key === "Enter" && handleAdd()}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Date</label>
                <Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Time</label>
                <Input type="time" value={form.time} onChange={e => setForm(f => ({ ...f, time: e.target.value }))} className="mt-1" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Notes (optional)</label>
              <Textarea
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                placeholder="Any extra context…"
                rows={2}
                className="mt-1 resize-none"
              />
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <Button variant="outline" onClick={() => setShowAddDialog(false)}>Cancel</Button>
              <Button onClick={handleAdd} disabled={saving || !form.title.trim()} className="bg-red-700 hover:bg-red-800 text-white">
                {saving ? "Saving…" : "Add Reminder"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
