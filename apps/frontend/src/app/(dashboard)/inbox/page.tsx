"use client";

import Link from "next/link";
import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { inboxService, slaService, Ticket, TicketDuplicateRelationship, TicketFilters, TicketPriority, TicketStatus, TicketSLASummary, SLAMonitoringStatus } from "@/features/support/api/inbox.service";

const statusLabels: Record<TicketStatus, string> = { open: "Open", in_progress: "In progress", pending: "Pending", resolved: "Resolved", closed: "Closed" };
const priorityLabels: Record<TicketPriority, string> = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" };
const inputClass = "h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200";
type SavedView = { id: string; name: string; filters: Omit<TicketFilters, "page" | "page_size"> };
type Filters = { view: "mine" | "team"; status: TicketStatus | ""; priority: TicketPriority | ""; team_id: string; category_id: string; assigned_agent_id: string; unassigned: boolean; search: string; sort_by: "created_at" | "updated_at" | "ticket_number"; sort_order: "asc" | "desc" };
const emptyFilters: Filters = { view: "team", status: "", priority: "", team_id: "", category_id: "", assigned_agent_id: "", unassigned: false, search: "", sort_by: "updated_at", sort_order: "desc" };

function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: string }) {
  const tones: Record<string, string> = { gray: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300", blue: "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300", green: "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300", amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300", red: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone] ?? tones.gray}`}>{children}</span>;
}
function priorityTone(p: TicketPriority) { return p === "urgent" ? "red" : p === "high" ? "amber" : p === "normal" ? "blue" : "gray"; }
function statusTone(s: TicketStatus) { return s === "resolved" || s === "closed" ? "green" : s === "pending" ? "amber" : s === "in_progress" ? "blue" : "gray"; }
function timeAgo(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date); }
function slaTone(status: SLAMonitoringStatus) { return status === "breached" ? "red" : status === "at_risk" ? "amber" : status === "completed" ? "green" : "blue"; }
function slaLabel(status: SLAMonitoringStatus) { return status === "at_risk" ? "At risk" : status === "on_track" ? "On track" : status === "breached" ? "Breached" : "Completed"; }
function formatBusinessMinutes(value: number | null) { if (value === null) return "Awaiting response"; if (value < 60) return `${value}m left`; const hours = Math.floor(value / 60); const minutes = value % 60; return minutes ? `${hours}h ${minutes}m left` : `${hours}h left`; }

export default function InboxPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [filtersRestored, setFiltersRestored] = useState(false);
  const [activeSavedViewId, setActiveSavedViewId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [viewName, setViewName] = useState("");
  const [bulkStatus, setBulkStatus] = useState<TicketStatus | "">("");
  const [bulkPriority, setBulkPriority] = useState<TicketPriority | "">("");
  const [bulkTeam, setBulkTeam] = useState("");
  const [bulkAgent, setBulkAgent] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("support-inbox-saved-views");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setSavedViews(parsed);
      }
      const rawFilters = sessionStorage.getItem("support-inbox-filters");
      if (rawFilters) {
        const restored = JSON.parse(rawFilters);
        if (restored && typeof restored === "object") {
          setFilters({ ...emptyFilters, ...restored.filters });
          setSearchInput(restored.filters?.search ?? "");
          setPage(Number.isInteger(restored.page) && restored.page > 0 ? restored.page : 1);
        }
      }
    } catch { /* ignore invalid local preferences */ }
    finally { setFiltersRestored(true); }
  }, []);
  useEffect(() => {
    if (filtersRestored) sessionStorage.setItem("support-inbox-filters", JSON.stringify({ filters, page }));
  }, [filters, page, filtersRestored]);
  const persistViews = (next: SavedView[]) => { setSavedViews(next); localStorage.setItem("support-inbox-saved-views", JSON.stringify(next)); };
  const profileQuery = useQuery({ queryKey: ["support-profile"], queryFn: inboxService.getProfile });
  const teamsQuery = useQuery({ queryKey: ["support-teams"], queryFn: inboxService.getTeams });
  const categoriesQuery = useQuery({ queryKey: ["support-categories"], queryFn: inboxService.getCategories });
  const agents = useMemo(() => (teamsQuery.data?.items ?? []).flatMap((team) => team.members.map((member) => ({ ...member, teamName: team.name }))).filter((member, index, all) => all.findIndex((candidate) => candidate.id === member.id) === index), [teamsQuery.data]);
  const requestFilters = useMemo(() => ({ ...filters, page, page_size: 15 }), [filters, page]);
  const ticketsQuery = useQuery({ queryKey: ["support-tickets", requestFilters], queryFn: () => inboxService.listTickets(requestFilters), enabled: filtersRestored, placeholderData: (previous) => previous });
  const data = ticketsQuery.data;
  const pageTicketIds = (data?.items ?? []).map((ticket) => ticket.id);
  const duplicateRelationshipsQuery = useQuery({
    queryKey: ["support-inbox-duplicate-relationships", pageTicketIds],
    queryFn: () => inboxService.getDuplicateRelationships(pageTicketIds),
    enabled: pageTicketIds.length > 0,
    staleTime: 30_000,
  });
  const duplicateByTicket = new Map<string, TicketDuplicateRelationship[]>();
  for (const relationship of duplicateRelationshipsQuery.data?.items ?? []) {
    const current = duplicateByTicket.get(relationship.ticket_id) ?? [];
    current.push(relationship);
    duplicateByTicket.set(relationship.ticket_id, current);
  }
  const inboxSlaQuery = useQuery({ queryKey: ["support-inbox-sla", pageTicketIds], queryFn: () => slaService.getInboxSummaries(pageTicketIds), enabled: pageTicketIds.length > 0, staleTime: 30_000, retry: 1 });
  const slaByTicket = new Map((inboxSlaQuery.data ?? []).map((summary) => [summary.ticket_id, summary as TicketSLASummary]));
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.page_size ?? 15)));
  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => { setFilters((old) => { const next = { ...old, [key]: value }; if (key === "assigned_agent_id" && value) { next.view = "team"; next.unassigned = false; } if (key === "unassigned" && value) { next.view = "team"; next.assigned_agent_id = ""; } if (key === "view" && value === "mine") { next.assigned_agent_id = ""; next.unassigned = false; } return next; }); setPage(1); setSelected([]); };
  const applySearch = (event: FormEvent) => { event.preventDefault(); updateFilter("search", searchInput.trim()); };
  const clearFilters = () => { setFilters(emptyFilters); setSearchInput(""); setPage(1); setSelected([]); };
  const applyQuick = (name: "mine" | "unassigned" | "open") => {
    if (name === "mine") setFilters({ ...emptyFilters, view: "mine" });
    if (name === "unassigned") setFilters({ ...emptyFilters, unassigned: true });
    if (name === "open") setFilters({ ...emptyFilters, status: "open" });
    setPage(1); setSelected([]);
  };
  const saveCurrentView = () => {
    const name = viewName.trim(); if (!name) return;
    const entry: SavedView = { id: crypto.randomUUID(), name, filters: { ...filters } };
    persistViews([...savedViews, entry]); setActiveSavedViewId(entry.id); setViewName("");
  };
  const applySavedView = (item: SavedView) => { setActiveSavedViewId(item.id); setFilters({ ...emptyFilters, ...item.filters }); setSearchInput(item.filters.search ?? ""); setPage(1); setSelected([]); };
  const updateSavedView = () => {
    if (!activeSavedViewId) return;
    persistViews(savedViews.map((item) => item.id === activeSavedViewId ? { ...item, filters: { ...filters } } : item));
  };
  const deleteSavedView = (id: string) => {
    persistViews(savedViews.filter((item) => item.id !== id));
    if (activeSavedViewId === id) setActiveSavedViewId(null);
  };
  const runBulkUpdate = async () => {
    if (!selected.length || (!bulkStatus && !bulkPriority && !bulkAgent && !bulkTeam)) return;
    setBulkBusy(true); setBulkError("");
    try {
      const fields: { status?: TicketStatus; priority?: TicketPriority; assigned_agent_id?: string | null } = {};
      if (bulkStatus) fields.status = bulkStatus;
      if (bulkPriority) fields.priority = bulkPriority;
      if (bulkAgent) fields.assigned_agent_id = bulkAgent === "__unassign" ? null : bulkAgent;
      const results = await Promise.allSettled(selected.map(async (id) => {
        if (bulkTeam) {
          await inboxService.transferTicket(id, bulkTeam, "Bulk team transfer from agent inbox");
        }
        if (Object.keys(fields).length) {
          await inboxService.updateTicket(id, fields);
        }
      }));
      const failedIds = selected.filter((_, index) => results[index].status === "rejected");
      if (failedIds.length) {
        setSelected(failedIds);
        setBulkError(`${selected.length - failedIds.length} ticket(s) updated; ${failedIds.length} failed. Failed tickets remain selected so you can review or retry them.`);
      } else {
        setSelected([]);
        setBulkStatus(""); setBulkPriority(""); setBulkAgent(""); setBulkTeam("");
        setBulkError("");
      }
      await queryClient.invalidateQueries({ queryKey: ["support-tickets"] });
    } catch (error) {
      setBulkError((error as Error).message || "Bulk update failed.");
      await queryClient.invalidateQueries({ queryKey: ["support-tickets"] });
    }
    finally { setBulkBusy(false); }
  };
  const moveTicketFocus = useCallback((direction: 1 | -1) => {
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href^="/inbox/"]'));
    if (!links.length) return;
    const current = links.indexOf(document.activeElement as HTMLAnchorElement);
    const next = current < 0 ? (direction === 1 ? 0 : links.length - 1) : Math.max(0, Math.min(links.length - 1, current + direction));
    links[next].focus();
  }, []);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.metaKey || event.ctrlKey || event.altKey || target?.matches("input, textarea, select, [contenteditable=true]")) return;
      if (event.key.toLowerCase() === "j") { event.preventDefault(); moveTicketFocus(1); }
      if (event.key.toLowerCase() === "k") { event.preventDefault(); moveTicketFocus(-1); }
      if (event.key === "/") { event.preventDefault(); document.getElementById("inbox-search")?.focus(); }
    };
    window.addEventListener("keydown", handler); return () => window.removeEventListener("keydown", handler);
  }, [moveTicketFocus]);

  const selectedTickets = (data?.items ?? []).filter((ticket) => selected.includes(ticket.id));
  const selectedTeamId = selectedTickets.length === selected.length && selectedTickets.length > 0 && selectedTickets.every((ticket) => ticket.team?.id === selectedTickets[0].team?.id) ? selectedTickets[0].team?.id ?? null : null;
  const bulkAgents = selectedTeamId ? (teamsQuery.data?.items ?? []).find((team) => team.id === selectedTeamId)?.members ?? [] : [];
  const allOnPageSelected = Boolean(data?.items.length && data.items.every((ticket) => selected.includes(ticket.id)));
  const toggleAll = () => setSelected(allOnPageSelected ? [] : (data?.items ?? []).map((ticket) => ticket.id));
  const toggleOne = (id: string) => setSelected((old) => old.includes(id) ? old.filter((item) => item !== id) : [...old, id]);

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-gray-500 dark:text-gray-400">Customer conversations</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">Inbox</h1><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Review, prioritize, and respond to support tickets.</p>{profileQuery.data && <p className="mt-1 text-xs text-gray-400">Signed in as {profileQuery.data.role} · {profileQuery.data.email}</p>}{profileQuery.isError && <p role="alert" className="mt-1 text-xs text-red-500">Could not verify support profile: {(profileQuery.error as Error).message}</p>}</div>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm text-gray-600 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"><span className="font-semibold text-gray-900 dark:text-white">{data?.total ?? "—"}</span> tickets</div>
      </div>
      {duplicateRelationshipsQuery.isError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">Duplicate indicators are temporarily unavailable.</p>}
      {inboxSlaQuery.isError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">SLA indicators are temporarily unavailable. Ticket conversations and assignments remain available.</p>}
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
          <div className="flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
            <button onClick={() => updateFilter("view", "mine")} className={`rounded-lg px-3 py-2 text-sm font-medium ${filters.view === "mine" ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white" : "text-gray-500"}`}>Assigned to me</button>
            <button onClick={() => updateFilter("view", "team")} className={`rounded-lg px-3 py-2 text-sm font-medium ${filters.view === "team" ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white" : "text-gray-500"}`}>Team inbox</button>
          </div>
          <form onSubmit={applySearch} className="flex w-full gap-2 sm:w-auto"><input id="inbox-search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search subject, customer, email, message…" className={`${inputClass} min-w-0 flex-1 sm:w-64`} /><button type="submit" className="rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">Search</button></form>
        </div>
        <div className="flex flex-wrap gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
          <select aria-label="Filter by status" value={filters.status} onChange={(e) => updateFilter("status", e.target.value as TicketStatus | "")} className={inputClass}><option value="">All statuses</option>{Object.entries(statusLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select aria-label="Filter by priority" value={filters.priority} onChange={(e) => updateFilter("priority", e.target.value as TicketPriority | "")} className={inputClass}><option value="">All priorities</option>{Object.entries(priorityLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select aria-label="Filter by team" value={filters.team_id} onChange={(e) => updateFilter("team_id", e.target.value)} className={inputClass}><option value="">All teams</option>{(teamsQuery.data?.items ?? []).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select>
          <select aria-label="Filter by agent" value={filters.assigned_agent_id} onChange={(e) => updateFilter("assigned_agent_id", e.target.value)} className={inputClass}><option value="">All agents</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.full_name || agent.id.slice(0,8)}</option>)}</select>
          <select aria-label="Filter by category" value={filters.category_id} onChange={(e) => updateFilter("category_id", e.target.value)} className={inputClass}><option value="">All categories</option>{(categoriesQuery.data ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          <button onClick={() => updateFilter("unassigned", !filters.unassigned)} aria-pressed={filters.unassigned} className={`h-10 rounded-xl border px-3 text-sm ${filters.unassigned ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300" : "border-gray-200 text-gray-600 dark:border-gray-700 dark:text-gray-300"}`}>Unassigned only</button>
          <select aria-label="Sort tickets by" value={filters.sort_by} onChange={(e) => updateFilter("sort_by", e.target.value as Filters["sort_by"])} className={inputClass}><option value="updated_at">Recently updated</option><option value="created_at">Date created</option><option value="ticket_number">Ticket number</option></select><select aria-label="Sort direction" value={filters.sort_order} onChange={(e) => updateFilter("sort_order", e.target.value as Filters["sort_order"])} className={inputClass}><option value="desc">Descending</option><option value="asc">Ascending</option></select><button onClick={clearFilters} className="h-10 rounded-xl px-3 text-sm font-medium text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800">Clear</button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-gray-400">Quick views</span>
          <button onClick={() => applyQuick("mine")} className="rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-gray-700">My tickets</button>
          <button onClick={() => applyQuick("unassigned")} className="rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-gray-700">Unassigned</button>
          <button onClick={() => applyQuick("open")} className="rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-gray-700">Open tickets</button>
          <div className="ml-auto flex flex-wrap gap-2"><input aria-label="Saved view name" value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder="Name this view" className={`${inputClass} h-9 w-36`} /><button onClick={saveCurrentView} disabled={!viewName.trim()} className="rounded-lg bg-gray-900 px-3 text-xs font-medium text-white disabled:opacity-40 dark:bg-gray-700">Save view</button></div>
        </div>
        {savedViews.length > 0 && <div className="flex flex-wrap gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">{savedViews.map((item) => <span key={item.id} className="inline-flex items-center gap-1 rounded-lg bg-brand-50 pl-3 text-xs text-brand-700 dark:bg-brand-500/10 dark:text-brand-300"><button onClick={() => applySavedView(item)} className="py-2">{item.name}</button>{activeSavedViewId === item.id && <button onClick={updateSavedView} aria-label={`Update saved view ${item.name}`} className="px-2 py-2 font-semibold">Update</button>}<button aria-label={`Rename saved view ${item.name}`} onClick={() => { const nextName = window.prompt("Rename saved view", item.name)?.trim(); if (nextName) persistViews(savedViews.map((saved) => saved.id === item.id ? { ...saved, name: nextName } : saved)); }} className="px-2 py-2 text-brand-500 hover:text-brand-700">✎</button><button aria-label={`Delete saved view ${item.name}`} onClick={() => deleteSavedView(item.id)} className="px-2 py-2 text-brand-500 hover:text-red-600">×</button></span>)}</div>}
        {selected.length > 0 && <div className="flex flex-wrap items-center gap-2 border-b border-brand-100 bg-brand-50/70 px-4 py-3 dark:border-brand-900 dark:bg-brand-500/5 sm:px-5"><strong className="mr-2 text-sm text-brand-800 dark:text-brand-200">{selected.length} selected</strong>{!selectedTeamId && <span className="text-xs text-gray-500">Agent assignment is available when all selected tickets belong to the same team.</span>}
          <select aria-label="Bulk status" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value as TicketStatus | "")} className={inputClass}><option value="">Set status…</option>{Object.entries(statusLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select aria-label="Bulk priority" value={bulkPriority} onChange={(e) => setBulkPriority(e.target.value as TicketPriority | "")} className={inputClass}><option value="">Set priority…</option>{Object.entries(priorityLabels).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select aria-label="Bulk agent" value={bulkAgent} onChange={(e) => setBulkAgent(e.target.value)} disabled={Boolean(bulkTeam)} className={inputClass}><option value="">Set agent…</option><option value="__unassign">Unassign</option>{bulkAgents.map((a) => <option key={a.id} value={a.id}>{a.full_name || a.id.slice(0,8)}</option>)}</select>
          <select aria-label="Bulk team" value={bulkTeam} onChange={(e) => { setBulkTeam(e.target.value); if (e.target.value) setBulkAgent(""); }} disabled={Boolean(bulkAgent)} className={inputClass}><option value="">Transfer team…</option>{(teamsQuery.data?.items ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <button disabled={bulkBusy || (!bulkStatus && !bulkPriority && !bulkAgent && !bulkTeam)} onClick={runBulkUpdate} className="h-10 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white disabled:opacity-40">{bulkBusy ? "Applying…" : "Apply changes"}</button>
          <button onClick={() => { setSelected([]); setBulkError(""); }} className="px-2 text-sm text-gray-500">Cancel</button>
          {bulkError && <p role="alert" className="w-full text-xs text-amber-700 dark:text-amber-300">{bulkError}</p>}
        </div>}
        {ticketsQuery.isPending ? <div className="space-y-3 p-5">{Array.from({length:5}).map((_,i)=><div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800"/>)}</div>
        : ticketsQuery.isError ? <div className="p-10 text-center"><p className="font-medium text-red-600">Could not load tickets</p><p className="mt-1 text-sm text-gray-500">{(ticketsQuery.error as Error).message}</p><button onClick={() => ticketsQuery.refetch()} className="mt-4 rounded-xl border border-gray-200 px-4 py-2 text-sm dark:border-gray-700">Try again</button></div>
        : data?.items.length ? <div className="divide-y divide-gray-100 dark:divide-gray-800">
          <div className="flex items-center gap-3 px-4 py-2 text-xs text-gray-500 sm:px-5"><input type="checkbox" aria-label="Select all tickets on this page" checked={allOnPageSelected} onChange={toggleAll}/><span>Select all on this page</span><span className="ml-auto">Sort: {filters.sort_by === "updated_at" ? "recently updated" : filters.sort_by === "created_at" ? "date created" : "ticket number"} ({filters.sort_order})</span></div>
          {data.items.map((ticket: Ticket) => <div key={ticket.id} className="group flex items-center gap-3 px-4 py-4 transition-all duration-200 hover:bg-gray-50 hover:shadow-sm dark:hover:bg-white/[0.03] sm:px-5"><input type="checkbox" aria-label={`Select ticket #${ticket.ticket_number}`} checked={selected.includes(ticket.id)} onChange={() => toggleOne(ticket.id)} className="shrink-0"/><Link href={`/inbox/${ticket.id}`} className="grid min-w-0 flex-1 gap-3 transition-transform duration-200 group-hover:translate-x-0.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-gray-400">#{ticket.ticket_number}</span><h2 className="truncate text-sm font-semibold text-gray-900 dark:text-white">{ticket.subject}</h2></div><p className="mt-1 truncate text-sm text-gray-500 dark:text-gray-400">{ticket.customer.full_name} <span className="mx-1 text-gray-300">·</span>{ticket.customer.email}</p><div className="mt-2 flex flex-wrap items-center gap-2"><Badge tone={statusTone(ticket.status)}>{statusLabels[ticket.status]}</Badge><Badge tone={priorityTone(ticket.priority)}>{priorityLabels[ticket.priority]}</Badge>{(() => { const sla = slaByTicket.get(ticket.id); if (!sla) return null; const statuses = [sla.first_response_status, sla.resolution_status].filter((value): value is SLAMonitoringStatus => value !== null); const worst = statuses.includes("breached") ? "breached" : statuses.includes("at_risk") ? "at_risk" : statuses.includes("on_track") ? "on_track" : "completed"; const remaining = sla.first_response_status && sla.first_response_status !== "completed" && sla.first_response_status !== "breached" ? sla.first_response_remaining_minutes : sla.resolution_remaining_minutes; return <Badge tone={slaTone(worst)}>{`SLA ${slaLabel(worst)} · ${formatBusinessMinutes(remaining)}`}</Badge>; })()}{(duplicateByTicket.get(ticket.id) ?? []).map((relation) => <Badge key={relation.relationship + relation.related_ticket_id} tone="red">{relation.relationship === "duplicate_of" ? `Duplicate of #${relation.related_ticket_number}` : `Duplicate #${relation.related_ticket_number} linked`}</Badge>)}{ticket.team && <span className="text-xs text-gray-500 dark:text-gray-400">{ticket.team.name}</span>}{ticket.category && <span className="text-xs text-gray-400">· {ticket.category.name}</span>}</div></div><div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end"><span className="text-xs text-gray-400">Updated {timeAgo(ticket.updated_at)}</span><span className="text-xs font-medium text-brand-600 dark:text-brand-300">Open ticket →</span></div></Link></div>)}
        </div> : <div className="px-5 py-16 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-500 dark:bg-gray-800">▤</div><h2 className="mt-4 text-sm font-semibold text-gray-900 dark:text-white">No tickets found</h2><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Try changing your view or clearing some filters.</p></div>}
        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5"><p className="text-xs text-gray-500 dark:text-gray-400">Page {page} of {totalPages} · <kbd>J</kbd>/<kbd>K</kbd> navigate · <kbd>/</kbd> search</p><div className="flex gap-2"><button disabled={page<=1} onClick={() => {setPage((v)=>v-1);setSelected([]);}} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300">Previous</button><button disabled={page>=totalPages} onClick={() => {setPage((v)=>v+1);setSelected([]);}} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300">Next</button></div></div>
      </section>
    </div>
  );
}
