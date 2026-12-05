"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useQueries, useQuery } from "@tanstack/react-query";
import { analyticsService, SupportAnalyticsQuery, SupportAnalyticsResponse } from "@/features/support/api/analytics.service";
import { inboxService } from "@/features/support/api/inbox.service";
import MotionReveal from "@/shared/components/motion/MotionReveal";
import PageLoading from "@/shared/components/states/PageLoading";


const panelClass = "rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-border dark:bg-card";
const inputClass = "h-10 rounded-xl border border-border bg-card px-3 text-sm text-foreground/90 outline-none focus:border-brand-500 dark:border-border dark:bg-card dark:text-foreground/90";
const priorityOptions = ["urgent", "high", "normal", "low"] as const;

function dateInputValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}
function toStart(value: string, timezone: string) {
  const [year, month, day] = value.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(target));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const represented = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute), Number(values.second));
  return new Date(target - (represented - target)).toISOString();
}
function toEndExclusive(value: string, timezone: string) {
  return toStart(shiftDate(value, 1), timezone);
}
function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + days);
  return dateInputValue(date);
}
function formatMinutes(value: number | null) {
  if (value === null) return "—";
  if (value < 60) return `${value.toFixed(1)} min`;
  const hours = Math.floor(value / 60);
  const minutes = Math.round(value % 60);
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}
function formatPercent(value: number | null) {
  return value === null ? "—" : `${value.toFixed(1)}%`;
}
function MetricCard({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
  return <MotionReveal className="rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow duration-300 hover:shadow-md dark:border-border dark:bg-card">
    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</p>
    <p className="mt-3 text-3xl font-semibold tracking-tight text-foreground dark:text-foreground">{value}</p>
    {detail && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{detail}</p>}
  </MotionReveal>;
}
function DailyChart({ items }: { items: SupportAnalyticsResponse["daily"] }) {
  const reduceMotion = useReducedMotion();
  const max = Math.max(1, ...items.map((item) => item.created));
  const step = Math.max(1, Math.ceil(items.length / 8));
  return <div className="mt-5">
    {items.length ? <>
      <div className="flex h-48 items-end gap-1 border-b border-l border-border px-2 dark:border-border sm:gap-2">
        {items.map((item) => <div key={item.date} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
          <motion.div title={`${item.date}: ${item.created} created`} className="w-full max-w-8 rounded-t-md bg-brand-500/80 transition-colors group-hover:bg-brand-600" style={{ height: `${Math.max(item.created ? 5 : 0, (item.created / max) * 100)}%`, transformOrigin: "bottom" }} initial={reduceMotion ? false : { scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: reduceMotion ? 0 : 0.55, delay: reduceMotion ? 0 : Math.min(0.35, items.indexOf(item) * 0.012), ease: [0.22, 1, 0.36, 1] }} />
          <span className="pointer-events-none absolute -top-7 hidden whitespace-nowrap rounded-md bg-gray-900 px-2 py-1 text-[10px] text-white group-hover:block">{item.created} · {item.date}</span>
        </div>)}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-gray-400">
        {items.filter((_, index) => index % step === 0 || index === items.length - 1).map((item) => <span key={item.date}>{item.date.slice(5)}</span>)}
      </div>
    </> : <p className="py-12 text-center text-sm text-gray-500">No ticket activity in this period.</p>}
    <p className="mt-3 text-xs text-gray-500">Tickets created per day · dates shown in the selected timezone</p>
  </div>;
}
function downloadCsv(data: SupportAnalyticsResponse) {
  const rows = [
    ["date", "tickets_created", "currently_resolved"],
    ...data.daily.map((item) => [item.date, String(item.created), String(item.currently_resolved)]),
  ];
  const csv = "\uFEFF" + rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "support-analytics-daily.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function AnalyticsDashboardPage() {
  const reduceMotion = useReducedMotion();
  const now = new Date();
  const [endDate, setEndDate] = useState(() => dateInputValue(now));
  const [startDate, setStartDate] = useState(() => dateInputValue(new Date(now.getTime() - 29 * 86400_000)));
  const [timezone, setTimezone] = useState("Europe/Berlin");
  const [teamId, setTeamId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [priority, setPriority] = useState("");

  const teamsQuery = useQuery({ queryKey: ["support-teams"], queryFn: inboxService.getTeams });
  const categoriesQuery = useQuery({ queryKey: ["support-categories"], queryFn: inboxService.getCategories });
  const teams = teamsQuery.data?.items ?? [];
  const agents = useMemo(() => teams.flatMap((team) => team.members.map((member) => ({ ...member, teamName: team.name }))).filter((member, index, all) => all.findIndex((candidate) => candidate.id === member.id) === index), [teams]);

  const query = useMemo<SupportAnalyticsQuery>(() => ({
    start_at: toStart(startDate, timezone),
    end_at: toEndExclusive(endDate, timezone),
    timezone,
    ...(teamId ? { team_id: teamId } : {}),
    ...(agentId ? { agent_id: agentId } : {}),
    ...(categoryId ? { category_id: categoryId } : {}),
    ...(priority ? { priority: priority as SupportAnalyticsQuery["priority"] } : {}),
  }), [startDate, endDate, timezone, teamId, agentId, categoryId, priority]);
  const validRange = startDate <= endDate;
  const overviewQuery = useQuery({
    queryKey: ["support-analytics-overview", query],
    queryFn: () => analyticsService.getOverview(query),
    enabled: validRange,
    staleTime: 60_000,
  });
  const durationDays = Math.max(1, Math.round((new Date(toEndExclusive(endDate, timezone)).getTime() - new Date(toStart(startDate, timezone)).getTime()) / 86400_000));
  const previousQuery = useMemo<SupportAnalyticsQuery>(() => ({
    ...query,
    start_at: toStart(shiftDate(startDate, -durationDays), timezone),
    end_at: toStart(startDate, timezone),
  }), [query, startDate, durationDays]);
  const previousOverviewQuery = useQuery({
    queryKey: ["support-analytics-previous", previousQuery],
    queryFn: () => analyticsService.getOverview(previousQuery),
    enabled: validRange,
    staleTime: 60_000,
  });

  const teamComparisons = useQueries({
    queries: teams.map((team) => ({
      queryKey: ["support-analytics-team", team.id, query],
      queryFn: () => analyticsService.getOverview({ ...query, team_id: team.id, agent_id: undefined }),
      enabled: validRange && !agentId,
      staleTime: 60_000,
    })),
  });

  const data = overviewQuery.data;
  const previous = previousOverviewQuery.data;
  const createdChange = previous && data ? data.tickets.created - previous.tickets.created : null;
  const changeLabel = createdChange === null ? "Comparing with previous period…" : createdChange > 0 ? `+${createdChange} vs previous period` : createdChange < 0 ? `${createdChange} vs previous period` : "No change vs previous period";

  return <main className="mx-auto w-full max-w-[1440px] space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="mt-2 text-2xl font-semibold text-foreground dark:text-foreground">Support analytics</h1><p className="mt-2 max-w-2xl text-sm text-gray-500 dark:text-gray-400">Ticket volume, response performance and SLA outcomes across your support operation.</p></div>
      <button type="button" onClick={() => data && downloadCsv(data)} disabled={!data} className="h-10 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground/90 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 dark:border-border dark:bg-card dark:text-foreground/90">Export daily CSV</button>
    </header>

    <section className={panelClass}>
      <div className="mb-4"><h2 className="text-sm font-semibold text-foreground dark:text-foreground">Report filters</h2><p className="mt-1 text-xs text-gray-500">Choose a date range and narrow the report by team, agent, category or priority.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-gray-500">From<input aria-label="Start date" type="date" className={inputClass+" mt-1 w-full"} value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label className="text-xs font-medium text-gray-500">To<input aria-label="End date" type="date" className={inputClass+" mt-1 w-full"} value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        <label className="text-xs font-medium text-gray-500">Timezone<select className={inputClass+" mt-1 w-full"} value={timezone} onChange={(event) => setTimezone(event.target.value)}><option value="Europe/Berlin">Europe/Berlin</option><option value="America/New_York">America/New_York</option><option value="UTC">UTC</option></select></label>
        <label className="text-xs font-medium text-gray-500">Priority<select className={inputClass+" mt-1 w-full"} value={priority} onChange={(event) => setPriority(event.target.value)}><option value="">All priorities</option>{priorityOptions.map((item) => <option key={item} value={item}>{item[0].toUpperCase()+item.slice(1)}</option>)}</select></label>
        <label className="text-xs font-medium text-gray-500">Team<select className={inputClass+" mt-1 w-full"} value={teamId} onChange={(event) => { setTeamId(event.target.value); setAgentId(""); }}><option value="">All teams</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
        <label className="text-xs font-medium text-gray-500">Agent<select className={inputClass+" mt-1 w-full"} value={agentId} onChange={(event) => setAgentId(event.target.value)}><option value="">All agents</option>{agents.filter((agent) => !teamId || teams.find((team) => team.id === teamId)?.members.some((member) => member.id === agent.id)).map((agent) => <option key={agent.id} value={agent.id}>{agent.full_name ?? "Unnamed agent"} · {agent.teamName}</option>)}</select></label>
        <label className="text-xs font-medium text-gray-500">Category<select className={inputClass+" mt-1 w-full"} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">All categories</option>{(categoriesQuery.data ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <div className="flex items-end"><button type="button" onClick={() => { setStartDate(dateInputValue(new Date(Date.now()-29*86400_000))); setEndDate(dateInputValue(new Date())); setTimezone("Europe/Berlin"); setTeamId(""); setAgentId(""); setCategoryId(""); setPriority(""); }} className="h-10 rounded-xl px-3 text-sm font-medium text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/10">Reset filters</button></div>
      </div>
      {!validRange && <p role="alert" className="mt-3 text-xs text-red-600">The start date must be on or before the end date.</p>}
    </section>

    {overviewQuery.isPending && <PageLoading title="Support Analytics" description="Loading support metrics and trends" variant="analytics" />}
    {overviewQuery.isError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">Unable to load analytics: {(overviewQuery.error as Error).message}</p>}
    {data && <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Tickets created" value={data.tickets.created} detail={changeLabel} />
        <MetricCard label="Open now" value={data.tickets.open_current} detail="Within the selected created-ticket cohort" />
        <MetricCard label="Resolved now" value={data.tickets.resolved_current} detail={`${data.tickets.closed_current} closed`} />
        <MetricCard label="Currently breached" value={data.tickets.currently_breached} detail="Tickets with an active breached SLA" />
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Avg. first response" value={formatMinutes(data.response.average_first_response_minutes)} detail={`${data.response.first_responded} tickets received a public reply`} />
        <MetricCard label="Avg. resolution" value={formatMinutes(data.response.average_resolution_minutes)} detail="Resolved tickets in the selected cohort" />
        <MetricCard label="First response SLA" value={formatPercent(data.sla.first_response_compliance_percent)} detail={`${data.sla.first_response_met} of ${data.sla.first_response_completed} completed`} />
        <MetricCard label="Resolution SLA" value={formatPercent(data.sla.resolution_compliance_percent)} detail={`${data.sla.resolution_met} of ${data.sla.resolution_completed} completed`} />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <article className={panelClass}><div><h2 className="text-base font-semibold text-foreground dark:text-foreground">Ticket volume</h2><p className="mt-1 text-xs text-gray-500">Daily incoming tickets for the selected period</p></div><DailyChart items={data.daily} /></article>
        <article className={panelClass}><h2 className="text-base font-semibold text-foreground dark:text-foreground">Ticket status</h2><p className="mt-1 text-xs text-gray-500">Current status of tickets created in this period</p>
          {[
            ["Open", data.tickets.open_current, "bg-blue-500"],
            ["Resolved", data.tickets.resolved_current, "bg-emerald-500"],
            ["Closed", data.tickets.closed_current, "bg-gray-400"],
          ].map(([label, value, tone]) => {
            const count = Number(value);
            const percent = data.tickets.created ? Math.min(100, count / data.tickets.created * 100) : 0;
            return <div key={String(label)} className="mt-5"><div className="mb-2 flex justify-between text-xs"><span className="text-muted-foreground dark:text-muted-foreground">{label}</span><span className="font-semibold text-foreground dark:text-foreground">{count}</span></div><div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-muted"><motion.div className={`h-full rounded-full ${tone}`} initial={reduceMotion ? false : { scaleX: 0 }} whileInView={{ scaleX: percent / 100 }} viewport={{ once: true }} transition={{ duration: reduceMotion ? 0 : 0.65, ease: [0.22, 1, 0.36, 1] }} style={{ width: "100%", transformOrigin: "left" }} /></div></div>;
          })}
          <p className="mt-5 text-[11px] leading-5 text-gray-400">Status counts reflect the latest state of tickets created during the selected date range.</p>
        </article>
      </section>

      {!agentId && teams.length > 0 && <section className={panelClass}>
        <div><h2 className="text-base font-semibold text-foreground dark:text-foreground">Team comparison</h2><p className="mt-1 text-xs text-gray-500">Ticket volume and SLA compliance by team for the selected period.</p></div>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs">
          <thead className="text-gray-500"><tr><th className="pb-3 pr-4 font-medium">Team</th><th className="pb-3 pr-4 font-medium">Created</th><th className="pb-3 pr-4 font-medium">First response SLA</th><th className="pb-3 font-medium">Resolution SLA</th></tr></thead>
          <tbody>{teams.map((team, index) => {
            const teamData = teamComparisons[index]?.data as SupportAnalyticsResponse | undefined;
            return <tr key={team.id} className="border-t border-gray-100 text-foreground/90 dark:border-border dark:text-muted-foreground"><td className="py-3 pr-4 font-medium">{team.name}</td><td className="py-3 pr-4">{teamData ? teamData.tickets.created : "…"}</td><td className="py-3 pr-4">{teamData ? formatPercent(teamData.sla.first_response_compliance_percent) : "…"}</td><td className="py-3">{teamData ? formatPercent(teamData.sla.resolution_compliance_percent) : "…"}</td></tr>;
          })}</tbody>
        </table></div>
        {teamComparisons.some((item) => item.isError) && <p className="mt-2 text-xs text-amber-600">Some team metrics could not be loaded.</p>}
      </section>}
    </>}
  </main>;
}
