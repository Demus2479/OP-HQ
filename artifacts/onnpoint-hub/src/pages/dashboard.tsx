import { AppShell } from "@/components/layout/app-shell";
import { useGetDashboardStats, useGetPipelineBreakdown, useGetUpcomingAppointments, useGetRecentActivity } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { format } from "date-fns";
import { useLocation } from "wouter";

export default function DashboardPage() {
  const [, navigate] = useLocation();
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats();
  const { data: pipelineBreakdown, isLoading: pipelineLoading } = useGetPipelineBreakdown();
  const { data: upcomingAppointments, isLoading: appointmentsLoading } = useGetUpcomingAppointments();
  const { data: recentActivity, isLoading: activityLoading } = useGetRecentActivity();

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

        {statsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(8)].map((_, i) => (
              <Card key={i} className="animate-pulse bg-slate-100 h-24"></Card>
            ))}
          </div>
        ) : stats ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatsCard title="Active Projects" value={stats.activeProjects} />
            <StatsCard title="Pipeline Value" value={`£${stats.pipelineValueGbp?.toLocaleString() || 0}`} />
            <StatsCard title="Quotes Awaiting" value={stats.quotesAwaitingResponse} />
            <StatsCard title="Appointments This Week" value={stats.appointmentsThisWeek} />
            <StatsCard title="Completion Rate" value={`${stats.completionRate}%`} />
            <StatsCard title="Overdue Items" value={stats.overdueItems} valueClass={stats.overdueItems > 0 ? "text-red-600" : ""} />
            <StatsCard title="Total Clients" value={stats.totalClients} />
            <StatsCard title="Draft Invoices" value={stats.draftInvoices} />
          </div>
        ) : null}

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
                      <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                      <Tooltip cursor={{fill: '#f8fafc'}} contentStyle={{borderRadius: '8px', border: '1px solid #e2e8f0'}} />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {pipelineBreakdown.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.stageColor || '#0F766E'} />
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
              <CardTitle>Upcoming Appointments</CardTitle>
            </CardHeader>
            <CardContent>
              {appointmentsLoading ? (
                <div className="space-y-4">
                  {[...Array(3)].map((_, i) => <div key={i} className="h-12 bg-slate-100 animate-pulse rounded-md"></div>)}
                </div>
              ) : upcomingAppointments && upcomingAppointments.length > 0 ? (
                <div className="space-y-4">
                  {upcomingAppointments.slice(0, 5).map(app => (
                    <div key={app.id} className="flex justify-between items-start border-b border-slate-100 pb-3 last:border-0">
                      <div>
                        <p className="font-medium text-slate-900 text-sm">{app.title}</p>
                        <p className="text-xs text-slate-500">{app.clientName}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-medium text-slate-900">{format(new Date(app.scheduledAt), 'MMM d, h:mm a')}</p>
                        <span className="text-[10px] px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full inline-block mt-1">{app.type}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-slate-500 text-sm">No upcoming appointments</div>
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
      <CardContent className="p-6">
        <p className="text-sm font-medium text-slate-500 mb-1">{title}</p>
        <p className={`text-3xl font-bold text-slate-900 ${valueClass}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
