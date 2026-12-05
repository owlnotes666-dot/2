"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { inboxService } from "@/features/support/api/inbox.service";
import { dashboardService } from "@/features/support/api/dashboard.service";
import type { DashboardActivity, DashboardOverview } from "@/features/support/api/dashboard.service";
import { performanceIntelligenceService } from "@/features/support/api/performance-intelligence.service";
import MotionReveal from "@/shared/components/motion/MotionReveal";
import PageLoading from "@/shared/components/states/PageLoading";


const panelClass = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900";
const inputClass = "h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200";
function dateInputValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
function shiftDate(value: string, days: number) {
  const date = new Date(value + "T00:00:00");
  date.setDate(date.getDate() + days);
  return dateInputValue(date);
}
function toStart(value: string, timezone: string) {
  const partsDate = value.split("-").map(Number);
  const target = Date.UTC(partsDate[0], partsDate[1] - 1, partsDate[2]);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(target));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const represented = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute), Number(values.second));
  return new Date(target - (represented - target)).toISOString();
}
function formatMinutes(value: number | null | undefined) {
  if (value == null) return "—";
  if (value < 60) return value.toFixed(1) + " min";
  const hours = Math.floor(value / 60);
  const minutes = Math.round(value % 60);
  return minutes ? hours + "h " + minutes + "m" : hours + "h";
}
function formatPercent(value: number | null | undefined) {
  return value == null ? "—" : value.toFixed(1) + "%";
}
function MetricCard({ label, value, detail, href, tone = "default" }: {
  label: string; value: string | number; detail?: string; href?: string; tone?: "default" | "warning" | "danger";
}) {
  const body = <MotionReveal className={"rounded-2xl border p-5 shadow-sm transition-shadow duration-300 hover:shadow-md " + (tone === "danger" ? "border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10" : tone === "warning" ? "border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10" : "border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900")}>
    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</p>
    <p className="mt-3 text-3xl font-semibold tracking-tight text-gray-900 dark:text-white">{value}</p>
    {detail && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{detail}</p>}
  </MotionReveal>;
  return href ? <Link href={href} className="block transition-transform duration-300 hover:-translate-y-0.5">{body}</Link> : body;
}
function TicketChart({ data }: { data: DashboardOverview["daily"] }) {
  const max = Math.max(1, ...data.map((item) => item.created));
  const step = Math.max(1, Math.ceil(data.length / 8));
  if (!data.length) return <p className="py-12 text-center text-sm text-gray-500">No ticket-volume data for this period.</p>;
  return <div className="mt-5">
    <div className="flex h-44 items-end gap-1 border-b border-l border-gray-200 px-2 dark:border-gray-700 sm:gap-2">
      {data.map((item) => <div key={item.date} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
        <div title={item.date + ": " + item.created} className="w-full max-w-8 rounded-t-md bg-brand-500/80" style={{ height: (item.created ? Math.max(5, item.created / max * 100) : 0) + "%" }} />
        <span className="absolute -top-7 hidden whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-[10px] text-white group-hover:block">{item.created} · {item.date}</span>
      </div>)}
    </div>
    <div className="mt-2 flex justify-between text-[10px] text-gray-400">
      {data.filter((_, index) => index % step === 0 || index === data.length - 1).map((item) => <span key={item.date}>{item.date.slice(5)}</span>)}
    </div>
    <p className="mt-3 text-xs text-gray-500">Tickets created per day · selected timezone</p>
  </div>;
}
function activityLabel(item: DashboardActivity) {
  const labels: Record<string, string> = {
    "ticket.created": "Ticket created", "ticket.status_changed": "Ticket status changed",
    "ticket.priority_changed": "Priority changed", "ticket.team_changed": "Team changed",
    "ticket.assignee_changed": "Assignment changed", "ticket.category_changed": "Category changed",
    "message.created": "Public reply added", "message.internal_note": "Internal note added",
  };
  return labels[item.event_type] || "Ticket updated";
}
function ActivityList({ items }: { items: DashboardActivity[] }) {
  if (!items.length) return <p className="py-8 text-center text-sm text-gray-500">No recent updates to show.</p>;
  return <div className="mt-4 divide-y divide-gray-100 dark:divide-gray-800">
    {items.map((item) => <div key={item.id} className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{activityLabel(item)}</p>
        <p className="mt-1 truncate text-xs text-gray-500">{item.ticket ? <Link className="hover:text-brand-600" href={"/inbox/" + item.ticket.id}>#{item.ticket.ticket_number} · {item.ticket.subject}</Link> : "Ticket"}</p>
        <p className="mt-1 text-[11px] text-gray-400">{item.actor_label}</p>
      </div>
      <time className="shrink-0 text-[11px] text-gray-400">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</time>
    </div>)}
  </div>;
}


function DashboardModal({ title, onClose, children }: {
  title: string; onClose: () => void; children: React.ReactNode;
}) {
  return <div
    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    role="presentation"
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
  >
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-modal-title"
      className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
    >
      <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
        <h2 id="dashboard-modal-title" className="text-base font-semibold text-gray-900 dark:text-white">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-lg px-3 py-1.5 text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-800 dark:hover:text-white">Close ✕</button>
      </header>
      <div className="overflow-y-auto px-5 py-3">{children}</div>
    </section>
  </div>;
}

export default function DashboardClient() {
  const now = new Date();
  const [endDate, setEndDate] = useState(() => dateInputValue(now));
  const [startDate, setStartDate] = useState(() => dateInputValue(new Date(now.getTime() - 6 * 86400000)));
  const [timezone, setTimezone] = useState("Europe/Berlin");
  const [activeModal, setActiveModal] = useState<"tickets" | "activity" | "notifications" | null>(null);
  const profileQuery = useQuery({ queryKey: ["support-profile"], queryFn: inboxService.getProfile });
  const query = useMemo(() => ({
    start_at: toStart(startDate, timezone),
    end_at: toStart(shiftDate(endDate, 1), timezone),
    timezone,
  }), [startDate, endDate, timezone]);
  const validRange = startDate <= endDate;
  const overviewQuery = useQuery({
    queryKey: ["support-dashboard-overview", query],
    queryFn: () => dashboardService.getOverview(query),
    enabled: validRange && !!profileQuery.data,
    staleTime: 30000,
  });
  const notificationsQuery = useQuery({
    queryKey: ["support-dashboard-notifications"],
    queryFn: dashboardService.getNotifications,
    enabled: !!profileQuery.data,
    staleTime: 30000,
  });
  const insightsQuery = useQuery({
    queryKey: ["support-dashboard-insights", query],
    queryFn: () => performanceIntelligenceService.getInsights(query),
    enabled: !!profileQuery.data && profileQuery.data.role === "admin" && validRange,
    staleTime: 60000,
  });
  const profile = profileQuery.data;
  const data = overviewQuery.data;
  const isAdmin = profile?.role === "admin";
  const refresh = () => { void overviewQuery.refetch(); void notificationsQuery.refetch(); if (isAdmin) void insightsQuery.refetch(); };

  return <main className="mx-auto w-full max-w-[1440px] space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-600">Support workspace</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">{isAdmin ? "Admin Dashboard" : "Agent Dashboard"}</h1>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{isAdmin ? "A real-time overview of support operations, SLA health and team performance." : "Welcome back" + (profile?.full_name ? ", " + profile.full_name : "") + ". Here is your assigned workload and what needs attention."}</p>
      </div>
      <button type="button" onClick={refresh} disabled={overviewQuery.isFetching} className="h-10 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">{overviewQuery.isFetching ? "Refreshing…" : "Refresh data"}</button>
    </header>

    <section className={panelClass}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-medium text-gray-500">From<input aria-label="Dashboard start date" type="date" value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} className={inputClass + " mt-1 w-full"} /></label>
        <label className="text-xs font-medium text-gray-500">To<input aria-label="Dashboard end date" type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} className={inputClass + " mt-1 w-full"} /></label>
        <label className="text-xs font-medium text-gray-500">Timezone<select value={timezone} onChange={(event) => setTimezone(event.target.value)} className={inputClass + " mt-1 w-full"}><option value="Europe/Berlin">Europe/Berlin</option><option value="America/New_York">America/New_York</option><option value="UTC">UTC</option></select></label>
      </div>
      {!validRange && <p role="alert" className="mt-3 text-xs text-red-600">Start date must be on or before end date.</p>}
    </section>

    {(profileQuery.isPending || overviewQuery.isPending) && <PageLoading title="Support Dashboard" description="Loading workspace overview and metrics" variant="dashboard" />}
    {(profileQuery.isError || overviewQuery.isError) && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">Unable to load dashboard data: {((overviewQuery.error || profileQuery.error) as Error)?.message}</div>}

    {data && <>
      {isAdmin ? <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Active tickets" value={data.metrics.active_tickets ?? 0} detail="Open, in progress and pending" href="/inbox" />
        <MetricCard label="New tickets" value={data.metrics.created_in_period ?? 0} detail="Created in selected period" href="/inbox" />
        <MetricCard label="Resolved tickets" value={data.metrics.resolved_in_period ?? 0} detail="Resolved in selected period" href="/inbox" />
        <MetricCard label="Average first response" value={formatMinutes(data.metrics.average_first_response_minutes)} detail={"Average resolution: " + formatMinutes(data.metrics.average_resolution_minutes)} href="/analytics" />
      </section> : <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="My active tickets" value={data.metrics.assigned_active ?? 0} detail="Currently assigned to you" href="/inbox" />
        <MetricCard label="Awaiting response" value={data.metrics.awaiting_reply ?? 0} detail="Assigned tickets pending a reply" href="/inbox" />
        <MetricCard label="Resolved by me" value={data.metrics.resolved_in_period ?? 0} detail="In selected period" href="/inbox" />
        <MetricCard label="New assigned tickets" value={data.metrics.created_in_period ?? 0} detail="Assigned tickets created in selected period" href="/inbox" />
      </section>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="SLA breached" value={data.sla?.breached_tickets ?? 0} detail={isAdmin ? "Current operation-wide SLA snapshot" : data.sla?.truncated ? "Partial sample: first 200 active tickets" : "Across " + (data.sla?.sample_size ?? 0) + " assigned active tickets"} href="/inbox" tone={data.sla?.breached_tickets ? "danger" : "default"} />
        <MetricCard label="SLA at risk" value={data.sla?.at_risk_tickets ?? 0} detail="Tickets approaching their SLA deadline" href="/inbox" tone={data.sla?.at_risk_tickets ? "warning" : "default"} />
        {isAdmin ? <>
          <MetricCard label="First response SLA" value={formatPercent(data.sla?.first_response_compliance_percent)} detail="Overall completed SLA compliance" href="/analytics" />
          <MetricCard label="Resolution SLA" value={formatPercent(data.sla?.resolution_compliance_percent)} detail="Overall completed SLA compliance" href="/analytics" />
        </> : <>
          <MetricCard label="Unread notifications" value={notificationsQuery.data?.unread_count ?? 0} detail="Notifications needing attention" />
          <MetricCard label="Personal response time" value="—" detail="Personal response-time attribution is not available yet" />
        </>}
      </section>

      {isAdmin && <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <article className={panelClass}><div><h2 className="text-base font-semibold text-gray-900 dark:text-white">Ticket volume</h2><p className="mt-1 text-xs text-gray-500">Daily incoming tickets for the selected period</p></div><TicketChart data={data.daily} /></article>
        <article className={panelClass}>
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold text-gray-900 dark:text-white">Important insights</h2><p className="mt-1 text-xs text-gray-500">Operational alerts and recommendations</p></div><Link href="/performance-intelligence" className="text-xs font-semibold text-brand-600">View insights →</Link></div>
          <div className="mt-5 space-y-3">
            <div className="rounded-xl bg-red-50 p-3 dark:bg-red-500/10"><p className="text-sm font-medium text-red-800 dark:text-red-300">{data.sla?.breached_tickets ?? 0} breached tickets</p><p className="mt-1 text-xs text-red-700/80 dark:text-red-300/70">Review tickets that have exceeded their SLA target.</p></div>
            <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-500/10"><p className="text-sm font-medium text-amber-800 dark:text-amber-300">{data.sla?.at_risk_tickets ?? 0} tickets at risk</p><p className="mt-1 text-xs text-amber-700/80 dark:text-amber-300/70">Prioritize work approaching an SLA deadline.</p></div>
            {insightsQuery.isPending && <p className="text-xs text-gray-500">Loading AI performance insights…</p>}
            {insightsQuery.isError && <p className="text-xs text-amber-600">AI insights are temporarily unavailable. View the Performance Intelligence page for details.</p>}
            {insightsQuery.data && <>
              <p className="text-xs leading-5 text-gray-700 dark:text-gray-300">{insightsQuery.data.executive_summary}</p>
              {insightsQuery.data.anomalies.slice(0, 2).map((item) => <div key={item.title} className="rounded-xl border border-gray-200 p-3 dark:border-gray-700"><p className="text-xs font-semibold text-gray-800 dark:text-gray-200">{item.title}</p><p className="mt-1 text-xs text-gray-500">{item.evidence}</p></div>)}
              {insightsQuery.data.emerging_topics.slice(0, 3).map((item) => <div key={item.category_id} className="flex items-center justify-between gap-3 text-xs"><span className="text-gray-600 dark:text-gray-300">{item.category_name}</span><span className="font-medium capitalize text-gray-500">{item.signal}</span></div>)}
            </>}
            <p className="text-[11px] leading-5 text-gray-400">Team and SLA health figures are current operational snapshots; ticket volume and response metrics follow the selected date range. AI insights are advisory.</p>
          </div>
        </article>
      </section>}

      {isAdmin && <section className={panelClass}>
        <div><h2 className="text-base font-semibold text-gray-900 dark:text-white">Team performance</h2><p className="mt-1 text-xs text-gray-500">Current workload and SLA status by team</p></div>
        {data.team_performance.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs">
          <thead className="text-gray-500"><tr><th className="pb-3 pr-4 font-medium">Team</th><th className="pb-3 pr-4 font-medium">Active tickets</th><th className="pb-3 pr-4 font-medium">Breached</th><th className="pb-3 pr-4 font-medium">At risk</th><th className="pb-3 pr-4 font-medium">First response</th><th className="pb-3 font-medium">Resolution</th></tr></thead>
          <tbody>{data.team_performance.map((team, index) => <tr key={team.team_id ?? index} className="border-t border-gray-100 text-gray-700 dark:border-gray-800 dark:text-gray-300"><td className="py-3 pr-4 font-medium">{team.team_name ?? "Unassigned"}</td><td className="py-3 pr-4">{team.active_tickets}</td><td className="py-3 pr-4">{team.breached_tickets}</td><td className="py-3 pr-4">{team.at_risk_tickets}</td><td className="py-3 pr-4">{formatPercent(team.first_response_compliance_percent)}</td><td className="py-3">{formatPercent(team.resolution_compliance_percent)}</td></tr>)}</tbody>
        </table></div> : <p className="py-8 text-center text-sm text-gray-500">No team performance data available.</p>}
      </section>}

      <section className="grid gap-4 sm:grid-cols-3">
        <button type="button" onClick={() => setActiveModal("tickets")} className={panelClass + " text-left transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-brand-500"}>
          <p className="text-sm font-semibold text-gray-900 dark:text-white">Recent tickets</p>
          <p className="mt-3 text-3xl font-semibold text-gray-900 dark:text-white">{data.recent_tickets.length}</p>
          <p className="mt-1 text-xs text-gray-500">{isAdmin ? "Latest updated tickets across support" : "Your latest assigned tickets"}</p>
          <span className="mt-4 inline-block text-xs font-semibold text-brand-600">View tickets →</span>
        </button>
        <button type="button" onClick={() => setActiveModal("activity")} className={panelClass + " text-left transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-brand-500"}>
          <p className="text-sm font-semibold text-gray-900 dark:text-white">Recent activity</p>
          <p className="mt-3 text-3xl font-semibold text-gray-900 dark:text-white">{data.recent_activity.length}</p>
          <p className="mt-1 text-xs text-gray-500">Latest updates on tickets in your workspace</p>
          <span className="mt-4 inline-block text-xs font-semibold text-brand-600">View activity →</span>
        </button>
        <button type="button" onClick={() => setActiveModal("notifications")} className={panelClass + " text-left transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-brand-500"}>
          <p className="text-sm font-semibold text-gray-900 dark:text-white">Notifications</p>
          <p className="mt-3 text-3xl font-semibold text-gray-900 dark:text-white">{notificationsQuery.data?.unread_count ?? 0}</p>
          <p className="mt-1 text-xs text-gray-500">Unread notifications</p>
          <span className="mt-4 inline-block text-xs font-semibold text-brand-600">View notifications →</span>
        </button>
      </section>

      {activeModal === "tickets" && <DashboardModal title="Recent tickets" onClose={() => setActiveModal(null)}>
        <div className="mb-3 flex justify-end"><Link href="/inbox" className="text-xs font-semibold text-brand-600">Open inbox →</Link></div>
        {data.recent_tickets.length ? <div className="divide-y divide-gray-100 dark:divide-gray-800">{data.recent_tickets.map((ticket) => <Link key={ticket.id} href={"/inbox/" + ticket.id} className="flex items-start justify-between gap-3 py-3 hover:bg-gray-50 dark:hover:bg-white/5"><div className="min-w-0"><p className="truncate text-sm font-medium text-gray-800 dark:text-gray-200">#{ticket.ticket_number} · {ticket.subject}</p><p className="mt-1 text-xs text-gray-500">{ticket.customer?.full_name ?? "Customer"} · {ticket.team?.name ?? "No team"}</p></div><span className="shrink-0 rounded-full bg-gray-100 px-2 py-1 text-[10px] font-medium capitalize text-gray-600 dark:bg-gray-800 dark:text-gray-300">{ticket.status.replace("_", " ")}</span></Link>)}</div> : <p className="py-8 text-center text-sm text-gray-500">No recent tickets.</p>}
      </DashboardModal>}

      {activeModal === "activity" && <DashboardModal title="Recent activity" onClose={() => setActiveModal(null)}>
        <ActivityList items={data.recent_activity} />
      </DashboardModal>}

      {activeModal === "notifications" && <DashboardModal title="Notifications" onClose={() => setActiveModal(null)}>
        <div className="mb-3 flex items-center justify-between gap-3"><p className="text-xs text-gray-500">{notificationsQuery.data?.unread_count ?? 0} unread</p><Link href="/inbox" className="text-xs font-semibold text-brand-600">Go to inbox →</Link></div>
        {notificationsQuery.isPending && <p className="py-6 text-center text-sm text-gray-500">Loading notifications…</p>}
        {notificationsQuery.isError && <p role="alert" className="py-6 text-center text-sm text-amber-600">Notifications could not be loaded.</p>}
        {notificationsQuery.data?.items.length ? <div className="divide-y divide-gray-100 dark:divide-gray-800">{notificationsQuery.data.items.map((item) => <div key={item.id} className="flex items-start gap-3 py-3"><span className={"mt-1 h-2 w-2 shrink-0 rounded-full " + (item.is_read ? "bg-gray-300" : "bg-brand-500")} /><div className="min-w-0 flex-1"><p className="text-sm font-medium text-gray-800 dark:text-gray-200">{item.title}</p><p className="mt-1 text-xs text-gray-500">{item.body}</p></div><time className="shrink-0 text-[11px] text-gray-400">{new Intl.DateTimeFormat(undefined, { dateStyle: "short" }).format(new Date(item.created_at))}</time></div>)}</div> : !notificationsQuery.isPending && !notificationsQuery.isError ? <p className="py-6 text-center text-sm text-gray-500">No recent notifications.</p> : null}
      </DashboardModal>}
    </>}
  </main>;
}
