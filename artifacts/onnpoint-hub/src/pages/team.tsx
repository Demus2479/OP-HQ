import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { useListTeamMembers, useUpdateTeamMember, getListTeamMembersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Edit2, Users } from "lucide-react";
import { toast } from "sonner";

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

export default function TeamPage() {
  const queryClient = useQueryClient();
  const { data: members, isLoading } = useListTeamMembers();
  const updateMember = useUpdateTeamMember();

  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [form, setForm] = useState({ role: "", name: "" });

  function startEdit(member: TeamMember) {
    setEditing(member);
    setForm({ role: member.role, name: member.name });
  }

  async function handleUpdate() {
    if (!editing) return;
    try {
      await updateMember.mutateAsync({
        data: { role: form.role, name: form.name },
        params: { id: editing.id },
      });
      queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });
      toast.success("Team member updated");
      setEditing(null);
    } catch {
      toast.error("Failed to update team member");
    }
  }

  return (
    <AppShell>
      <div className="grid gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Team</h1>
            <p className="text-sm text-slate-500 mt-0.5">Team members who have signed in to OnnPoint Hub</p>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => <div key={i} className="h-32 bg-slate-100 animate-pulse rounded-lg" />)}
          </div>
        ) : members && members.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {members.map(member => (
              <div key={member.id} data-testid={`card-team-${member.id}`} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col items-center text-center gap-3 hover:border-teal-300 transition-colors relative group">
                <Avatar className="h-16 w-16 border-2 border-slate-100">
                  <AvatarImage src={member.avatarUrl ?? undefined} />
                  <AvatarFallback className="bg-teal-100 text-teal-700 text-lg font-semibold">
                    {member.name?.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)}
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
                  className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-700"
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
            <p className="text-sm mt-1">Team members appear here automatically when they sign in to OnnPoint Hub.</p>
          </div>
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={() => setEditing(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Edit Team Member</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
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
              <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button className="bg-teal-700 hover:bg-teal-800" onClick={handleUpdate} disabled={updateMember.isPending} data-testid="button-save-member">
                {updateMember.isPending ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
