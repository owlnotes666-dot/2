"use client";

import { FormEvent, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import PageLoading from "@/shared/components/states/PageLoading";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { inboxService } from "@/features/support/api/inbox.service";
import { ManagedTeam, teamManagementService } from "@/features/support/api/team-management.service";

const panel = "rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-border dark:bg-card";
const field = "h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-gray-800 outline-none focus:border-brand-500 dark:border-border dark:bg-background dark:text-gray-100";
const button = "inline-flex items-center justify-center rounded-xl px-3.5 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50";

function TeamStatus({ active }: { active: boolean }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-gray-100 text-muted-foreground dark:bg-muted dark:text-muted-foreground"}`}>{active ? "Active" : "Inactive"}</span>;
}

export default function TeamManagementPage() {
  const reduceMotion = useReducedMotion();
  const client = useQueryClient();
  const profile = useQuery({ queryKey: ["support-profile"], queryFn: inboxService.getProfile });
  const isAdmin = profile.data?.role === "admin";
  const teamsQuery = useQuery({ queryKey: ["support-teams"], queryFn: teamManagementService.list });
  const agentsQuery = useQuery({ queryKey: ["support-team-agents"], queryFn: teamManagementService.availableAgents, enabled: isAdmin });
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [memberId, setMemberId] = useState("");

  const teams = teamsQuery.data?.items ?? [];
  const selected = teams.find((team) => team.id === selectedId) ?? null;
  const visibleTeams = useMemo(() => teams.filter((team) =>
    (showInactive || team.is_active) && team.name.toLowerCase().includes(search.trim().toLowerCase())
  ), [teams, showInactive, search]);

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["support-teams"] }),
      client.invalidateQueries({ queryKey: ["support-team-agents"] }),
    ]);
  };
  const mutationOptions = {
    onSuccess: async (team: ManagedTeam, message: string) => {
      setError(""); setNotice(message); setSelectedId(team.id); await refresh();
    },
    onError: (e: Error) => { setNotice(""); setError(e.message || "The operation failed."); },
  };
  const createMutation = useMutation({
    mutationFn: () => teamManagementService.create(name.trim()),
    onSuccess: async (team) => { setEditorOpen(false); setName(""); await mutationOptions.onSuccess(team, "Team created."); },
    onError: mutationOptions.onError,
  });
  const renameMutation = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error("Select a team.");
      return teamManagementService.update(selected.id, name.trim());
    },
    onSuccess: async (team) => { setEditorOpen(false); await mutationOptions.onSuccess(team, "Team updated."); },
    onError: mutationOptions.onError,
  });
  const statusMutation = useMutation({
    mutationFn: ({ team, active }: { team: ManagedTeam; active: boolean }) => teamManagementService.setActive(team.id, active),
    onSuccess: async (team) => mutationOptions.onSuccess(team, team.is_active ? "Team reactivated." : "Team deactivated. Existing tickets and history were retained."),
    onError: mutationOptions.onError,
  });
  const addMutation = useMutation({
    mutationFn: () => {
      if (!selected || !memberId) throw new Error("Select an agent.");
      return teamManagementService.addMember(selected.id, memberId);
    },
    onSuccess: async (team) => { setMemberId(""); await mutationOptions.onSuccess(team, "Agent added to the team."); },
    onError: mutationOptions.onError,
  });
  const removeMutation = useMutation({
    mutationFn: (agentId: string) => {
      if (!selected) throw new Error("Select a team.");
      return teamManagementService.removeMember(selected.id, agentId);
    },
    onSuccess: async (team) => mutationOptions.onSuccess(team, "Agent removed from the team."),
    onError: mutationOptions.onError,
  });

  function openCreate() {
    setSelectedId(""); setName(""); setError(""); setEditorOpen(true);
  }
  function openRename(team: ManagedTeam) {
    setSelectedId(team.id); setName(team.name); setError(""); setEditorOpen(true);
  }
  function submitTeam(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (selected && name.trim() === selected.name) { setEditorOpen(false); return; }
    if (selected) renameMutation.mutate(); else createMutation.mutate();
  }

  if (profile.isPending) return <PageLoading title="Team Management" description="Loading workspace permissions and teams" variant="teams" />;
  if (profile.isError) return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Unable to verify permissions: {(profile.error as Error).message}</div>;

  return <main className="mx-auto w-full max-w-[1440px] space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm font-medium text-brand-600 dark:text-brand-300">Workspace administration</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground dark:text-foreground sm:text-3xl">Team Management</h1><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Organize support teams and manage agent membership.</p></div>
      {isAdmin && <button type="button" onClick={openCreate} className={`${button} bg-brand-600 text-white hover:bg-brand-700`}>＋ Create team</button>}
    </header>

    {!isAdmin && <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">Read-only view. Only workspace administrators can change teams or membership.</div>}
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">{notice}</div>}

    <section className="grid gap-3 sm:grid-cols-3">
      {[
        ["Total teams", teams.length],
        ["Active teams", teams.filter((team) => team.is_active).length],
        ["Active agents assigned", new Set(teams.flatMap((team) => team.members.filter((member) => member.is_active).map((member) => member.id))).size],
      ].map(([label, value]) => <article key={label} className={panel}><p className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</p><p className="mt-2 text-2xl font-semibold text-foreground dark:text-foreground">{value}</p></article>)}
    </section>

    {teamsQuery.isPending ? <PageLoading title="Teams" variant="list" /> : teamsQuery.isError ? <div role="alert" className={panel}><p className="font-semibold text-red-600">Could not load teams</p><p className="mt-1 text-sm text-gray-500">{(teamsQuery.error as Error).message}</p><button onClick={() => teamsQuery.refetch()} className={`${button} mt-3 border border-border dark:border-border`}>Try again</button></div> : <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold text-foreground dark:text-foreground">Teams</h2><p className="mt-1 text-xs text-gray-500">{visibleTeams.length} shown · {teams.length} total</p></div><label className="flex items-center gap-2 text-xs text-gray-500"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />Show inactive</label></div>
        <input aria-label="Search teams" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search teams…" className={`${field} mt-4`} />
        <div className="mt-4 space-y-2">
          {visibleTeams.map((team) => <button key={team.id} type="button" onClick={() => { setSelectedId(team.id); setError(""); setNotice(""); }} className={`w-full rounded-xl border p-3 text-left transition ${selected?.id === team.id ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-border hover:bg-muted dark:border-border dark:hover:bg-accent"}`}>
            <div className="flex items-center justify-between gap-2"><span className="font-semibold text-foreground dark:text-foreground">{team.name}</span><TeamStatus active={team.is_active} /></div>
            <p className="mt-1 text-xs text-gray-500">{team.members.length} agent{team.members.length === 1 ? "" : "s"} · {team.members.filter((m) => m.is_active).length} active</p>
          </button>)}
          {!visibleTeams.length && <p className="py-8 text-center text-sm text-gray-500">No teams match this filter.</p>}
        </div>
      </section>

      <section className={panel}>
        {!selected ? <div className="py-12 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-500 dark:bg-muted">♙</div><h2 className="mt-4 font-semibold text-foreground dark:text-foreground">Select a team</h2><p className="mt-1 text-sm text-gray-500">Choose a team to inspect its members and settings.</p></div> : <>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold text-foreground dark:text-foreground">{selected.name}</h2><TeamStatus active={selected.is_active} /></div><p className="mt-1 text-xs text-gray-500">{selected.members.length} assigned agents</p></div>
            {isAdmin && <div className="flex flex-wrap gap-2"><button type="button" onClick={() => openRename(selected)} className={`${button} border border-border text-foreground/90 hover:bg-muted dark:border-border dark:text-foreground/90 dark:hover:bg-accent`}>Rename</button><button type="button" disabled={statusMutation.isPending} onClick={() => { const action = selected.is_active ? "deactivate" : "reactivate"; if (window.confirm(`Are you sure you want to ${action} ${selected.name}?`)) statusMutation.mutate({ team: selected, active: !selected.is_active }); }} className={`${button} ${selected.is_active ? "border border-amber-200 text-amber-700 dark:border-amber-900 dark:text-amber-300" : "bg-emerald-600 text-white"}`}>{selected.is_active ? "Deactivate" : "Reactivate"}</button></div>}
          </div>
          {isAdmin && selected.is_active && <div className="mt-5 flex flex-wrap gap-2"><select aria-label="Select agent to add" value={memberId} onChange={(e) => setMemberId(e.target.value)} className={`${field} min-w-0 flex-1`}><option value="">Select an active agent…</option>{(agentsQuery.data?.items ?? []).filter((agent) => !selected.members.some((member) => member.id === agent.id)).map((agent) => <option key={agent.id} value={agent.id}>{agent.full_name || "Unnamed agent"}</option>)}</select><button type="button" disabled={!memberId || addMutation.isPending} onClick={() => addMutation.mutate()} className={`${button} bg-brand-600 text-white hover:bg-brand-700`}>{addMutation.isPending ? "Adding…" : "Add agent"}</button></div>}
          <div className="mt-5 border-t border-gray-100 pt-4 dark:border-border"><h3 className="text-sm font-semibold text-foreground dark:text-foreground">Team members</h3>
            {selected.members.length ? <div className="mt-3 divide-y divide-border dark:divide-border">{selected.members.map((member) => <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium text-gray-800 dark:text-foreground/90">{member.full_name || "Unnamed agent"}</p><p className="mt-1 text-xs text-gray-500">{member.is_active ? "Active account" : "Inactive account"}</p></div>{isAdmin && selected.is_active && <button type="button" disabled={removeMutation.isPending} onClick={() => { if (window.confirm(`Remove ${member.full_name || "this agent"} from ${selected.name}?`)) removeMutation.mutate(member.id); }} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10">Remove</button>}</div>)}</div> : <p className="mt-3 rounded-xl bg-muted p-5 text-center text-sm text-gray-500 dark:bg-muted/60">No agents are assigned to this team.</p>}
          </div>
          {!selected.is_active && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">This team is inactive. Existing ticket ownership and history are retained; new ticket assignments and membership additions are blocked.</p>}
        </>}
      </section>
    </div>}

    <AnimatePresence>{editorOpen && <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduceMotion ? undefined : { opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18 }} className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/55 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditorOpen(false); }}><motion.section initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.99 }} transition={{ duration: reduceMotion ? 0 : 0.22 }} role="dialog" aria-modal="true" aria-labelledby="team-editor-title" className="w-full max-w-md rounded-2xl bg-card p-6 shadow-2xl dark:bg-card"><h2 id="team-editor-title" className="text-lg font-semibold text-foreground dark:text-foreground">{selected ? "Rename team" : "Create team"}</h2><form onSubmit={submitTeam} className="mt-4 space-y-4"><label className="block text-sm font-medium text-foreground/90 dark:text-foreground/90">Team name<input autoFocus required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={`${field} mt-1.5`} placeholder="e.g. Technical Support" /></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setEditorOpen(false)} className={`${button} border border-border text-foreground/90 dark:border-border dark:text-foreground/90`}>Cancel</button><button type="submit" disabled={!name.trim() || createMutation.isPending || renameMutation.isPending} className={`${button} bg-brand-600 text-white hover:bg-brand-700`}>{createMutation.isPending || renameMutation.isPending ? "Saving…" : "Save"}</button></div></form></motion.section></motion.div>}</AnimatePresence>
  </main>;
}
