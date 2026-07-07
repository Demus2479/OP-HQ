import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Send, Copy, Check } from "lucide-react";

const API = import.meta.env.VITE_API_URL ?? "";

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

  function handleClose() {
    setSent(null);
    setEmail(prefillEmail);
    setName(prefillName);
    onClose();
  }

  async function handleSend() {
    if (!email.trim()) { toast.error("Client email is required"); return; }
    setSending(true);
    try {
      const resp = await fetch(`${API}/api/items/${itemId}/quote/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientEmail: email.trim(), clientName: name.trim() }),
        credentials: "include",
      });
      if (!resp.ok) { const j = await resp.json().catch(() => ({})); throw new Error(j.error || "Failed to send"); }
      const data = await resp.json();
      setSent({ signingUrl: data.signingUrl, quoteRef: data.quoteRef });
      toast.success(`Quote ${data.quoteRef} sent to ${email}`);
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
            <div className="rounded-lg bg-blue-50 border border-blue-100 p-3 text-xs text-blue-700 space-y-1">
              <p className="font-medium">What happens next:</p>
              <ul className="list-disc list-inside space-y-0.5 text-blue-600">
                <li>Client receives a branded email with a signing link</li>
                <li>They review the fee proposal and draw their signature</li>
                <li>On signing, the item moves to Approved Quotes</li>
                <li>A new project is created on the Live Projects board</li>
              </ul>
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={handleClose}>Cancel</Button>
              <Button className="flex-1 bg-red-700 hover:bg-red-800" onClick={handleSend} disabled={sending || !email.trim()}>
                <Send className="h-4 w-4 mr-1.5" />
                {sending ? "Sending…" : "Send Quote"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-center">
              <div className="text-2xl mb-2">✅</div>
              <p className="font-semibold text-green-800">Fee proposal sent!</p>
              <p className="text-green-700 text-sm mt-1">Ref: <strong>{sent.quoteRef}</strong></p>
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
