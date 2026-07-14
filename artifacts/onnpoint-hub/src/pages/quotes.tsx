import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { ProjectTable } from "@/components/projects/project-table";
import { useListItems, useListStages } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

export default function QuotesPage() {
  const { data: stages } = useListStages();
  const { data: items } = useListItems(undefined, { query: { refetchInterval: 60000 } });
  const [createTrigger, setCreateTrigger] = useState(0);

  const quoteStages = stages?.filter(s => s.boardType === "quotes") ?? [];
  const quoteStageIds = quoteStages.map(s => s.id);

  const quoteItems = items?.filter(i => quoteStageIds.includes(i.stageId)) ?? [];
  const totalValue = quoteItems.reduce((s, i) => s + (i.valueGbp ? Number(i.valueGbp) : 0), 0);

  return (
    <AppShell>
      <div className="flex flex-col h-full gap-0 -m-6">
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200 shrink-0">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Quotes</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {quoteItems.length} quote{quoteItems.length !== 1 ? "s" : ""}
              {totalValue > 0 && ` · £${totalValue.toLocaleString("en-GB")} quoted`}
            </p>
          </div>
          <Button className="bg-red-700 hover:bg-red-800 h-9" onClick={() => setCreateTrigger(t => t + 1)}>
            <Plus className="mr-2 h-4 w-4" /> New Quote
          </Button>
        </div>

        <div className="flex-1 flex flex-col overflow-hidden">
          {stages ? (
            <ProjectTable
              items={quoteItems}
              pageStageIds={quoteStageIds}
              defaultNewStageId={quoteStageIds[0]}
              boardType="quotes"
              emptyMessage="No quotes yet"
              createTrigger={createTrigger}
            />
          ) : (
            <div className="text-center py-16 text-slate-400 text-sm">Loading stages...</div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
