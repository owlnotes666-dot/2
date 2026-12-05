"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { inboxService } from "@/features/support/api/inbox.service";
import MotionReveal from "@/shared/components/motion/MotionReveal";
import PageLoading from "@/shared/components/states/PageLoading";

import {
  performanceIntelligenceService,
  PerformanceIntelligenceQuery,
} from "@/features/support/api/performance-intelligence.service";

const panel = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900";
const input = "mt-1 h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200";
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function dateValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
function startOfDay(value: string, timezone: string) {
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
function addDays(value: string, days: number) {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + days);
  return dateValue(date);
}
function minutes(value: number) {
  if (value < 60) return `${value.toFixed(1)} min`;
  const hours = Math.floor(value / 60);
  const rest = Math.round(value % 60);
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}
function Metric({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return <MotionReveal className={panel + " transition-shadow duration-300 hover:shadow-md"}><p className="text-sm text-gray-500">{label}</p><p className="mt-3 text-3xl font-semibold text-gray-900 dark:text-white">{value}</p>{note && <p className="mt-2 text-xs leading-5 text-gray-500">{note}</p>}</MotionReveal>;
}

export default function PerformanceIntelligencePage() {
  const reduceMotion = useReducedMotion();
  const today = new Date();
  const [endDate, setEndDate] = useState(dateValue(today));
  const [startDate, setStartDate] = useState(dateValue(new Date(today.getTime() - 27 * 86400000)));
  const [timezone, setTimezone] = useState("Europe/Berlin");
  const [teamId, setTeamId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [priority, setPriority] = useState("");

  const teamsQuery = useQuery({ queryKey: ["support-teams"], queryFn: inboxService.getTeams });
  const categoriesQuery = useQuery({ queryKey: ["support-categories"], queryFn: inboxService.getCategories });
  const teams = teamsQuery.data?.items ?? [];
  const agents = useMemo(() => teams.flatMap((team) => team.members.map((member) => ({ ...member, teamName: team.name }))).filter((member, index, all) => all.findIndex((candidate) => candidate.id === member.id) === index), [teams]);
  const query = useMemo<PerformanceIntelligenceQuery>(() => ({
    start_at: startOfDay(startDate, timezone),
    end_at: startOfDay(addDays(endDate, 1), timezone),
    timezone,
    ...(teamId ? { team_id: teamId } : {}),
    ...(agentId ? { agent_id: agentId } : {}),
    ...(categoryId ? { category_id: categoryId } : {}),
    ...(priority ? { priority: priority as PerformanceIntelligenceQuery["priority"] } : {}),
  }), [startDate, endDate, timezone, teamId, agentId, categoryId, priority]);
  const validRange = startDate <= endDate;
  const result = useQuery({
    queryKey: ["support-performance-intelligence", query],
    queryFn: () => performanceIntelligenceService.getOverview(query),
    enabled: validRange,
    staleTime: 60000,
  });
  const insightsQuery = useQuery({
    queryKey: ["support-performance-insights", query],
    queryFn: () => performanceIntelligenceService.getInsights(query),
    enabled: validRange,
    staleTime: 60000,
  });
  const insights = insightsQuery.data;
  const data = result.data;
  const peak = data?.peak_hours.slice(0, 8) ?? [];
  const maxPeak = Math.max(1, ...peak.map((item) => item.tickets));
  const maxDaily = Math.max(1, ...(data?.daily_history ?? []).map((item) => item.created));

  return <main className="mx-auto w-full max-w-[1440px] space-y-6">
    <header>
      <h1 className="mt-2 text-2xl font-semibold text-gray-900 dark:text-white">Performance intelligence</h1>
      <p className="mt-2 max-w-3xl text-sm text-gray-500 dark:text-gray-400">Operational patterns, ticket-volume outlook and response bottlenecks. Recommendations are advisory only; no tickets are reassigned or reprioritized automatically.</p>
    </header>

    <section className={panel}>
      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Analysis filters</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-gray-500">From<input type="date" className={input} value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label className="text-xs font-medium text-gray-500">To<input type="date" className={input} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        <label className="text-xs font-medium text-gray-500">Timezone<select className={input} value={timezone} onChange={(event) => setTimezone(event.target.value)}><option>Europe/Berlin</option><option>Europe/London</option><option>America/New_York</option><option>America/Los_Angeles</option><option>Asia/Dubai</option><option>Asia/Tokyo</option><option>UTC</option></select></label>
        <label className="text-xs font-medium text-gray-500">Priority<select className={input} value={priority} onChange={(event) => setPriority(event.target.value)}><option value="">All priorities</option><option value="urgent">Urgent</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
        <label className="text-xs font-medium text-gray-500">Team<select className={input} value={teamId} onChange={(event) => { setTeamId(event.target.value); setAgentId(""); }}><option value="">All teams</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
        <label className="text-xs font-medium text-gray-500">Agent<select className={input} value={agentId} onChange={(event) => setAgentId(event.target.value)}><option value="">All agents</option>{agents.filter((agent) => !teamId || teams.find((team) => team.id === teamId)?.members.some((member) => member.id === agent.id)).map((agent) => <option key={agent.id} value={agent.id}>{agent.full_name ?? "Unnamed agent"} · {agent.teamName}</option>)}</select></label>
        <label className="text-xs font-medium text-gray-500">Category<select className={input} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">All categories</option>{(categoriesQuery.data ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <div className="flex items-end"><button type="button" onClick={() => { setStartDate(dateValue(new Date(Date.now() - 27 * 86400000))); setEndDate(dateValue(new Date())); setTimezone("Europe/Berlin"); setTeamId(""); setAgentId(""); setCategoryId(""); setPriority(""); }} className="h-10 rounded-xl px-3 text-sm font-medium text-brand-700 hover:bg-brand-50 dark:text-brand-300">Reset filters</button></div>
      </div>
      {!validRange && <p role="alert" className="mt-3 text-xs text-red-600">Start date must be on or before end date.</p>}
    </section>

    {result.isPending && <PageLoading title="Performance Intelligence" description="Loading performance metrics and insights" variant="performance" />}
    {result.isError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">Unable to load intelligence: {(result.error as Error).message}</p>}
    {data && <>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Metric label="Tickets observed" value={data.data_quality.tickets_observed} note="Tickets in the selected cohort and date range." />
        <Metric label="Active days" value={data.data_quality.days_with_ticket_activity} note="Days with at least one ticket in the recent 28-day forecast window." />
        <Metric label="Forecast status" value={data.data_quality.forecast_ready ? "Available" : "Insufficient data"} note={data.data_quality.forecast_note} />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <article className={panel}>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Ticket volume forecast</h2>
          <p className="mt-1 text-xs text-gray-500">Seven-day outlook · confidence: {data.forecast.confidence}</p>
          {data.forecast.daily_forecast.length ? <div className="mt-5 space-y-3">{data.forecast.daily_forecast.map((item) => <div key={item.date} className="flex items-center gap-3 text-xs"><span className="w-24 shrink-0 text-gray-500">{item.date}</span><div className="h-3 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"><motion.div className="h-full rounded-full bg-brand-500" initial={reduceMotion ? false : { scaleX: 0 }} whileInView={{ scaleX: Math.min(100, item.expected_tickets / Math.max(1, data.forecast.average_daily_tickets ?? 1) * 100) / 100 }} viewport={{ once: true }} transition={{ duration: reduceMotion ? 0 : 0.6, delay: reduceMotion ? 0 : 0.06, ease: [0.22, 1, 0.36, 1] }} style={{ width: "100%", transformOrigin: "left" }} /></div><span className="w-12 text-right font-semibold text-gray-800 dark:text-gray-200">{item.expected_tickets.toFixed(1)}</span></div>)}</div> : <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"><p className="font-semibold">Forecast not shown yet</p><p className="mt-1 text-xs leading-5">{data.forecast.confidence_reason} Collect more historical activity before relying on a volume estimate.</p></div>}
          <p className="mt-4 text-xs text-gray-500">Historical observations and forecasts are kept separate. {data.forecast.confidence_reason}</p>
        </article>

        <article className={panel}>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Peak hours and weekdays</h2>
          <p className="mt-1 text-xs text-gray-500">Ticket creation patterns in the selected timezone.</p>
          {peak.length ? <div className="mt-4 space-y-3">{peak.map((item, index) => <div key={`${item.weekday}-${item.hour}`} className="flex items-center gap-3 text-xs"><span className="w-28 shrink-0 text-gray-600 dark:text-gray-300">{weekdays[item.weekday % 7]} · {String(item.hour).padStart(2, "0")}:00</span><div className="h-3 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"><motion.div className="h-full rounded-full bg-indigo-500" initial={reduceMotion ? false : { scaleX: 0 }} whileInView={{ scaleX: item.tickets / maxPeak }} viewport={{ once: true }} transition={{ duration: reduceMotion ? 0 : 0.55, delay: reduceMotion ? 0 : 0.04, ease: [0.22, 1, 0.36, 1] }} style={{ width: "100%", transformOrigin: "left" }} /></div><span className="w-8 text-right font-semibold text-gray-800 dark:text-gray-200">{item.tickets}</span></div>)}</div> : <p className="py-12 text-center text-sm text-gray-500">No ticket creation data for this period.</p>}
        </article>
      </section>

      <section className={panel}>
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">Daily ticket history</h2>
        <p className="mt-1 text-xs text-gray-500">Observed incoming tickets per day; no forecast values are mixed into this chart.</p>
        {data.daily_history.length ? <div className="mt-5 flex h-48 items-end gap-1 border-b border-l border-gray-200 px-2 dark:border-gray-700">{data.daily_history.map((item) => <div key={item.date} className="group relative flex h-full min-w-0 flex-1 items-end"><motion.div title={`${item.date}: ${item.created}`} className="w-full rounded-t-sm bg-brand-500/80" style={{ height: item.created ? `${Math.max(4, item.created / maxDaily * 100)}%` : "0%", transformOrigin: "bottom" }} initial={reduceMotion ? false : { scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: reduceMotion ? 0 : 0.55, delay: reduceMotion ? 0 : 0.04, ease: [0.22, 1, 0.36, 1] }} /><span className="pointer-events-none absolute -top-7 hidden whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-[10px] text-white group-hover:block">{item.created} · {item.date.slice(0, 10)}</span></div>)}</div> : <p className="py-12 text-center text-sm text-gray-500">No history available.</p>}
      </section>

      <section className={panel}>
        <h2 className="text-base font-semibold text-gray-900 dark:text-white">Response bottlenecks</h2>
        <p className="mt-1 text-xs text-gray-500">Teams and agents with at least two tickets that received a public first response.</p>
        {data.response_bottlenecks.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="text-gray-500"><tr><th className="pb-3 pr-4 font-medium">Team</th><th className="pb-3 pr-4 font-medium">Agent</th><th className="pb-3 pr-4 font-medium">Tickets</th><th className="pb-3 font-medium">Avg. first response</th></tr></thead><tbody>{data.response_bottlenecks.map((item) => <tr key={`${item.team_id}-${item.agent_id}`} className="border-t border-gray-100 text-gray-700 dark:border-gray-800 dark:text-gray-300"><td className="py-3 pr-4">{item.team_name ?? "Unassigned team"}</td><td className="py-3 pr-4">{item.agent_name ?? "Unassigned agent"}</td><td className="py-3 pr-4">{item.tickets_with_response}</td><td className="py-3 font-semibold">{minutes(item.average_first_response_minutes)}</td></tr>)}</tbody></table></div> : <p className="py-10 text-center text-sm text-gray-500">No response bottleneck groups meet the minimum sample size for this period.</p>}
      </section>
      {insightsQuery.isPending && <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"><div className="mb-4 h-4 w-48 animate-pulse rounded bg-gray-200 dark:bg-gray-800" /><div className="space-y-3"><div className="h-3 w-full animate-pulse rounded bg-gray-100 dark:bg-gray-800" /><div className="h-3 w-5/6 animate-pulse rounded bg-gray-100 dark:bg-gray-800" /><div className="h-3 w-2/3 animate-pulse rounded bg-gray-100 dark:bg-gray-800" /></div></div>}
      {insightsQuery.isError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">Unable to load AI insights: {(insightsQuery.error as Error).message}</p>}
      {insights && <>
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">AI executive summary</h2>
            <span className="rounded-full bg-brand-50 px-3 py-1 text-xs text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">{insights.ai_model ?? "Data-based summary"}</span>
          </div>
          <p className="mt-3 text-sm leading-7 text-gray-700 dark:text-gray-300">{insights.executive_summary}</p>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <article className={panel}>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Emerging topics and category trends</h2>
            <p className="mt-1 text-xs text-gray-500">Compared with the immediately preceding period of equal length.</p>
            {insights.emerging_topics.length ? <div className="mt-4 space-y-3">{insights.emerging_topics.map((item) => <div key={item.category_id} className="rounded-xl border border-gray-100 p-3 dark:border-gray-800">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{item.category_name}</p><span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${item.signal === "spiking" ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : item.signal === "new" ? "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300" : item.signal === "growing" ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" : item.signal === "declining" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"}`}>{item.signal}</span></div>
              <p className="mt-1 text-xs text-gray-500">{item.current_tickets} current · {item.previous_tickets} previous{item.change_percent !== null ? ` · ${item.change_percent > 0 ? "+" : ""}${item.change_percent}%` : ""}</p>
              <p className="mt-2 text-xs leading-5 text-gray-600 dark:text-gray-400">{item.explanation}</p>
            </div>)}</div> : <p className="py-10 text-center text-sm text-gray-500">No category activity to compare in this period.</p>}
          </article>

          <article className={panel}>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Performance alerts</h2>
            <p className="mt-1 text-xs text-gray-500">Signals from observed ticket volume; not automatic actions.</p>
            {insights.anomalies.length ? <div className="mt-4 space-y-3">{insights.anomalies.map((item, index) => <div key={`${item.title}-${index}`} className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/20 dark:bg-amber-500/5">
              <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-amber-900 dark:text-amber-200">{item.title}</p><span className="text-[10px] uppercase tracking-wide text-amber-700 dark:text-amber-300">{item.severity}</span></div>
              <p className="mt-2 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">{item.evidence}</p><p className="mt-2 text-xs leading-5 text-amber-800 dark:text-amber-200">{item.recommendation}</p>
            </div>)}</div> : <p className="py-10 text-center text-sm text-gray-500">No significant volume anomaly detected, or there is not enough history.</p>}
          </article>
        </section>

        <section className={panel}>
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Team capacity recommendations</h2>
          <p className="mt-1 text-xs text-gray-500">Relative workload proxy based on open tickets per active team member, not scheduled capacity.</p>
          {insights.capacity_recommendations.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[700px] text-left text-xs"><thead className="text-gray-500"><tr><th className="pb-3 pr-4 font-medium">Team</th><th className="pb-3 pr-4 font-medium">Open tickets</th><th className="pb-3 pr-4 font-medium">Active agents</th><th className="pb-3 pr-4 font-medium">Tickets / agent</th><th className="pb-3 pr-4 font-medium">Load</th><th className="pb-3 font-medium">Recommendation</th></tr></thead><tbody>{insights.capacity_recommendations.map((item) => <tr key={item.team_id} className="border-t border-gray-100 text-gray-700 dark:border-gray-800 dark:text-gray-300"><td className="py-3 pr-4 font-medium">{item.team_name}</td><td className="py-3 pr-4">{item.open_tickets}</td><td className="py-3 pr-4">{item.active_agents}</td><td className="py-3 pr-4">{item.open_tickets_per_agent.toFixed(2)}</td><td className="py-3 pr-4">{item.load_level.replaceAll("_", " ")}</td><td className="py-3 leading-5">{item.recommendation}</td></tr>)}</tbody></table></div> : <p className="py-10 text-center text-sm text-gray-500">No team workload data is available for the selected filters.</p>}
        </section>

        <section className={panel}>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Methodology and limitations</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-5 text-gray-500">{insights.methodology_notes.map((note) => <li key={note}>{note}</li>)}</ul>
        </section>
      </>}
      <p className="text-xs leading-5 text-gray-400">Insights are descriptive and advisory. The system does not change ticket assignment, priority or status.</p>
    </>}
  </main>;
}
