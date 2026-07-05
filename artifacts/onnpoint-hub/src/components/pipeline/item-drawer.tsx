import { useState, useEffect } from "react";
import {
  useGetItem, useUpdateItem, useMoveItem, useListStages, useListClients,
  useListSubtasks, useCreateSubtask, useUpdateSubtask, useDeleteSubtask,
  useListComments, useCreateComment, useDeleteComment,
  useListItemAttachments, useListActivity,
  useListTeamMembers, useGetItemAssignees, useSetItemAssignees,
  getGetItemQueryKey, getListSubtasksQueryKey, getListCommentsQueryKey,
  getListItemAttachmentsQueryKey, getListActivityQueryKey, getListItemsQueryKey,
  getGetItemAssigneesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const API = import.meta.env.VITE_API_URL ?? "";

interface QuoteTokenInfo {
  id: number;
  status: string;
  quoteRef?: string | null;
  clientName?: string | null;
  signedAt?: string | null;
  signedByName?: string | null;
  signedPdfPath?: string | null;
}

function useQuoteToken(itemId: number | null) {
  const [data, setData] = useState<QuoteTokenInfo | null>(null);
  useEffect(() => {
    if (!itemId) return;
    fetch(`${API}/api/items/${itemId}/quote-token`)
      .then(r => r.ok ? r.json() : null)
      .then(setData)
      .catch(() => {});
  }, [itemId]);
  return data;
}
import { Sheet, SheetContent, SheetHeader } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  CheckSquare, MessageSquare, Paperclip, Activity, Briefcase, Users,
  Calendar, Plus, Trash2, Send, Clock, X, ChevronDown, FileDown, CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { useUser } from "@clerk/react";

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "bg-red-100 text-red-700 border-red-200",
  high: "bg-orange-100 text-orange-700 border-orange-200",
  medium: "bg-amber-100 text-amber-700 border-amber-200",
  low: "bg-blue-100 text-blue-700 border-blue-200",
};

const TABS = [
  { id: "overview", label: "Overview", icon: Briefcase },
  { id: "subtasks", label: "Subtasks", icon: CheckSquare },
  { id: "comments", label: "Comments", icon: MessageSquare },
  { id: "attachments", label: "Files", icon: Paperclip },
  { id: "activity", label: "Activity", icon: Activity },
] as const;

type Tab = typeof TABS[number]["id"];

interface ItemDrawerProps {
  itemId: number | null;
  onClose: () => void;
}

export function ItemDrawer({ itemId, onClose }: ItemDrawerProps) {
  const queryClient = useQueryClient();
  const { user } = useUser();
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [newComment, setNewComment] = useState("");
  const [newSubtask, setNewSubtask] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: item, isLoading } = useGetItem(itemId!, {
    query: { enabled: !!itemId, queryKey: getGetItemQueryKey(itemId!) },
  });
  const { data: stages } = useListStages();
  const { data: clients } = useListClients();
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
      await createComment.mutateAsync({ data: { body: newComment, itemId, authorId: user.id } });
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

  const completedSubtasks = subtasks?.filter(s => s.completed).length ?? 0;
  const totalSubtasks = subtasks?.length ?? 0;
  const progressPct = totalSubtasks > 0 ? (completedSubtasks / totalSubtasks) * 100 : 0;

  const isApprovedKickoff = stages?.find(s => s.id === item?.stageId)?.name?.toLowerCase().includes("kickoff");
  const isCompleted = stages?.find(s => s.id === item?.stageId)?.name?.toLowerCase().includes("complet");

  return (
    <Sheet open={!!itemId} onOpenChange={open => !open && onClose()}>
      <SheetContent className="w-[680px] max-w-full sm:max-w-[680px] p-0 flex flex-col gap-0 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-64 text-slate-400">Loading...</div>
        ) : item ? (
          <>
            {/* Header */}
            <div className="px-6 pt-6 pb-4 border-b border-slate-200 bg-white">
              <div className="flex items-start justify-between gap-3 mb-3">
                <h2 className="text-xl font-bold text-slate-900 leading-tight flex-1">{item.title}</h2>
                <button onClick={onClose} className="p-1.5 rounded-md hover:bg-slate-100 text-slate-400">
                  <X className="h-5 w-5" />
                </button>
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
                {item.valueGbp != null && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-100">
                    £{Number(item.valueGbp).toLocaleString("en-GB")}
                  </span>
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
            </div>

            {/* Tabs */}
            <div className="flex border-b border-slate-200 bg-white px-6 overflow-x-auto">
              {TABS.map(tab => {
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

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-6">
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
                      <Select value={item.priority ?? ""} onValueChange={v => handleFieldChange("priority", v)}>
                        <SelectTrigger className="h-9"><SelectValue placeholder="No priority" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="urgent">Urgent</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                          <SelectItem value="medium">Medium</SelectItem>
                          <SelectItem value="low">Low</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Client</label>
                      <Select value={item.clientId ? String(item.clientId) : ""} onValueChange={v => handleFieldChange("clientId", v ? Number(v) : null)}>
                        <SelectTrigger className="h-9"><SelectValue placeholder="No client" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="">None</SelectItem>
                          {clients?.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Value (£)</label>
                      <Input
                        type="number"
                        className="h-9"
                        defaultValue={item.valueGbp ?? ""}
                        onBlur={e => handleFieldChange("valueGbp", e.target.value || null)}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Due Date</label>
                      <Input type="date" className="h-9" defaultValue={item.dueDate ?? ""} onBlur={e => handleFieldChange("dueDate", e.target.value || null)} />
                    </div>
                    <div className="grid gap-1.5">
                      <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Target Submission</label>
                      <Input type="date" className="h-9" defaultValue={item.targetSubmissionDate ?? ""} onBlur={e => handleFieldChange("targetSubmissionDate", e.target.value || null)} />
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Description</label>
                    <Textarea
                      rows={3}
                      defaultValue={item.description ?? ""}
                      onBlur={e => handleFieldChange("description", e.target.value)}
                      placeholder="Project description..."
                    />
                  </div>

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

                  {/* Assignees */}
                  <div className="grid gap-2">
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
                  </div>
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
                  {attachments?.length === 0 ? (
                    <div className="text-center py-10 text-slate-400">
                      <Paperclip className="h-8 w-8 mx-auto mb-2" />
                      <p className="text-sm">No files attached</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {attachments?.map(att => (
                        <div key={att.id} className="flex items-center gap-3 p-3 rounded-md border border-slate-200 hover:border-slate-300 bg-white">
                          <Paperclip className="h-4 w-4 text-slate-400 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{att.filename}</p>
                            {att.sizeBytes && <p className="text-xs text-slate-400">{(att.sizeBytes / 1024).toFixed(0)} KB</p>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="text-center py-2">
                    <p className="text-xs text-slate-400">File uploads available in the full version</p>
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
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
