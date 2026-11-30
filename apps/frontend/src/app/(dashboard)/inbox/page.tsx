"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { inboxService, TicketPriority, TicketStatus } from "@/features/support/api/inbox.service";

const statusLabels: Record<TicketStatus, string> = {
  open: "Open", in_progress: "In progress", pending: "Pending", resolved: "Resolved", closed: "Closed",
};
const priorityLabels: Record<TicketPriority, string> = {
  low: "Low", normal: "Normal", high: "High", urgent: "Urgent",
};
const inputClass = "h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200";

function Badge({ children, tone = "gray" }: { children: React.ReactNode; tone?: string }) {
  const tones: Record<string, string> = {
    gray: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
    green: "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    red: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone] ?? tones.gray}`}>{children}</span>;
}

function priorityTone(priority: TicketPriority) {
  return priority === "urgent" ? "red" : priority === "high" ? "amber" : priority === "normal" ? "blue" : "gray";
}
function statusTone(status: TicketStatus) {
  return status === "resolved" || status === "closed" ? "green" : status === "pending" ? "amber" : status === "in_progress" ? "blue" : "gray";
}
function timeAgo(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export default function InboxPage() {
  const [view, setView] = useState<"mine" | "team">("mine");
  const [status, setStatus] = useState<TicketStatus | "">("");
  const [priority, setPriority] = useState<TicketPriority | "">("");
  const [teamId, setTeamId] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const profileQuery = useQuery({ queryKey: ["support-profile"], queryFn: inboxService.getProfile });
  const teamsQuery = useQuery({ queryKey: ["support-teams"], queryFn: inboxService.getTeams });
  const filters = useMemo(() => ({
    view, status, priority, team_id: teamId || undefined, search, page, page_size: 15,
  }), [view, status, priority, teamId, search, page]);
  const ticketsQuery = useQuery({
    queryKey: ["support-tickets", filters],
    queryFn: () => inboxService.listTickets(filters),
    placeholderData: (previous) => previous,
  });

  const data = ticketsQuery.data;
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.page_size ?? 15)));

  const applySearch = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };
  const resetFilters = () => {
    setStatus(""); setPriority(""); setTeamId(""); setSearch(""); setSearchInput(""); setPage(1);
  };

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500 dark:text-gray-400">Customer conversations</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">Inbox</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Review, prioritize, and respond to support tickets.</p>
          {profileQuery.data && <p className="mt-1 text-xs text-gray-400">Signed in as {profileQuery.data.role} · {profileQuery.data.email}</p>}
          {profileQuery.isError && <p role="alert" className="mt-1 text-xs text-red-500">Could not verify support profile: {(profileQuery.error as Error).message}</p>}
        </div>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
          <span className="font-semibold text-gray-900 dark:text-white">{data?.total ?? "—"}</span> tickets
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
          <div className="flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
            <button onClick={() => { setView("mine"); setPage(1); }} className={`rounded-lg px-3 py-2 text-sm font-medium transition ${view === "mine" ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white" : "text-gray-500 dark:text-gray-400"}`}>Assigned to me</button>
            <button onClick={() => { setView("team"); setPage(1); }} className={`rounded-lg px-3 py-2 text-sm font-medium transition ${view === "team" ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white" : "text-gray-500 dark:text-gray-400"}`}>Team inbox</button>
          </div>
          <form onSubmit={applySearch} className="flex w-full gap-2 sm:w-auto">
            <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search subject or ticket #" className={`${inputClass} min-w-0 flex-1 sm:w-64`} />
            <button type="submit" className="rounded-xl bg-brand-600 px-4 text-sm font-medium text-white transition hover:bg-brand-700">Search</button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
          <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value as TicketStatus | ""); setPage(1); }} className={inputClass}>
            <option value="">All statuses</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Filter by priority" value={priority} onChange={(e) => { setPriority(e.target.value as TicketPriority | ""); setPage(1); }} className={inputClass}>
            <option value="">All priorities</option>{Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Filter by team" value={teamId} onChange={(e) => { setTeamId(e.target.value); setPage(1); }} className={inputClass}>
            <option value="">All teams</option>{(teamsQuery.data?.items ?? []).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
          <button onClick={resetFilters} className="h-10 rounded-xl px-3 text-sm font-medium text-gray-500 transition hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800">Clear filters</button>
        </div>

        {ticketsQuery.isPending ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />)}</div>
        ) : ticketsQuery.isError ? (
          <div className="p-10 text-center"><p className="font-medium text-red-600">Could not load tickets</p><p className="mt-1 text-sm text-gray-500">{(ticketsQuery.error as Error).message}</p><button onClick={() => ticketsQuery.refetch()} className="mt-4 rounded-xl border border-gray-200 px-4 py-2 text-sm dark:border-gray-700">Try again</button></div>
        ) : data?.items.length ? (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {data.items.map((ticket) => (
              <Link key={ticket.id} href={`/inbox/${ticket.id}`} className="grid gap-3 px-4 py-4 transition hover:bg-gray-50 dark:hover:bg-white/[0.03] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-gray-400">#{ticket.ticket_number}</span>
                    <h2 className="truncate text-sm font-semibold text-gray-900 dark:text-white">{ticket.subject}</h2>
                  </div>
                  <p className="mt-1 truncate text-sm text-gray-500 dark:text-gray-400">{ticket.customer.full_name} <span className="mx-1 text-gray-300">·</span>{ticket.customer.email}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge tone={statusTone(ticket.status)}>{statusLabels[ticket.status]}</Badge>
                    <Badge tone={priorityTone(ticket.priority)}>{priorityLabels[ticket.priority]}</Badge>
                    {ticket.team && <span className="text-xs text-gray-500 dark:text-gray-400">{ticket.team.name}</span>}
                    {ticket.category && <span className="text-xs text-gray-400">· {ticket.category.name}</span>}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                  <span className="text-xs text-gray-400">Updated {timeAgo(ticket.updated_at)}</span>
                  <span className="text-xs font-medium text-brand-600 dark:text-brand-300">Open ticket →</span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="px-5 py-16 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-500 dark:bg-gray-800">▤</div><h2 className="mt-4 text-sm font-semibold text-gray-900 dark:text-white">No tickets found</h2><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Try changing your view or clearing some filters.</p></div>
        )}

        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
          <p className="text-xs text-gray-500 dark:text-gray-400">Page {page} of {totalPages}</p>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300">Previous</button>
            <button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300">Next</button>
          </div>
        </div>
      </section>
    </div>
  );
}
