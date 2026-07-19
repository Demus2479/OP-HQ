import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { useListClients, useCreateClient, useUpdateClient, useDeleteClient } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Plus, MoreHorizontal, Edit, Trash2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

const API = import.meta.env.VITE_API_URL ?? "";

type Client = {
  id: number;
  name: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  trusted: boolean;
};

type ClientForm = {
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  trusted: boolean;
};

const emptyForm: ClientForm = { name: "", company: "", email: "", phone: "", address: "", trusted: false };

export default function ClientsPage() {
  const queryClient = useQueryClient();
  const { data: clients, isLoading } = useListClients();
  const createClient = useCreateClient();
  const updateClient = useUpdateClient();
  const deleteClient = useDeleteClient();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ClientForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  function openAdd() {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(client: Client) {
    setEditingId(client.id);
    setForm({
      name: client.name || "",
      company: client.company || "",
      email: client.email || "",
      phone: client.phone || "",
      address: client.address || "",
      trusted: client.trusted ?? false,
    });
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      if (editingId !== null) {
        await updateClient.mutateAsync({ id: editingId, data: form });
      } else {
        await createClient.mutateAsync({ data: form });
      }
      await queryClient.invalidateQueries({ queryKey: ["listClients"] });
      setDialogOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleTrusted(client: Client) {
    try {
      await fetch(`${API}/api/clients/${client.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trusted: !client.trusted }),
      });
      await queryClient.invalidateQueries({ queryKey: ["listClients"] });
      toast.success(client.trusted ? `${client.name} is no longer trusted` : `${client.name} marked as trusted`);
    } catch {
      toast.error("Failed to update trust status");
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this client? This cannot be undone.")) return;
    try {
      await deleteClient.mutateAsync({ id });
      await queryClient.invalidateQueries({ queryKey: ["listClients"] });
      toast.success("Client deleted");
    } catch {
      toast.error("Failed to delete client");
    }
  }

  function set(field: keyof Omit<ClientForm, "trusted">) {
    return (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [field]: e.target.value }));
  }

  return (
    <AppShell>
      <div className="grid gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Clients</h1>
            <p className="text-sm text-slate-500 mt-0.5">Trusted clients can receive design packages before payment</p>
          </div>
          <Button className="bg-red-700 hover:bg-red-800" onClick={openAdd}>
            <Plus className="mr-2 h-4 w-4" /> Add Client
          </Button>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-center">Trusted</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-slate-500">Loading clients...</TableCell>
                </TableRow>
              ) : clients && clients.length > 0 ? (
                (clients as unknown as Client[]).map(client => (
                  <TableRow key={client.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {client.name}
                        {client.trusted && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 border border-amber-200">
                            <ShieldCheck className="h-2.5 w-2.5" /> Trusted
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{client.company || '-'}</TableCell>
                    <TableCell>{client.email || '-'}</TableCell>
                    <TableCell>{client.phone || '-'}</TableCell>
                    <TableCell className="text-center">
                      <button
                        onClick={() => handleToggleTrusted(client)}
                        title={client.trusted ? "Remove trusted status" : "Mark as trusted"}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors ${client.trusted ? "bg-amber-100 text-amber-700 hover:bg-amber-200" : "bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-600"}`}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {client.trusted ? "Yes" : "No"}
                      </button>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4 text-slate-500" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openEdit(client)}>
                            <Edit className="mr-2 h-4 w-4" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleToggleTrusted(client)}
                          >
                            <ShieldCheck className="mr-2 h-4 w-4" />
                            {client.trusted ? "Remove trusted" : "Mark as trusted"}
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => handleDelete(client.id)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-slate-500">No clients yet — click Add Client to get started</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Client" : "Add Client"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label>Name <span className="text-red-500">*</span></Label>
              <Input value={form.name} onChange={set("name")} placeholder="e.g. Mr Smith or Mr & Mrs Smith" autoFocus />
              <p className="text-xs text-slate-400">Include title (Mr, Mrs, Dr, etc.) — used in email greetings</p>
            </div>
            <div className="grid gap-1.5">
              <Label>Company</Label>
              <Input value={form.company} onChange={set("company")} placeholder="Company name" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={set("email")} placeholder="email@example.com" />
              </div>
              <div className="grid gap-1.5">
                <Label>Phone</Label>
                <Input value={form.phone} onChange={set("phone")} placeholder="01234 567890" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Address</Label>
              <Input value={form.address} onChange={set("address")} placeholder="Street, City, Postcode" />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-amber-600" />
                <div>
                  <p className="text-sm font-medium text-amber-900">Trusted Client</p>
                  <p className="text-xs text-amber-700">Can receive design packages before payment</p>
                </div>
              </div>
              <Switch
                checked={form.trusted}
                onCheckedChange={v => setForm(f => ({ ...f, trusted: v }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button
              className="bg-red-700 hover:bg-red-800"
              onClick={handleSave}
              disabled={!form.name.trim() || saving}
            >
              {saving ? "Saving..." : editingId ? "Save Changes" : "Add Client"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
