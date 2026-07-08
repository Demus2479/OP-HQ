import { AppShell } from "@/components/layout/app-shell";
import { useGetDashboardStats, useGetPipelineBreakdown, useGetUpcomingAppointments, useGetRecentActivity } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend } from "recharts";
import { format } from "date-fns";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";

const API = import.meta.env.VITE_API_URL ?? "";

type StageCount = { stageId: number; stageName: string; boardType: string; color: string; count: number; valueGbp: number };

const BOARD_ORDER = ["enquiries", "quotes", "live-projects"];
const BOARD_LABELS: Record<string, string> = {
  "enquiries": "Enquiries",
  "quotes": "Quotes",
  "live-projects": "Live Projects",
};

export default function DashboardPage() {
  const [, navigate] = useLocation();
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats();
  const { data: pipelineBreakdown, isLoading: pipelineLoading } = useGetPipelineBreakdown();
  const { data: upcomingEventsRaw, isLoading: appointmentsLoading } = useGetUpcomingAppointments();
  const { data: recentActivity, isLoading: activityLoading } = useGetRecentActivity();
  const { data: invoicedByMonth, isLoading: invoicedLoading } = useQuery<{ month: string; label: string; totalInvoiced: number }[]>({
    queryKey: ["invoiced-by-month"],
    queryFn: () => fetch(`${API}/api/dashboard/invoiced-by-month`).then(r => r.json()),
  });
  const { data: pipelineActivity, isLoading: activityChartLoading } = useQuery<{ month: string; label: string; enquiries: number; quotesIssued: number; quotesAccepted: number; projectsInvoiced: number }[]>({
    queryKey: ["pipeline-activity"],
    queryFn: () => fetch(`${API}/api/dashboard/pipeline-activity`).then(r => r.json()),
  });

  const upcomingEvents = upcomingEventsRaw as unknown as Array<{ id: number; title: string; start_date: string; end_date: string; color: string; item_title: string | null; item_site_address: string | null }>;
  const stageCounts = (stats as unknown as { stageCounts?: StageCount[] })?.stageCounts ?? [];

  const groupedStages = BOARD_ORDER.map(bt => ({
    boardType: bt,
    label: BOARD_LABELS[bt],
    stages: stageCounts.filter(s => s.boardType === bt),
  })).filter(g => g.stages.length > 0);

  return (
    <AppShell>
      <div className="grid gap-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <div className="flex gap-2">
            <button onClick={() => navigate("/quotes")} className="bg-red-700 text-white px-4 py-2 rounded-md hover:bg-red-800 transition-colors text-sm font-medium">New Quote</button>
            <button onClick={() => navigate("/live-projects")} className="bg-slate-900 text-white px-4 py-2 rounded-md hover:bg-slate-800 transition-colors text-sm font-medium">New Project</button>
          </div>
        </div>

        {/* Stage counts by board */}
        {statsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => <Card key={i} className="animate-pulse bg-slate-100 h-36" />)}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {groupedStages.map(group => (
              <Card key={group.boardType} className="overflow-hidden">
                <CardHeader className="pb-2 pt-4 px-5">
                  <CardTitle className="text-sm font-semibold text-slate-500 uppercase tracking-wide">{group.label}</CardTitle>
                </CardHeader>
                <CardContent className="px-5 pb-4 space-y-2">
                  {group.stages.map(s => (
                    <div key={s.stageId} className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }} />
                        <span className="text-sm text-slate-700 truncate">{s.stageName}</span>
                        {s.valueGbp > 0 && (
                          <span className="text-xs text-slate-400 whitespace-nowrap">(£{s.valueGbp.toLocaleString("en-GB")})</span>
                        )}
                      </div>
                      <span className="text-lg font-bold text-slate-900 ml-2">{s.count}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Key metrics row */}
        {statsLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => <Card key={i} className="animate-pulse bg-slate-100 h-24" />)}
          </div>
        ) : stats ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatsCard title="Pipeline Value" value={`£${(stats.pipelineValueGbp ?? 0).toLocaleString("en-GB")}`} />
            <StatsCard title="Overdue Items" value={stats.overdueItems} valueClass={stats.overdueItems > 0 ? "text-red-600" : ""} />
            <StatsCard title="Total Clients" value={stats.totalClients} />
            <StatsCard title="Draft Invoices" value={stats.draftInvoices} />
          </div>
        ) : null}

        {/* Pipeline Activity by Month */}
        <Card>
          <CardHeader>
            <CardTitle>Pipeline Activity — Last 12 Months</CardTitle>
          </CardHeader>
          <CardContent>
            {activityChartLoading ? (
              <div className="h-72 bg-slate-100 animate-pulse rounded-md" />
            ) : pipelineActivity && pipelineActivity.length > 0 ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pipelineActivity} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: "#f8fafc" }}
                      contentStyle={{ borderRadius: "8px", border: "1px solid #e2e8f0" }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "12px" }} />
                    <Bar dataKey="enquiries" name="Enquiries Received" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="quotesIssued" name="Quotes Issued" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="quotesAccepted" name="Quotes Accepted" fill="#10b981" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="projectsInvoiced" name="Projects Invoiced" fill="#b91c1c" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-72 flex items-center justify-center text-slate-500 text-sm">No pipeline activity data</div>
            )}
          </CardContent>
        </Card>

        {/* Invoiced by Month */}
        <Card>
          <CardHeader>
            <CardTitle>Invoiced — Last 12 Months</CardTitle>
          </CardHeader>
          <CardContent>
            {invoicedLoading ? (
              <div className="h-64 bg-slate-100 animate-pulse rounded-md" />
            ) : invoicedByMonth && invoicedByMonth.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={invoicedByMonth} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#64748b", fontSize: 11 }}
                      tickFormatter={(v) => v === 0 ? "£0" : `£${(v / 1000).toFixed(0)}k`}
                      allowDecimals={false}
                    />
                    <Tooltip
                      cursor={{ fill: "#f8fafc" }}
                      contentStyle={{ borderRadius: "8px", border: "1px solid #e2e8f0" }}
                      formatter={(value: number) => [`£${value.toLocaleString("en-GB")}`, "Invoiced"]}
                      labelFormatter={(label) => label}
                    />
                    <Bar dataKey="totalInvoiced" radius={[4, 4, 0, 0]} fill="#b91c1c" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-slate-500 text-sm">No invoiced data in the last 12 months</div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Pipeline Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              {pipelineLoading ? (
                 <div className="h-64 bg-slate-100 animate-pulse rounded-md"></div>
              ) : pipelineBreakdown && pipelineBreakdown.length > 0 ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pipelineBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="stageName" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                      <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} allowDecimals={false} />
                      <Tooltip cursor={{fill: '#f8fafc'}} contentStyle={{borderRadius: '8px', border: '1px solid #e2e8f0'}} />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {pipelineBreakdown.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.stageColor || '#b91c1c'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-slate-500">No pipeline data</div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming Calendar Events</CardTitle>
            </CardHeader>
            <CardContent>
              {appointmentsLoading ? (
                <div className="space-y-4">
                  {[...Array(3)].map((_, i) => <div key={i} className="h-12 bg-slate-100 animate-pulse rounded-md"></div>)}
                </div>
              ) : upcomingEvents && upcomingEvents.length > 0 ? (
                <div className="space-y-3">
                  {upcomingEvents.slice(0, 5).map(ev => {
                    const start = format(new Date(ev.start_date + "T00:00:00"), "MMM d");
                    const end = format(new Date(ev.end_date + "T00:00:00"), "MMM d");
                    const dateLabel = start === end ? start : `${start} – ${end}`;
                    return (
                      <div key={ev.id} className="flex items-start gap-3 border-b border-slate-100 pb-3 last:border-0">
                        <div className="w-3 h-3 rounded-full mt-1 flex-shrink-0" style={{ backgroundColor: ev.color || "#b91c1c" }} />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-slate-900 text-sm truncate">{ev.title}</p>
                          {ev.item_title && <p className="text-xs text-slate-500 truncate">{ev.item_title}</p>}
                        </div>
                        <p className="text-xs font-medium text-slate-600 whitespace-nowrap">{dateLabel}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-6 text-slate-500 text-sm">No upcoming calendar events</div>
              )}
            </CardContent>
          </Card>
        </div>

      </div>
    </AppShell>
  );
}

function StatsCard({ title, value, valueClass = "" }: { title: string, value: string | number, valueClass?: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">{title}</p>
        <p className={`text-2xl font-bold text-slate-900 ${valueClass}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
