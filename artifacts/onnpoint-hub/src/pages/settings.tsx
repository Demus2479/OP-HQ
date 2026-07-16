import { useState, useEffect, useRef } from "react";
import { AppShell } from "@/components/layout/app-shell";
import {
  useGetSettings, useUpdateSettings, useListStages, useListServices,
  useCreateStage, useUpdateStage, useDeleteStage, useReorderStages,
  useCreateService, useUpdateService, useDeleteService,
  getGetSettingsQueryKey, getListStagesQueryKey, getListServicesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pencil, Trash2, Plus, GripVertical, Save, Upload, X, FileText, Copy, Check, Code2, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";

const API = import.meta.env.VITE_API_URL ?? "";

function WebsiteIntegrationSection() {
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState(false);

  const formUrl = `${window.location.origin}/enquiry-form`;
  const embedCode = `<iframe\n  src="${formUrl}"\n  width="100%"\n  height="760"\n  frameborder="0"\n  style="border:none; border-radius:12px;"\n  title="Contact Us — Onn Point Civil Engineering"\n></iframe>`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(embedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  }

  return (
    <>
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <Code2 className="h-5 w-5 text-slate-400" />
            <h2 className="text-lg font-semibold text-slate-900">Website Integration</h2>
          </div>
          <Button variant="outline" size="sm" className="h-8" onClick={() => setPreview(true)}>
            <FileText className="h-3.5 w-3.5 mr-1.5" />
            Preview Form
          </Button>
        </div>
        <p className="text-sm text-slate-500 mb-5">
          Embed the public enquiry form on your website. The code below is automatically set to the correct URL for this environment.
        </p>
        <div className="relative">
          <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto whitespace-pre leading-relaxed pr-24">
            {embedCode}
          </pre>
          <Button
            size="sm"
            variant="outline"
            className="absolute top-3 right-3 h-8 bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white"
            onClick={handleCopy}
          >
            {copied ? <Check className="h-3.5 w-3.5 mr-1.5 text-green-400" /> : <Copy className="h-3.5 w-3.5 mr-1.5" />}
            {copied ? "Copied!" : "Copy"}
          </Button>
        </div>
        <p className="text-xs text-slate-400 mt-3">
          Paste this snippet into any page on your website where you want the form to appear. It works inside any HTML editor, website builder, or CMS.
        </p>
      </div>

      {/* Form Preview Dialog */}
      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent className="max-w-3xl w-full p-0 overflow-hidden" style={{ height: "90vh", maxHeight: 820 }}>
          <DialogHeader className="px-5 py-3 border-b border-slate-100 flex-row items-center justify-between space-y-0">
            <DialogTitle className="text-sm font-semibold text-slate-700">Enquiry Form Preview</DialogTitle>
            <p className="text-xs text-slate-400">{formUrl}</p>
          </DialogHeader>
          <iframe
            src={formUrl}
            className="w-full flex-1"
            style={{ height: "calc(100% - 53px)", border: "none", display: "block" }}
            title="Enquiry Form Preview"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: settings, isLoading: settingsLoading } = useGetSettings();
  const { data: stages, isLoading: stagesLoading } = useListStages();
  const { data: services, isLoading: servicesLoading } = useListServices();

  const updateSettings = useUpdateSettings();
  const createStage = useCreateStage();
  const updateStage = useUpdateStage();
  const deleteStage = useDeleteStage();
  const reorderStages = useReorderStages();
  const createService = useCreateService();
  const updateService = useUpdateService();
  const deleteService = useDeleteService();

  const [settingsForm, setSettingsForm] = useState({
    companyName: "", tagline: "", legalEntityName: "",
    address: "", phone: "", email: "", website: "",
    vatNumber: "", invoicePrefix: "", bankDetails: "", defaultPaymentTerms: "", defaultVatRate: "",
    quoteFromEmail: "",
  });
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [tobUrl, setTobUrl] = useState<string | null>(null);
  const [tobName, setTobName] = useState<string | null>(null);
  const [tobUploading, setTobUploading] = useState(false);
  const [tobError, setTobError] = useState<string | null>(null);
  const tobInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (settings) {
      setSettingsForm({
        companyName: settings.companyName || "",
        tagline: (settings as unknown as Record<string, string>).tagline || "",
        legalEntityName: (settings as unknown as Record<string, string>).legalEntityName || "",
        address: settings.address || "",
        phone: settings.phone || "",
        email: settings.email || "",
        website: settings.website || "",
        vatNumber: settings.vatNumber || "",
        invoicePrefix: settings.invoicePrefix || "",
        bankDetails: settings.bankDetails || "",
        defaultPaymentTerms: settings.defaultPaymentTerms || "",
        defaultVatRate: String(settings.defaultVatRate || ""),
        quoteFromEmail: (settings as unknown as Record<string, string>).quoteFromEmail || "",
      });
      const s = settings as unknown as Record<string, string>;
      if (s.logoUrl) setLogoUrl(s.logoUrl);
      if (s.termsOfBusinessUrl) {
        setTobUrl(s.termsOfBusinessUrl);
        setTobName(s.termsOfBusinessUrl.split("/").pop() ?? "terms-of-business.pdf");
      }
    }
  }, [settings]);

  async function handleLogoUpload(file: File) {
    if (!file) return;
    setLogoUploading(true);
    setLogoError(null);
    try {
      const urlResp = await fetch(`${API}/api/storage/uploads/request-url`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });
      if (!urlResp.ok) {
        const detail = await urlResp.json().catch(() => ({}));
        throw new Error(detail?.error || `Server error ${urlResp.status}`);
      }
      const { uploadUrl, objectPath } = await urlResp.json();

      const putResp = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!putResp.ok) throw new Error(`Upload to storage failed (${putResp.status})`);

      const saveResp = await fetch(`${API}/api/settings`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logoUrl: objectPath }),
      });
      if (!saveResp.ok) throw new Error("Failed to save logo URL");

      setLogoUrl(objectPath);
      queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      toast.success("Logo uploaded successfully");
    } catch (err: any) {
      const msg = err?.message || "Failed to upload logo";
      setLogoError(msg);
      toast.error(msg);
    } finally {
      setLogoUploading(false);
    }
  }

  async function handleRemoveLogo() {
    setLogoError(null);
    await fetch(`${API}/api/settings`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ logoUrl: null }),
    });
    setLogoUrl(null);
    queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
    toast.success("Logo removed");
  }

  async function handleTobUpload(file: File) {
    if (!file) return;
    setTobUploading(true);
    setTobError(null);
    try {
      const urlResp = await fetch(`${API}/api/storage/uploads/request-url`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType: "application/pdf" }),
      });
      if (!urlResp.ok) {
        const detail = await urlResp.json().catch(() => ({}));
        throw new Error(detail?.error || `Server error ${urlResp.status}`);
      }
      const { uploadUrl, objectPath } = await urlResp.json();

      const putResp = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/pdf" },
        body: file,
      });
      if (!putResp.ok) throw new Error(`Upload to storage failed (${putResp.status})`);

      const saveResp = await fetch(`${API}/api/settings`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ termsOfBusinessUrl: objectPath }),
      });
      if (!saveResp.ok) throw new Error("Failed to save Terms of Business URL");

      setTobUrl(objectPath);
      setTobName(file.name);
      queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      toast.success("Terms of Business uploaded successfully");
    } catch (err: any) {
      const msg = err?.message || "Failed to upload Terms of Business";
      setTobError(msg);
      toast.error(msg);
    } finally {
      setTobUploading(false);
    }
  }

  async function handleRemoveTob() {
    setTobError(null);
    await fetch(`${API}/api/settings`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ termsOfBusinessUrl: null }),
    });
    setTobUrl(null);
    setTobName(null);
    queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
    toast.success("Terms of Business removed");
  }

  async function handleSaveSettings() {
    try {
      await updateSettings.mutateAsync({ data: settingsForm as Parameters<typeof updateSettings.mutateAsync>[0]["data"] });
      queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      toast.success("Settings saved");
    } catch {
      toast.error("Failed to save settings");
    }
  }

  const [localStageIds, setLocalStageIds] = useState<number[]>([]);
  const [dragStageId, setDragStageId] = useState<number | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<number | null>(null);
  useEffect(() => {
    if (stages) setLocalStageIds(stages.map(s => s.id));
  }, [stages]);
  const orderedStages = localStageIds.map(id => stages?.find(s => s.id === id)).filter(Boolean) as typeof stages & NonNullable<typeof stages>;

  function handleStageDragOver(e: React.DragEvent, overId: number) {
    e.preventDefault();
    if (dragStageId === null || dragStageId === overId) return;
    setDragOverStageId(overId);
    setLocalStageIds(prev => {
      const ids = [...prev];
      const from = ids.indexOf(dragStageId);
      const to = ids.indexOf(overId);
      if (from === -1 || to === -1) return prev;
      ids.splice(from, 1);
      ids.splice(to, 0, dragStageId);
      return ids;
    });
  }

  async function handleStageDrop() {
    setDragStageId(null);
    setDragOverStageId(null);
    try {
      await reorderStages.mutateAsync({ data: { stageIds: localStageIds } });
      queryClient.invalidateQueries({ queryKey: getListStagesQueryKey() });
    } catch {
      toast.error("Failed to save order");
    }
  }

  const [showStageDialog, setShowStageDialog] = useState(false);
  const [editingStage, setEditingStage] = useState<{ id?: number; name: string; color: string } | null>(null);

  async function handleSaveStage() {
    if (!editingStage) return;
    try {
      if (editingStage.id) {
        await updateStage.mutateAsync({ id: editingStage.id, data: { name: editingStage.name, color: editingStage.color } });
      } else {
        await createStage.mutateAsync({ data: { name: editingStage.name, color: editingStage.color } });
      }
      queryClient.invalidateQueries({ queryKey: getListStagesQueryKey() });
      toast.success(editingStage.id ? "Stage updated" : "Stage created");
      setShowStageDialog(false);
    } catch {
      toast.error("Failed to save stage");
    }
  }

  async function handleDeleteStage(id: number) {
    if (!confirm("Delete this stage? Items in this stage must be moved first.")) return;
    try {
      await deleteStage.mutateAsync({ id });
      queryClient.invalidateQueries({ queryKey: getListStagesQueryKey() });
      toast.success("Stage deleted");
    } catch {
      toast.error("Failed to delete stage");
    }
  }

  const [showServiceDialog, setShowServiceDialog] = useState(false);
  const [editingService, setEditingService] = useState<{ id?: number; name: string; description: string; defaultPrice: string; category: string; requirements: string } | null>(null);

  async function handleSaveService() {
    if (!editingService) return;
    try {
      const reqArray = editingService.requirements.split("\n").map(r => r.trim()).filter(Boolean);
      if (editingService.id) {
        await updateService.mutateAsync({ data: { name: editingService.name, description: editingService.description, defaultPrice: editingService.defaultPrice, category: editingService.category, requirements: reqArray as unknown as string }, params: { id: editingService.id } });
      } else {
        await createService.mutateAsync({ data: { name: editingService.name, description: editingService.description, defaultPrice: editingService.defaultPrice, category: editingService.category, requirements: reqArray as unknown as string } });
      }
      queryClient.invalidateQueries({ queryKey: getListServicesQueryKey() });
      toast.success(editingService.id ? "Service updated" : "Service created");
      setShowServiceDialog(false);
    } catch {
      toast.error("Failed to save service");
    }
  }

  async function handleDeleteService(id: number) {
    if (!confirm("Delete this service?")) return;
    try {
      await deleteService.mutateAsync({ params: { id } });
      queryClient.invalidateQueries({ queryKey: getListServicesQueryKey() });
      toast.success("Service deleted");
    } catch {
      toast.error("Failed to delete service");
    }
  }

  return (
    <AppShell>
      <div className="grid gap-8 max-w-5xl">
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>

        {/* Company Profile */}
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-semibold text-slate-900">Company Profile</h2>
            <Button className="bg-red-700 hover:bg-red-800 h-9" onClick={handleSaveSettings} disabled={updateSettings.isPending} data-testid="button-save-settings">
              <Save className="mr-2 h-4 w-4" />{updateSettings.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </div>
          {settingsLoading ? (
            <div className="h-48 bg-slate-50 animate-pulse rounded-md" />
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 grid gap-1.5">
                <Label>Trading Name</Label>
                <Input value={settingsForm.companyName} onChange={e => setSettingsForm(f => ({ ...f, companyName: e.target.value }))} data-testid="input-company-name" placeholder="e.g. Onn Point Civil Engineering" />
                <p className="text-xs text-slate-400">The brand name used on your website, proposals, and client-facing documents.</p>
              </div>
              <div className="grid gap-1.5">
                <Label>Tagline</Label>
                <Input value={settingsForm.tagline} onChange={e => setSettingsForm(f => ({ ...f, tagline: e.target.value }))} placeholder="e.g. Civil Engineering Design Consultancy" />
                <p className="text-xs text-slate-400">Shown beneath the trading name on PDFs and the signing page.</p>
              </div>
              <div className="grid gap-1.5">
                <Label>Legal Entity Name</Label>
                <Input value={settingsForm.legalEntityName} onChange={e => setSettingsForm(f => ({ ...f, legalEntityName: e.target.value }))} placeholder="e.g. Demus Design Ltd" />
                <p className="text-xs text-slate-400">Registered company name. Shown in document footers for legal clarity.</p>
              </div>
              <div className="grid gap-1.5">
                <Label>Email</Label>
                <Input type="email" value={settingsForm.email} onChange={e => setSettingsForm(f => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label>Phone</Label>
                <Input value={settingsForm.phone} onChange={e => setSettingsForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label>Website</Label>
                <Input value={settingsForm.website} onChange={e => setSettingsForm(f => ({ ...f, website: e.target.value }))} />
              </div>
              <div className="col-span-2 grid gap-1.5">
                <Label>Address</Label>
                <Input value={settingsForm.address} onChange={e => setSettingsForm(f => ({ ...f, address: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label>VAT Number</Label>
                <Input value={settingsForm.vatNumber} onChange={e => setSettingsForm(f => ({ ...f, vatNumber: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label>Default VAT Rate (%)</Label>
                <Input type="number" value={settingsForm.defaultVatRate} onChange={e => setSettingsForm(f => ({ ...f, defaultVatRate: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label>Invoice Prefix</Label>
                <Input value={settingsForm.invoicePrefix} onChange={e => setSettingsForm(f => ({ ...f, invoicePrefix: e.target.value }))} placeholder="OPN" />
              </div>
              <div className="grid gap-1.5">
                <Label>Payment Terms</Label>
                <Input value={settingsForm.defaultPaymentTerms} onChange={e => setSettingsForm(f => ({ ...f, defaultPaymentTerms: e.target.value }))} />
              </div>
              <div className="col-span-2 grid gap-1.5">
                <Label>Bank Details</Label>
                <Textarea rows={2} value={settingsForm.bankDetails} onChange={e => setSettingsForm(f => ({ ...f, bankDetails: e.target.value }))} placeholder="Bank, Sort Code, Account Number" />
              </div>
              <div className="col-span-2 border-t border-slate-100 pt-4 mt-2">
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Company Logo</h3>
                <div className="flex items-start gap-4">
                  <div className={`flex-shrink-0 w-40 h-20 border-2 border-dashed rounded-lg flex items-center justify-center overflow-hidden ${logoError ? "border-red-300 bg-red-50" : logoUrl ? "border-green-200 bg-slate-50" : "border-slate-200 bg-slate-50"}`}>
                    {logoUploading
                      ? <div className="flex flex-col items-center gap-1.5">
                          <div className="w-5 h-5 border-2 border-slate-300 border-t-red-600 rounded-full animate-spin" />
                          <span className="text-[10px] text-slate-400">Uploading…</span>
                        </div>
                      : logoUrl
                        ? <img src={`${API}/api/storage${logoUrl}`} alt="Logo" className="max-h-full max-w-full object-contain p-1" />
                        : logoError
                          ? <div className="flex flex-col items-center gap-1 p-2 text-center">
                              <AlertCircle className="h-5 w-5 text-red-400" />
                              <span className="text-[10px] text-red-500 leading-tight">Upload failed</span>
                            </div>
                          : <span className="text-xs text-slate-400 text-center px-2">No logo uploaded</span>
                    }
                  </div>
                  <div className="space-y-2">
                    <p className="text-xs text-slate-500">Upload your company logo. It will appear on fee proposal PDFs, the client signing page, and emails.</p>
                    <p className="text-xs text-slate-400">PNG with transparent background recommended · Max 2MB</p>
                    {logoUrl && !logoError && (
                      <div className="flex items-center gap-1.5 text-xs text-green-600 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Logo saved
                      </div>
                    )}
                    {logoError && (
                      <p className="text-xs text-red-600 flex items-center gap-1"><AlertCircle className="h-3 w-3 flex-shrink-0" /> {logoError}</p>
                    )}
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={logoUploading}
                        onClick={() => logoInputRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5 mr-1.5" />
                        {logoUploading ? "Uploading…" : logoUrl ? "Replace Logo" : "Upload Logo"}
                      </Button>
                      {logoUrl && (
                        <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={handleRemoveLogo}>
                          <X className="h-3.5 w-3.5 mr-1" /> Remove
                        </Button>
                      )}
                    </div>
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml,image/webp"
                      className="hidden"
                      onChange={e => { const f = e.target.files?.[0]; if (f) handleLogoUpload(f); e.target.value = ""; }}
                    />
                  </div>
                </div>
              </div>

              <div className="col-span-2 border-t border-slate-100 pt-4 mt-2">
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Terms of Business</h3>
                <div className="flex items-start gap-4">
                  <div className={`flex-shrink-0 w-40 h-20 border-2 border-dashed rounded-lg flex items-center justify-center overflow-hidden ${tobError ? "border-red-300 bg-red-50" : tobUrl ? "border-green-200 bg-slate-50" : "border-slate-200 bg-slate-50"}`}>
                    {tobUploading
                      ? <div className="flex flex-col items-center gap-1.5">
                          <div className="w-5 h-5 border-2 border-slate-300 border-t-red-600 rounded-full animate-spin" />
                          <span className="text-[10px] text-slate-400">Uploading…</span>
                        </div>
                      : tobUrl
                        ? <div className="flex flex-col items-center gap-1 p-2">
                            <FileText className="h-7 w-7 text-red-600" />
                            <span className="text-[10px] text-slate-500 text-center leading-tight truncate w-full px-1">{tobName}</span>
                          </div>
                        : tobError
                          ? <div className="flex flex-col items-center gap-1 p-2 text-center">
                              <AlertCircle className="h-5 w-5 text-red-400" />
                              <span className="text-[10px] text-red-500 leading-tight">Upload failed</span>
                            </div>
                          : <span className="text-xs text-slate-400 text-center px-2">No PDF uploaded</span>
                    }
                  </div>
                  <div className="space-y-2">
                    <p className="text-xs text-slate-500">Upload your Terms of Business as a PDF. It will be automatically attached to every fee proposal email sent to clients.</p>
                    <p className="text-xs text-slate-400">PDF only · Max 5MB</p>
                    {tobUrl && !tobError && (
                      <div className="flex items-center gap-1.5 text-xs text-green-600 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" /> PDF saved
                      </div>
                    )}
                    {tobError && (
                      <p className="text-xs text-red-600 flex items-center gap-1"><AlertCircle className="h-3 w-3 flex-shrink-0" /> {tobError}</p>
                    )}
                    <div className="flex gap-2 flex-wrap">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={tobUploading}
                        onClick={() => tobInputRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5 mr-1.5" />
                        {tobUploading ? "Uploading…" : tobUrl ? "Replace PDF" : "Upload PDF"}
                      </Button>
                      {tobUrl && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            asChild
                          >
                            <a href={`${API}/api/storage${tobUrl}`} target="_blank" rel="noopener noreferrer">
                              <FileText className="h-3.5 w-3.5 mr-1" /> View
                            </a>
                          </Button>
                          <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={handleRemoveTob}>
                            <X className="h-3.5 w-3.5 mr-1" /> Remove
                          </Button>
                        </>
                      )}
                    </div>
                    <input
                      ref={tobInputRef}
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={e => { const f = e.target.files?.[0]; if (f) handleTobUpload(f); e.target.value = ""; }}
                    />
                  </div>
                </div>
              </div>

              <div className="col-span-2 border-t border-slate-100 pt-4 mt-2">
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Email / Quote Settings</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-1.5">
                    <Label>Quote "From" Email Address</Label>
                    <Input
                      type="email"
                      value={settingsForm.quoteFromEmail}
                      onChange={e => setSettingsForm(f => ({ ...f, quoteFromEmail: e.target.value }))}
                      placeholder="quotes@your-verified-domain.com"
                    />
                    <p className="text-xs text-slate-400">Must be a verified sender domain in your Resend account. Fee proposal emails will be sent from this address.</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Website Integration */}
        <WebsiteIntegrationSection />

        {/* Pipeline Stages */}
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-semibold text-slate-900">Pipeline Stages</h2>
            <Button variant="outline" className="h-9" onClick={() => { setEditingStage({ name: "", color: "#6B7280" }); setShowStageDialog(true); }}>
              <Plus className="mr-2 h-4 w-4" /> Add Stage
            </Button>
          </div>
          {stagesLoading ? (
            <div className="h-32 bg-slate-50 animate-pulse rounded-md" />
          ) : (
            <div className="space-y-2">
              {orderedStages?.map((stage) => (
                <div
                  key={stage.id}
                  data-testid={`row-stage-${stage.id}`}
                  draggable
                  onDragStart={() => setDragStageId(stage.id)}
                  onDragOver={e => handleStageDragOver(e, stage.id)}
                  onDrop={handleStageDrop}
                  onDragEnd={() => { setDragStageId(null); setDragOverStageId(null); }}
                  className={`flex items-center gap-3 py-2 px-3 rounded-md border transition-all ${dragStageId === stage.id ? "opacity-40 border-slate-300 bg-slate-50" : dragOverStageId === stage.id ? "border-red-400 bg-red-50" : "hover:bg-slate-50 border-slate-100"}`}
                >
                  <GripVertical className="h-4 w-4 text-slate-400 flex-shrink-0 cursor-grab active:cursor-grabbing" />
                  <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: stage.color }} />
                  <span className="flex-1 font-medium text-slate-800">{stage.name}</span>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-slate-700" onClick={() => { setEditingStage({ id: stage.id, name: stage.name, color: stage.color }); setShowStageDialog(true); }}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-red-500" onClick={() => handleDeleteStage(stage.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Services Catalog */}
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-semibold text-slate-900">Services Catalog</h2>
            <Button variant="outline" className="h-9" onClick={() => { setEditingService({ name: "", description: "", defaultPrice: "", category: "", requirements: "" }); setShowServiceDialog(true); }}>
              <Plus className="mr-2 h-4 w-4" /> Add Service
            </Button>
          </div>
          {servicesLoading ? (
            <div className="h-32 bg-slate-50 animate-pulse rounded-md" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Default Price</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {services?.map(service => (
                  <TableRow key={service.id} data-testid={`row-service-${service.id}`}>
                    <TableCell>
                      <div className="font-medium text-slate-900">{service.name}</div>
                      {service.description && <div className="text-xs text-slate-500 mt-0.5">{service.description}</div>}
                    </TableCell>
                    <TableCell>
                      {service.category && (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-600">{service.category}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {service.defaultPrice ? `£${Number(service.defaultPrice).toLocaleString("en-GB", { minimumFractionDigits: 2 })}` : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-slate-700" onClick={() => { setEditingService({ id: service.id, name: service.name, description: service.description || "", defaultPrice: service.defaultPrice ? String(service.defaultPrice) : "", category: service.category || "", requirements: ((service as unknown as { requirements?: string[] }).requirements ?? []).join("\n") }); setShowServiceDialog(true); }}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-red-500" onClick={() => handleDeleteService(service.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {/* Stage Dialog */}
      <Dialog open={showStageDialog} onOpenChange={setShowStageDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{editingStage?.id ? "Edit Stage" : "Add Stage"}</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label>Stage Name</Label>
              <Input value={editingStage?.name || ""} onChange={e => setEditingStage(s => s ? { ...s, name: e.target.value } : null)} data-testid="input-stage-name" />
            </div>
            <div className="grid gap-1.5">
              <Label>Colour</Label>
              <div className="flex items-center gap-3">
                <input type="color" value={editingStage?.color || "#6B7280"} onChange={e => setEditingStage(s => s ? { ...s, color: e.target.value } : null)} className="h-10 w-16 rounded border border-slate-200 cursor-pointer" />
                <Input value={editingStage?.color || ""} onChange={e => setEditingStage(s => s ? { ...s, color: e.target.value } : null)} className="font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowStageDialog(false)}>Cancel</Button>
              <Button className="bg-red-700 hover:bg-red-800" onClick={handleSaveStage} data-testid="button-save-stage">
                {editingStage?.id ? "Update" : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Service Dialog */}
      <Dialog open={showServiceDialog} onOpenChange={setShowServiceDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editingService?.id ? "Edit Service" : "Add Service"}</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label>Service Name</Label>
              <Input value={editingService?.name || ""} onChange={e => setEditingService(s => s ? { ...s, name: e.target.value } : null)} data-testid="input-service-name" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label>Category</Label>
                <Input value={editingService?.category || ""} onChange={e => setEditingService(s => s ? { ...s, category: e.target.value } : null)} placeholder="Design, Survey, etc." />
              </div>
              <div className="grid gap-1.5">
                <Label>Default Price (£)</Label>
                <Input type="number" value={editingService?.defaultPrice || ""} onChange={e => setEditingService(s => s ? { ...s, defaultPrice: e.target.value } : null)} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>Description</Label>
              <Textarea rows={2} value={editingService?.description || ""} onChange={e => setEditingService(s => s ? { ...s, description: e.target.value } : null)} />
            </div>
            <div className="grid gap-1.5">
              <Label>Client Requirements <span className="text-slate-400 font-normal text-xs">(one per line — shown in fee proposals &amp; signing page)</span></Label>
              <Textarea rows={4} placeholder={"Proposed site drawings in DWG format — Required\nTopographical Survey in DWG format — Required"} value={editingService?.requirements || ""} onChange={e => setEditingService(s => s ? { ...s, requirements: e.target.value } : null)} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowServiceDialog(false)}>Cancel</Button>
              <Button className="bg-red-700 hover:bg-red-800" onClick={handleSaveService} data-testid="button-save-service">
                {editingService?.id ? "Update" : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
