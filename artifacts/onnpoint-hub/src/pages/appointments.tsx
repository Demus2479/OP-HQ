import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import {
  useListAppointments, useCreateAppointment, useDeleteAppointment,
  useListClients, useListItems, useListTeamMembers, getListAppointmentsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Calendar, MapPin, Clock, Users, Trash2, Filter } from "lucide-react";
import { toast } from "sonner";
import { format, isPast } from "date-fns";

const APPOINTMENT_TYPES = ["Site Survey", "Percolation Test", "CCTV Survey", "Client Meeting", "Kickoff", "Sign-off", "Other"];

const typeColors: Record<string, string> = {
  "Site Survey": "bg-blue-100 text-blue-700",
  "Percolation Test": "bg-purple-100 text-purple-700",
  "CCTV Survey": "bg-orange-100 text-orange-700",
  "Client Meeting": "bg-teal-100 text-teal-700",
  "Kickoff": "bg-green-100 text-green-700",
  "Sign-off": "bg-amber-100 text-amber-700",
  "Other": "bg-slate-100 text-slate-700",
};

export default function AppointmentsPage() {
  const [filter, setFilter] = useState<"all" | "upcoming" | "past">("upcoming");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [showCreate, setShowCreate] = useState(false);
  const queryClient = useQueryClient();

  const queryParams: Record<string, string> = {};
  if (filter === "upcoming") queryParams.upcoming = "true";
  if (typeFilter !== "all") queryParams.type = typeFilter;

  const { data: appointments, isLoading } = useListAppointments(Object.keys(queryParams).length ? queryParams : undefined);
  const { data: clients } = useListClients();
  const { data: items } = useListItems();
  const { data: teamMembers } = useListTeamMembers();
  const createAppt = useCreateAppointment();
  const deleteAppt = useDeleteAppointment();

  const [form, setForm] = useState({
    title: "", type: "Client Meeting", scheduledAt: "", duration: "60",
    location: "", notes: "", clientId: "", itemId: "", assigneeId: "",
  });

  const filtered = appointments?.filter(a => {
    if (filter === "past") return isPast(new Date(a.scheduledAt));
    return true;
  });

  async function handleCreate() {
    if (!form.title || !form.scheduledAt) { toast.error("Title and date/time are required"); return; }
    try {
      await createAppt.mutateAsync({
        data: {
          title: form.title,
          type: form.type,
          scheduledAt: new Date(form.scheduledAt).toISOString(),
          duration: form.duration ? Number(form.duration) : undefined,
          location: form.location || undefined,
          notes: form.notes || undefined,
          clientId: form.clientId ? Number(form.clientId) : undefined,
          itemId: form.itemId ? Number(form.itemId) : undefined,
          assigneeId: form.assigneeId || undefined,
        } as Parameters<typeof createAppt.mutateAsync>[0]["data"]
      });
      queryClient.invalidateQueries({ queryKey: getListAppointmentsQueryKey() });
      toast.success("Appointment scheduled");
      setShowCreate(false);
      setForm({ title: "", type: "Client Meeting", scheduledAt: "", duration: "60", location: "", notes: "", clientId: "", itemId: "", assigneeId: "" });
    } catch {
      toast.error("Failed to schedule appointment");
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this appointment?")) return;
    try {
      await deleteAppt.mutateAsync({ params: { id } });
      queryClient.invalidateQueries({ queryKey: getListAppointmentsQueryKey() });
      toast.success("Appointment deleted");
    } catch {
      toast.error("Failed to delete appointment");
    }
  }

  return (
    <AppShell>
      <div className="grid gap-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Appointments</h1>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-slate-400" />
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-40 h-9"><SelectValue placeholder="All types" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {APPOINTMENT_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex rounded-md border border-slate-200 overflow-hidden">
              {(["upcoming", "all", "past"] as const).map(f => (
                <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 text-sm capitalize transition-colors ${filter === f ? "bg-teal-700 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}>
                  {f}
                </button>
              ))}
            </div>
            <Button className="bg-teal-700 hover:bg-teal-800" onClick={() => setShowCreate(true)}>
              <Plus className="mr-2 h-4 w-4" /> Schedule
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => <div key={i} className="h-20 bg-slate-100 animate-pulse rounded-lg" />)}
          </div>
        ) : filtered && filtered.length > 0 ? (
          <div className="space-y-3">
            {filtered.map(appt => {
              const past = isPast(new Date(appt.scheduledAt));
              return (
                <div key={appt.id} data-testid={`card-appointment-${appt.id}`} className={`bg-white border rounded-lg p-4 flex items-start justify-between gap-4 ${past ? "border-slate-200 opacity-75" : "border-slate-200 hover:border-teal-300 transition-colors"}`}>
                  <div className="flex items-start gap-4 flex-1 min-w-0">
                    <div className={`flex-shrink-0 w-1 self-stretch rounded-full ${past ? "bg-slate-300" : "bg-teal-500"}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-slate-900 truncate">{appt.title}</h3>
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${typeColors[appt.type] || typeColors.Other}`}>{appt.type}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
                        <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{format(new Date(appt.scheduledAt), "EEE dd MMM yyyy, h:mm a")}</span>
                        {appt.duration && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{appt.duration} min</span>}
                        {appt.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{appt.location}</span>}
                        {appt.assigneeName && <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{appt.assigneeName}</span>}
                      </div>
                      {appt.clientName && <p className="text-xs text-teal-700 mt-1 font-medium">{appt.clientName}{appt.itemTitle ? ` · ${appt.itemTitle}` : ""}</p>}
                      {appt.notes && <p className="text-xs text-slate-500 mt-1 truncate">{appt.notes}</p>}
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-red-500 hover:bg-red-50 flex-shrink-0" onClick={() => handleDelete(appt.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-16 text-slate-500">
            <Calendar className="h-10 w-10 mx-auto mb-3 text-slate-300" />
            <p className="font-medium">No appointments found</p>
            <p className="text-sm mt-1">Schedule a site visit, survey, or client meeting to get started.</p>
          </div>
        )}
      </div>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Schedule Appointment</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label>Title</Label>
              <Input placeholder="Site visit - Thornton Site" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} data-testid="input-appointment-title" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label>Type</Label>
                <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{APPOINTMENT_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Duration (min)</Label>
                <Input type="number" placeholder="60" value={form.duration} onChange={e => setForm(f => ({ ...f, duration: e.target.value }))} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Date & Time</Label>
              <Input type="datetime-local" value={form.scheduledAt} onChange={e => setForm(f => ({ ...f, scheduledAt: e.target.value }))} data-testid="input-appointment-datetime" />
            </div>
            <div className="grid gap-1.5">
              <Label>Location</Label>
              <Input placeholder="Site address or Teams call" value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label>Client</Label>
                <Select value={form.clientId} onValueChange={v => setForm(f => ({ ...f, clientId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">None</SelectItem>
                    {clients?.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Project</Label>
                <Select value={form.itemId} onValueChange={v => setForm(f => ({ ...f, itemId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">None</SelectItem>
                    {items?.map(i => <SelectItem key={i.id} value={String(i.id)}>{i.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Assignee</Label>
              <Select value={form.assigneeId} onValueChange={v => setForm(f => ({ ...f, assigneeId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select engineer" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Unassigned</SelectItem>
                  {teamMembers?.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Notes</Label>
              <Textarea placeholder="Access instructions, agenda, etc." value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button className="bg-teal-700 hover:bg-teal-800" onClick={handleCreate} disabled={createAppt.isPending} data-testid="button-schedule-appointment">
                {createAppt.isPending ? "Scheduling..." : "Schedule"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
