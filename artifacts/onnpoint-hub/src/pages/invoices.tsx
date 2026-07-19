import { useState, useRef, useEffect } from "react";
import { AppShell } from "@/components/layout/app-shell";
import {
  useListInvoices, useCreateInvoice, useUpdateInvoice, useUpdateInvoiceStatus,
  useDeleteInvoice, useListClients, getListInvoicesQueryKey, useGetSettings,
  useCreateClient, getListClientsQueryKey,
} from "@workspace/api-client-react";
import { SendInvoiceDialog } from "@/components/projects/send-invoice-dialog";
import { generateInvoicePdf } from "@/lib/generateInvoicePdf";
import { fetchLogoDataUrl } from "@/lib/generateQuotePdf";
import { useQueryClient } from "@tanstack/react-query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  Plus, Trash2, CheckCircle, Send, Download, Copy, MoreVertical,
  X, FileText, AlertCircle, Clock, Ban, Eye, Edit2, Loader2, ChevronRight, Link2, DollarSign, CreditCard,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const API = import.meta.env.VITE_API_URL ?? "";

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  sent: "bg-blue-100 text-blue-700",
  viewed: "bg-purple-100 text-purple-700",
  paid: "bg-green-100 text-green-700",
  partially_paid: "bg-yellow-100 text-yellow-700",
  overdue: "bg-red-100 text-red-700",
  void: "bg-slate-200 text-slate-500",
};

const STATUS_ICONS: Record<string, React.ReactNode> = {
  draft: <FileText className="h-3 w-3" />,
  sent: <Send className="h-3 w-3" />,
  viewed: <Eye className="h-3 w-3" />,
  paid: <CheckCircle className="h-3 w-3" />,
  partially_paid: <CreditCard className="h-3 w-3" />,
  overdue: <AlertCircle className="h-3 w-3" />,
  void: <Ban className="h-3 w-3" />,
};

type InvoiceFormState = {
  clientId: string;
  issueDate: string;
  dueDate: string;
  purchaseOrderNo: string;
  notes: string;
  paymentTerms: string;
  vatRate: string;
  lineItems: Array<{ description: string; subDescription: string; qty: number; unitPrice: number }>;
};

const BLANK_FORM: InvoiceFormState = {
  clientId: "",
  issueDate: new Date().toISOString().split("T")[0],
  dueDate: "",
  purchaseOrderNo: "",
  notes: "",
  paymentTerms: "Payment due within 30 days of invoice date.",
  vatRate: "20",
  lineItems: [{ description: "", subDescription: "", qty: 1, unitPrice: 0 }],
};

const BLANK_NEW_CLIENT = { name: "", company: "", email: "", phone: "", address: "" };

function InvoiceForm({
  form,
  setForm,
  clients,
}: {
  form: InvoiceFormState;
  setForm: React.Dispatch<React.SetStateAction<InvoiceFormState>>;
  clients: Array<{ id: number; name?: string | null }> | undefined;
}) {
  const [showNewClient, setShowNewClient] = useState(false);
  const [newClient, setNewClient] = useState(BLANK_NEW_CLIENT);
  const [savingClient, setSavingClient] = useState(false);
  const createClient = useCreateClient();
  const qc = useQueryClient();

  const subtotal = form.lineItems.reduce((s, li) => s + li.qty * li.unitPrice, 0);
  const vat = subtotal * (Number(form.vatRate) / 100);
  const total = subtotal + vat;

  function addLine() {
    setForm(f => ({ ...f, lineItems: [...f.lineItems, { description: "", subDescription: "", qty: 1, unitPrice: 0 }] }));
  }
  function setLine(idx: number, field: string, value: string | number) {
    setForm(f => ({ ...f, lineItems: f.lineItems.map((li, i) => i === idx ? { ...li, [field]: value } : li) }));
  }
  function removeLine(idx: number) {
    setForm(f => ({ ...f, lineItems: f.lineItems.filter((_, i) => i !== idx) }));
  }

  async function handleSaveNewClient() {
    if (!newClient.name.trim()) { toast.error("Client name is required"); return; }
    setSavingClient(true);
    try {
      const created = await createClient.mutateAsync({
        data: {
          name: newClient.name.trim(),
          company: newClient.company.trim() || null,
          email: newClient.email.trim() || null,
          phone: newClient.phone.trim() || null,
          address: newClient.address.trim() || null,
        },
      });
      qc.invalidateQueries({ queryKey: getListClientsQueryKey() });
      setForm(f => ({ ...f, clientId: String(created.id) }));
      setShowNewClient(false);
      setNewClient(BLANK_NEW_CLIENT);
      toast.success(`Client "${created.name}" created and selected`);
    } catch {
      toast.error("Failed to create client");
    } finally {
      setSavingClient(false);
    }
  }

  return (
    <div className="grid gap-4 py-1">
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-1.5">
          <Label>Client</Label>
          <Select
            value={form.clientId}
            onValueChange={v => {
              if (v === "__create__") {
                setShowNewClient(true);
                return;
              }
              setShowNewClient(false);
              setForm(f => ({ ...f, clientId: v }));
            }}
          >
            <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">No client</SelectItem>
              {clients?.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
              <div className="border-t border-slate-100 mt-1 pt-1">
                <SelectItem value="__create__" className="text-red-700 font-medium">
                  <span className="flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" />Create new client…</span>
                </SelectItem>
              </div>
            </SelectContent>
          </Select>
          {/* Inline new-client form */}
          {showNewClient && (
            <div className="mt-1 rounded-lg border border-red-200 bg-red-50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-red-800">New Client</p>
                <button onClick={() => { setShowNewClient(false); setNewClient(BLANK_NEW_CLIENT); }} className="text-slate-400 hover:text-slate-600"><X className="h-3.5 w-3.5" /></button>
              </div>
              <Input className="h-7 text-sm bg-white" placeholder="Name *" value={newClient.name} onChange={e => setNewClient(n => ({ ...n, name: e.target.value }))} />
              <Input className="h-7 text-sm bg-white" placeholder="Company" value={newClient.company} onChange={e => setNewClient(n => ({ ...n, company: e.target.value }))} />
              <Input className="h-7 text-sm bg-white" placeholder="Email" type="email" value={newClient.email} onChange={e => setNewClient(n => ({ ...n, email: e.target.value }))} />
              <Input className="h-7 text-sm bg-white" placeholder="Phone" value={newClient.phone} onChange={e => setNewClient(n => ({ ...n, phone: e.target.value }))} />
              <Input className="h-7 text-sm bg-white" placeholder="Address" value={newClient.address} onChange={e => setNewClient(n => ({ ...n, address: e.target.value }))} />
              <Button size="sm" className="w-full h-7 bg-red-700 hover:bg-red-800 text-xs" onClick={handleSaveNewClient} disabled={savingClient}>
                {savingClient ? <><Loader2 className="h-3 w-3 mr-1 animate-spin" />Saving…</> : "Save & Select Client"}
              </Button>
            </div>
          )}
        </div>
        <div className="grid gap-1.5">
          <Label>VAT Rate (%)</Label>
          <Input type="number" value={form.vatRate} onChange={e => setForm(f => ({ ...f, vatRate: e.target.value }))} />
        </div>
        <div className="grid gap-1.5">
          <Label>Issue Date</Label>
          <Input type="date" value={form.issueDate} onChange={e => setForm(f => ({ ...f, issueDate: e.target.value }))} />
        </div>
        <div className="grid gap-1.5">
          <Label>Due Date</Label>
          <Input type="date" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label>Purchase Order No. <span className="text-slate-400 font-normal text-xs">(optional — appears on invoice if entered)</span></Label>
        <Input placeholder="e.g. PO-12345" value={form.purchaseOrderNo} onChange={e => setForm(f => ({ ...f, purchaseOrderNo: e.target.value }))} />
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <Label>Line Items</Label>
          <Button variant="outline" size="sm" onClick={addLine}><Plus className="h-3 w-3 mr-1" />Add Line</Button>
        </div>
        <div className="border border-slate-200 rounded-md overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-3 py-2 font-medium text-slate-600">Description</th>
                <th className="text-right px-2 py-2 font-medium text-slate-600 w-14">Qty</th>
                <th className="text-right px-2 py-2 font-medium text-slate-600 w-24">Unit £</th>
                <th className="text-right px-3 py-2 font-medium text-slate-600 w-20">Total £</th>
                <th className="w-7" />
              </tr>
            </thead>
            <tbody>
              {form.lineItems.map((li, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-0">
                  <td className="px-2 py-1 space-y-0.5">
                    <Input className="border-0 h-7 text-sm px-1" placeholder="Service description" value={li.description} onChange={e => setLine(i, "description", e.target.value)} />
                    <Input className="border-0 h-6 text-xs px-1 text-slate-400" placeholder="Sub-description (optional)" value={li.subDescription} onChange={e => setLine(i, "subDescription", e.target.value)} />
                  </td>
                  <td className="px-1 py-1"><Input className="border-0 h-7 text-sm text-right" type="number" min="0" value={li.qty} onChange={e => setLine(i, "qty", Number(e.target.value))} /></td>
                  <td className="px-1 py-1"><Input className="border-0 h-7 text-sm text-right" type="number" min="0" step="0.01" value={li.unitPrice} onChange={e => setLine(i, "unitPrice", Number(e.target.value))} /></td>
                  <td className="px-3 py-1 text-right text-slate-700 tabular-nums">£{(li.qty * li.unitPrice).toFixed(2)}</td>
                  <td className="pr-2 py-1"><button onClick={() => removeLine(i)} className="text-slate-300 hover:text-red-500 transition-colors"><X className="h-3.5 w-3.5" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 text-right space-y-1 text-sm border-t border-slate-100 pt-3">
          <div className="flex justify-end gap-6 text-slate-600">
            <span>Subtotal (ex. VAT)</span><span className="font-medium tabular-nums w-24 text-right">£{subtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-end gap-6 text-slate-600">
            <span>VAT ({form.vatRate}%)</span><span className="font-medium tabular-nums w-24 text-right">£{vat.toFixed(2)}</span>
          </div>
          <div className="flex justify-end gap-6 text-slate-900 font-bold text-base">
            <span>Total inc. VAT</span><span className="tabular-nums w-24 text-right">£{total.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-1.5">
          <Label>Notes</Label>
          <textarea className="flex min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none" placeholder="Additional notes for the client…" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
        </div>
        <div className="grid gap-1.5">
          <Label>Payment Terms</Label>
          <textarea className="flex min-h-[72px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none" placeholder="Payment terms…" value={form.paymentTerms} onChange={e => setForm(f => ({ ...f, paymentTerms: e.target.value }))} />
        </div>
      </div>
    </div>
  );
}

export default function InvoicesPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [sendInvoiceId, setSendInvoiceId] = useState<number | null>(null);
  const [createForm, setCreateForm] = useState<InvoiceFormState>(BLANK_FORM);
  const [editForm, setEditForm] = useState<InvoiceFormState>(BLANK_FORM);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<number | null>(null);
  const [copyingLinkId, setCopyingLinkId] = useState<number | null>(null);
  const [showMarkPaidModal, setShowMarkPaidModal] = useState(false);
  const [markPaidInvoiceId, setMarkPaidInvoiceId] = useState<number | null>(null);
  const [markPaidAmount, setMarkPaidAmount] = useState("");
  const [markPaidDate, setMarkPaidDate] = useState("");
  const [markPaidMethod, setMarkPaidMethod] = useState("");
  const [markPaidNotes, setMarkPaidNotes] = useState("");
  const [savingMarkPaid, setSavingMarkPaid] = useState(false);
  const [invoicePayments, setInvoicePayments] = useState<Array<{ id: number; amount: string; paidAt: string; paymentMethod: string | null; paymentNotes: string | null }>>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentsTotalPaid, setPaymentsTotalPaid] = useState(0);
  const [paymentsRemaining, setPaymentsRemaining] = useState(0);
  const queryClient = useQueryClient();

  const { data: allInvoices, isLoading } = useListInvoices(undefined, { query: { refetchInterval: 60000 } });
  const { data: clients } = useListClients();
  const { data: settings } = useGetSettings();
  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();
  const updateStatus = useUpdateInvoiceStatus();
  const deleteInvoice = useDeleteInvoice();

  const invoices = statusFilter === "all"
    ? (allInvoices ?? [])
    : (allInvoices ?? []).filter(inv => {
        if (statusFilter === "overdue") {
          return inv.status !== "paid" && inv.status !== "void" && inv.dueDate && new Date(inv.dueDate) < new Date();
        }
        return inv.status === statusFilter;
      });

  const selectedInvoice = selectedId != null ? (allInvoices ?? []).find(i => i.id === selectedId) ?? null : null;
  const selectedClient = selectedInvoice?.clientId ? clients?.find(c => c.id === selectedInvoice.clientId) ?? null : null;

  const stats = {
    draft: (allInvoices ?? []).filter(i => i.status === "draft"),
    outstanding: (allInvoices ?? []).filter(i => i.status === "sent" || i.status === "viewed"),
    overdue: (allInvoices ?? []).filter(i => i.status !== "paid" && i.status !== "void" && i.dueDate && new Date(i.dueDate) < new Date()),
    paid: (allInvoices ?? []).filter(i => i.status === "paid"),
  };

  function fmtMoney(n: number | null | undefined) {
    return `£${Number(n ?? 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  function sumTotal(arr: typeof stats.draft) {
    return arr.reduce((s, i) => s + Number(i.total ?? 0), 0);
  }

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
  }

  useEffect(() => {
    if (selectedId) {
      setInvoicePayments([]);
      setPaymentsTotalPaid(0);
      setPaymentsRemaining(0);
      fetchPayments(selectedId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  async function handleCreate() {
    try {
      const lineItems = createForm.lineItems
        .filter(li => li.description.trim())
        .map(li => ({ ...li, lineTotal: li.qty * li.unitPrice }));
      await createInvoice.mutateAsync({
        data: {
          clientId: createForm.clientId ? Number(createForm.clientId) : null,
          issueDate: createForm.issueDate || null,
          dueDate: createForm.dueDate || null,
          notes: createForm.notes || null,
          paymentTerms: createForm.paymentTerms || null,
          purchaseOrderNo: createForm.purchaseOrderNo || null,
          vatRate: Number(createForm.vatRate),
          lineItems,
          invoiceNumber: "",
        } as Parameters<typeof createInvoice.mutateAsync>[0]["data"]
      });
      invalidate();
      toast.success("Invoice created");
      setShowCreate(false);
      setCreateForm(BLANK_FORM);
    } catch {
      toast.error("Failed to create invoice");
    }
  }

  async function handleEdit() {
    if (!selectedInvoice) return;
    try {
      const lineItems = editForm.lineItems
        .filter(li => li.description.trim())
        .map(li => ({ ...li, lineTotal: li.qty * li.unitPrice }));
      await updateInvoice.mutateAsync({
        id: selectedInvoice.id,
        data: {
          clientId: editForm.clientId ? Number(editForm.clientId) : null,
          issueDate: editForm.issueDate || null,
          dueDate: editForm.dueDate || null,
          notes: editForm.notes || null,
          paymentTerms: editForm.paymentTerms || null,
          purchaseOrderNo: editForm.purchaseOrderNo || null,
          vatRate: Number(editForm.vatRate),
          lineItems,
        } as Parameters<typeof updateInvoice.mutateAsync>[0]["data"],
      });
      invalidate();
      toast.success("Invoice updated");
      setShowEdit(false);
    } catch {
      toast.error("Failed to update invoice");
    }
  }

  function openEdit() {
    if (!selectedInvoice) return;
    const li = (selectedInvoice.lineItems as Array<{ description: string; subDescription?: string; qty: number; unitPrice: number }> | null) ?? [];
    const invAny = selectedInvoice as Record<string, unknown>;
    setEditForm({
      clientId: selectedInvoice.clientId ? String(selectedInvoice.clientId) : "",
      issueDate: selectedInvoice.issueDate ? selectedInvoice.issueDate.toString().split("T")[0] : "",
      dueDate: selectedInvoice.dueDate ? selectedInvoice.dueDate.toString().split("T")[0] : "",
      purchaseOrderNo: (invAny.purchaseOrderNo as string | null) ?? "",
      notes: selectedInvoice.notes ?? "",
      paymentTerms: selectedInvoice.paymentTerms ?? "",
      vatRate: String(selectedInvoice.vatRate ?? 20),
      lineItems: li.length > 0 ? li.map(x => ({ description: x.description ?? "", subDescription: x.subDescription ?? "", qty: Number(x.qty ?? 1), unitPrice: Number(x.unitPrice ?? 0) })) : [{ description: "", subDescription: "", qty: 1, unitPrice: 0 }],
    });
    setShowEdit(true);
  }

  async function handleCopyPaymentLink(inv: NonNullable<typeof selectedInvoice>) {
    setCopyingLinkId(inv.id);
    try {
      const r = await fetch(`${API}/api/stripe/create-payment-session?linkOnly=true`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: inv.id }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({ error: "Unknown error" }));
        throw new Error((err as { error?: string }).error ?? "Failed");
      }
      const { url } = await r.json() as { url: string };
      await navigator.clipboard.writeText(url);
      toast.success("Payment link copied to clipboard");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to generate payment link");
    } finally {
      setCopyingLinkId(null);
    }
  }

  async function fetchPayments(invoiceId: number) {
    setPaymentsLoading(true);
    try {
      const r = await fetch(`${API}/api/invoices/${invoiceId}/payments`);
      if (r.ok) {
        const data = await r.json() as { payments: typeof invoicePayments; totalPaid: number; remaining: number };
        setInvoicePayments(data.payments);
        setPaymentsTotalPaid(data.totalPaid);
        setPaymentsRemaining(data.remaining);
      }
    } catch { /* silent */ }
    finally { setPaymentsLoading(false); }
  }

  function openMarkPaidModal(invoiceId: number) {
    const inv = (allInvoices ?? []).find(i => i.id === invoiceId);
    setMarkPaidInvoiceId(invoiceId);
    setMarkPaidDate(new Date().toISOString().slice(0, 10));
    setMarkPaidMethod("");
    setMarkPaidNotes("");
    const remaining = paymentsRemaining > 0 ? paymentsRemaining : Number(inv?.total ?? 0);
    setMarkPaidAmount(remaining > 0 ? remaining.toFixed(2) : "");
    setShowMarkPaidModal(true);
  }

  async function handleMarkPaid() {
    if (!markPaidInvoiceId || savingMarkPaid) return;
    const amt = parseFloat(markPaidAmount);
    if (!amt || amt <= 0) { toast.error("Please enter a valid amount"); return; }
    setSavingMarkPaid(true);
    try {
      const r = await fetch(`${API}/api/invoices/${markPaidInvoiceId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amt,
          paidAt: markPaidDate ? new Date(markPaidDate).toISOString() : undefined,
          paymentMethod: markPaidMethod || undefined,
          paymentNotes: markPaidNotes || undefined,
        }),
      });
      if (!r.ok) throw new Error("Failed");
      const data = await r.json() as { totalPaid: number; remaining: number; payments: typeof invoicePayments };
      setInvoicePayments(data.payments);
      setPaymentsTotalPaid(data.totalPaid);
      setPaymentsRemaining(data.remaining);
      toast.success(data.remaining > 0 ? `Payment recorded — £${data.remaining.toFixed(2)} remaining` : "Invoice fully paid");
      setShowMarkPaidModal(false);
      invalidate();
    } catch {
      toast.error("Failed to record payment");
    } finally {
      setSavingMarkPaid(false);
    }
  }

  async function handleStatusChange(id: number, status: string) {
    try {
      await updateStatus.mutateAsync({ id, data: { status } });
      invalidate();
      toast.success(`Marked as ${status}`);
    } catch {
      toast.error("Failed to update status");
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this invoice? This cannot be undone.")) return;
    try {
      await deleteInvoice.mutateAsync({ id });
      invalidate();
      if (selectedId === id) setSelectedId(null);
      toast.success("Invoice deleted");
    } catch {
      toast.error("Failed to delete invoice");
    }
  }

  async function handleDuplicate(id: number) {
    setDuplicatingId(id);
    try {
      const resp = await fetch(`${API}/api/invoices/${id}/duplicate`, { method: "POST", credentials: "include" });
      if (!resp.ok) throw new Error("Failed");
      invalidate();
      toast.success("Invoice duplicated as new draft");
    } catch {
      toast.error("Failed to duplicate invoice");
    } finally {
      setDuplicatingId(null);
    }
  }

  async function handleDownloadPdf(inv: NonNullable<typeof selectedInvoice>) {
    setDownloadingId(inv.id);
    try {
      const settingsAny = settings as unknown as Record<string, string | undefined>;
      const logoDataUrl = settings?.logoUrl ? await fetchLogoDataUrl(settings.logoUrl, API) : undefined;
      const lineItems = (inv.lineItems as Array<{ description: string; subDescription?: string; qty: number; unitPrice: number; lineTotal: number }> | null) ?? [];
      const invAny = inv as Record<string, unknown>;
      const pdf = generateInvoicePdf({
        invoiceNumber: inv.invoiceNumber,
        issueDate: inv.issueDate ?? undefined,
        dueDate: inv.dueDate ?? undefined,
        clientName: selectedClient?.name ?? undefined,
        clientCompany: selectedClient?.company ?? undefined,
        clientEmail: selectedClient?.email ?? undefined,
        clientAddress: selectedClient?.address ?? undefined,
        siteAddress: (invAny.siteAddress as string | null) ?? undefined,
        purchaseOrderNo: (invAny.purchaseOrderNo as string | null) ?? undefined,
        lineItems,
        subtotal: Number(inv.subtotal ?? 0),
        vatRate: Number(inv.vatRate ?? 20),
        vatAmount: Number(inv.vatAmount ?? 0),
        total: Number(inv.total ?? 0),
        notes: inv.notes ?? undefined,
        paymentTerms: inv.paymentTerms ?? undefined,
        companyName: settings?.companyName,
        tagline: settingsAny?.tagline,
        legalEntityName: settingsAny?.legalEntityName,
        companyAddress: settings?.address ?? undefined,
        companyPhone: settings?.phone ?? undefined,
        companyEmail: settings?.email ?? undefined,
        companyWebsite: settings?.website ?? undefined,
        vatNumber: settings?.vatNumber ?? undefined,
        bankDetails: settings?.bankDetails ?? undefined,
        logoDataUrl,
      });
      pdf.save(`${inv.invoiceNumber}.pdf`);
      toast.success("PDF downloaded");
    } catch {
      toast.error("Failed to generate PDF");
    } finally {
      setDownloadingId(null);
    }
  }

  const TABS = [
    { key: "all", label: "All" },
    { key: "draft", label: "Draft" },
    { key: "sent", label: "Sent" },
    { key: "viewed", label: "Viewed" },
    { key: "overdue", label: "Overdue" },
    { key: "paid", label: "Paid" },
    { key: "void", label: "Void" },
  ];

  return (
    <AppShell>
      <div className="flex flex-col h-full gap-0 min-h-0">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <h1 className="text-2xl font-bold text-slate-900">Invoices</h1>
          <Button className="bg-red-700 hover:bg-red-800" onClick={() => {
            setCreateForm({
              ...BLANK_FORM,
              paymentTerms: (settings as any)?.defaultPaymentTerms || BLANK_FORM.paymentTerms,
              vatRate: (settings as any)?.defaultVatRate != null ? String((settings as any).defaultVatRate) : BLANK_FORM.vatRate,
            });
            setShowCreate(true);
          }}>
            <Plus className="mr-2 h-4 w-4" /> New Invoice
          </Button>
        </div>

        {/* Stats bar */}
        {!isLoading && (
          <div className="grid grid-cols-4 gap-3 mb-4 flex-shrink-0">
            {[
              { label: "Draft", value: fmtMoney(sumTotal(stats.draft)), sub: `${stats.draft.length} invoice${stats.draft.length !== 1 ? "s" : ""}`, color: "text-slate-700", bg: "bg-slate-50", border: "border-slate-200" },
              { label: "Outstanding", value: fmtMoney(sumTotal(stats.outstanding)), sub: `${stats.outstanding.length} invoice${stats.outstanding.length !== 1 ? "s" : ""}`, color: "text-blue-700", bg: "bg-blue-50", border: "border-blue-100" },
              { label: "Overdue", value: fmtMoney(sumTotal(stats.overdue as typeof stats.draft)), sub: `${stats.overdue.length} invoice${stats.overdue.length !== 1 ? "s" : ""}`, color: "text-red-700", bg: "bg-red-50", border: "border-red-100" },
              { label: "Paid", value: fmtMoney(sumTotal(stats.paid)), sub: `${stats.paid.length} invoice${stats.paid.length !== 1 ? "s" : ""}`, color: "text-green-700", bg: "bg-green-50", border: "border-green-100" },
            ].map(s => (
              <div key={s.label} className={`rounded-lg border ${s.border} ${s.bg} px-4 py-3`}>
                <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-400 mb-0.5">{s.label}</p>
                <p className={`text-lg font-bold tabular-nums ${s.color}`}>{s.value}</p>
                <p className="text-[11px] text-slate-400">{s.sub}</p>
              </div>
            ))}
          </div>
        )}

        {/* Filter tabs */}
        <div className="flex items-center gap-1 mb-3 flex-shrink-0 border-b border-slate-200 pb-0">
          {TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-2 text-sm font-medium rounded-t transition-colors -mb-px border-b-2 ${statusFilter === tab.key ? "text-red-700 border-red-700" : "text-slate-500 border-transparent hover:text-slate-700"}`}
            >
              {tab.label}
              {tab.key !== "all" && allInvoices && (() => {
                const cnt = tab.key === "overdue"
                  ? allInvoices.filter(i => i.status !== "paid" && i.status !== "void" && i.dueDate && new Date(i.dueDate) < new Date()).length
                  : allInvoices.filter(i => i.status === tab.key).length;
                return cnt > 0 ? <span className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full font-bold ${statusFilter === tab.key ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-500"}`}>{cnt}</span> : null;
              })()}
            </button>
          ))}
        </div>

        {/* Main content: table + detail panel */}
        <div className="flex flex-1 min-h-0 gap-0">
          {/* Table */}
          <div className={`flex-1 min-w-0 overflow-y-auto bg-white rounded-lg border border-slate-200 ${selectedInvoice ? "rounded-r-none border-r-0" : ""}`}>
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50">
                  <TableHead className="w-36">Invoice #</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead className="w-28">Status</TableHead>
                  <TableHead className="w-28">Issue Date</TableHead>
                  <TableHead className="w-28">Due Date</TableHead>
                  <TableHead className="text-right w-28">Total</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-16 text-slate-400"><Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" /><p className="text-sm">Loading invoices…</p></TableCell></TableRow>
                ) : invoices.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-16 text-slate-400">
                    <FileText className="h-8 w-8 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">No invoices{statusFilter !== "all" ? ` with status "${statusFilter}"` : ""}</p>
                  </TableCell></TableRow>
                ) : invoices.map(inv => {
                  const isOverdue = inv.status !== "paid" && inv.status !== "void" && inv.dueDate && new Date(inv.dueDate) < new Date();
                  const isSelected = selectedId === inv.id;
                  return (
                    <TableRow
                      key={inv.id}
                      onClick={() => setSelectedId(isSelected ? null : inv.id)}
                      className={`cursor-pointer transition-colors ${isSelected ? "bg-red-50 hover:bg-red-50" : "hover:bg-slate-50"}`}
                      data-testid={`row-invoice-${inv.id}`}
                    >
                      <TableCell className="font-mono font-semibold text-slate-900">{inv.invoiceNumber}</TableCell>
                      <TableCell className="text-slate-700">{inv.clientName || <span className="text-slate-400 italic">No client</span>}</TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium capitalize ${isOverdue ? "bg-red-100 text-red-700" : STATUS_COLORS[inv.status] ?? STATUS_COLORS.draft}`}>
                          {isOverdue ? <AlertCircle className="h-3 w-3" /> : STATUS_ICONS[inv.status]}
                          {isOverdue ? "Overdue" : inv.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-slate-600 text-sm">{inv.issueDate ? format(new Date(inv.issueDate), "dd MMM yyyy") : "—"}</TableCell>
                      <TableCell className={`text-sm ${isOverdue ? "text-red-600 font-medium" : "text-slate-600"}`}>{inv.dueDate ? format(new Date(inv.dueDate), "dd MMM yyyy") : "—"}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-slate-900">{fmtMoney(Number(inv.total ?? 0))}</TableCell>
                      <TableCell className="text-right pr-3">
                        {isSelected && <ChevronRight className="h-4 w-4 text-red-500" />}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Detail panel */}
          {selectedInvoice && (
            <div className="w-[400px] flex-shrink-0 bg-white border border-slate-200 rounded-r-lg overflow-y-auto flex flex-col">
              {/* Panel header */}
              <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-slate-100">
                <div>
                  <p className="font-mono font-bold text-slate-900 text-lg leading-tight">{selectedInvoice.invoiceNumber}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_COLORS[selectedInvoice.status] ?? STATUS_COLORS.draft}`}>
                      {STATUS_ICONS[selectedInvoice.status]}
                      {selectedInvoice.status}
                    </span>
                    {selectedInvoice.status !== "paid" && selectedInvoice.status !== "void" && selectedInvoice.dueDate && new Date(selectedInvoice.dueDate) < new Date() && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                        <AlertCircle className="h-3 w-3" />Overdue
                      </span>
                    )}
                  </div>
                </div>
                <button onClick={() => setSelectedId(null)} className="text-slate-400 hover:text-slate-700 mt-0.5"><X className="h-4 w-4" /></button>
              </div>

              {/* Primary actions */}
              <div className="px-4 py-3 border-b border-slate-100">
                <div className="flex items-center gap-2 flex-wrap">
                  {selectedInvoice.status !== "paid" && selectedInvoice.status !== "void" && (
                    <Button size="sm" className="bg-red-700 hover:bg-red-800 h-8 text-xs" onClick={() => setSendInvoiceId(selectedInvoice.id)}>
                      <Send className="h-3.5 w-3.5 mr-1" />
                      {selectedInvoice.status === "sent" || selectedInvoice.status === "viewed" ? "Resend" : "Send"}
                    </Button>
                  )}
                  {selectedInvoice.status !== "paid" && selectedInvoice.status !== "void" && (
                    <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleCopyPaymentLink(selectedInvoice)} disabled={copyingLinkId === selectedInvoice.id}>
                      {copyingLinkId === selectedInvoice.id ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Link2 className="h-3.5 w-3.5 mr-1" />}
                      {copyingLinkId === selectedInvoice.id ? "Copying…" : "Copy Payment Link"}
                    </Button>
                  )}
                  {selectedInvoice.status !== "paid" && selectedInvoice.status !== "void" && (
                    <Button size="sm" variant="outline" className="h-8 text-xs border-green-600 text-green-700 hover:bg-green-50" onClick={() => openMarkPaidModal(selectedInvoice.id)}>
                      <DollarSign className="h-3.5 w-3.5 mr-1" />
                      Add Payment
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={openEdit}>
                    <Edit2 className="h-3.5 w-3.5 mr-1" />Edit
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleDownloadPdf(selectedInvoice)} disabled={downloadingId === selectedInvoice.id}>
                    {downloadingId === selectedInvoice.id ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Download className="h-3.5 w-3.5 mr-1" />}
                    PDF
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="outline" className="h-8 w-8 p-0"><MoreVertical className="h-3.5 w-3.5" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => handleDuplicate(selectedInvoice.id)} disabled={duplicatingId === selectedInvoice.id}>
                        {duplicatingId === selectedInvoice.id ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Copy className="h-4 w-4 mr-2" />}
                        Duplicate
                      </DropdownMenuItem>
                      {selectedInvoice.status !== "void" && (
                        <DropdownMenuItem onClick={() => handleStatusChange(selectedInvoice.id, "void")} className="text-orange-600 focus:text-orange-600">
                          <Ban className="h-4 w-4 mr-2" />Void invoice
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => handleDelete(selectedInvoice.id)} className="text-red-600 focus:text-red-600">
                        <Trash2 className="h-4 w-4 mr-2" />Delete invoice
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Status action buttons */}
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  {selectedInvoice.status === "draft" && (
                    <Button size="sm" variant="outline" className="h-7 text-xs text-blue-600 border-blue-200 hover:bg-blue-50" onClick={() => handleStatusChange(selectedInvoice.id, "sent")}>
                      <Clock className="h-3 w-3 mr-1" />Mark as Sent
                    </Button>
                  )}
                  {selectedInvoice.status === "sent" && (
                    <Button size="sm" variant="outline" className="h-7 text-xs text-purple-600 border-purple-200 hover:bg-purple-50" onClick={() => handleStatusChange(selectedInvoice.id, "viewed")}>
                      <Eye className="h-3 w-3 mr-1" />Mark as Viewed
                    </Button>
                  )}
                  {(selectedInvoice.status === "sent" || selectedInvoice.status === "viewed") && (
                    <Button size="sm" variant="outline" className="h-7 text-xs text-green-600 border-green-200 hover:bg-green-50" onClick={() => openMarkPaidModal(selectedInvoice.id)}>
                      <CheckCircle className="h-3 w-3 mr-1" />Mark as Paid
                    </Button>
                  )}
                  {selectedInvoice.status === "void" && (
                    <Button size="sm" variant="outline" className="h-7 text-xs text-slate-600 border-slate-200 hover:bg-slate-50" onClick={() => handleStatusChange(selectedInvoice.id, "draft")}>
                      <FileText className="h-3 w-3 mr-1" />Restore as Draft
                    </Button>
                  )}
                </div>
              </div>

              {/* Invoice info */}
              <div className="px-5 py-4 space-y-4 flex-1">
                {/* Client */}
                <div>
                  <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-400 mb-1.5">Billed To</p>
                  {selectedClient ? (
                    <div className="text-sm space-y-0.5">
                      <p className="font-semibold text-slate-900">{selectedClient.name}</p>
                      {selectedClient.company && <p className="text-slate-600">{selectedClient.company}</p>}
                      {selectedClient.email && <p className="text-slate-500 text-xs">{selectedClient.email}</p>}
                      {selectedClient.address && <p className="text-slate-500 text-xs whitespace-pre-line">{selectedClient.address}</p>}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400 italic">No client linked</p>
                  )}
                </div>

                {/* Dates */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-400 mb-1">Issue Date</p>
                    <p className="text-sm text-slate-800">{selectedInvoice.issueDate ? format(new Date(selectedInvoice.issueDate), "dd MMM yyyy") : "—"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-400 mb-1">Due Date</p>
                    <p className={`text-sm ${selectedInvoice.status !== "paid" && selectedInvoice.dueDate && new Date(selectedInvoice.dueDate) < new Date() ? "text-red-600 font-medium" : "text-slate-800"}`}>
                      {selectedInvoice.dueDate ? format(new Date(selectedInvoice.dueDate), "dd MMM yyyy") : "—"}
                    </p>
                  </div>
                </div>

                {/* Line items */}
                {(() => {
                  const lineItems = (selectedInvoice.lineItems as Array<{ description: string; subDescription?: string; qty: number; unitPrice: number; lineTotal: number }> | null) ?? [];
                  return lineItems.length > 0 ? (
                    <div>
                      <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-400 mb-2">Line Items</p>
                      <div className="space-y-1">
                        {lineItems.map((li, i) => (
                          <div key={i} className="flex items-start justify-between gap-2 text-sm">
                            <div className="flex-1 min-w-0">
                              <p className="text-slate-800 leading-snug truncate">{li.description}</p>
                              {li.subDescription && <p className="text-slate-400 text-xs">{li.subDescription}</p>}
                              <p className="text-slate-400 text-xs">×{li.qty} @ {fmtMoney(li.unitPrice)}</p>
                            </div>
                            <p className="font-medium text-slate-900 tabular-nums flex-shrink-0">{fmtMoney(li.lineTotal)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null;
                })()}

                {/* Totals */}
                <div className="border-t border-slate-100 pt-3 space-y-1.5">
                  <div className="flex justify-between text-sm text-slate-600">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{Number(selectedInvoice.subtotal ?? 0).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between text-sm text-slate-600">
                    <span>VAT ({selectedInvoice.vatRate ?? 20}%)</span>
                    <span className="tabular-nums">{Number(selectedInvoice.vatAmount ?? 0).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-slate-900 pt-1.5 border-t border-slate-100">
                    <span>Total inc. VAT</span>
                    <span className="tabular-nums text-red-700">{fmtMoney(Number(selectedInvoice.total ?? 0))}</span>
                  </div>
                </div>

                {/* Notes */}
                {selectedInvoice.notes && (
                  <div>
                    <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-400 mb-1">Notes</p>
                    <p className="text-sm text-slate-600 whitespace-pre-wrap">{selectedInvoice.notes}</p>
                  </div>
                )}

                {/* Payment terms */}
                {selectedInvoice.paymentTerms && (
                  <div>
                    <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-400 mb-1">Payment Terms</p>
                    <p className="text-sm text-slate-600 whitespace-pre-wrap">{selectedInvoice.paymentTerms}</p>
                  </div>
                )}

                {/* Payments ledger */}
                {(paymentsLoading || invoicePayments.length > 0) && (
                  <div className="border-t border-slate-100 pt-3">
                    <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-400 mb-2">Payments Received</p>
                    {paymentsLoading ? (
                      <p className="text-xs text-slate-400 flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Loading…</p>
                    ) : (
                      <div className="space-y-2">
                        {invoicePayments.map(p => (
                          <div key={p.id} className="flex items-start justify-between gap-2 text-sm">
                            <div className="flex-1 min-w-0">
                              <p className="text-slate-800 font-medium tabular-nums">{fmtMoney(Number(p.amount))}</p>
                              <p className="text-xs text-slate-400">
                                {format(new Date(p.paidAt), "dd MMM yyyy")}
                                {p.paymentMethod ? ` · ${p.paymentMethod}` : ""}
                              </p>
                              {p.paymentNotes && <p className="text-xs text-slate-400 truncate">{p.paymentNotes}</p>}
                            </div>
                            <span className="text-xs bg-green-50 text-green-700 px-1.5 py-0.5 rounded font-medium flex-shrink-0">paid</span>
                          </div>
                        ))}
                        <div className="border-t border-slate-100 pt-2 flex justify-between text-xs">
                          <span className="text-slate-500">Total paid</span>
                          <span className="font-semibold text-green-700">{fmtMoney(paymentsTotalPaid)}</span>
                        </div>
                        {paymentsRemaining > 0 && (
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-500">Remaining</span>
                            <span className="font-semibold text-red-700">{fmtMoney(paymentsRemaining)}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Timestamps */}
                <div className="border-t border-slate-100 pt-3 space-y-1">
                  {selectedInvoice.createdAt && <p className="text-xs text-slate-400">Created {format(new Date(selectedInvoice.createdAt), "dd MMM yyyy 'at' HH:mm")}</p>}
                  {(selectedInvoice as unknown as Record<string, unknown>).sentAt && <p className="text-xs text-slate-400">Sent {format(new Date(String((selectedInvoice as unknown as Record<string, unknown>).sentAt)), "dd MMM yyyy 'at' HH:mm")}</p>}
                  {(selectedInvoice as unknown as Record<string, unknown>).paidAt && <p className="text-xs text-green-600">Paid {format(new Date(String((selectedInvoice as unknown as Record<string, unknown>).paidAt)), "dd MMM yyyy 'at' HH:mm")}</p>}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create modal */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>New Invoice</DialogTitle></DialogHeader>
          <InvoiceForm form={createForm} setForm={setCreateForm} clients={clients} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button className="bg-red-700 hover:bg-red-800" onClick={handleCreate} disabled={createInvoice.isPending}>
              {createInvoice.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Creating…</> : "Create Invoice"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit modal */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit Invoice — {selectedInvoice?.invoiceNumber}</DialogTitle></DialogHeader>
          <InvoiceForm form={editForm} setForm={setEditForm} clients={clients} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowEdit(false)}>Cancel</Button>
            <Button className="bg-red-700 hover:bg-red-800" onClick={handleEdit} disabled={updateInvoice.isPending}>
              {updateInvoice.isPending ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</> : "Save Changes"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mark as Paid Modal */}
      <Dialog open={showMarkPaidModal} onOpenChange={setShowMarkPaidModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-green-600" /> Record Payment
            </DialogTitle>
          </DialogHeader>
          {paymentsRemaining > 0 && (
            <p className="text-sm text-slate-500 pt-1">Outstanding balance: <strong className="text-slate-800">£{paymentsRemaining.toFixed(2)}</strong></p>
          )}
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label>Amount Paid (£)</Label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={markPaidAmount}
                onChange={e => setMarkPaidAmount(e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Date</Label>
              <Input type="date" value={markPaidDate} onChange={e => setMarkPaidDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Method</Label>
              <select
                value={markPaidMethod}
                onChange={e => setMarkPaidMethod(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 bg-white"
              >
                <option value="">— Select method —</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="BACS">BACS</option>
                <option value="Cheque">Cheque</option>
                <option value="Card">Card</option>
                <option value="Cash">Cash</option>
                <option value="Stripe">Stripe (Online)</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Notes <span className="text-slate-400 font-normal">(optional)</span></Label>
              <textarea
                value={markPaidNotes}
                onChange={e => setMarkPaidNotes(e.target.value)}
                rows={2}
                placeholder="e.g. Reference number, any additional details…"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setShowMarkPaidModal(false)}>Cancel</Button>
            <Button
              size="sm"
              className="bg-green-600 hover:bg-green-700 text-white gap-1.5"
              disabled={savingMarkPaid}
              onClick={handleMarkPaid}
            >
              {savingMarkPaid ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <DollarSign className="h-3.5 w-3.5" />}
              {savingMarkPaid ? "Saving…" : "Confirm Payment"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Send dialog */}
      {(() => {
        const inv = sendInvoiceId ? (allInvoices ?? []).find(i => i.id === sendInvoiceId) : null;
        const cli = inv?.clientId ? clients?.find(c => c.id === inv.clientId) : null;
        return inv ? (
          <SendInvoiceDialog
            open={!!sendInvoiceId}
            onClose={() => setSendInvoiceId(null)}
            invoice={inv as Parameters<typeof SendInvoiceDialog>[0]["invoice"]}
            client={cli ? { id: cli.id, name: cli.name ?? undefined, email: cli.email ?? undefined, address: cli.address ?? undefined, company: cli.company ?? undefined, phone: cli.phone ?? undefined } : null}
            onSent={() => { invalidate(); }}
          />
        ) : null;
      })()}
    </AppShell>
  );
}
