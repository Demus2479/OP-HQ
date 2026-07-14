import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import {
  useListInvoices, useCreateInvoice, useUpdateInvoiceStatus, useDeleteInvoice,
  useListClients, getListInvoicesQueryKey,
} from "@workspace/api-client-react";
import { SendInvoiceDialog } from "@/components/projects/send-invoice-dialog";
import { useQueryClient } from "@tanstack/react-query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, CheckCircle, Send, Filter, Eye } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const statusColors: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  sent: "bg-blue-100 text-blue-700",
  viewed: "bg-purple-100 text-purple-700",
  paid: "bg-green-100 text-green-700",
  overdue: "bg-red-100 text-red-700",
};

export default function InvoicesPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showCreate, setShowCreate] = useState(false);
  const [sendInvoiceId, setSendInvoiceId] = useState<number | null>(null);
  const queryClient = useQueryClient();

  const { data: invoices, isLoading } = useListInvoices(statusFilter !== "all" ? { status: statusFilter } : undefined, { query: { refetchInterval: 60000 } });
  const { data: clients } = useListClients();
  const createInvoice = useCreateInvoice();
  const updateStatus = useUpdateInvoiceStatus();
  const deleteInvoice = useDeleteInvoice();

  const [form, setForm] = useState({
    clientId: "",
    invoiceNumber: "",
    issueDate: new Date().toISOString().split("T")[0],
    dueDate: "",
    notes: "",
    paymentTerms: "Payment due within 30 days of invoice date",
    vatRate: "20",
    lineItems: [{ description: "", qty: 1, unitPrice: 0 }],
  });

  function addLine() {
    setForm(f => ({ ...f, lineItems: [...f.lineItems, { description: "", qty: 1, unitPrice: 0 }] }));
  }

  function setLine(idx: number, field: string, value: string | number) {
    setForm(f => ({ ...f, lineItems: f.lineItems.map((li, i) => i === idx ? { ...li, [field]: value } : li) }));
  }

  function removeLine(idx: number) {
    setForm(f => ({ ...f, lineItems: f.lineItems.filter((_, i) => i !== idx) }));
  }

  const subtotal = form.lineItems.reduce((s, li) => s + li.qty * li.unitPrice, 0);
  const vat = subtotal * (Number(form.vatRate) / 100);
  const total = subtotal + vat;

  async function handleCreate() {
    try {
      await createInvoice.mutateAsync({
        data: {
          invoiceNumber: form.invoiceNumber,
          clientId: form.clientId ? Number(form.clientId) : undefined,
          issueDate: form.issueDate || undefined,
          dueDate: form.dueDate || undefined,
          notes: form.notes || undefined,
          paymentTerms: form.paymentTerms || undefined,
          vatRate: form.vatRate,
          lineItems: form.lineItems.map(li => ({ ...li, lineTotal: li.qty * li.unitPrice })),
        } as Parameters<typeof createInvoice.mutateAsync>[0]["data"]
      });
      queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
      toast.success("Invoice created");
      setShowCreate(false);
    } catch {
      toast.error("Failed to create invoice");
    }
  }

  async function handleStatusChange(id: number, status: string) {
    try {
      await updateStatus.mutateAsync({ data: { status }, params: { id } });
      queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
      toast.success(`Invoice marked as ${status}`);
    } catch {
      toast.error("Failed to update status");
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this invoice?")) return;
    try {
      await deleteInvoice.mutateAsync({ id });
      queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
      toast.success("Invoice deleted");
    } catch {
      toast.error("Failed to delete invoice");
    }
  }

  return (
    <AppShell>
      <div className="grid gap-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Invoices</h1>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-slate-400" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-36 h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="sent">Sent</SelectItem>
                  <SelectItem value="viewed">Viewed</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button className="bg-red-700 hover:bg-red-800" onClick={() => setShowCreate(true)}>
              <Plus className="mr-2 h-4 w-4" /> New Invoice
            </Button>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice #</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Issue Date</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-10 text-slate-500">Loading invoices...</TableCell></TableRow>
              ) : invoices && invoices.length > 0 ? (
                invoices.map(inv => (
                  <TableRow key={inv.id} data-testid={`row-invoice-${inv.id}`}>
                    <TableCell className="font-mono font-medium">{inv.invoiceNumber}</TableCell>
                    <TableCell>{inv.clientName || <span className="text-slate-400">—</span>}</TableCell>
                    <TableCell>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${statusColors[inv.status] || statusColors.draft}`}>
                        {inv.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-slate-600">{inv.issueDate ? format(new Date(inv.issueDate), "dd MMM yyyy") : "—"}</TableCell>
                    <TableCell className="text-slate-600">{inv.dueDate ? format(new Date(inv.dueDate), "dd MMM yyyy") : "—"}</TableCell>
                    <TableCell className="text-right font-semibold">£{Number(inv.total || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {inv.status !== "paid" && (
                          <Button variant="ghost" size="sm" className="h-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50" onClick={() => setSendInvoiceId(inv.id)}>
                            <Send className="h-3.5 w-3.5 mr-1" /> {inv.status === "sent" || inv.status === "viewed" ? "Resend" : "Send"}
                          </Button>
                        )}
                        {inv.status === "sent" && (
                          <Button variant="ghost" size="sm" className="h-8 text-purple-600 hover:text-purple-700 hover:bg-purple-50" onClick={() => handleStatusChange(inv.id, "viewed")}>
                            <Eye className="h-3.5 w-3.5 mr-1" /> Viewed
                          </Button>
                        )}
                        {(inv.status === "sent" || inv.status === "viewed") && (
                          <Button variant="ghost" size="sm" className="h-8 text-green-600 hover:text-green-700 hover:bg-green-50" onClick={() => handleStatusChange(inv.id, "paid")}>
                            <CheckCircle className="h-3.5 w-3.5 mr-1" /> Paid
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:text-red-600 hover:bg-red-50" onClick={() => handleDelete(inv.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow><TableCell colSpan={7} className="text-center py-10 text-slate-500">No invoices found</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Invoice</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label>Invoice Number</Label>
                <Input placeholder="OPN-1005" value={form.invoiceNumber} onChange={e => setForm(f => ({ ...f, invoiceNumber: e.target.value }))} data-testid="input-invoice-number" />
              </div>
              <div className="grid gap-1.5">
                <Label>Client</Label>
                <Select value={form.clientId} onValueChange={v => setForm(f => ({ ...f, clientId: v }))}>
                  <SelectTrigger data-testid="select-client"><SelectValue placeholder="Select client" /></SelectTrigger>
                  <SelectContent>
                    {clients?.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Issue Date</Label>
                <Input type="date" value={form.issueDate} onChange={e => setForm(f => ({ ...f, issueDate: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label>Due Date</Label>
                <Input type="date" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label>VAT Rate (%)</Label>
                <Input type="number" value={form.vatRate} onChange={e => setForm(f => ({ ...f, vatRate: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label>Payment Terms</Label>
                <Input value={form.paymentTerms} onChange={e => setForm(f => ({ ...f, paymentTerms: e.target.value }))} />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Line Items</Label>
                <Button variant="outline" size="sm" onClick={addLine}>+ Add Line</Button>
              </div>
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium text-slate-600">Description</th>
                      <th className="text-right px-3 py-2 font-medium text-slate-600 w-16">Qty</th>
                      <th className="text-right px-3 py-2 font-medium text-slate-600 w-24">Unit £</th>
                      <th className="text-right px-3 py-2 font-medium text-slate-600 w-24">Total £</th>
                      <th className="w-8"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.lineItems.map((li, i) => (
                      <tr key={i} className="border-b border-slate-100 last:border-0">
                        <td className="px-2 py-1"><Input className="border-0 h-8 text-sm" placeholder="Service description" value={li.description} onChange={e => setLine(i, "description", e.target.value)} /></td>
                        <td className="px-2 py-1"><Input className="border-0 h-8 text-sm text-right" type="number" value={li.qty} onChange={e => setLine(i, "qty", Number(e.target.value))} /></td>
                        <td className="px-2 py-1"><Input className="border-0 h-8 text-sm text-right" type="number" value={li.unitPrice} onChange={e => setLine(i, "unitPrice", Number(e.target.value))} /></td>
                        <td className="px-3 py-1 text-right text-slate-700">£{(li.qty * li.unitPrice).toFixed(2)}</td>
                        <td className="px-2 py-1"><button className="text-slate-400 hover:text-red-500" onClick={() => removeLine(i)}><Trash2 className="h-3.5 w-3.5" /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 text-right space-y-1 text-sm">
                <div className="text-slate-600">Subtotal: <span className="font-medium">£{subtotal.toFixed(2)}</span></div>
                <div className="text-slate-600">VAT ({form.vatRate}%): <span className="font-medium">£{vat.toFixed(2)}</span></div>
                <div className="text-slate-900 font-bold text-base">Total: £{total.toFixed(2)}</div>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label>Notes</Label>
              <Input placeholder="Additional notes..." value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button className="bg-red-700 hover:bg-red-800" onClick={handleCreate} disabled={createInvoice.isPending} data-testid="button-create-invoice">
                {createInvoice.isPending ? "Creating..." : "Create Invoice"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {(() => {
        const inv = sendInvoiceId ? invoices?.find(i => i.id === sendInvoiceId) : null;
        const cli = inv?.clientId ? clients?.find(c => c.id === inv.clientId) : null;
        return inv ? (
          <SendInvoiceDialog
            open={!!sendInvoiceId}
            onClose={() => setSendInvoiceId(null)}
            invoice={inv as Parameters<typeof SendInvoiceDialog>[0]["invoice"]}
            client={cli ? { id: cli.id, name: cli.name ?? undefined, email: cli.email ?? undefined, address: cli.address ?? undefined, company: cli.company ?? undefined, phone: cli.phone ?? undefined } : null}
            onSent={() => { queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() }); }}
          />
        ) : null;
      })()}
    </AppShell>
  );
}
