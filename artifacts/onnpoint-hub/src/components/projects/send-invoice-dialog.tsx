import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Send, Loader2 } from "lucide-react";
import { generateInvoicePdf } from "@/lib/generateInvoicePdf";
import { fetchLogoDataUrl } from "@/lib/generateQuotePdf";
import { useGetSettings } from "@workspace/api-client-react";

const API = import.meta.env.VITE_API_URL ?? "";

interface InvoiceRow {
  id: number;
  invoiceNumber: string;
  issueDate?: string | null;
  dueDate?: string | null;
  clientId?: number | null;
  lineItems?: Array<{ description: string; qty: number; unitPrice: number; lineTotal: number }> | null;
  subtotal?: number | null;
  vatRate?: number | null;
  vatAmount?: number | null;
  total?: number | null;
  notes?: string | null;
  paymentTerms?: string | null;
}

interface ClientRow {
  id: number;
  name?: string;
  email?: string;
  address?: string;
  company?: string;
  phone?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  invoice: InvoiceRow;
  client?: ClientRow | null;
  onSent?: () => void;
}

export function SendInvoiceDialog({ open, onClose, invoice, client, onSent }: Props) {
  const [sending, setSending] = useState(false);
  const { data: settings } = useGetSettings();

  async function handleSend() {
    if (!client?.email) { toast.error("Client has no email address — add one in Clients first"); return; }
    setSending(true);
    try {
      const settingsAny = settings as unknown as Record<string, string | undefined>;
      const logoDataUrl = settings?.logoUrl
        ? await fetchLogoDataUrl(settings.logoUrl, API)
        : undefined;

      const lineItems = (invoice.lineItems as Array<{ description: string; qty: number; unitPrice: number; lineTotal: number }> | null) ?? [];
      const subtotal = Number(invoice.subtotal ?? 0);
      const vatRate = Number(invoice.vatRate ?? 20);
      const vatAmount = Number(invoice.vatAmount ?? 0);
      const total = Number(invoice.total ?? 0);

      const pdf = generateInvoicePdf({
        invoiceNumber: invoice.invoiceNumber,
        issueDate: invoice.issueDate ?? undefined,
        dueDate: invoice.dueDate ?? undefined,
        clientName: client?.name,
        clientCompany: client?.company,
        clientEmail: client?.email,
        clientAddress: client?.address,
        lineItems,
        subtotal,
        vatRate,
        vatAmount,
        total,
        notes: invoice.notes ?? undefined,
        paymentTerms: invoice.paymentTerms ?? undefined,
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

      const arr = pdf.output("arraybuffer");
      const bytes = new Uint8Array(arr);
      let binary = "";
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      const pdfBase64 = btoa(binary);

      const resp = await fetch(`${API}/api/invoices/${invoice.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdfBase64 }),
        credentials: "include",
      });
      if (!resp.ok) {
        const j = await resp.json().catch(() => ({}));
        throw new Error(j.error || "Failed to send");
      }
      toast.success(`Invoice ${invoice.invoiceNumber} sent to ${client.email}`);
      onSent?.();
      onClose();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to send invoice");
    } finally {
      setSending(false);
    }
  }

  const subtotal = Number(invoice.subtotal ?? 0);
  const vatRate = Number(invoice.vatRate ?? 20);
  const vatAmount = Number(invoice.vatAmount ?? 0);
  const total = Number(invoice.total ?? 0);

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Send Invoice</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Invoice</span>
              <span className="font-semibold text-slate-900 font-mono">{invoice.invoiceNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Recipient</span>
              <span className="text-slate-900 text-right">
                {client?.name || "—"}
                {client?.email && <span className="block text-xs text-slate-500">{client.email}</span>}
              </span>
            </div>
          </div>

          {subtotal > 0 && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal (ex. VAT)</span>
                <span className="font-medium">£{subtotal.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>VAT ({vatRate}%)</span>
                <span className="font-medium">£{vatAmount.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                <span>Total inc. VAT</span>
                <span className="text-red-700">£{total.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          )}

          {!client?.email && (
            <p className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg p-3">
              No email address on file for this client. Add one in the Clients section before sending.
            </p>
          )}

          <p className="text-sm text-slate-500">
            A PDF invoice will be generated and emailed to <strong>{client?.email || "the client"}</strong>.
          </p>

          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
            <Button
              className="flex-1 bg-red-700 hover:bg-red-800"
              onClick={handleSend}
              disabled={sending || !client?.email}
            >
              {sending
                ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" />Sending…</>
                : <><Send className="h-4 w-4 mr-1.5" />Send Invoice</>}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
