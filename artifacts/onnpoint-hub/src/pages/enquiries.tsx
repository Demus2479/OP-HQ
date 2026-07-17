import { AppShell } from "@/components/layout/app-shell";
import { ProjectTable } from "@/components/projects/project-table";
import { useListItems, useListStages } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useState, useMemo } from "react";
import { useSearch } from "wouter";

export default function EnquiriesPage() {
  const { data: stages } = useListStages();
  const { data: items } = useListItems();
  const [createTrigger, setCreateTrigger] = useState(0);
  const search = useSearch();

  const enquiryStages = stages?.filter(s => (s as any).boardType === "enquiries") ?? [];
  const enquiryStageIds = enquiryStages.map(s => s.id);

  const enquiryItems = items?.filter(i => enquiryStageIds.includes(i.stageId)) ?? [];
  const totalValue = enquiryItems.reduce((s, i) => s + (i.valueGbp ? Number(i.valueGbp) : 0), 0);

  const initialSelectedItemId = useMemo(() => {
    const params = new URLSearchParams(search);
    const openRef = params.get("openRef");
    if (!openRef || !items) return null;
    const match = items.find(i => (i as any).refNumber === openRef);
    return match?.id ?? null;
  }, [search, items]);

  return (
    <AppShell>
      <div className="flex flex-col h-full gap-0 -m-6">
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200 shrink-0">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Enquiries</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {enquiryItems.length} enquir{enquiryItems.length === 1 ? "y" : "ies"}
              {totalValue > 0 && ` · £${totalValue.toLocaleString("en-GB")} potential`}
            </p>
          </div>
          <Button className="bg-red-700 hover:bg-red-800 h-9" onClick={() => setCreateTrigger(n => n + 1)} data-testid="button-new-enquiry">
            <Plus className="mr-2 h-4 w-4" /> New Enquiry
          </Button>
        </div>

        <div className="flex-1 flex flex-col overflow-hidden">
          {stages ? (
            <ProjectTable
              items={enquiryItems}
              pageStageIds={enquiryStageIds}
              defaultNewStageId={enquiryStageIds[0]}
              boardType="enquiries"
              emptyMessage="No enquiries yet — click 'New Enquiry' to add one"
              createTrigger={createTrigger}
              initialSelectedItemId={initialSelectedItemId}
            />
          ) : (
            <div className="text-center py-16 text-slate-400 text-sm">Loading stages...</div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
