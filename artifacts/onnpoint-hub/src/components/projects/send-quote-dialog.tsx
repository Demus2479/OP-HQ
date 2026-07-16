import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Send, Copy, Check, Loader2 } from "lucide-react";
import { generateQuotePdf, fetchLogoDataUrl } from "@/lib/generateQuotePdf";

const API = import.meta.env.VITE_API_URL ?? "";

interface QuotePreviewData {
  item: {
    id: number;
    title: string;
    siteAddress?: string | null;
    planningRef?: string | null;
    dueDate?: string | null;
    description?: string | null;
    notes?: string | null;
    valueGbp?: number | null;
    customFields?: Record<string, unknown> | null;
  };
  client?: {
    name?: string;
    email?: string;
    address?: string;
    company?: string;
  } | null;
  services: Array<{ name: string; qty: number; unitPrice: number; lineTotal: number }>;
  settings?: {
    companyName?: string;
    tagline?: string;
    logoUrl?: string;
    address?: string;
    phone?: string;
    email?: string;
    website?: string;
    vatNumber?: string;
    defaultPaymentTerms?: string;
    defaultVatRate?: number;
    legalEntityName?: string;
  } | null;
  proposedQuoteRef: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  itemId: number;
  itemTitle: string;
  prefillEmail?: string;
  prefillName?: string;
}

export function SendQuoteDialog({ open, onClose, itemId, itemTitle, prefillEmail = "", prefillName = "" }: Props) {
  const [email, setEmail] = useState(prefillEmail);
  const [name, setName] = useState(prefillName);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ signingUrl: string; quoteRef: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [previewData, setPreviewData] = useState<QuotePreviewData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEmail(prefillEmail);
    setName(prefillName);
    setSent(null);
    setPreviewData(null);
    setLoadingPreview(true);
    fetch(`${API}/api/items/${itemId}/quote/preview-data`, { credentials: "include" })
      .then(r => r.json())
      .then((data: QuotePreviewData) => {
        setPreviewData(data);
        const cf = data.item.customFields ?? {};
        // Auto-fill email: props first, then linked client, then enquiry contact
        if (!prefillEmail) {
          const clientEmail = data.client?.email || (cf.contactEmail as string) || "";
          if (clientEmail) setEmail(clientEmail);
        }
        // Auto-fill name: props first, then linked client, then enquiry contact
        if (!prefillName) {
          const clientName = data.client?.name || (cf.contactName as string) || "";
          if (clientName) setName(clientName);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingPreview(false));
  }, [open, itemId, prefillEmail, prefillName]);

  function handleClose() {
    setSent(null);
    onClose();
  }

  async function buildPdfBase64(quoteRef: string): Promise<string | undefined> {
    if (!previewData) return undefined;
    try {
      const vatRate = Number(previewData.settings?.defaultVatRate ?? 20);
      const logoDataUrl = previewData.settings?.logoUrl
        ? await fetchLogoDataUrl(previewData.settings.logoUrl, API)
        : undefined;

      const cf = previewData.item.customFields ?? {};
      const pdf = generateQuotePdf({
        quoteRef,
        projectTitle: previewData.item.title,
        clientName: name.trim() || previewData.client?.name,
        clientCompany: (cf.contactCompany as string) || previewData.client?.company || undefined,
        clientEmail: email.trim() || previewData.client?.email,
        clientAddress: previewData.client?.address,
        siteAddress: previewData.item.siteAddress ?? undefined,
        planningRef: previewData.item.planningRef ?? undefined,
        dueDate: previewData.item.dueDate ?? undefined,
        overview: (cf.overview as string) || undefined,
        description: previewData.item.description ?? undefined,
        notes: previewData.item.notes ?? undefined,
        services: previewData.services,
        valueGbp: previewData.item.valueGbp,
        vatRate,
        companyName: previewData.settings?.companyName,
        companyAddress: previewData.settings?.address,
        companyPhone: previewData.settings?.phone,
        companyEmail: previewData.settings?.email,
        companyWebsite: previewData.settings?.website,
        vatNumber: previewData.settings?.vatNumber,
        defaultPaymentTerms: previewData.settings?.defaultPaymentTerms,
        legalEntityName: previewData.settings?.legalEntityName,
        logoDataUrl,
      });

      const arr = pdf.output("arraybuffer");
      const bytes = new Uint8Array(arr);
      let binary = "";
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary);
    } catch (err) {
      console.error("PDF generation failed:", err);
      return undefined;
    }
  }

  async function handleSend() {
    if (!email.trim()) { toast.error("Client email is required"); return; }
    setSending(true);
    try {
      const pdfBase64 = await buildPdfBase64(previewData?.proposedQuoteRef ?? "");

      const resp = await fetch(`${API}/api/items/${itemId}/quote/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientEmail: email.trim(), clientName: name.trim(), pdfBase64 }),
        credentials: "include",
      });
      if (!resp.ok) { const j = await resp.json().catch(() => ({})); throw new Error(j.error || "Failed to send"); }
      const data = await resp.json();
      setSent({ signingUrl: data.signingUrl, quoteRef: data.quoteRef });
      toast.success(`Fee proposal ${data.quoteRef} sent to ${email}`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to send quote");
    } finally {
      setSending(false);
    }
  }

  function copyLink() {
    if (!sent) return;
    navigator.clipboard.writeText(sent.signingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const vatRate = Number(previewData?.settings?.defaultVatRate ?? 20);
  const servicesTotal = previewData?.services.reduce((s, r) => s + r.lineTotal, 0) ?? 0;
  const subtotal = servicesTotal || Number(previewData?.item.valueGbp ?? 0);
  const vatAmount = subtotal * (vatRate / 100);
  const total = subtotal + vatAmount;

  return (
    <Dialog open={open} onOpenChange={v => !v && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Send Fee Proposal</DialogTitle>
          <DialogDescription className="text-sm text-slate-500 truncate">{itemTitle}</DialogDescription>
        </DialogHeader>

        {!sent ? (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Client name <span className="text-slate-400 font-normal">(appears in "Dear …" greeting)</span></Label>
              <Input placeholder="e.g. Mr Smith or Mr & Mrs Smith" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Client email *</Label>
              <Input type="email" placeholder="client@example.com" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && handleSend()} />
            </div>

            {loadingPreview && (
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading fee details…
              </div>
            )}

            {previewData && subtotal > 0 && (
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

            <div className="rounded-lg bg-blue-50 border border-blue-100 p-3 text-xs text-blue-700 space-y-1">
              <p className="font-medium">What happens next:</p>
              <ul className="list-disc list-inside space-y-0.5 text-blue-600">
                <li>Client receives a branded email with the PDF fee proposal attached</li>
                <li>They review and draw their signature to accept</li>
                <li>On signing, the item moves to Approved Quotes</li>
                <li>A new project is created on the Live Projects board</li>
              </ul>
            </div>

            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={handleClose}>Cancel</Button>
              <Button className="flex-1 bg-red-700 hover:bg-red-800" onClick={handleSend} disabled={sending || !email.trim()}>
                {sending
                  ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" />Sending…</>
                  : <><Send className="h-4 w-4 mr-1.5" />Send Quote</>}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-center">
              <div className="text-2xl mb-2">✅</div>
              <p className="font-semibold text-green-800">Fee proposal sent!</p>
              <p className="text-green-700 text-sm mt-1">Ref: <strong>{sent.quoteRef}</strong></p>
              <p className="text-green-600 text-xs mt-1">PDF attached to email</p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-500">Signing link (share manually if needed)</Label>
              <div className="flex gap-2">
                <Input readOnly value={sent.signingUrl} className="text-xs bg-slate-50" />
                <Button variant="outline" size="sm" onClick={copyLink} className="shrink-0">
                  {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <Button className="w-full" variant="outline" onClick={handleClose}>Done</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
