import { AppShell } from "@/components/layout/app-shell";
import { ProjectTable } from "@/components/projects/project-table";
import { useListItems, useListStages } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

export default function LiveProjectsPage() {
  const { data: stages } = useListStages();
  const { data: items } = useListItems();

  const liveStages = stages?.filter(s =>
    !/enquir|quot|pending/i.test(s.name)
  ) ?? [];
  const liveStageIds = liveStages.map(s => s.id);

  const liveItems = items?.filter(i => liveStageIds.includes(i.stageId)) ?? [];
  const totalValue = liveItems.reduce((s, i) => s + (i.valueGbp ? Number(i.valueGbp) : 0), 0);

  return (
    <AppShell>
      <div className="flex flex-col h-full gap-0 -m-6">
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200 shrink-0">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Live Projects</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {liveItems.length} active project{liveItems.length !== 1 ? "s" : ""}
              {totalValue > 0 && ` · £${totalValue.toLocaleString("en-GB")} in pipeline`}
            </p>
          </div>
          <Button className="bg-red-700 hover:bg-red-800 h-9">
            <Plus className="mr-2 h-4 w-4" /> New Project
          </Button>
        </div>

        <div className="flex-1 flex flex-col overflow-hidden">
          {liveStageIds.length > 0 ? (
            <ProjectTable
              items={liveItems}
              pageStageIds={liveStageIds}
              defaultNewStageId={liveStageIds[0]}
              boardType="live-projects"
              emptyMessage="No live projects yet"
            />
          ) : (
            <div className="text-center py-16 text-slate-400 text-sm">Loading stages...</div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
