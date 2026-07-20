import { useState, useEffect, useRef, useCallback } from "react";
import {
  useGetItem, useUpdateItem, useMoveItem, useListStages, useListClients, useCreateClient,
  useListSubtasks, useCreateSubtask, useUpdateSubtask, useDeleteSubtask,
  useListComments, useCreateComment, useDeleteComment,
  useListItemAttachments, useListActivity,
  useListTeamMembers, useGetItemAssignees, useSetItemAssignees,
  getGetItemQueryKey, getListSubtasksQueryKey, getListCommentsQueryKey,
  getListItemAttachmentsQueryKey, getListActivityQueryKey, getListItemsQueryKey,
  getGetItemAssigneesQueryKey, getListClientsQueryKey, useGetSettings,
} from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";

const API = import.meta.env.VITE_API_URL ?? "";

interface QuoteTokenInfo {
  id: number;
  status: string;
  quoteRef?: string | null;
  clientName?: string | null;
  viewedAt?: string | null;
  signedAt?: string | null;
  signedByName?: string | null;
  signedPdfPath?: string | null;
}

function PromoteToClientButton({ itemId, onSuccess }: { itemId: number; onSuccess: () => void }) {
  const [loading, setLoading] = useState(false);
  async function promote() {
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/items/${itemId}/promote-to-client`, { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error(body.error ?? "Failed to promote to client");
        return;
      }
      toast.success("Contact promoted to client and linked to this enquiry");
      onSuccess();
      // also invalidate the global clients list so the client selector refreshes
    } catch {
      toast.error("Network error — could not promote to client");
    } finally {
      setLoading(false);
    }
  }
  return (
    <button
      onClick={promote}
      disabled={loading}
      className="mt-1 text-xs text-blue-600 hover:text-blue-800 hover:underline disabled:opacity-50 flex items-center gap-1"
    >
      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
      + Promote contact to client
    </button>
  );
}

function useQuoteToken(itemId: number | null) {
  const { data } = useQuery<QuoteTokenInfo | null>({
    queryKey: ["quote-token", itemId],
    queryFn: async () => {
      if (!itemId) return null;
      const r = await fetch(`${API}/api/items/${itemId}/quote-token`);
      return r.ok ? r.json() : null;
    },
    enabled: !!itemId,
    refetchInterval: 30000,
  });
  return data ?? null;
}
import { Sheet, SheetContent, SheetHeader } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  CheckSquare, MessageSquare, Paperclip, Activity, Briefcase,
  Calendar, Plus, Trash2, Send, Clock, X, FileDown, CheckCircle2,
  Receipt, FileText, DollarSign, Loader2, MailCheck, FlaskConical, ExternalLink, Eye, Pencil,
  Bell, Check, ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { useUser } from "@clerk/react";
import { generateInvoicePdf, type InvoiceLineItem } from "@/lib/generateInvoicePdf";
import { fetchLogoDataUrl } from "@/lib/generateQuotePdf";

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "bg-red-100 text-red-700 border-red-200",
  high: "bg-orange-100 text-orange-700 border-orange-200",
  medium: "bg-amber-100 text-amber-700 border-amber-200",
  low: "bg-blue-100 text-blue-700 border-blue-200",
};

const ALL_TABS = [
  { id: "overview",       label: "Overview",       icon: Briefcase   },
  { id: "invoices",       label: "Invoices",       icon: Receipt     },
  { id: "subtasks",       label: "Subtasks",       icon: CheckSquare },
  { id: "comments",       label: "Comments",       icon: MessageSquare },
  { id: "attachments",    label: "Files",          icon: Paperclip   },
  { id: "reminders",      label: "Reminders",      icon: Bell        },
  { id: "activity",       label: "Activity",       icon: Activity    },
] as const;

type Tab = typeof ALL_TABS[number]["id"];

interface InvoiceRecord {
  id: number;
  invoiceNumber: string;
  status: string;
  issueDate: string | null;
  dueDate: string | null;
  subtotal: number | null;
  vatRate: number | null;
  vatAmount: number | null;
  total: number | null;
  lineItems: InvoiceLineItem[] | null;
  notes: string | null;
  paymentTerms: string | null;
  clientId: number | null;
  purchaseOrderNo: string | null;
  siteAddress: string | null;
  pdfPath: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  paidAt: string | null;
}

interface ModalLineItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
  included: boolean;
}

interface ItemDrawerProps {
  itemId: number | null;
  onClose: () => void;
  defaultTab?: Tab;
}

export function ItemDrawer({ itemId, onClose, defaultTab }: ItemDrawerProps) {
  const queryClient = useQueryClient();
  const { user } = useUser();
  const [, navigate] = useLocation();
  const [activeTab, setActiveTab] = useState<Tab>(defaultTab ?? "overview");
  const [showInvoicePreview, setShowInvoicePreview] = useState(false);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<number | null>(null);
  const [invoicePreviewSettings, setInvoicePreviewSettings] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    setActiveTab(defaultTab ?? "overview");
    setShowQuotePreview(false);
    setShowInvoicePreview(false);
    setPreviewInvoiceId(null);
    setInvoicePreviewSettings(null);
  }, [itemId, defaultTab]);

  // Fetch settings when invoice preview opens
  useEffect(() => {
    if (!showInvoicePreview || invoicePreviewSettings) return;
    fetch(`${API}/api/settings`, { credentials: "include" })
      .then(r => r.ok ? r.json() : null)
      .then(d => setInvoicePreviewSettings(d))
      .catch(() => {});
  }, [showInvoicePreview]);

  // Resizable drawer
  const [drawerWidth, setDrawerWidth] = useState(680);
  const dragState = useRef<{ startX: number; startWidth: number } | null>(null);
  const onDragMove = useCallback((e: MouseEvent) => {
    if (!dragState.current) return;
    const delta = dragState.current.startX - e.clientX;
    setDrawerWidth(Math.max(420, Math.min(window.innerWidth * 0.95, dragState.current.startWidth + delta)));
  }, []);
  const onDragEnd = useCallback(() => {
    dragState.current = null;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  }, []);
  useEffect(() => {
    document.addEventListener("mousemove", onDragMove);
    document.addEventListener("mouseup", onDragEnd);
    return () => {
      document.removeEventListener("mousemove", onDragMove);
      document.removeEventListener("mouseup", onDragEnd);
    };
  }, [onDragMove, onDragEnd]);
  function handleDragStart(e: React.MouseEvent) {
    dragState.current = { startX: e.clientX, startWidth: drawerWidth };
    document.body.style.cursor = "ew-resize";
    document.body.style.userSelect = "none";
    e.preventDefault();
  }

  // Quote preview tab data
  const [qPreview, setQPreview] = useState<{
    item: { title: string; siteAddress?: string | null; planningRef?: string | null; description?: string | null; notes?: string | null; valueGbp?: number | null; customFields?: Record<string, unknown> | null };
    client?: { name?: string; email?: string; address?: string } | null;
    services: Array<{ name: string; qty: number; unitPrice: number; lineTotal: number }>;
    settings?: { companyName?: string; defaultVatRate?: number; vatNumber?: string; defaultPaymentTerms?: string; logoUrl?: string } | null;
    proposedQuoteRef: string;
  } | null>(null);
  const [qPreviewLoading, setQPreviewLoading] = useState(false);
  const [showQuotePreview, setShowQuotePreview] = useState(false);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [sectionDraft, setSectionDraft] = useState("");
  const [faqDraft, setFaqDraft] = useState<{q: string; a: string}[]>([]);
  const [extraSecsDraft, setExtraSecsDraft] = useState<{title: string; content: string}[]>([]);
  const [previewWidth, setPreviewWidth] = useState(420);
  const previewDragRef = useRef<{ startX: number; startW: number } | null>(null);
  const [invoicePreviewWidth, setInvoicePreviewWidth] = useState(420);
  const invoicePreviewDragRef = useRef<{ startX: number; startW: number } | null>(null);
  useEffect(() => {
    if (!showQuotePreview || !itemId) return;
    setQPreviewLoading(true);
    setQPreview(null);
    fetch(`${API}/api/items/${itemId}/quote/preview-data`, { credentials: "include" })
      .then(r => r.ok ? r.json() : null)
      .then(d => { setQPreview(d); setQPreviewLoading(false); })
      .catch(() => setQPreviewLoading(false));
  }, [showQuotePreview, itemId]);

  const [newComment, setNewComment] = useState("");
  const [newSubtask, setNewSubtask] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: item, isLoading } = useGetItem(itemId!, {
    query: { enabled: !!itemId, queryKey: getGetItemQueryKey(itemId!) },
  });
  const { data: stages } = useListStages();
  const { data: clients } = useListClients();
  const createClient = useCreateClient();
  const [showNewClientInline, setShowNewClientInline] = useState(false);
  const [newClientForm, setNewClientForm] = useState({ name: "", company: "", email: "", phone: "", address: "" });
  const [savingNewClient, setSavingNewClient] = useState(false);
  const [localClientId, setLocalClientId] = useState<string>("");
  const [editingRefNumber, setEditingRefNumber] = useState(false);
  const [refNumberDraft, setRefNumberDraft] = useState("");
  const refNumberInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editingRefNumber) refNumberInputRef.current?.focus(); }, [editingRefNumber]);

  useEffect(() => {
    if (item?.clientId != null) setLocalClientId(String(item.clientId));
    else setLocalClientId("");
  }, [item?.clientId]);

  async function handleSaveNewClientInline() {
    if (!newClientForm.name.trim()) { toast.error("Client name is required"); return; }
    setSavingNewClient(true);
    try {
      const created = await createClient.mutateAsync({
        data: {
          name: newClientForm.name.trim(),
          company: newClientForm.company.trim() || null,
          email: newClientForm.email.trim() || null,
          phone: newClientForm.phone.trim() || null,
          address: newClientForm.address.trim() || null,
        },
      });
      queryClient.invalidateQueries({ queryKey: getListClientsQueryKey() });
      setLocalClientId(String(created.id));
      handleFieldChange("clientId", created.id);
      setShowNewClientInline(false);
      setNewClientForm({ name: "", company: "", email: "", phone: "", address: "" });
      toast.success(`Client "${created.name}" created and linked`);
    } catch {
      toast.error("Failed to create client");
    } finally {
      setSavingNewClient(false);
    }
  }
  const { data: teamMembers } = useListTeamMembers();
  const { data: subtasks } = useListSubtasks(itemId!, {
    query: { enabled: !!itemId, queryKey: getListSubtasksQueryKey(itemId!) },
  });
  const { data: comments } = useListComments(itemId!, {
    query: { enabled: !!itemId, queryKey: getListCommentsQueryKey(itemId!) },
  });
  const { data: attachments } = useListItemAttachments(itemId!, {
    query: { enabled: !!itemId, queryKey: getListItemAttachmentsQueryKey(itemId!) },
  });
  const { data: activity } = useListActivity({ itemId: String(itemId) }, {
    query: { enabled: !!itemId, queryKey: getListActivityQueryKey({ itemId: String(itemId) }) },
  });
  const { data: assignees } = useGetItemAssignees(itemId!, {
    query: { enabled: !!itemId, queryKey: getGetItemAssigneesQueryKey(itemId!) },
  });

  const quoteToken = useQuoteToken(itemId);

  // Invoice state — live via React Query
  const invoiceQueryKey = ["item-invoices", itemId];
  const { data: invoices = [], isLoading: invoicesLoading, refetch: refetchInvoices } = useQuery<InvoiceRecord[]>({
    queryKey: invoiceQueryKey,
    queryFn: async () => {
      const r = await fetch(`${API}/api/items/${itemId}/invoices`);
      if (!r.ok) throw new Error("Failed to fetch invoices");
      return r.json();
    },
    enabled: !!itemId,
  });
  const { data: appSettings } = useGetSettings();
  const [showRaiseModal, setShowRaiseModal] = useState(false);
  const [modalLineItems, setModalLineItems] = useState<ModalLineItem[]>([]);
  const [invoicePaymentTerms, setInvoicePaymentTerms] = useState("");
  const [invoiceIssueDate, setInvoiceIssueDate] = useState(new Date().toISOString().split("T")[0]);
  const [invoiceDueDate, setInvoiceDueDate] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().split("T")[0];
  });
  const [invoiceNotes, setInvoiceNotes] = useState("");
  const [invoiceVatRate, setInvoiceVatRate] = useState(20);
  const [invoiceBillToName, setInvoiceBillToName] = useState("");
  const [invoiceBillToCompany, setInvoiceBillToCompany] = useState("");
  const [invoiceBillToAddress, setInvoiceBillToAddress] = useState("");
  const [invoiceBillToEmail, setInvoiceBillToEmail] = useState("");
  const [invoiceBillToPhone, setInvoiceBillToPhone] = useState("");
  const [raisingInvoice, setRaisingInvoice] = useState(false);
  const [sendingInvoiceId, setSendingInvoiceId] = useState<number | null>(null);
  const [markingViewedId, setMarkingViewedId] = useState<number | null>(null);
  const [markingPaidId, setMarkingPaidId] = useState<number | null>(null);
  const [showMarkPaidModal, setShowMarkPaidModal] = useState(false);
  const [markPaidInvoiceId, setMarkPaidInvoiceId] = useState<number | null>(null);
  const [markPaidAmount, setMarkPaidAmount] = useState("");
  const [markPaidDate, setMarkPaidDate] = useState("");
  const [markPaidMethod, setMarkPaidMethod] = useState("");
  const [markPaidNotes, setMarkPaidNotes] = useState("");
  const [deletingInvoiceId, setDeletingInvoiceId] = useState<number | null>(null);
  const [showEditInvoiceModal, setShowEditInvoiceModal] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
  const [editInvIssueDate, setEditInvIssueDate] = useState("");
  const [editInvDueDate, setEditInvDueDate] = useState("");
  const [editInvVatRate, setEditInvVatRate] = useState(20);
  const [editInvNotes, setEditInvNotes] = useState("");
  const [editInvPaymentTerms, setEditInvPaymentTerms] = useState("");
  const [editInvPurchaseOrderNo, setEditInvPurchaseOrderNo] = useState("");
  const [editInvLineItems, setEditInvLineItems] = useState<ModalLineItem[]>([]);
  const [savingEditInvoice, setSavingEditInvoice] = useState(false);

  // Reminders state
  interface ReminderRow { id: number; title: string; dueAt: string; notes: string | null; completed: boolean; }
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [reminderForm, setReminderForm] = useState({ show: false, title: "", date: format(new Date(), "yyyy-MM-dd"), time: format(new Date(Date.now() + 3600000), "HH:mm"), notes: "" });
  const [savingReminder, setSavingReminder] = useState(false);

  useEffect(() => {
    if (!itemId || activeTab !== "reminders") return;
    fetch(`${API}/api/items/${itemId}/reminders`, { credentials: "include" })
      .then(r => r.ok ? r.json() : [])
      .then(setReminders)
      .catch(() => {});
  }, [itemId, activeTab]);

  const addReminder = async () => {
    if (!reminderForm.title.trim() || !reminderForm.date || !reminderForm.time || !itemId) return;
    setSavingReminder(true);
    try {
      const dueAt = new Date(`${reminderForm.date}T${reminderForm.time}`).toISOString();
      const r = await fetch(`${API}/api/reminders`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, title: reminderForm.title.trim(), dueAt, notes: reminderForm.notes || null }),
      });
      if (!r.ok) throw new Error();
      const row = await r.json();
      setReminders(rs => [...rs, row]);
      setReminderForm(f => ({ ...f, show: false, title: "", notes: "" }));
      toast.success("Reminder set");
    } catch { toast.error("Failed to set reminder"); }
    finally { setSavingReminder(false); }
  };

  const toggleReminderDone = async (id: number, completed: boolean) => {
    setReminders(rs => rs.map(r => r.id === id ? { ...r, completed } : r));
    await fetch(`${API}/api/reminders/${id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed }),
    });
  };

  const deleteReminder = async (id: number) => {
    setReminders(rs => rs.filter(r => r.id !== id));
    await fetch(`${API}/api/reminders/${id}`, { method: "DELETE", credentials: "include" });
  };

  // Perculator state
  const [sendingToPerco, setSendingToPerco] = useState(false);

  const updateItem = useUpdateItem();
  const moveItem = useMoveItem();
  const createSubtask = useCreateSubtask();
  const updateSubtask = useUpdateSubtask();
  const deleteSubtask = useDeleteSubtask();
  const createComment = useCreateComment();
  const deleteComment = useDeleteComment();
  const setAssignees = useSetItemAssignees();

  const invalidateItem = () => {
    queryClient.invalidateQueries({ queryKey: getGetItemQueryKey(itemId!) });
    queryClient.invalidateQueries({ queryKey: getListItemsQueryKey() });
  };

  async function handleFieldChange(field: string, value: string | number | null) {
    if (!itemId) return;
    try {
      if (field === "stageId") {
        await moveItem.mutateAsync({ id: itemId, data: { stageId: Number(value) } });
      } else {
        await updateItem.mutateAsync({ data: { [field]: value }, params: { id: itemId } });
      }
      invalidateItem();
    } catch {
      toast.error("Failed to update field");
    }
  }

  async function handleCustomFieldChange(key: string, value: string) {
    if (!itemId || !item) return;
    try {
      const current = (item.customFields as Record<string, unknown>) ?? {};
      await updateItem.mutateAsync({ data: { customFields: { ...current, [key]: value } }, params: { id: itemId } });
      invalidateItem();
    } catch {
      toast.error("Failed to update field");
    }
  }

  const refreshQPreview = () => {
    if (!itemId) return;
    setQPreviewLoading(true);
    setQPreview(null);
    fetch(`${API}/api/items/${itemId}/quote/preview-data`, { credentials: "include" })
      .then(r => r.ok ? r.json() : null)
      .then(d => { setQPreview(d); setQPreviewLoading(false); })
      .catch(() => setQPreviewLoading(false));
  };

  const saveSectionText = async (field: string, value: string) => {
    setEditingSection(null);
    await handleFieldChange(field, value || null);
    setTimeout(refreshQPreview, 400);
  };

  const saveSectionCf = async (key: string, value: unknown) => {
    if (!itemId) return;
    setEditingSection(null);
    try {
      const current = ((item?.customFields ?? qPreview?.item?.customFields ?? {}) as Record<string, unknown>);
      const res = await fetch(`${API}/api/items/${itemId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customFields: { ...current, [key]: value } }),
      });
      if (!res.ok) throw new Error("Failed to save");
      invalidateItem();
      setTimeout(refreshQPreview, 400);
    } catch {
      toast.error("Failed to update");
    }
  };

  async function handleAddSubtask() {
    if (!newSubtask.trim() || !itemId) return;
    try {
      await createSubtask.mutateAsync({ data: { title: newSubtask, itemId } });
      queryClient.invalidateQueries({ queryKey: getListSubtasksQueryKey(itemId) });
      setNewSubtask("");
    } catch {
      toast.error("Failed to add subtask");
    }
  }

  async function handleToggleSubtask(subtaskId: number, completed: boolean) {
    if (!itemId) return;
    try {
      await updateSubtask.mutateAsync({ data: { completed }, params: { id: subtaskId } });
      queryClient.invalidateQueries({ queryKey: getListSubtasksQueryKey(itemId) });
    } catch {
      toast.error("Failed to update subtask");
    }
  }

  async function handleDeleteSubtask(subtaskId: number) {
    if (!itemId) return;
    try {
      await deleteSubtask.mutateAsync({ params: { id: subtaskId } });
      queryClient.invalidateQueries({ queryKey: getListSubtasksQueryKey(itemId) });
    } catch {
      toast.error("Failed to delete subtask");
    }
  }

  async function handlePostComment() {
    if (!newComment.trim() || !itemId || !user) return;
    try {
      await createComment.mutateAsync({ id: itemId, data: { body: newComment, authorId: user.id } });
      queryClient.invalidateQueries({ queryKey: getListCommentsQueryKey(itemId) });
      setNewComment("");
    } catch {
      toast.error("Failed to post comment");
    }
  }

  async function handleToggleAssignee(memberId: string) {
    if (!itemId) return;
    const currentIds = assignees?.map(a => a.id) ?? [];
    const newIds = currentIds.includes(memberId)
      ? currentIds.filter(id => id !== memberId)
      : [...currentIds, memberId];
    try {
      await setAssignees.mutateAsync({ data: { userIds: newIds }, params: { id: itemId } });
      queryClient.invalidateQueries({ queryKey: getGetItemAssigneesQueryKey(itemId) });
      invalidateItem();
    } catch {
      toast.error("Failed to update assignees");
    }
  }

  // Perculator — call directly from browser (bypasses Replit replshield)
  async function handleSendToPerco() {
    if (!itemId || !item) return;
    setSendingToPerco(true);
    try {
      const perculatorUrl = import.meta.env.VITE_PERCULATOR_WEBHOOK_URL as string | undefined;
      const perculatorKey = import.meta.env.VITE_PERCULATOR_API_KEY as string | undefined;
      if (!perculatorUrl || !perculatorKey) throw new Error("Perculator is not configured — check VITE_PERCULATOR_WEBHOOK_URL and VITE_PERCULATOR_API_KEY.");

      // Build payload from current item + linked client
      const clientRecord = clients?.find(c => c.id === item.clientId);
      const payload = {
        clientName: clientRecord?.name ?? item.title,
        siteAddress: item.siteAddress ?? "",
        clientEmail: clientRecord?.email ?? null,
        clientPhone: clientRecord?.phone ?? null,
        clientCompany: clientRecord?.company ?? null,
        notes: item.description ?? null,
        numPits: (item.customFields as Record<string,unknown>)?.numPits ?? null,
        pitType: (item.customFields as Record<string,unknown>)?.pitType ?? null,
      };

      const r = await fetch(perculatorUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${perculatorKey}`,
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify(payload),
      });

      if (!r.ok) {
        const text = await r.text().catch(() => "");
        throw new Error(`Perculator responded with ${r.status}: ${text}`);
      }

      const data = await r.json() as { ref: string; quoteId: string; message: string };

      // Save the ref back to our backend
      await fetch(`${API}/api/items/${itemId}/perculator-ref`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ref: data.ref, quoteId: data.quoteId }),
      });

      toast.success(`Sent to Perculator — ref ${data.ref}`);
      invalidateItem();
      queryClient.invalidateQueries({ queryKey: getListActivityQueryKey({ itemId: String(itemId) }) });
    } catch (e: unknown) {
      console.error("[Perculator] send failed:", e);
      const msg = e instanceof Error ? e.message : String(e);
      // CORS errors come through as "Failed to fetch" — give a helpful message
      if (msg.toLowerCase().includes("failed to fetch") || msg.toLowerCase().includes("networkerror")) {
        toast.error("CORS error — the Perculator app must allow cross-origin requests. Ask the Perculator developer to add CORS headers to their /api/inbound/project route.");
      } else {
        toast.error(`Perculator: ${msg}`);
      }
    } finally {
      setSendingToPerco(false);
    }
  }


  // Open raise invoice modal: pre-populate from item services + linked client
  function openEditInvoiceModal(inv: InvoiceRecord) {
    setEditingInvoice(inv);
    setEditInvIssueDate(inv.issueDate ? inv.issueDate.toString().split("T")[0] : new Date().toISOString().split("T")[0]);
    setEditInvDueDate(inv.dueDate ? inv.dueDate.toString().split("T")[0] : "");
    setEditInvVatRate(inv.vatRate ?? 20);
    setEditInvNotes(inv.notes ?? "");
    setEditInvPaymentTerms(inv.paymentTerms ?? "");
    setEditInvPurchaseOrderNo(inv.purchaseOrderNo ?? "");
    const existing = (inv.lineItems as Array<{ description?: string; subDescription?: string; qty?: number; unitPrice?: number }> | null) ?? [];
    setEditInvLineItems(
      existing.length > 0
        ? existing.map((li, i) => ({ id: String(i), description: li.description ?? "", qty: Number(li.qty ?? 1), unitPrice: Number(li.unitPrice ?? 0), included: true }))
        : [{ id: "0", description: "", qty: 1, unitPrice: 0, included: true }]
    );
    setShowEditInvoiceModal(true);
  }

  async function handleSaveEditedInvoice() {
    if (!editingInvoice) return;
    setSavingEditInvoice(true);
    try {
      const lines = editInvLineItems.filter(li => li.included && li.description.trim());
      const r = await fetch(`${API}/api/invoices/${editingInvoice.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issueDate: editInvIssueDate || null,
          dueDate: editInvDueDate || null,
          vatRate: editInvVatRate,
          notes: editInvNotes || null,
          paymentTerms: editInvPaymentTerms || null,
          purchaseOrderNo: editInvPurchaseOrderNo || null,
          lineItems: lines.map(li => ({ description: li.description, qty: li.qty, unitPrice: li.unitPrice, lineTotal: li.qty * li.unitPrice })),
        }),
      });
      if (!r.ok) throw new Error("Failed to update invoice");
      toast.success("Invoice updated");
      setShowEditInvoiceModal(false);
      refetchInvoices();
    } catch {
      toast.error("Failed to update invoice");
    } finally {
      setSavingEditInvoice(false);
    }
  }

  async function openRaiseModal() {
    if (!itemId) return;
    try {
      const r = await fetch(`${API}/api/items/${itemId}/services`, { credentials: "include" });
      const services = (r.ok ? await r.json() : []) as Array<{ serviceName?: string; name?: string; qty?: string | number | null; unitPrice?: string | number | null }>;
      setModalLineItems(
        services.length > 0
          ? services.map((s, i) => ({
              id: String(i),
              description: s.serviceName ?? s.name ?? "",
              qty: Number(s.qty) || 1,
              unitPrice: Number(s.unitPrice) || 0,
              included: true,
            }))
          : [{ id: "0", description: "", qty: 1, unitPrice: 0, included: true }]
      );
    } catch {
      setModalLineItems([{ id: "0", description: "", qty: 1, unitPrice: 0, included: true }]);
    }

    // Pre-fill client details from the linked client record
    const linkedClient = item?.clientId ? clients?.find(c => c.id === item.clientId) : null;
    const cf = item?.customFields as Record<string, unknown> | undefined;
    setInvoiceBillToName(linkedClient?.name ?? (cf?.contactName as string) ?? "");
    setInvoiceBillToCompany((linkedClient as unknown as Record<string, string>)?.company ?? (cf?.contactCompany as string) ?? "");
    setInvoiceBillToAddress(linkedClient?.address ?? "");
    setInvoiceBillToEmail(linkedClient?.email ?? (cf?.contactEmail as string) ?? "");
    setInvoiceBillToPhone(linkedClient?.phone ?? (cf?.contactPhone as string) ?? "");

    setInvoiceIssueDate(new Date().toISOString().split("T")[0]);
    const due = new Date(); due.setDate(due.getDate() + 30);
    setInvoiceDueDate(due.toISOString().split("T")[0]);
    setInvoiceNotes("");
    setInvoicePaymentTerms((appSettings as any)?.defaultPaymentTerms ?? "");
    setInvoiceVatRate((appSettings as any)?.defaultVatRate ?? 20);
    setShowRaiseModal(true);
  }

  async function handleCreateInvoice() {
    if (!itemId) return;
    const lines = modalLineItems.filter(li => li.included && li.description.trim());
    if (lines.length === 0) { toast.error("Add at least one line item"); return; }
    setRaisingInvoice(true);
    try {
      const resp = await fetch(`${API}/api/invoices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId,
          lineItems: lines.map(li => ({ description: li.description, qty: li.qty, unitPrice: li.unitPrice, lineTotal: li.qty * li.unitPrice })),
          notes: invoiceNotes,
          issueDate: invoiceIssueDate,
          dueDate: invoiceDueDate,
          vatRate: invoiceVatRate,
          paymentTerms: invoicePaymentTerms || null,
          billTo: {
            name: invoiceBillToName.trim() || undefined,
            company: invoiceBillToCompany.trim() || undefined,
            address: invoiceBillToAddress.trim() || undefined,
            email: invoiceBillToEmail.trim() || undefined,
            phone: invoiceBillToPhone.trim() || undefined,
          },
        }),
      });
      if (!resp.ok) throw new Error("Failed");
      toast.success("Invoice created");
      setShowRaiseModal(false);
      refetchInvoices();
    } catch { toast.error("Failed to create invoice"); }
    setRaisingInvoice(false);
  }

  async function buildInvoicePdf(invoice: InvoiceRecord) {
    const [settingsResp] = await Promise.all([fetch(`${API}/api/settings`)]);
    const settings = await settingsResp.json();
    const client = clients?.find(c => c.id === invoice.clientId);
    let logoDataUrl: string | undefined;
    if (settings.logoUrl) logoDataUrl = await fetchLogoDataUrl(settings.logoUrl, API);
    return generateInvoicePdf({
      invoiceNumber: invoice.invoiceNumber,
      issueDate: invoice.issueDate ?? undefined,
      dueDate: invoice.dueDate ?? undefined,
      clientName: client?.name,
      clientCompany: (client as unknown as Record<string, string>)?.company ?? undefined,
      clientEmail: client?.email ?? undefined,
      clientAddress: client?.address ?? undefined,
      projectTitle: item?.title,
      siteAddress: invoice.siteAddress ?? item?.siteAddress ?? undefined,
      purchaseOrderNo: invoice.purchaseOrderNo ?? undefined,
      lineItems: invoice.lineItems ?? [],
      subtotal: invoice.subtotal ?? 0,
      vatAmount: invoice.vatAmount ?? 0,
      total: invoice.total ?? 0,
      vatRate: invoice.vatRate ?? 20,
      notes: invoice.notes ?? undefined,
      paymentTerms: invoice.paymentTerms ?? undefined,
      companyName: settings.companyName,
      tagline: (settings as Record<string,string>).tagline ?? undefined,
      legalEntityName: (settings as Record<string,string>).legalEntityName ?? undefined,
      companyAddress: settings.address,
      companyPhone: settings.phone,
      companyEmail: settings.email,
      companyWebsite: settings.website,
      vatNumber: settings.vatNumber,
      bankDetails: settings.bankDetails,
      logoDataUrl,
    });
  }

  async function handleDownloadInvoice(invoice: InvoiceRecord) {
    try {
      const pdf = await buildInvoicePdf(invoice);
      pdf.save(`Invoice-${invoice.invoiceNumber}.pdf`);
    } catch { toast.error("Failed to generate PDF"); }
  }

  async function handleSendInvoice(invoice: InvoiceRecord) {
    setSendingInvoiceId(invoice.id);
    try {
      const pdf = await buildInvoicePdf(invoice);
      const arr = pdf.output("arraybuffer");
      const bytes = new Uint8Array(arr);
      let binary = "";
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      const pdfBase64 = btoa(binary);

      const sendResp = await fetch(`${API}/api/invoices/${invoice.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdfBase64 }),
        credentials: "include",
      });
      if (!sendResp.ok) { const e = await sendResp.json().catch(() => ({})); throw new Error(e.error ?? "Send failed"); }

      toast.success("Invoice sent to client");
      refetchInvoices();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to send invoice");
    }
    setSendingInvoiceId(null);
  }

  async function handleMarkViewed(invoiceId: number) {
    if (markingViewedId) return;
    setMarkingViewedId(invoiceId);
    try {
      const r = await fetch(`${API}/api/invoices/${invoiceId}/mark-viewed`, { method: "PATCH", credentials: "include" });
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error ?? "Failed"); }
      toast.success("Invoice marked as viewed");
      refetchInvoices();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to mark as viewed"); }
    finally { setMarkingViewedId(null); }
  }

  function openMarkPaidModal(invoiceId: number) {
    const inv = invoices?.find((i: InvoiceRecord) => i.id === invoiceId);
    setMarkPaidInvoiceId(invoiceId);
    setMarkPaidDate(new Date().toISOString().slice(0, 10));
    setMarkPaidMethod("");
    setMarkPaidNotes("");
    setMarkPaidAmount(inv ? Number(inv.total ?? 0).toFixed(2) : "");
    setShowMarkPaidModal(true);
  }

  async function handleMarkPaid() {
    if (!markPaidInvoiceId || markingPaidId) return;
    const amt = parseFloat(markPaidAmount);
    if (!amt || amt <= 0) { toast.error("Please enter a valid amount"); return; }
    setMarkingPaidId(markPaidInvoiceId);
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
      const data = await r.json() as { remaining: number };
      toast.success(data.remaining > 0 ? `Payment recorded — £${data.remaining.toFixed(2)} remaining` : "Invoice fully paid");
      setShowMarkPaidModal(false);
      refetchInvoices();
    } catch { toast.error("Failed to record payment"); }
    finally { setMarkingPaidId(null); }
  }

  async function handleDeleteInvoice(invoiceId: number) {
    if (!confirm("Delete this invoice? This cannot be undone.")) return;
    if (deletingInvoiceId) return;
    setDeletingInvoiceId(invoiceId);
    try {
      await fetch(`${API}/api/invoices/${invoiceId}`, { method: "DELETE" });
      toast.success("Invoice deleted");
      refetchInvoices();
    } catch { toast.error("Failed to delete invoice"); }
    finally { setDeletingInvoiceId(null); }
  }

  const completedSubtasks = subtasks?.filter(s => s.completed).length ?? 0;
  const totalSubtasks = subtasks?.length ?? 0;
  const progressPct = totalSubtasks > 0 ? (completedSubtasks / totalSubtasks) * 100 : 0;

  const isApprovedKickoff = stages?.find(s => s.id === item?.stageId)?.name?.toLowerCase().includes("kickoff");
  const isCompleted = stages?.find(s => s.id === item?.stageId)?.name?.toLowerCase().includes("complet");

  const hasPercolationService = (item?.serviceNames ?? []).some((n: string) => /percolat/i.test(n));
  const perculatorRef = (item?.customFields as Record<string, unknown> | null)?.perculatorRef as string | undefined;

  return (
    <>
    <Sheet open={!!itemId} onOpenChange={open => !open && onClose()}>
      <SheetContent style={{ width: drawerWidth, maxWidth: "95vw" }} className="p-0 flex flex-col gap-0 overflow-hidden">
        {/* Drag-to-resize handle */}
        <div
          className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize z-50 hover:bg-red-300/50 transition-colors"
          onMouseDown={handleDragStart}
        />
        {isLoading ? (
          <div className="flex items-center justify-center h-64 text-slate-400">Loading...</div>
        ) : item ? (
          <>
            {/* Header */}
            <div className="px-6 pt-6 pb-4 border-b border-slate-200 bg-white">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex-1 min-w-0">
                  <div className="mb-1">
                    {editingRefNumber ? (
                      <input
                        ref={refNumberInputRef}
                        className="text-xs font-mono font-semibold text-slate-600 bg-white border border-red-400 rounded px-2 py-0.5 tracking-wide focus:outline-none min-w-[130px]"
                        value={refNumberDraft}
                        onChange={e => setRefNumberDraft(e.target.value)}
                        onBlur={() => { handleFieldChange("refNumber", refNumberDraft.trim() || null); setEditingRefNumber(false); }}
                        onKeyDown={e => {
                          if (e.key === "Enter") { handleFieldChange("refNumber", refNumberDraft.trim() || null); setEditingRefNumber(false); }
                          if (e.key === "Escape") setEditingRefNumber(false);
                        }}
                        placeholder="Ref number..."
                      />
                    ) : (item as any).refNumber ? (
                      <button
                        className="text-xs font-mono font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded tracking-wide transition-colors"
                        onClick={() => { setRefNumberDraft((item as any).refNumber ?? ""); setEditingRefNumber(true); }}
                        title="Click to edit ref number"
                      >
                        {(item as any).refNumber}
                      </button>
                    ) : (
                      <button
                        className="text-xs text-slate-400 hover:text-slate-600 px-1 py-0.5 rounded transition-colors"
                        onClick={() => { setRefNumberDraft(""); setEditingRefNumber(true); }}
                      >
                        + Add ref number
                      </button>
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 leading-tight">{item.title}</h2>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {item.stageName && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.stageColor ?? "#6B7280" }} />
                    {item.stageName}
                  </span>
                )}
                {item.priority && (
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${PRIORITY_COLORS[item.priority] ?? PRIORITY_COLORS.medium}`}>
                    {item.priority.charAt(0).toUpperCase() + item.priority.slice(1)}
                  </span>
                )}
                {item.valueGbp != null && (item as any).boardType !== "quotes" && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-100">
                    £{Number(item.valueGbp).toLocaleString("en-GB")}
                  </span>
                )}
                {(item as any).sourceRefNumber && (
                  <button
                    onClick={() => { onClose(); navigate(`/enquiries?openRef=${encodeURIComponent((item as any).sourceRefNumber)}`); }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-100 hover:bg-purple-100 hover:border-purple-200 transition-colors cursor-pointer"
                    title="Open source enquiry"
                  >
                    ↗ From {(item as any).sourceRefNumber}
                  </button>
                )}
                {totalSubtasks > 0 && (
                  <span className="text-xs text-slate-500">{completedSubtasks}/{totalSubtasks} tasks</span>
                )}
              </div>
              {totalSubtasks > 0 && <Progress value={progressPct} className="h-1.5 mt-3" />}

              {/* Smart banners */}
              {isApprovedKickoff && (
                <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded-md text-sm text-green-800 flex items-center gap-2">
                  <Calendar className="h-4 w-4 flex-shrink-0" />
                  <span>Project approved — schedule a kickoff appointment to get started.</span>
                </div>
              )}
              {isCompleted && (
                <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-md text-sm text-blue-800 flex items-center gap-2">
                  <Briefcase className="h-4 w-4 flex-shrink-0" />
                  <span>Project completed — ready to create an invoice for this project.</span>
                </div>
              )}
              {hasPercolationService && !["enquiries", "quotes"].includes((item as any).boardType ?? "") && (
                <div className={`mt-3 p-3 rounded-md border text-sm flex items-center justify-between gap-3 ${perculatorRef ? "bg-purple-50 border-purple-200 text-purple-800" : "bg-amber-50 border-amber-200 text-amber-800"}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <FlaskConical className="h-4 w-4 flex-shrink-0" />
                    {perculatorRef
                      ? <span>Sent to Perculator — ref <strong>{perculatorRef}</strong></span>
                      : <span>Percolation test service detected — push to Perculator to book.</span>
                    }
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className={`flex-shrink-0 h-7 px-2.5 text-xs font-medium ${perculatorRef ? "border-purple-300 text-purple-700 hover:bg-purple-100" : "border-amber-300 text-amber-800 hover:bg-amber-100"}`}
                    onClick={handleSendToPerco}
                    disabled={sendingToPerco}
                  >
                    {sendingToPerco
                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      : <><Send className="h-3.5 w-3.5 mr-1" />{perculatorRef ? "Resend" : "Send to Perco"}</>
                    }
                  </Button>
                </div>
              )}
            </div>

            {/* Tabs */}
            {(() => {
              const bt = (item as any).boardType ?? "";
              const visibleTabs = ALL_TABS.filter(t => {
                if ((t.id === "invoices" || t.id === "subtasks") && (bt === "enquiries" || bt === "quotes")) return false;
                return true;
              });
              return (
                <div className="flex items-center border-b border-slate-200 bg-white px-6">
                  <div className="flex flex-1 overflow-x-auto">
                    {visibleTabs.map(tab => {
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.id}
                          onClick={() => setActiveTab(tab.id)}
                          className={`flex items-center gap-2 px-3 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap -mb-px ${activeTab === tab.id ? "border-red-600 text-red-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}
                        >
                          <Icon className="h-4 w-4" />
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                  {bt === "quotes" && (
                    <button
                      onClick={() => setShowQuotePreview(v => !v)}
                      title={showQuotePreview ? "Hide quote preview" : "Show quote preview"}
                      className={`flex items-center gap-1.5 ml-3 px-2.5 py-1.5 rounded text-xs font-medium transition-colors flex-shrink-0 ${showQuotePreview ? "bg-red-600 text-white" : "text-slate-500 hover:text-slate-700 hover:bg-slate-100 border border-slate-200"}`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Tab Content */}
            <div className={`flex-1 flex ${(activeTab === "overview" && showQuotePreview) || (activeTab === "invoices" && showInvoicePreview) ? "flex-row overflow-hidden" : "overflow-y-auto"}`}>
              <div className={(activeTab === "overview" && showQuotePreview) || (activeTab === "invoices" && showInvoicePreview) ? "flex-1 overflow-y-auto p-6 border-r border-slate-200" : "flex-1 p-6"}>
              {activeTab === "overview" && (
                <div className="grid gap-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Stage</label>
                      <Select value={String(item.stageId)} onValueChange={v => handleFieldChange("stageId", Number(v))}>
                        <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>{stages?.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Priority</label>
                      <Select
                        value={item.priority ?? "__none__"}
                        onValueChange={v => handleFieldChange("priority", v === "__none__" ? null : v)}
                      >
                        <SelectTrigger className="h-9"><SelectValue placeholder="No priority" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">No priority</SelectItem>
                          <SelectItem value="urgent">Urgent</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                          <SelectItem value="medium">Medium</SelectItem>
                          <SelectItem value="low">Low</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {/* Client details */}
                    {(item as any).boardType === "enquiries" || (item as any).boardType === "quotes" ? (
                      <div className="col-span-2 grid gap-3">
                        <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Contact Details</label>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="grid gap-1">
                            <label className="text-[10px] text-slate-400 uppercase tracking-wide">Name</label>
                            <Input key={`cn-${itemId}`} className="h-8 text-sm" defaultValue={((item.customFields as Record<string,unknown>)?.contactName as string) ?? ""} onBlur={e => handleCustomFieldChange("contactName", e.target.value)} placeholder="Contact name" />
                          </div>
                          <div className="grid gap-1">
                            <label className="text-[10px] text-slate-400 uppercase tracking-wide">Company</label>
                            <Input key={`cc-${itemId}`} className="h-8 text-sm" defaultValue={((item.customFields as Record<string,unknown>)?.contactCompany as string) ?? ""} onBlur={e => handleCustomFieldChange("contactCompany", e.target.value)} placeholder="Company name" />
                          </div>
                          <div className="grid gap-1">
                            <label className="text-[10px] text-slate-400 uppercase tracking-wide">Email</label>
                            <Input key={`ce-${itemId}`} className="h-8 text-sm" type="email" defaultValue={((item.customFields as Record<string,unknown>)?.contactEmail as string) ?? ""} onBlur={e => handleCustomFieldChange("contactEmail", e.target.value)} placeholder="email@example.com" />
                          </div>
                          <div className="grid gap-1">
                            <label className="text-[10px] text-slate-400 uppercase tracking-wide">Phone</label>
                            <Input key={`cp-${itemId}`} className="h-8 text-sm" type="tel" defaultValue={((item.customFields as Record<string,unknown>)?.contactPhone as string) ?? ""} onBlur={e => handleCustomFieldChange("contactPhone", e.target.value)} placeholder="+44..." />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-1.5">
                        <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Client</label>
                        {(() => {
                          const contactName = !item.clientId
                            ? (((item as any).customFields as Record<string, unknown> | null)?.contactName as string | undefined)
                            : undefined;
                          const selectValue = localClientId !== "" ? localClientId : contactName ? "__contact__" : "";
                          return (
                            <>
                              <Select
                                value={selectValue}
                                onValueChange={v => {
                                  if (v === "__contact__") return;
                                  if (v === "__create__") { setShowNewClientInline(true); return; }
                                  setShowNewClientInline(false);
                                  setLocalClientId(v);
                                  handleFieldChange("clientId", v ? Number(v) : null);
                                }}
                              >
                                <SelectTrigger className="h-9"><SelectValue placeholder="No client" /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="">None</SelectItem>
                                  {contactName && (<SelectItem value="__contact__">{contactName}</SelectItem>)}
                                  {clients?.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                                  <div className="border-t border-slate-100 mt-1 pt-1">
                                    <SelectItem value="__create__" className="text-red-700 font-medium">
                                      <span className="flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" />Create new client…</span>
                                    </SelectItem>
                                  </div>
                                </SelectContent>
                              </Select>
                              {showNewClientInline && (
                                <div className="mt-1 rounded-lg border border-red-200 bg-red-50 p-3 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <p className="text-xs font-semibold text-red-800">New Client</p>
                                    <button onClick={() => { setShowNewClientInline(false); setNewClientForm({ name: "", company: "", email: "", phone: "", address: "" }); }} className="text-slate-400 hover:text-slate-600"><X className="h-3.5 w-3.5" /></button>
                                  </div>
                                  <Input className="h-7 text-sm bg-white" placeholder="Name *" value={newClientForm.name} onChange={e => setNewClientForm(f => ({ ...f, name: e.target.value }))} />
                                  <Input className="h-7 text-sm bg-white" placeholder="Company" value={newClientForm.company} onChange={e => setNewClientForm(f => ({ ...f, company: e.target.value }))} />
                                  <Input className="h-7 text-sm bg-white" placeholder="Email" type="email" value={newClientForm.email} onChange={e => setNewClientForm(f => ({ ...f, email: e.target.value }))} />
                                  <Input className="h-7 text-sm bg-white" placeholder="Phone" value={newClientForm.phone} onChange={e => setNewClientForm(f => ({ ...f, phone: e.target.value }))} />
                                  <Input className="h-7 text-sm bg-white" placeholder="Address" value={newClientForm.address} onChange={e => setNewClientForm(f => ({ ...f, address: e.target.value }))} />
                                  <Button size="sm" className="w-full h-7 bg-red-700 hover:bg-red-800 text-xs" onClick={handleSaveNewClientInline} disabled={savingNewClient}>
                                    {savingNewClient ? <><Loader2 className="h-3 w-3 mr-1 animate-spin" />Saving…</> : "Save & Link Client"}
                                  </Button>
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    )}
                    {(item as any).boardType !== "quotes" && (
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Value (£)</label>
                      <Input
                        type="number"
                        className="h-9"
                        defaultValue={item.valueGbp ?? ""}
                        onBlur={e => handleFieldChange("valueGbp", e.target.value || null)}
                      />
                    </div>
                    )}
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Due Date</label>
                      <Input type="date" className="h-9" defaultValue={item.dueDate ?? ""} onBlur={e => handleFieldChange("dueDate", e.target.value || null)} />
                    </div>
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Target Submission</label>
                      <Input type="date" className="h-9" defaultValue={item.targetSubmissionDate ?? ""} onBlur={e => handleFieldChange("targetSubmissionDate", e.target.value || null)} />
                    </div>
                  </div>

                  {(item as any).boardType !== "quotes" && (
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Description</label>
                      <Textarea
                        rows={3}
                        defaultValue={item.description ?? ""}
                        onBlur={e => handleFieldChange("description", e.target.value)}
                        placeholder="Project description..."
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Site Address</label>
                      <Input className="h-9" defaultValue={item.siteAddress ?? ""} onBlur={e => handleFieldChange("siteAddress", e.target.value || null)} />
                    </div>
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Planning Ref</label>
                      <Input className="h-9" defaultValue={item.planningRef ?? ""} onBlur={e => handleFieldChange("planningRef", e.target.value || null)} />
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Notes</label>
                    <Textarea rows={2} defaultValue={item.notes ?? ""} onBlur={e => handleFieldChange("notes", e.target.value)} placeholder="Internal notes..." />
                  </div>

                  {/* Quote Viewed */}
                  {quoteToken && quoteToken.status === "viewed" && (
                    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                      <div className="flex items-center gap-2">
                        <MailCheck className="h-4 w-4 text-blue-600 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-blue-800">Fee Proposal Viewed</p>
                          {quoteToken.viewedAt && (
                            <p className="text-xs text-blue-600">
                              Client opened the link · {format(new Date(quoteToken.viewedAt), "dd MMM yyyy 'at' HH:mm")}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Signed Document */}
                  {quoteToken && quoteToken.status === "signed" && (
                    <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="h-4 w-4 text-green-600 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-green-800">Signed Fee Proposal</p>
                            {quoteToken.signedAt && (
                              <p className="text-xs text-green-600">
                                Signed by {quoteToken.signedByName ?? "client"} · {format(new Date(quoteToken.signedAt), "dd MMM yyyy")}
                              </p>
                            )}
                          </div>
                        </div>
                        {quoteToken.signedPdfPath ? (
                          <a
                            href={`${API}/api/storage${quoteToken.signedPdfPath}`}
                            download={`${quoteToken.quoteRef ?? "quote"}-signed.pdf`}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-green-700 hover:bg-green-800 text-white text-xs font-medium transition-colors flex-shrink-0"
                          >
                            <FileDown className="h-3.5 w-3.5" />
                            Download
                          </a>
                        ) : (
                          <span className="text-xs text-green-600 italic flex-shrink-0">PDF not yet stored</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Assignees — hidden for enquiries/quotes */}
                  {!["enquiries", "quotes"].includes((item as any).boardType ?? "") && <div className="grid gap-2">
                    <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Assignees</label>
                    <div className="flex flex-wrap gap-2">
                      {teamMembers?.map(member => {
                        const assigned = assignees?.some(a => a.id === member.id);
                        return (
                          <button
                            key={member.id}
                            onClick={() => handleToggleAssignee(member.id)}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm border transition-all ${assigned ? "bg-red-50 border-red-300 text-red-800" : "bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300"}`}
                          >
                            <Avatar className="h-5 w-5">
                              <AvatarImage src={member.avatarUrl ?? undefined} />
                              <AvatarFallback className="text-[10px]">{member.name[0]}</AvatarFallback>
                            </Avatar>
                            {member.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>}

                  {/* Perculator — hidden for enquiries/quotes */}
                  {!["enquiries", "quotes"].includes((item as any).boardType ?? "") && <div className={`rounded-lg border p-4 ${perculatorRef ? "bg-green-50 border-green-200" : "bg-slate-50 border-slate-200"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <FlaskConical className={`h-4 w-4 mt-0.5 flex-shrink-0 ${perculatorRef ? "text-green-600" : "text-slate-500"}`} />
                        <div className="min-w-0">
                          <p className={`text-sm font-medium ${perculatorRef ? "text-green-800" : "text-slate-700"}`}>
                            Percolation Test / Perculator
                          </p>
                          {perculatorRef ? (
                            <div className="mt-1 space-y-0.5">
                              <p className="text-xs text-green-700 font-medium flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Pushed to Perculator — ref <strong>{perculatorRef}</strong>
                              </p>
                              <p className="text-xs text-green-600">Percolation test booked. Use Resend to push updated details.</p>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500 mt-0.5">
                              Push this project to the Perculator booking app. Automatically triggered when project is moved to Kickoff if a percolation test service is attached.
                            </p>
                          )}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={perculatorRef ? "outline" : "default"}
                        className={`flex-shrink-0 h-8 px-3 text-xs font-medium whitespace-nowrap ${perculatorRef ? "border-green-300 text-green-700 hover:bg-green-100 bg-white" : "bg-slate-700 hover:bg-slate-800 text-white"}`}
                        onClick={handleSendToPerco}
                        disabled={sendingToPerco}
                      >
                        {sendingToPerco
                          ? <><Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />Sending…</>
                          : perculatorRef
                            ? <><Send className="h-3.5 w-3.5 mr-1.5" />Resend</>
                            : <><Send className="h-3.5 w-3.5 mr-1.5" />Send to Perco</>
                        }
                      </Button>
                    </div>
                  </div>}
                </div>
              )}

              {activeTab === "subtasks" && (
                <div className="grid gap-4">
                  {totalSubtasks > 0 && (
                    <div className="flex items-center gap-2">
                      <Progress value={progressPct} className="flex-1 h-2" />
                      <span className="text-sm text-slate-500 whitespace-nowrap">{completedSubtasks}/{totalSubtasks}</span>
                    </div>
                  )}
                  <div className="space-y-2">
                    {subtasks?.map(subtask => (
                      <div key={subtask.id} className="flex items-start gap-3 p-3 rounded-md hover:bg-slate-50 border border-transparent hover:border-slate-200 group">
                        <Checkbox
                          checked={subtask.completed}
                          onCheckedChange={checked => handleToggleSubtask(subtask.id, !!checked)}
                          className="mt-0.5"
                        />
                        <span className={`flex-1 text-sm ${subtask.completed ? "line-through text-slate-400" : "text-slate-800"}`}>{subtask.title}</span>
                        {subtask.dueDate && (
                          <span className="text-xs text-slate-400 flex items-center gap-1"><Clock className="h-3 w-3" />{format(new Date(subtask.dueDate), "dd MMM")}</span>
                        )}
                        <button onClick={() => handleDeleteSubtask(subtask.id)} className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-all">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add subtask..."
                      value={newSubtask}
                      onChange={e => setNewSubtask(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && handleAddSubtask()}
                      data-testid="input-new-subtask"
                    />
                    <Button variant="outline" onClick={handleAddSubtask} disabled={!newSubtask.trim()}>Add</Button>
                  </div>
                </div>
              )}

              {activeTab === "comments" && (
                <div className="flex flex-col gap-4 h-full">
                  <div className="flex-1 space-y-4">
                    {comments?.length === 0 && (
                      <div className="text-center py-8 text-slate-400">
                        <MessageSquare className="h-8 w-8 mx-auto mb-2" />
                        <p className="text-sm">No comments yet</p>
                      </div>
                    )}
                    {comments?.map(comment => (
                      <div key={comment.id} className="flex gap-3 group">
                        <Avatar className="h-8 w-8 flex-shrink-0">
                          <AvatarImage src={comment.authorAvatar ?? undefined} />
                          <AvatarFallback className="text-xs">{(comment.authorName ?? "?")[0]}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2 mb-1">
                            <span className="text-sm font-medium text-slate-900">{comment.authorName ?? "Unknown"}</span>
                            <span className="text-xs text-slate-400">{format(new Date(comment.createdAt), "dd MMM, h:mm a")}</span>
                          </div>
                          <p className="text-sm text-slate-700 whitespace-pre-wrap">{comment.body}</p>
                        </div>
                        <button
                          onClick={async () => {
                            await deleteComment.mutateAsync({ params: { id: comment.id } });
                            queryClient.invalidateQueries({ queryKey: getListCommentsQueryKey(itemId!) });
                          }}
                          className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-all flex-shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-3 border-t border-slate-200">
                    <Input
                      placeholder="Write a comment..."
                      value={newComment}
                      onChange={e => setNewComment(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && !e.shiftKey && handlePostComment()}
                      data-testid="input-new-comment"
                    />
                    <Button variant="outline" size="icon" onClick={handlePostComment} disabled={!newComment.trim()}>
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {activeTab === "attachments" && (
                <div className="grid gap-4">
                  {(() => {
                    const enquiryFiles = (() => {
                      const raw = (item?.customFields as Record<string, unknown>)?.["Incoming Files"];
                      if (Array.isArray(raw)) return raw as { name: string; objectPath: string }[];
                      return [];
                    })();
                    const hasAny = (attachments?.length ?? 0) > 0 || enquiryFiles.length > 0;
                    if (!hasAny) {
                      return (
                        <div className="text-center py-10 text-slate-400">
                          <Paperclip className="h-8 w-8 mx-auto mb-2" />
                          <p className="text-sm">No files attached</p>
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-2">
                        {enquiryFiles.length > 0 && (
                          <>
                            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">From enquiry form</p>
                            {enquiryFiles.map((f, i) => (
                              <a
                                key={i}
                                href={`${API}/api/storage${f.objectPath}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-3 p-3 rounded-md border border-slate-200 hover:border-red-300 hover:bg-red-50 bg-white transition-colors"
                              >
                                <Paperclip className="h-4 w-4 text-slate-400 flex-shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-slate-900 truncate">{f.name}</p>
                                  <p className="text-xs text-slate-400">Click to open / download</p>
                                </div>
                              </a>
                            ))}
                          </>
                        )}
                        {(attachments?.length ?? 0) > 0 && (
                          <>
                            {enquiryFiles.length > 0 && <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mt-2">Attachments</p>}
                            {attachments?.map(att => (
                              <div key={att.id} className="flex items-center gap-3 p-3 rounded-md border border-slate-200 hover:border-slate-300 bg-white">
                                <Paperclip className="h-4 w-4 text-slate-400 flex-shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-slate-900 truncate">{att.filename}</p>
                                  {att.sizeBytes && <p className="text-xs text-slate-400">{(att.sizeBytes / 1024).toFixed(0)} KB</p>}
                                </div>
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {activeTab === "invoices" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-500">{invoices.length} invoice{invoices.length !== 1 ? "s" : ""}</p>
                    <div className="flex items-center gap-2">
                      <button
                        disabled={invoices.length === 0}
                        onClick={() => {
                          const opening = !showInvoicePreview;
                          setShowInvoicePreview(opening);
                          if (opening && !previewInvoiceId && invoices.length > 0) setPreviewInvoiceId(invoices[0].id);
                        }}
                        title={invoices.length === 0 ? "Raise an invoice first" : showInvoicePreview ? "Hide preview" : "Preview invoice"}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors flex-shrink-0 ${invoices.length === 0 ? "text-slate-300 border border-slate-200 cursor-not-allowed" : showInvoicePreview ? "bg-red-600 text-white" : "text-slate-500 hover:text-slate-700 hover:bg-slate-100 border border-slate-200"}`}
                      >
                        <FileText className="h-3.5 w-3.5" />{showInvoicePreview ? "Hide Preview" : "Preview"}
                      </button>
                      <Button size="sm" className="bg-red-700 hover:bg-red-800 h-8" onClick={openRaiseModal}>
                        <Plus className="h-3.5 w-3.5 mr-1.5" /> Raise Invoice
                      </Button>
                    </div>
                  </div>

                  {(item as any).clientTrusted && (
                    <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                      <ShieldCheck className="h-4 w-4 text-amber-600 shrink-0" />
                      <span><strong>Trusted client</strong> — design package may be released before payment is received.</span>
                    </div>
                  )}

                  {invoicesLoading ? (
                    <div className="flex items-center justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
                  ) : invoices.length === 0 ? (
                    <div className="text-center py-12 text-slate-400">
                      <Receipt className="h-8 w-8 mx-auto mb-2" />
                      <p className="text-sm">No invoices yet</p>
                      <p className="text-xs mt-1">Click &quot;Raise Invoice&quot; to create one</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {invoices.map(inv => {
                        const statusColors: Record<string, string> = {
                          draft: "bg-slate-100 text-slate-600",
                          sent: "bg-blue-100 text-blue-700",
                          viewed: "bg-purple-100 text-purple-700",
                          paid: "bg-green-100 text-green-700",
                          void: "bg-red-100 text-red-600",
                        };
                        const isSending = sendingInvoiceId === inv.id;
                        return (
                          <div key={inv.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold text-slate-900 text-sm">{inv.invoiceNumber}</span>
                                  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[inv.status] ?? "bg-slate-100 text-slate-600"}`}>
                                    {inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-400 mt-1">
                                  {inv.issueDate ? format(new Date(inv.issueDate), "dd MMM yyyy") : "No date"}
                                  {inv.dueDate && ` · Due ${format(new Date(inv.dueDate), "dd MMM yyyy")}`}
                                </p>
                              </div>
                              <div className="text-right flex-shrink-0">
                                <p className="font-bold text-slate-900 text-sm">£{Number(inv.total ?? 0).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</p>
                                <p className="text-xs text-slate-400">inc. VAT</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Button
                                variant="outline" size="sm"
                                className={`h-7 text-xs gap-1 ${previewInvoiceId === inv.id && showInvoicePreview ? "bg-red-50 border-red-300 text-red-700" : ""}`}
                                onClick={() => { setPreviewInvoiceId(inv.id); setShowInvoicePreview(true); }}
                              >
                                <Eye className="h-3 w-3" /> Preview
                              </Button>
                              <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => handleDownloadInvoice(inv)}>
                                <FileDown className="h-3 w-3" /> Download PDF
                              </Button>
                              {inv.status !== "paid" && inv.status !== "void" && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs gap-1"
                                  disabled={isSending}
                                  onClick={() => handleSendInvoice(inv)}
                                >
                                  {isSending ? <Loader2 className="h-3 w-3 animate-spin" /> : <MailCheck className="h-3 w-3" />}
                                  {isSending ? "Sending…" : inv.sentAt ? "Resend" : "Send to Client"}
                                </Button>
                              )}
                              {inv.status === "sent" && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs gap-1 text-purple-700 border-purple-200 hover:bg-purple-50"
                                  disabled={markingViewedId === inv.id}
                                  onClick={() => handleMarkViewed(inv.id)}
                                >
                                  {markingViewedId === inv.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Eye className="h-3 w-3" />}
                                  Mark Viewed
                                </Button>
                              )}
                              {(inv.status === "sent" || inv.status === "viewed") && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs gap-1 text-green-700 border-green-200 hover:bg-green-50"
                                  onClick={() => openMarkPaidModal(inv.id)}
                                >
                                  <DollarSign className="h-3 w-3" />
                                  Mark Paid
                                </Button>
                              )}
                              {inv.status !== "paid" && inv.status !== "void" && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs gap-1"
                                  onClick={() => openEditInvoiceModal(inv)}
                                >
                                  <Pencil className="h-3 w-3" /> Edit
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                                disabled={deletingInvoiceId === inv.id}
                                onClick={() => handleDeleteInvoice(inv.id)}
                              >
                                {deletingInvoiceId === inv.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "reminders" && (
                <div className="space-y-4">
                  {/* Add reminder button / form */}
                  {!reminderForm.show ? (
                    <button
                      onClick={() => setReminderForm(f => ({ ...f, show: true, title: item?.title ?? "" }))}
                      className="flex items-center gap-2 text-sm text-red-700 hover:text-red-800 font-medium px-1 py-1 rounded transition-colors"
                    >
                      <Bell className="h-4 w-4" /> Add Reminder
                    </button>
                  ) : (
                    <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50">
                      <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">New Reminder</p>
                      <input
                        autoFocus
                        className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                        placeholder="Reminder title…"
                        value={reminderForm.title}
                        onChange={e => setReminderForm(f => ({ ...f, title: e.target.value }))}
                        onKeyDown={e => e.key === "Enter" && addReminder()}
                      />
                      <div className="flex gap-2">
                        <input
                          type="date"
                          className="flex-1 border border-slate-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                          value={reminderForm.date}
                          onChange={e => setReminderForm(f => ({ ...f, date: e.target.value }))}
                        />
                        <input
                          type="time"
                          className="flex-1 border border-slate-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                          value={reminderForm.time}
                          onChange={e => setReminderForm(f => ({ ...f, time: e.target.value }))}
                        />
                      </div>
                      <input
                        className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                        placeholder="Notes (optional)"
                        value={reminderForm.notes}
                        onChange={e => setReminderForm(f => ({ ...f, notes: e.target.value }))}
                      />
                      <div className="flex gap-2 justify-end">
                        <button
                          onClick={() => setReminderForm(f => ({ ...f, show: false }))}
                          className="px-3 py-1.5 text-sm text-slate-500 hover:text-slate-700 border border-slate-200 rounded-md"
                        >Cancel</button>
                        <button
                          onClick={addReminder}
                          disabled={savingReminder || !reminderForm.title.trim()}
                          className="px-3 py-1.5 text-sm bg-red-700 text-white rounded-md hover:bg-red-800 disabled:opacity-50"
                        >{savingReminder ? "Saving…" : "Set Reminder"}</button>
                      </div>
                    </div>
                  )}

                  {/* Reminder list */}
                  {reminders.length === 0 && !reminderForm.show && (
                    <div className="text-center py-10 text-slate-400">
                      <Bell className="h-8 w-8 mx-auto mb-2 opacity-40" />
                      <p className="text-sm">No reminders set for this item</p>
                    </div>
                  )}

                  <div className="space-y-2">
                    {reminders.filter(r => !r.completed).map(r => (
                      <div key={r.id} className="flex items-start gap-3 p-3 border border-slate-100 rounded-lg bg-white group">
                        <button
                          onClick={() => toggleReminderDone(r.id, true)}
                          className="mt-0.5 h-[18px] w-[18px] rounded border border-slate-300 hover:border-green-400 flex items-center justify-center shrink-0 transition-colors"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900">{r.title}</p>
                          <p className={`text-xs mt-0.5 ${new Date(r.dueAt) < new Date() ? "text-red-500 font-medium" : "text-slate-400"}`}>
                            {format(new Date(r.dueAt), "EEE d MMM, h:mm a")}
                            {new Date(r.dueAt) < new Date() ? " — overdue" : ""}
                          </p>
                          {r.notes && <p className="text-xs text-slate-500 mt-1">{r.notes}</p>}
                        </div>
                        <button
                          onClick={() => deleteReminder(r.id)}
                          className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}

                    {reminders.some(r => r.completed) && (
                      <div className="pt-2 border-t border-slate-100">
                        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-2">Done</p>
                        {reminders.filter(r => r.completed).map(r => (
                          <div key={r.id} className="flex items-start gap-3 p-3 opacity-50 group">
                            <button
                              onClick={() => toggleReminderDone(r.id, false)}
                              className="mt-0.5 h-[18px] w-[18px] rounded border border-green-400 bg-green-50 flex items-center justify-center shrink-0"
                            >
                              <Check className="h-3 w-3 text-green-500" />
                            </button>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-slate-500 line-through">{r.title}</p>
                              <p className="text-xs text-slate-400">{format(new Date(r.dueAt), "EEE d MMM, h:mm a")}</p>
                            </div>
                            <button
                              onClick={() => deleteReminder(r.id)}
                              className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === "activity" && (
                <div className="space-y-3">
                  {activity?.length === 0 && (
                    <div className="text-center py-10 text-slate-400">
                      <Activity className="h-8 w-8 mx-auto mb-2" />
                      <p className="text-sm">No activity yet</p>
                    </div>
                  )}
                  {activity?.map(entry => (
                    <div key={entry.id} className="flex items-start gap-3">
                      <div className="w-2 h-2 rounded-full bg-red-500 mt-2 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-slate-700">{entry.description}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{format(new Date(entry.createdAt), "dd MMM yyyy, h:mm a")}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quote Preview Right Panel */}
            {showQuotePreview && (
              <div className="flex-shrink-0 overflow-y-auto bg-slate-50 border-l border-slate-200 relative" style={{ width: previewWidth }}>
                {/* Resize handle */}
                <div
                  className="absolute left-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-red-300 active:bg-red-400 transition-colors z-20 group"
                  title="Drag to resize"
                  onMouseDown={e => {
                    e.preventDefault();
                    previewDragRef.current = { startX: e.clientX, startW: previewWidth };
                    const onMove = (ev: MouseEvent) => {
                      if (!previewDragRef.current) return;
                      const delta = previewDragRef.current.startX - ev.clientX;
                      setPreviewWidth(Math.max(320, Math.min(900, previewDragRef.current.startW + delta)));
                    };
                    const onUp = () => {
                      previewDragRef.current = null;
                      document.removeEventListener("mousemove", onMove);
                      document.removeEventListener("mouseup", onUp);
                    };
                    document.addEventListener("mousemove", onMove);
                    document.addEventListener("mouseup", onUp);
                  }}
                />
                {/* Panel toolbar */}
                <div className="sticky top-0 z-10 flex items-center justify-between px-3 py-2 bg-white border-b border-slate-200 shadow-sm">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Quote Preview</span>
                  <button onClick={refreshQPreview} className="text-xs text-red-600 hover:underline">Refresh</button>
                </div>

                {qPreviewLoading && <div className="flex items-center justify-center py-16 text-slate-400 text-sm">Loading preview…</div>}
                {!qPreviewLoading && !qPreview && <div className="text-center py-16 text-slate-400 text-sm">No preview available</div>}

                {qPreview && (() => {
                  const cf = (qPreview.item.customFields ?? {}) as Record<string, unknown>;
                  const itemCf = ((item?.customFields ?? {}) as Record<string, unknown>);
                  const vatRate = Number(qPreview.settings?.defaultVatRate ?? 20);
                  const total = qPreview.services.length > 0
                    ? qPreview.services.reduce((s: number, r: { lineTotal: number }) => s + r.lineTotal, 0)
                    : 0;

                  const DEFAULT_FAQS: {q: string; a: string}[] = [
                    { q: "What do I need to provide to enable you to start design works?",
                      a: "· Proposed site drawings in DWG format — Required\n· Topographical Survey in DWG format — Required (if not available we can use Lidar data)" },
                    { q: "Exclusions",
                      a: "· Any fees payable to Statutory Authorities\n· Costs for obtaining public sewer records, recharged at cost\n· Survey work of any existing drains or sewers\n· Fees and charges of specialist consultants/suppliers\n· Ordnance Survey MasterMap license costs (if required)\n· Utility apparatus search and enquiry costs\n· Additional work instructed beyond scope" },
                    { q: "When will I receive the design package?",
                      a: "On average our lead time is 4–5 weeks from appointment. We won't be able to schedule works until we have all required information." },
                    { q: "Are there any additional charges?",
                      a: "Additional charges will only arise if changes to the layout require starting over, or if the relevant authority requests additional information not covered in this proposal." },
                    { q: "Does the fee include any third-party fees?",
                      a: "Our fee proposals do not cover any third-party fees — these must be paid directly by the client." },
                    { q: "Applications",
                      a: "Should any applications be required, we charge £95 +VAT p/h consultancy fee." },
                  ];

                  const customFaqs = itemCf.customFaqs as {q: string; a: string}[] | undefined;
                  const extraSections = (itemCf.extraSections as {title: string; content: string}[] | undefined) ?? [];
                  const paymentTermsOverride = itemCf.paymentTermsOverride as string | undefined;
                  const effectivePaymentTerms = paymentTermsOverride ?? qPreview.settings?.defaultPaymentTerms ?? "";
                  const effectiveFaqs = customFaqs ?? DEFAULT_FAQS;

                  const startEdit = (section: string, draft: string) => { setEditingSection(section); setSectionDraft(draft); };
                  const cancelEdit = () => setEditingSection(null);

                  return (
                    <div className="px-3 py-4 space-y-3">
                      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">

                        {/* Header */}
                        <div className="border-b-4 border-red-700 px-4 py-3 flex items-center justify-between">
                          <div>
                            {qPreview.settings?.logoUrl
                              ? <img src={`${API}/api/storage${qPreview.settings.logoUrl}`} alt={qPreview.settings?.companyName || "Logo"} className="max-h-8 max-w-[120px] object-contain" />
                              : <span className="font-bold text-sm text-slate-900">{qPreview.settings?.companyName || "Onn Point Civil Engineering"}</span>
                            }
                          </div>
                          {qPreview.proposedQuoteRef && (
                            <div className="text-right">
                              <p className="text-slate-400 text-[10px] uppercase tracking-wide">Fee Proposal</p>
                              <p className="font-bold text-sm text-slate-900">{qPreview.proposedQuoteRef}</p>
                            </div>
                          )}
                        </div>

                        {/* Project title */}
                        <div className="px-4 py-3 border-b border-slate-100">
                          <h2 className="text-sm font-bold text-slate-900">{qPreview.item.title}</h2>
                          {qPreview.item.siteAddress && <p className="text-slate-500 text-xs mt-0.5">📍 {qPreview.item.siteAddress}</p>}
                          {qPreview.item.planningRef && <p className="text-slate-500 text-xs">Planning Ref: {qPreview.item.planningRef}</p>}
                        </div>

                        {/* Overview — editable */}
                        <div className="px-4 py-3 border-b border-slate-100 group">
                          <div className="flex items-center justify-between mb-1.5">
                            <h3 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Overview</h3>
                            {editingSection !== "overview" && (
                              <button onClick={() => startEdit("overview", (cf.overview as string) || "")} className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-slate-600 transition-opacity"><Pencil className="h-3 w-3" /></button>
                            )}
                          </div>
                          {editingSection === "overview" ? (
                            <>
                              <textarea autoFocus value={sectionDraft} onChange={e => setSectionDraft(e.target.value)} rows={5} className="w-full text-xs border border-slate-200 rounded p-2 resize-none focus:outline-none focus:ring-1 focus:ring-red-500" placeholder="Add an overview…" />
                              <div className="flex gap-2 mt-1.5 justify-end">
                                <button onClick={cancelEdit} className="text-xs px-2 py-1 rounded text-slate-500 hover:bg-slate-100">Cancel</button>
                                <button onClick={() => saveSectionCf("overview", sectionDraft)} className="text-xs px-2 py-1 rounded bg-red-700 text-white hover:bg-red-800">Save</button>
                              </div>
                            </>
                          ) : cf.overview ? (
                            <p className="text-slate-700 text-xs whitespace-pre-wrap">{cf.overview as string}</p>
                          ) : (
                            <button onClick={() => startEdit("overview", "Thank you for inviting us to quote for providing civil engineering services for your development project. This fee proposal sets out the scope of the work that Onn Point Civil Engineering would undertake on your behalf, and when invoices will be issued.")} className="text-xs text-slate-300 italic hover:text-slate-500">+ Add overview…</button>
                          )}
                        </div>

                        {/* Scope of Work — editable */}
                        <div className="px-4 py-3 border-b border-slate-100 group">
                          <div className="flex items-center justify-between mb-1.5">
                            <h3 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Scope of Work</h3>
                            {editingSection !== "scopeOfWork" && (
                              <button onClick={() => startEdit("scopeOfWork", qPreview.item.description || "")} className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-slate-600 transition-opacity"><Pencil className="h-3 w-3" /></button>
                            )}
                          </div>
                          {editingSection === "scopeOfWork" ? (
                            <>
                              <textarea autoFocus value={sectionDraft} onChange={e => setSectionDraft(e.target.value)} rows={5} className="w-full text-xs border border-slate-200 rounded p-2 resize-none focus:outline-none focus:ring-1 focus:ring-red-500" placeholder="Describe the scope of work…" />
                              <div className="flex gap-2 mt-1.5 justify-end">
                                <button onClick={cancelEdit} className="text-xs px-2 py-1 rounded text-slate-500 hover:bg-slate-100">Cancel</button>
                                <button onClick={() => saveSectionText("description", sectionDraft)} className="text-xs px-2 py-1 rounded bg-red-700 text-white hover:bg-red-800">Save</button>
                              </div>
                            </>
                          ) : qPreview.item.description ? (
                            <p className="text-slate-700 text-xs whitespace-pre-wrap">{qPreview.item.description}</p>
                          ) : (
                            <button onClick={() => startEdit("scopeOfWork", "")} className="text-xs text-slate-300 italic hover:text-slate-500">+ Add scope of work…</button>
                          )}
                        </div>

                        {/* Fee Schedule — read only (managed via services in Overview tab) */}
                        {qPreview.services.length > 0 && (
                          <div className="px-4 py-3 border-b border-slate-100">
                            <h3 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-2">Fee Schedule</h3>
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b border-slate-100">
                                  <th className="text-left text-slate-600 font-medium pb-1.5">Service</th>
                                  <th className="text-center text-slate-600 font-medium pb-1.5 w-8">Qty</th>
                                  <th className="text-right text-slate-600 font-medium pb-1.5 w-16">Rate</th>
                                  <th className="text-right text-slate-600 font-medium pb-1.5 w-16">Total</th>
                                </tr>
                              </thead>
                              <tbody>
                                {qPreview.services.map((s, i) => (
                                  <tr key={i} className="border-b border-slate-50">
                                    <td className="py-1.5 text-slate-800">{s.name}</td>
                                    <td className="py-1.5 text-center text-slate-600">{s.qty}</td>
                                    <td className="py-1.5 text-right text-slate-600">£{s.unitPrice.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
                                    <td className="py-1.5 text-right text-slate-800">£{s.lineTotal.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            <div className="mt-3 space-y-1">
                              <div className="flex justify-between text-xs text-slate-600"><span>Subtotal (ex. VAT)</span><span>£{total.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span></div>
                              <div className="flex justify-between text-xs text-slate-600"><span>VAT ({vatRate}%)</span><span>£{(total * vatRate / 100).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span></div>
                              <div className="flex justify-between text-xs font-bold text-slate-900 pt-1.5 border-t border-slate-200 mt-1"><span>Total inc. VAT</span><span>£{(total * (1 + vatRate / 100)).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span></div>
                            </div>
                          </div>
                        )}

                        {/* FAQ's — editable list */}
                        <div className="px-4 py-3 border-b border-slate-100">
                          <div className="flex items-center justify-between mb-2">
                            <h3 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">FAQ's</h3>
                            {editingSection !== "faqs" ? (
                              <button onClick={() => { setEditingSection("faqs"); setFaqDraft([...effectiveFaqs]); }} className="text-[10px] text-slate-400 hover:text-slate-600 flex items-center gap-1">
                                <Pencil className="h-3 w-3" /> Edit
                              </button>
                            ) : (
                              <button onClick={() => setFaqDraft([...DEFAULT_FAQS])} className="text-[10px] text-slate-400 hover:text-slate-600">Reset to defaults</button>
                            )}
                          </div>
                          {editingSection === "faqs" ? (
                            <div className="space-y-3">
                              {faqDraft.map((faq, i) => (
                                <div key={i} className="border border-slate-200 rounded p-2 space-y-1.5">
                                  <div className="flex items-start gap-1.5">
                                    <span className="text-[10px] text-slate-400 mt-1.5 shrink-0 font-medium">Q</span>
                                    <textarea value={faq.q} onChange={e => setFaqDraft(d => d.map((f, j) => j === i ? { ...f, q: e.target.value } : f))} rows={2} className="flex-1 text-xs border border-slate-200 rounded p-1.5 resize-none focus:outline-none focus:ring-1 focus:ring-red-500" />
                                  </div>
                                  <div className="flex items-start gap-1.5">
                                    <span className="text-[10px] text-slate-400 mt-1.5 shrink-0 font-medium">A</span>
                                    <textarea value={faq.a} onChange={e => setFaqDraft(d => d.map((f, j) => j === i ? { ...f, a: e.target.value } : f))} rows={3} className="flex-1 text-xs border border-slate-200 rounded p-1.5 resize-none focus:outline-none focus:ring-1 focus:ring-red-500" />
                                  </div>
                                  <button onClick={() => setFaqDraft(d => d.filter((_, j) => j !== i))} className="text-[10px] text-red-500 hover:text-red-700">Remove</button>
                                </div>
                              ))}
                              <button onClick={() => setFaqDraft(d => [...d, { q: "", a: "" }])} className="w-full text-xs text-slate-400 hover:text-slate-600 border border-dashed border-slate-300 rounded py-1.5 text-center">+ Add FAQ</button>
                              <div className="flex gap-2 justify-end">
                                <button onClick={cancelEdit} className="text-xs px-2 py-1 rounded text-slate-500 hover:bg-slate-100">Cancel</button>
                                <button onClick={() => saveSectionCf("customFaqs", faqDraft)} className="text-xs px-2 py-1 rounded bg-red-700 text-white hover:bg-red-800">Save</button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-3 text-xs">
                              {effectiveFaqs.map((faq, i) => (
                                <div key={i}>
                                  <p className="font-semibold text-slate-800 mb-0.5">{faq.q}</p>
                                  <p className="text-slate-600 whitespace-pre-line">{faq.a}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Payment Terms — per-item editable (overrides settings default) */}
                        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 group">
                          <div className="flex items-center justify-between mb-1">
                            <h3 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Payment Terms</h3>
                            {editingSection !== "paymentTerms" && (
                              <button onClick={() => startEdit("paymentTerms", effectivePaymentTerms)} className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-slate-600 transition-opacity"><Pencil className="h-3 w-3" /></button>
                            )}
                          </div>
                          {editingSection === "paymentTerms" ? (
                            <>
                              <textarea autoFocus value={sectionDraft} onChange={e => setSectionDraft(e.target.value)} rows={3} className="w-full text-xs border border-slate-200 rounded p-2 resize-none focus:outline-none focus:ring-1 focus:ring-red-500 bg-white" placeholder="e.g. 50% deposit on instruction, balance on completion" />
                              <p className="text-[10px] text-slate-400 mt-1">Leave blank to use the default from Settings.</p>
                              <div className="flex gap-2 mt-1.5 justify-end">
                                <button onClick={cancelEdit} className="text-xs px-2 py-1 rounded text-slate-500 hover:bg-slate-100">Cancel</button>
                                <button onClick={() => saveSectionCf("paymentTermsOverride", sectionDraft || null)} className="text-xs px-2 py-1 rounded bg-red-700 text-white hover:bg-red-800">Save</button>
                              </div>
                            </>
                          ) : effectivePaymentTerms ? (
                            <p className="text-slate-600 text-xs">{effectivePaymentTerms}</p>
                          ) : (
                            <button onClick={() => startEdit("paymentTerms", "")} className="text-xs text-slate-300 italic hover:text-slate-500">+ Add payment terms…</button>
                          )}
                        </div>

                        {/* Notes — editable */}
                        <div className={`px-4 py-3 group ${extraSections.length > 0 ? "border-b border-slate-100" : ""}`}>
                          <div className="flex items-center justify-between mb-1.5">
                            <h3 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Notes</h3>
                            {editingSection !== "notes" && (
                              <button onClick={() => startEdit("notes", qPreview.item.notes || "")} className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-slate-600 transition-opacity"><Pencil className="h-3 w-3" /></button>
                            )}
                          </div>
                          {editingSection === "notes" ? (
                            <>
                              <textarea autoFocus value={sectionDraft} onChange={e => setSectionDraft(e.target.value)} rows={4} className="w-full text-xs border border-slate-200 rounded p-2 resize-none focus:outline-none focus:ring-1 focus:ring-red-500" placeholder="Add notes…" />
                              <div className="flex gap-2 mt-1.5 justify-end">
                                <button onClick={cancelEdit} className="text-xs px-2 py-1 rounded text-slate-500 hover:bg-slate-100">Cancel</button>
                                <button onClick={() => saveSectionText("notes", sectionDraft)} className="text-xs px-2 py-1 rounded bg-red-700 text-white hover:bg-red-800">Save</button>
                              </div>
                            </>
                          ) : qPreview.item.notes ? (
                            <p className="text-slate-600 text-xs whitespace-pre-wrap">{qPreview.item.notes}</p>
                          ) : (
                            <button onClick={() => startEdit("notes", "")} className="text-xs text-slate-300 italic hover:text-slate-500">+ Add notes…</button>
                          )}
                        </div>

                        {/* Extra sections */}
                        {extraSections.map((sec, i) => (
                          <div key={i} className="px-4 py-3 border-t border-slate-100 group">
                            <div className="flex items-center justify-between mb-1.5">
                              {editingSection === `extra-${i}` ? (
                                <input
                                  value={extraSecsDraft[i]?.title ?? sec.title}
                                  onChange={e => setExtraSecsDraft(d => d.map((s, j) => j === i ? { ...s, title: e.target.value } : s))}
                                  className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide border-b border-red-400 focus:outline-none bg-transparent w-full mr-2"
                                />
                              ) : (
                                <h3 className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">{sec.title}</h3>
                              )}
                              {editingSection !== `extra-${i}` && (
                                <div className="opacity-0 group-hover:opacity-100 flex gap-1.5 transition-opacity">
                                  <button onClick={() => { setEditingSection(`extra-${i}`); setExtraSecsDraft([...extraSections]); }} className="text-slate-300 hover:text-slate-600"><Pencil className="h-3 w-3" /></button>
                                  <button onClick={() => saveSectionCf("extraSections", extraSections.filter((_, j) => j !== i))} className="text-red-300 hover:text-red-600"><Trash2 className="h-3 w-3" /></button>
                                </div>
                              )}
                            </div>
                            {editingSection === `extra-${i}` ? (
                              <>
                                <textarea autoFocus value={extraSecsDraft[i]?.content ?? sec.content} onChange={e => setExtraSecsDraft(d => d.map((s, j) => j === i ? { ...s, content: e.target.value } : s))} rows={4} className="w-full text-xs border border-slate-200 rounded p-2 resize-none focus:outline-none focus:ring-1 focus:ring-red-500" />
                                <div className="flex gap-2 mt-1.5 justify-end">
                                  <button onClick={cancelEdit} className="text-xs px-2 py-1 rounded text-slate-500 hover:bg-slate-100">Cancel</button>
                                  <button onClick={() => saveSectionCf("extraSections", extraSecsDraft)} className="text-xs px-2 py-1 rounded bg-red-700 text-white hover:bg-red-800">Save</button>
                                </div>
                              </>
                            ) : (
                              <p className="text-slate-600 text-xs whitespace-pre-wrap">{sec.content}</p>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Add Section */}
                      {editingSection !== "addExtra" ? (
                        <button
                          onClick={() => { setEditingSection("addExtra"); setExtraSecsDraft([...extraSections, { title: "", content: "" }]); }}
                          className="w-full text-xs text-slate-400 hover:text-slate-600 border border-dashed border-slate-300 rounded-lg py-2 text-center hover:border-slate-400 transition-colors"
                        >
                          + Add Section
                        </button>
                      ) : (
                        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden px-4 py-3 space-y-2">
                          <input
                            autoFocus
                            placeholder="Section title (e.g. Terms &amp; Conditions)"
                            value={extraSecsDraft[extraSecsDraft.length - 1]?.title ?? ""}
                            onChange={e => setExtraSecsDraft(d => d.map((s, j) => j === d.length - 1 ? { ...s, title: e.target.value } : s))}
                            className="w-full text-xs border-b border-slate-200 focus:outline-none focus:border-red-500 pb-1 font-semibold uppercase tracking-wide"
                          />
                          <textarea
                            placeholder="Section content…"
                            value={extraSecsDraft[extraSecsDraft.length - 1]?.content ?? ""}
                            onChange={e => setExtraSecsDraft(d => d.map((s, j) => j === d.length - 1 ? { ...s, content: e.target.value } : s))}
                            rows={4}
                            className="w-full text-xs border border-slate-200 rounded p-2 resize-none focus:outline-none focus:ring-1 focus:ring-red-500"
                          />
                          <div className="flex gap-2 justify-end">
                            <button onClick={() => { cancelEdit(); setExtraSecsDraft([]); }} className="text-xs px-2 py-1 rounded text-slate-500 hover:bg-slate-100">Cancel</button>
                            <button
                              onClick={() => {
                                const newSecs = extraSecsDraft.filter(s => s.title.trim() || s.content.trim());
                                saveSectionCf("extraSections", newSecs);
                                setExtraSecsDraft([]);
                              }}
                              className="text-xs px-2 py-1 rounded bg-red-700 text-white hover:bg-red-800"
                            >Add</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Invoice Preview Panel */}
            {activeTab === "invoices" && showInvoicePreview && (() => {
              const inv = invoices.find(x => x.id === previewInvoiceId) ?? invoices[0] ?? null;
              const invClient = clients?.find(c => c.id === (inv?.clientId ?? item?.clientId ?? null));
              const s = invoicePreviewSettings as Record<string, unknown> | null;
              const cfg = s ?? {};
              const logo = cfg.logoUrl ? `${API}/api/storage${cfg.logoUrl}` : null;
              const subtotal = inv?.subtotal ?? 0;
              const vatAmount = inv?.vatAmount ?? 0;
              const total = inv?.total ?? 0;
              const lineItems: InvoiceLineItem[] = inv?.lineItems ?? [];
              const cf = item?.customFields as Record<string, unknown> | undefined;
              const siteAddress = cf?.siteAddress as string | undefined;

              return (
                <div className="flex-shrink-0 flex flex-col bg-white overflow-hidden border-l border-slate-200 relative" style={{ width: invoicePreviewWidth }}>
                  {/* Resize handle */}
                  <div
                    className="absolute left-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-red-300 active:bg-red-400 transition-colors z-20"
                    title="Drag to resize"
                    onMouseDown={e => {
                      e.preventDefault();
                      invoicePreviewDragRef.current = { startX: e.clientX, startW: invoicePreviewWidth };
                      const onMove = (ev: MouseEvent) => {
                        if (!invoicePreviewDragRef.current) return;
                        const delta = invoicePreviewDragRef.current.startX - ev.clientX;
                        setInvoicePreviewWidth(Math.max(320, Math.min(900, invoicePreviewDragRef.current.startW + delta)));
                      };
                      const onUp = () => {
                        invoicePreviewDragRef.current = null;
                        document.removeEventListener("mousemove", onMove);
                        document.removeEventListener("mouseup", onUp);
                      };
                      document.addEventListener("mousemove", onMove);
                      document.addEventListener("mouseup", onUp);
                    }}
                  />
                  {/* Panel header */}
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-slate-400" />
                      <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Invoice Preview</span>
                    </div>
                    {invoices.length > 1 && (
                      <div className="flex items-center gap-1">
                        {invoices.map(x => (
                          <button
                            key={x.id}
                            onClick={() => setPreviewInvoiceId(x.id)}
                            className={`text-[10px] px-2 py-0.5 rounded font-mono transition-colors ${previewInvoiceId === x.id ? "bg-red-700 text-white" : "text-slate-500 hover:bg-slate-200 border border-slate-200"}`}
                          >{x.invoiceNumber}</button>
                        ))}
                      </div>
                    )}
                    <button onClick={() => setShowInvoicePreview(false)} className="text-slate-400 hover:text-slate-700 text-xs ml-2">✕</button>
                  </div>

                  {!inv ? (
                    <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">No invoice selected</div>
                  ) : (() => {
                    const amountPaid = 0;
                    const amountDue = Number(total) - amountPaid;
                    const fmtDate = (d: string | null | undefined) => d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
                    const fmtMoney = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`;
                    const refVal = siteAddress || item?.title;
                    const addrParts = cfg.companyAddress ? String(cfg.companyAddress).split(/[,\n]/).map((p: string) => p.trim()).filter(Boolean) : [];
                    const statusColors: Record<string, string> = { draft: "bg-slate-100 text-slate-600", sent: "bg-blue-100 text-blue-700", viewed: "bg-purple-100 text-purple-700", paid: "bg-green-100 text-green-700", void: "bg-red-100 text-red-600" };

                    return (
                      <div className="flex-1 overflow-y-auto bg-slate-100 p-4">
                        <div className="bg-white shadow-md mx-auto" style={{ maxWidth: 640, fontFamily: "helvetica, Arial, sans-serif" }}>

                          {/* === HEADER: white bg, red bottom stripe === */}
                          <div className="relative px-6 pt-5 pb-0 bg-white">
                            <div className="flex items-start justify-between mb-3">
                              {/* Left: logo or company name */}
                              <div>
                                {logo
                                  ? <img src={logo} alt="Logo" className="h-9 object-contain" />
                                  : <p className="font-bold text-slate-900 text-base leading-tight">{String(cfg.companyName ?? "")}</p>
                                }
                              </div>
                              {/* Right: phone, address, VAT */}
                              <div className="text-right text-[10px] text-slate-500 leading-[1.55] space-y-0">
                                {!!cfg.companyPhone && <p>{String(cfg.companyPhone)}</p>}
                                {addrParts.map((p: string, i: number) => <p key={i}>{p}</p>)}
                                {!!cfg.vatNumber && <p className="text-slate-400">Vat No: {String(cfg.vatNumber)}</p>}
                              </div>
                            </div>
                            {/* Red stripe */}
                            <div className="h-[3px] bg-red-700 -mx-6" />
                          </div>

                          {/* === BILLED TO / INVOICE DETAILS === */}
                          <div className="px-6 pt-4 pb-3">
                            {/* Labels row */}
                            <div className="grid text-[9px] font-bold uppercase tracking-wide text-slate-400 mb-1" style={{ gridTemplateColumns: "2fr 1.2fr 1.4fr 1.4fr" }}>
                              <span>Billed To</span>
                              <span>Date of Issue</span>
                              <span>Invoice Number</span>
                              <span className="text-right">Amount Due (GBP)</span>
                            </div>
                            {/* Values row 1 */}
                            <div className="grid text-[10.5px] text-slate-900 items-start" style={{ gridTemplateColumns: "2fr 1.2fr 1.4fr 1.4fr" }}>
                              <div className="pr-3 leading-snug">
                                {invClient?.name && <p className="font-semibold">{invClient.name}</p>}
                                {invClient?.company && <p className="text-slate-600">{invClient.company}</p>}
                                {invClient?.address && <p className="text-slate-500 text-[9.5px] whitespace-pre-line">{invClient.address}</p>}
                                {!invClient && <p className="text-slate-400 italic text-[9.5px]">No client</p>}
                              </div>
                              <div>
                                <p>{fmtDate(inv.issueDate)}</p>
                              </div>
                              <div>
                                <p className="font-mono">{inv.invoiceNumber}</p>
                                <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase ${statusColors[inv.status] ?? "bg-slate-100 text-slate-500"}`}>{inv.status}</span>
                              </div>
                              <div className="text-right">
                                <p className="font-bold text-[12px] text-slate-900">{fmtMoney(amountDue)}</p>
                              </div>
                            </div>

                            {/* Labels row 2 */}
                            <div className="grid text-[9px] font-bold uppercase tracking-wide text-slate-400 mt-2.5 mb-1" style={{ gridTemplateColumns: "2fr 1.2fr 1.4fr 1.4fr" }}>
                              <span />
                              <span>Due Date</span>
                              {refVal && <span>Reference</span>}
                            </div>
                            {/* Values row 2 */}
                            <div className="grid text-[10.5px] text-slate-900" style={{ gridTemplateColumns: "2fr 1.2fr 1.4fr 1.4fr" }}>
                              <span />
                              <span className={inv.status !== "paid" && inv.dueDate && new Date(inv.dueDate) < new Date() ? "text-red-600 font-semibold" : ""}>{fmtDate(inv.dueDate)}</span>
                              {refVal && <span className="text-slate-600 text-[9.5px] pr-3">{refVal}</span>}
                            </div>
                          </div>

                          {/* Divider */}
                          <div className="border-t border-slate-200 mx-6 mb-0" />

                          {/* === LINE ITEMS TABLE === */}
                          <div className="px-6 pt-3 pb-1">
                            <table className="w-full text-[10px]">
                              <thead>
                                <tr className="border-b border-slate-200">
                                  <th className="text-left text-slate-500 font-semibold pb-1.5 text-[9px] uppercase tracking-wide" style={{ width: "48%" }}>Description</th>
                                  <th className="text-right text-slate-500 font-semibold pb-1.5 text-[9px] uppercase tracking-wide" style={{ width: "20%" }}>Rate</th>
                                  <th className="text-center text-slate-500 font-semibold pb-1.5 text-[9px] uppercase tracking-wide" style={{ width: "12%" }}>Qty</th>
                                  <th className="text-right text-slate-500 font-semibold pb-1.5 text-[9px] uppercase tracking-wide" style={{ width: "20%" }}>Line Total</th>
                                </tr>
                              </thead>
                              <tbody>
                                {lineItems.length === 0 ? (
                                  <tr><td colSpan={4} className="text-slate-400 text-center py-4 italic">No line items</td></tr>
                                ) : lineItems.map((li, i) => (
                                  <tr key={i} className="border-b border-slate-100">
                                    <td className="py-1.5 pr-2 text-slate-800 leading-snug">
                                      <p className="font-medium">{li.description}</p>
                                      {li.subDescription && <p className="text-slate-400 text-[9px]">{li.subDescription}</p>}
                                    </td>
                                    <td className="py-1.5 text-right text-slate-600">
                                      <p>{fmtMoney(li.unitPrice)}</p>
                                      <p className="text-[9px] text-slate-400">+Vat</p>
                                    </td>
                                    <td className="py-1.5 text-center text-slate-600">{li.qty}</td>
                                    <td className="py-1.5 text-right font-medium text-slate-800">{fmtMoney(li.lineTotal)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* === TOTALS (right-aligned) === */}
                          <div className="px-6 pb-4 pt-2">
                            <div className="ml-auto" style={{ width: "42%" }}>
                              <div className="flex justify-between text-[10px] text-slate-600 py-0.5">
                                <span>Subtotal</span><span>{Number(subtotal).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                              </div>
                              <div className="flex justify-between text-[10px] text-slate-600 py-0.5">
                                <span>Vat ({inv.vatRate ?? 20}%)</span><span>{Number(vatAmount).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                              </div>
                              <div className="border-t border-slate-200 my-1" />
                              <div className="flex justify-between text-[10px] text-slate-600 py-0.5">
                                <span>Total</span><span>{Number(total).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                              </div>
                              <div className="flex justify-between text-[10px] text-slate-600 py-0.5">
                                <span>Amount Paid</span><span>{amountPaid.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                              </div>
                              <div className="border-t border-slate-200 my-1" />
                              <div className="flex justify-between text-[10.5px] font-bold text-slate-900 py-0.5">
                                <span>Amount Due (GBP)</span><span>{fmtMoney(amountDue)}</span>
                              </div>
                            </div>
                          </div>

                          {/* === NOTES === */}
                          {inv.notes && (
                            <div className="px-6 pb-4">
                              <p className="text-[9px] font-bold uppercase tracking-wide text-slate-800 mb-1">Notes</p>
                              <p className="text-[10px] text-slate-600 whitespace-pre-wrap leading-relaxed">{inv.notes}</p>
                            </div>
                          )}

                          {/* === TERMS / BANK DETAILS === */}
                          <div className="border-t border-slate-200 mx-6" />
                          <div className="px-6 py-4 space-y-3">
                            <div>
                              <p className="text-[9px] font-bold uppercase tracking-wide text-slate-800 mb-1">Terms</p>
                              {!!cfg.legalEntityName && <p className="text-[10px] text-slate-600">{String(cfg.legalEntityName)}</p>}
                              {inv.paymentTerms && <p className="text-[10px] text-slate-600 whitespace-pre-wrap leading-relaxed">{inv.paymentTerms}</p>}
                              {!cfg.legalEntityName && !inv.paymentTerms && <p className="text-[10px] text-slate-400 italic">No payment terms set</p>}
                            </div>
                            {!!cfg.bankDetails && (
                              <div>
                                <p className="text-[9px] font-bold uppercase tracking-wide text-slate-800 mb-1">Bank Details</p>
                                <p className="text-[10px] text-slate-600 whitespace-pre-wrap leading-relaxed">{String(cfg.bankDetails)}</p>
                              </div>
                            )}
                          </div>

                          {/* === FOOTER === */}
                          <div className="border-t border-slate-200 mx-0" />
                          <div className="px-6 py-3 flex items-start justify-between">
                            {!!cfg.vatNumber && <p className="text-[8.5px] text-slate-400">VAT No: {String(cfg.vatNumber)}</p>}
                            <p className="text-[8.5px] text-slate-400 text-center flex-1">
                              {[cfg.companyName, cfg.companyAddress?.toString().split(/[,\n]/)[0]?.trim(), cfg.companyPhone, cfg.companyEmail, cfg.companyWebsite].filter(Boolean).map(String).join(" · ")}
                            </p>
                          </div>

                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>

    {/* Raise Invoice Modal */}
    <Dialog open={showRaiseModal} onOpenChange={setShowRaiseModal}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-red-600" /> Raise Invoice
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* Bill To */}
          <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Bill To</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <label className="text-xs text-slate-500">Full Name</label>
                <Input className="h-8 text-sm" placeholder="Contact name" value={invoiceBillToName} onChange={e => setInvoiceBillToName(e.target.value)} />
              </div>
              <div className="grid gap-1">
                <label className="text-xs text-slate-500">Company</label>
                <Input className="h-8 text-sm" placeholder="Company name" value={invoiceBillToCompany} onChange={e => setInvoiceBillToCompany(e.target.value)} />
              </div>
              <div className="grid gap-1">
                <label className="text-xs text-slate-500">Email</label>
                <Input className="h-8 text-sm" placeholder="client@example.com" value={invoiceBillToEmail} onChange={e => setInvoiceBillToEmail(e.target.value)} />
              </div>
              <div className="grid gap-1">
                <label className="text-xs text-slate-500">Phone</label>
                <Input className="h-8 text-sm" placeholder="+44..." value={invoiceBillToPhone} onChange={e => setInvoiceBillToPhone(e.target.value)} />
              </div>
            </div>
            <div className="grid gap-1">
              <label className="text-xs text-slate-500">Address</label>
              <Input className="h-8 text-sm" placeholder="Billing address" value={invoiceBillToAddress} onChange={e => setInvoiceBillToAddress(e.target.value)} />
            </div>
          </div>

          {/* Dates + VAT */}
          <div className="grid grid-cols-3 gap-3">
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-600">Issue Date</label>
              <Input type="date" value={invoiceIssueDate} onChange={e => setInvoiceIssueDate(e.target.value)} className="h-9" />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-600">Due Date</label>
              <Input type="date" value={invoiceDueDate} onChange={e => setInvoiceDueDate(e.target.value)} className="h-9" />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-600">VAT Rate (%)</label>
              <Input type="number" value={invoiceVatRate} onChange={e => setInvoiceVatRate(Number(e.target.value))} className="h-9" />
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-600 uppercase tracking-wide">Line Items</label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setModalLineItems(prev => [...prev, { id: String(Date.now()), description: "", qty: 1, unitPrice: 0, included: true }])}
              >
                <Plus className="h-3 w-3 mr-1" /> Add Line
              </Button>
            </div>

            {/* Header row */}
            <div className="grid gap-1">
              <div className="grid grid-cols-[20px_1fr_60px_90px_24px] gap-2 px-1">
                <span />
                <span className="text-[10px] text-slate-400 uppercase">Description</span>
                <span className="text-[10px] text-slate-400 uppercase text-center">Qty</span>
                <span className="text-[10px] text-slate-400 uppercase text-right">Unit Price</span>
                <span />
              </div>

              {modalLineItems.map((li, idx) => (
                <div key={li.id} className="grid grid-cols-[20px_1fr_60px_90px_24px] gap-2 items-center">
                  <Checkbox
                    checked={li.included}
                    onCheckedChange={checked => setModalLineItems(prev => prev.map((l, i) => i === idx ? { ...l, included: !!checked } : l))}
                  />
                  <Input
                    className="h-8 text-sm"
                    placeholder="Service description"
                    value={li.description}
                    onChange={e => setModalLineItems(prev => prev.map((l, i) => i === idx ? { ...l, description: e.target.value } : l))}
                  />
                  <Input
                    type="number"
                    className="h-8 text-sm text-center"
                    value={li.qty}
                    min={0}
                    step={0.5}
                    onChange={e => setModalLineItems(prev => prev.map((l, i) => i === idx ? { ...l, qty: Number(e.target.value) } : l))}
                  />
                  <Input
                    type="number"
                    className="h-8 text-sm text-right"
                    value={li.unitPrice}
                    min={0}
                    step={0.01}
                    onChange={e => setModalLineItems(prev => prev.map((l, i) => i === idx ? { ...l, unitPrice: Number(e.target.value) } : l))}
                  />
                  <button
                    type="button"
                    onClick={() => setModalLineItems(prev => prev.filter((_, i) => i !== idx))}
                    className="text-slate-300 hover:text-red-500 transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Totals */}
          {(() => {
            const subtotal = modalLineItems
              .filter(li => li.included)
              .reduce((s, li) => s + li.qty * li.unitPrice, 0);
            const vatAmount = subtotal * invoiceVatRate / 100;
            const total = subtotal + vatAmount;
            return (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal (ex. VAT)</span>
                  <span>£{subtotal.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>VAT ({invoiceVatRate}%)</span>
                  <span>£{vatAmount.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between font-semibold text-slate-900 pt-1 border-t border-slate-200">
                  <span>Total inc. VAT</span>
                  <span>£{total.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                </div>
              </div>
            );
          })()}

          {/* Payment Terms */}
          <div className="grid gap-1.5">
            <label className="text-xs font-medium text-slate-600">Payment Terms</label>
            <Textarea
              rows={2}
              placeholder="e.g. Payment due within 30 days of invoice date."
              value={invoicePaymentTerms}
              onChange={e => setInvoicePaymentTerms(e.target.value)}
            />
          </div>

          {/* Notes */}
          <div className="grid gap-1.5">
            <label className="text-xs font-medium text-slate-600">Notes (optional)</label>
            <Textarea
              rows={2}
              placeholder="Any additional notes for this invoice..."
              value={invoiceNotes}
              onChange={e => setInvoiceNotes(e.target.value)}
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button variant="outline" onClick={() => setShowRaiseModal(false)}>Cancel</Button>
            <Button
              className="bg-red-700 hover:bg-red-800"
              onClick={handleCreateInvoice}
              disabled={raisingInvoice}
            >
              {raisingInvoice ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Creating…</> : "Create Invoice"}
            </Button>
          </div>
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
        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">Amount Paid (£)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={markPaidAmount}
              onChange={e => setMarkPaidAmount(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">Payment Date</label>
            <input
              type="date"
              value={markPaidDate}
              onChange={e => setMarkPaidDate(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-slate-700">Payment Method</label>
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
            <label className="text-sm font-medium text-slate-700">Notes <span className="text-slate-400 font-normal">(optional)</span></label>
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
            disabled={!!markingPaidId}
            onClick={handleMarkPaid}
          >
            {markingPaidId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <DollarSign className="h-3.5 w-3.5" />}
            {markingPaidId ? "Saving…" : "Confirm Payment"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    {/* Edit Invoice Modal */}
    <Dialog open={showEditInvoiceModal} onOpenChange={setShowEditInvoiceModal}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5 text-red-600" /> Edit Invoice {editingInvoice?.invoiceNumber}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* Dates + VAT */}
          <div className="grid grid-cols-3 gap-3">
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-600">Issue Date</label>
              <Input type="date" value={editInvIssueDate} onChange={e => setEditInvIssueDate(e.target.value)} className="h-9" />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-600">Due Date</label>
              <Input type="date" value={editInvDueDate} onChange={e => setEditInvDueDate(e.target.value)} className="h-9" />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium text-slate-600">VAT Rate (%)</label>
              <Input type="number" value={editInvVatRate} onChange={e => setEditInvVatRate(Number(e.target.value))} className="h-9" />
            </div>
          </div>

          {/* P.O. Number */}
          <div className="grid gap-1.5">
            <label className="text-xs font-medium text-slate-600">P.O. Number <span className="text-slate-400 font-normal">(optional)</span></label>
            <Input className="h-9" placeholder="Client purchase order reference" value={editInvPurchaseOrderNo} onChange={e => setEditInvPurchaseOrderNo(e.target.value)} />
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-600 uppercase tracking-wide">Line Items</label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setEditInvLineItems(prev => [...prev, { id: String(Date.now()), description: "", qty: 1, unitPrice: 0, included: true }])}
              >
                <Plus className="h-3 w-3 mr-1" /> Add Line
              </Button>
            </div>

            <div className="grid gap-1">
              <div className="grid grid-cols-[20px_1fr_60px_90px_24px] gap-2 px-1">
                <span />
                <span className="text-[10px] text-slate-400 uppercase">Description</span>
                <span className="text-[10px] text-slate-400 uppercase text-center">Qty</span>
                <span className="text-[10px] text-slate-400 uppercase text-right">Unit Price</span>
                <span />
              </div>

              {editInvLineItems.map((li, idx) => (
                <div key={li.id} className="grid grid-cols-[20px_1fr_60px_90px_24px] gap-2 items-center">
                  <input
                    type="checkbox"
                    checked={li.included}
                    onChange={e => setEditInvLineItems(prev => prev.map((x, i) => i === idx ? { ...x, included: e.target.checked } : x))}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-red-700"
                  />
                  <Input
                    className="h-8 text-sm"
                    placeholder="Description"
                    value={li.description}
                    onChange={e => setEditInvLineItems(prev => prev.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))}
                  />
                  <Input
                    type="number"
                    className="h-8 text-sm text-center"
                    value={li.qty}
                    min={0}
                    onChange={e => setEditInvLineItems(prev => prev.map((x, i) => i === idx ? { ...x, qty: Number(e.target.value) } : x))}
                  />
                  <Input
                    type="number"
                    className="h-8 text-sm text-right"
                    value={li.unitPrice}
                    min={0}
                    step={0.01}
                    onChange={e => setEditInvLineItems(prev => prev.map((x, i) => i === idx ? { ...x, unitPrice: Number(e.target.value) } : x))}
                  />
                  <button
                    type="button"
                    onClick={() => setEditInvLineItems(prev => prev.filter((_, i) => i !== idx))}
                    className="text-slate-300 hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Totals */}
            {(() => {
              const subtotal = editInvLineItems.filter(li => li.included).reduce((s, li) => s + li.qty * li.unitPrice, 0);
              const vatAmount = subtotal * editInvVatRate / 100;
              return (
                <div className="border-t border-slate-100 pt-2 space-y-1 text-sm">
                  <div className="flex justify-between text-slate-500">
                    <span>Subtotal</span><span>£{subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>VAT ({editInvVatRate}%)</span><span>£{vatAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-slate-900">
                    <span>Total</span><span>£{(subtotal + vatAmount).toFixed(2)}</span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Payment Terms */}
          <div className="grid gap-1.5">
            <label className="text-xs font-medium text-slate-600">Payment Terms</label>
            <Input className="h-9" placeholder="e.g. Payment due within 30 days" value={editInvPaymentTerms} onChange={e => setEditInvPaymentTerms(e.target.value)} />
          </div>

          {/* Notes */}
          <div className="grid gap-1.5">
            <label className="text-xs font-medium text-slate-600">Notes</label>
            <textarea
              className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-red-400"
              rows={3}
              placeholder="Additional notes…"
              value={editInvNotes}
              onChange={e => setEditInvNotes(e.target.value)}
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button variant="outline" onClick={() => setShowEditInvoiceModal(false)}>Cancel</Button>
            <Button
              className="bg-red-700 hover:bg-red-800"
              onClick={handleSaveEditedInvoice}
              disabled={savingEditInvoice}
            >
              {savingEditInvoice ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Saving…</> : "Save Changes"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}
