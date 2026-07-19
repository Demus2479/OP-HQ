import { useState, useRef } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { useListTeamMembers, useUpdateTeamMember, getListTeamMembersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Edit2, Users, UserPlus, Mail, Camera, X, Loader2 } from "lucide-react";
import { toast } from "sonner";

const API = import.meta.env.VITE_API_URL ?? "";

const ROLES = ["Admin", "Manager", "Engineer", "Viewer"];

const roleBadgeColors: Record<string, string> = {
  Admin: "bg-red-100 text-red-700",
  Manager: "bg-purple-100 text-purple-700",
  Engineer: "bg-blue-100 text-blue-700",
  Viewer: "bg-slate-100 text-slate-600",
};

type TeamMember = {
  id: string;
  name: string;
  email?: string | null;
  role: string;
  avatarUrl?: string | null;
};

function avatarSrc(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("http")) return url;
  return `${API}/api/storage${url}`;
}

function initials(name: string) {
  return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
}

export default function TeamPage() {
  const queryClient = useQueryClient();
  const { data: members, isLoading } = useListTeamMembers();
  const updateMember = useUpdateTeamMember();

  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [form, setForm] = useState({ role: "", name: "", avatarUrl: "" });
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);

  function startEdit(member: TeamMember) {
    setEditing(member);
    setForm({ role: member.role, name: member.name, avatarUrl: member.avatarUrl ?? "" });
    setAvatarPreview(null);
  }

  async function handleAvatarFile(file: File) {
    if (!file) return;
    const localPreview = URL.createObjectURL(file);
    setAvatarPreview(localPreview);
    setAvatarUploading(true);
    try {
      const urlResp = await fetch(`${API}/api/storage/uploads/request-url`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, contentType: file.type }),
      });
      if (!urlResp.ok) throw new Error("Failed to get upload URL");
      const { uploadUrl, objectPath } = await urlResp.json();

      const putResp = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!putResp.ok) throw new Error("Upload failed");

      setForm(f => ({ ...f, avatarUrl: objectPath }));
    } catch (err: unknown) {
      setAvatarPreview(null);
      toast.error(err instanceof Error ? err.message : "Failed to upload photo");
    } finally {
      setAvatarUploading(false);
    }
  }

  async function handleUpdate() {
    if (!editing) return;
    try {
      await updateMember.mutateAsync({
        id: editing.id,
        data: {
          role: form.role,
          name: form.name,
          ...(form.avatarUrl !== (editing.avatarUrl ?? "") ? { avatarUrl: form.avatarUrl || null } : {}),
        },
      });
      queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });
      toast.success("Team member updated");
      setEditing(null);
    } catch {
      toast.error("Failed to update team member");
    }
  }

  async function handleInvite() {
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      const res = await fetch(`${API}/api/team/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          redirectUrl: `${window.location.origin}/sign-in`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to send invitation");
      toast.success(`Invitation sent to ${inviteEmail.trim()}`);
      setInviteEmail("");
      setInviteOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to send invitation");
    } finally {
      setInviting(false);
    }
  }

  const currentAvatarSrc = avatarPreview ?? (form.avatarUrl ? avatarSrc(form.avatarUrl) : undefined);

  return (
    <AppShell>
      <div className="grid gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Team</h1>
            <p className="text-sm text-slate-500 mt-0.5">Staff members with access to OnnPoint Hub</p>
          </div>
          <Button
            className="bg-red-700 hover:bg-red-800"
            onClick={() => setInviteOpen(true)}
            data-testid="button-invite-member"
          >
            <UserPlus className="h-4 w-4 mr-2" />
            Invite Staff Member
          </Button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => <div key={i} className="h-32 bg-slate-100 animate-pulse rounded-lg" />)}
          </div>
        ) : members && members.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {members.map(member => (
              <div key={member.id} data-testid={`card-team-${member.id}`} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col items-center text-center gap-3 hover:border-red-300 transition-colors relative group">
                <Avatar className="h-16 w-16 border-2 border-slate-100">
                  <AvatarImage src={avatarSrc(member.avatarUrl)} />
                  <AvatarFallback className="bg-red-100 text-red-700 text-lg font-semibold">
                    {initials(member.name)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-semibold text-slate-900">{member.name}</p>
                  {member.email && <p className="text-xs text-slate-500 mt-0.5 truncate max-w-full">{member.email}</p>}
                </div>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${roleBadgeColors[member.role] || roleBadgeColors.Viewer}`}>
                  {member.role}
                </span>
                <button
                  className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700"
                  onClick={() => startEdit(member)}
                  data-testid={`button-edit-member-${member.id}`}
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 text-slate-500">
            <Users className="h-12 w-12 mx-auto mb-3 text-slate-300" />
            <p className="font-medium text-slate-700">No team members yet</p>
            <p className="text-sm mt-1">Invite your first staff member to get started.</p>
          </div>
        )}
      </div>

      {/* Invite Dialog */}
      <Dialog open={inviteOpen} onOpenChange={v => { setInviteOpen(v); if (!v) setInviteEmail(""); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-red-700" />
              Invite Staff Member
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <p className="text-sm text-slate-500">
              Enter their email address and we'll send them an invitation link to set up their account.
            </p>
            <div className="grid gap-1.5">
              <Label>Email Address</Label>
              <Input
                type="email"
                placeholder="colleague@example.com"
                value={inviteEmail}
                onChange={e => setInviteEmail(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleInvite()}
                autoFocus
                data-testid="input-invite-email"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setInviteOpen(false)}>Cancel</Button>
              <Button
                className="bg-red-700 hover:bg-red-800"
                onClick={handleInvite}
                disabled={inviting || !inviteEmail.trim()}
                data-testid="button-send-invite"
              >
                {inviting ? "Sending..." : "Send Invitation"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editing} onOpenChange={open => { if (!open) { setEditing(null); setAvatarPreview(null); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Edit Team Member</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">

            {/* Avatar upload */}
            <div className="flex flex-col items-center gap-2">
              <div className="relative group/avatar">
                <Avatar className="h-20 w-20 border-2 border-slate-200">
                  {avatarUploading ? (
                    <div className="h-full w-full flex items-center justify-center bg-slate-100">
                      <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                    </div>
                  ) : (
                    <>
                      <AvatarImage src={currentAvatarSrc} />
                      <AvatarFallback className="bg-red-100 text-red-700 text-2xl font-semibold">
                        {editing ? initials(editing.name) : ""}
                      </AvatarFallback>
                    </>
                  )}
                </Avatar>
                <button
                  type="button"
                  className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover/avatar:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity flex items-center justify-center"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={avatarUploading}
                  title="Upload photo"
                >
                  <Camera className="h-5 w-5 text-white" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="text-xs text-red-700 hover:underline font-medium"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={avatarUploading}
                >
                  {avatarUploading ? "Uploading…" : currentAvatarSrc ? "Change photo" : "Upload photo"}
                </button>
                {currentAvatarSrc && !avatarUploading && (
                  <button
                    type="button"
                    className="text-xs text-slate-400 hover:text-slate-600 flex items-center gap-0.5"
                    onClick={() => {
                      setAvatarPreview(null);
                      setForm(f => ({ ...f, avatarUrl: "" }));
                    }}
                    title="Remove photo"
                  >
                    <X className="h-3 w-3" /> Remove
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) handleAvatarFile(file);
                  e.target.value = "";
                }}
              />
            </div>

            <div className="grid gap-1.5">
              <Label>Name</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} data-testid="input-member-name" />
            </div>
            <div className="grid gap-1.5">
              <Label>Role</Label>
              <Select value={form.role} onValueChange={v => setForm(f => ({ ...f, role: v }))}>
                <SelectTrigger data-testid="select-member-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => { setEditing(null); setAvatarPreview(null); }}>Cancel</Button>
              <Button
                className="bg-red-700 hover:bg-red-800"
                onClick={handleUpdate}
                disabled={updateMember.isPending || avatarUploading}
                data-testid="button-save-member"
              >
                {updateMember.isPending ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
