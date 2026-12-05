"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { inboxService, slaService, TicketPriority, TicketStatus } from "@/features/support/api/inbox.service";
import { copilotService } from "@/features/support/api/copilot.service";
import { ActivityTimeline } from "@/features/support/activity-timeline";

const statuses: TicketStatus[] = ["open", "in_progress", "pending", "resolved", "closed"];
const priorities: TicketPriority[] = ["low", "normal", "high", "urgent"];
const selectClass = "h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200";
const panelClass = "rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900";
const dateLabel = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export default function TicketDetailsPage() {
  const params = useParams<{ ticketId: string }>();
  const ticketId = params.ticketId;
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [internal, setInternal] = useState(false);
  const [notice, setNotice] = useState("");
  const [destinationTeamId, setDestinationTeamId] = useState("");
  const [transferReason, setTransferReason] = useState("");
  const [knowledgeQuestion, setKnowledgeQuestion] = useState("");
  const [isCopilotModalOpen, setIsCopilotModalOpen] = useState(false);
  const [isSmartReplyModalOpen, setIsSmartReplyModalOpen] = useState(false);
  const [isRoutingModalOpen, setIsRoutingModalOpen] = useState(false);
  const [isSimilarTicketsModalOpen, setIsSimilarTicketsModalOpen] = useState(false);
  const [duplicateNotice, setDuplicateNotice] = useState("");
  const [copiedCopilotAnswer, setCopiedCopilotAnswer] = useState(false);

  const ticketQuery = useQuery({
    queryKey: ["support-ticket", ticketId],
    queryFn: () => inboxService.getTicket(ticketId),
    enabled: Boolean(ticketId),
  });
  const ticket = ticketQuery.data;
  const duplicateRelationshipsQuery = useQuery({
    queryKey: ["support-ticket-duplicate-relationships", ticketId],
    queryFn: () => inboxService.getDuplicateRelationships([ticketId]),
    enabled: Boolean(ticketId && ticket),
  });
  const duplicateRelationships = duplicateRelationshipsQuery.data?.items ?? [];
  const duplicateOf = duplicateRelationships.find((item) => item.relationship === "duplicate_of");
  const duplicateTickets = duplicateRelationships.filter((item) => item.relationship === "has_duplicate");
  const slaQuery = useQuery({
    queryKey: ["support-ticket-sla", ticketId],
    queryFn: () => slaService.getTicketSLA(ticketId),
    enabled: Boolean(ticketId && ticket),
    refetchInterval: 60_000,
  });
  const teamsQuery = useQuery({ queryKey: ["support-teams"], queryFn: inboxService.getTeams });
  const categoriesQuery = useQuery({ queryKey: ["support-ticket-categories"], queryFn: inboxService.getCategories });
  const customerHistoryQuery = useQuery({
    queryKey: ["support-customer-history", ticketId],
    queryFn: () => inboxService.getCustomerHistory(ticketId),
    enabled: Boolean(ticketId && ticket),
  });
  const teamAgents = (teamsQuery.data?.items ?? [])
    .find((team) => team.id === ticket?.team?.id)?.members
    .filter((member) => member.is_active) ?? [];
  const agentName = (agentId: string | null) => {
    if (!agentId) return "Unassigned";
    const member = (teamsQuery.data?.items ?? []).flatMap((team) => team.members)
      .find((item) => item.id === agentId);
    return member?.full_name || "Support agent";
  };

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["support-ticket", ticketId] }),
      queryClient.invalidateQueries({ queryKey: ["support-tickets"] }),
    ]);
  };
  const updateMutation = useMutation({
    mutationFn: (fields: { status?: TicketStatus; priority?: TicketPriority; category_id?: string | null; assigned_agent_id?: string | null }) => inboxService.updateTicket(ticketId, fields),
    onSuccess: refresh,
    onError: (error) => setNotice((error as Error).message),
  });
  const transferMutation = useMutation({
    mutationFn: () => inboxService.transferTicket(ticketId, destinationTeamId, transferReason.trim()),
    onSuccess: async () => {
      setNotice("Ticket transferred successfully.");
      setTransferReason("");
      await refresh();
    },
    onError: (error) => setNotice((error as Error).message),
  });
  const knowledgeMutation = useMutation({
    mutationFn: (question: string) => copilotService.askKnowledgeQuestion(question),
    onSuccess: () => {
      setCopiedCopilotAnswer(false);
      setIsCopilotModalOpen(true);
    },
  });

  const similarTicketsMutation = useMutation({
    mutationFn: () => copilotService.findSimilarTickets(ticketId),
    onSuccess: () => setIsSimilarTicketsModalOpen(true),
    onError: (error) => setDuplicateNotice((error as Error).message),
  });
  const similarCandidateIds = similarTicketsMutation.data?.items.map((item) => item.ticket_id) ?? [];
  const candidateDuplicateRelationshipsQuery = useQuery({
    queryKey: ["support-similar-candidate-duplicate-relationships", similarCandidateIds],
    queryFn: () => inboxService.getDuplicateRelationships(similarCandidateIds),
    enabled: isSimilarTicketsModalOpen && similarCandidateIds.length > 0,
    staleTime: 30_000,
  });
  const candidateAlreadyDuplicate = new Set(
    (candidateDuplicateRelationshipsQuery.data?.items ?? [])
      .filter((relationship) => relationship.relationship === "duplicate_of")
      .map((relationship) => relationship.ticket_id),
  );

  const duplicateReviewMutation = useMutation({
    mutationFn: ({ similarTicketId, decision, sourceTicketId }: { similarTicketId: string; decision: "confirmed_duplicate" | "not_duplicate"; sourceTicketId?: string }) => copilotService.reviewDuplicate(sourceTicketId ?? ticketId, similarTicketId, decision),
    onSuccess: async (_, variables) => {
      setDuplicateNotice(variables.decision === "confirmed_duplicate" ? "Duplicate relationship saved. Ticket status and messages were not changed." : "Duplicate relationship removed or AI recommendation rejected.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["support-ticket-duplicate-relationships"] }),
        queryClient.invalidateQueries({ queryKey: ["support-ticket", ticketId] }),
        queryClient.invalidateQueries({ queryKey: ["support-ticket", variables.sourceTicketId ?? ticketId] }),
        queryClient.invalidateQueries({ queryKey: ["support-ticket", variables.similarTicketId] }),
        queryClient.invalidateQueries({ queryKey: ["support-tickets"] }),
        queryClient.invalidateQueries({ queryKey: ["support-inbox-duplicate-relationships"] }),
        queryClient.invalidateQueries({ queryKey: ["support-similar-candidate-duplicate-relationships"] }),
      ]);
    },
    onError: (error) => setDuplicateNotice((error as Error).message),
  });

  const routingMutation = useMutation({
    mutationFn: () => copilotService.analyzeTicketRouting(ticketId),
  });

  const smartReplyMutation = useMutation({
    mutationFn: () => copilotService.generateSmartReplies(ticketId),
    onSuccess: () => setIsSmartReplyModalOpen(true),
  });

  const sendMutation = useMutation({
    mutationFn: () => inboxService.sendMessage(ticketId, message.trim(), internal),
    onSuccess: async () => { setMessage(""); setNotice(internal ? "Internal note added." : "Reply sent."); await refresh(); },
    onError: (error) => setNotice((error as Error).message),
  });

  const submitMessage = (event: FormEvent) => {
    event.preventDefault();
    if (message.trim()) sendMutation.mutate();
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.metaKey || event.ctrlKey || event.altKey || target?.matches("input, textarea, select, [contenteditable=true]")) return;
      if (event.key.toLowerCase() === "r") { event.preventDefault(); document.getElementById("ticket-reply-composer")?.focus(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  if (ticketQuery.isPending) return (
    <main
      className="mx-auto w-full max-w-[1400px] space-y-6"
      aria-label="Loading ticket"
      aria-busy="true"
      role="status"
    >
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 animate-pulse rounded-xl bg-gray-200 dark:bg-gray-800" />
        <div className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
          <div className="h-5 w-56 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className={`${panelClass} flex min-h-[650px] flex-col overflow-hidden`}>
          <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
                <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
                  <path d="M4 5.75A1.75 1.75 0 0 1 5.75 4h12.5A1.75 1.75 0 0 1 20 5.75v9.5A1.75 1.75 0 0 1 18.25 17H9l-5 3v-14.25Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                  <path d="M8 9h8M8 12.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </span>
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-white">Loading conversation</p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">Getting ticket details and messages ready</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
              Loading
            </span>
          </header>

          <div className="flex-1 space-y-7 p-5 sm:p-7">
            <div className="flex justify-start">
              <div className="w-[min(78%,420px)] space-y-3 rounded-2xl rounded-tl-md bg-gray-50 p-4 dark:bg-gray-800/70">
                <div className="h-3 w-28 animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
                <div className="h-3 w-full animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
                <div className="h-3 w-4/5 animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
              </div>
            </div>
            <div className="flex justify-end">
              <div className="w-[min(72%,360px)] space-y-3 rounded-2xl rounded-tr-md bg-brand-50 p-4 dark:bg-brand-500/10">
                <div className="h-3 w-24 animate-pulse rounded bg-brand-100 dark:bg-brand-500/20" />
                <div className="h-3 w-full animate-pulse rounded bg-brand-100 dark:bg-brand-500/20" />
                <div className="h-3 w-3/5 animate-pulse rounded bg-brand-100 dark:bg-brand-500/20" />
              </div>
            </div>
            <div className="flex justify-start">
              <div className="w-[min(65%,320px)] space-y-3 rounded-2xl rounded-tl-md bg-gray-50 p-4 dark:bg-gray-800/70">
                <div className="h-3 w-20 animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
                <div className="h-3 w-full animate-pulse rounded bg-gray-200 dark:bg-gray-700" />
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 p-5 dark:border-gray-800">
            <div className="h-24 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
          </div>
        </section>

        <aside className="space-y-4">
          {[0, 1, 2].map((item) => (
            <section key={item} className={`${panelClass} space-y-4 p-5`}>
              <div className="h-4 w-32 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
              <div className="h-10 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
              <div className="h-10 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
            </section>
          ))}
        </aside>
      </div>
      <span className="sr-only">Please wait while the ticket is loaded.</span>
    </main>
  );
  if (ticketQuery.isError || !ticket) return <div className="mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-10 text-center dark:border-gray-800 dark:bg-gray-900"><h1 className="font-semibold text-gray-900 dark:text-white">Ticket unavailable</h1><p className="mt-2 text-sm text-gray-500">{(ticketQuery.error as Error)?.message ?? "This ticket could not be found or you do not have access."}</p><Link href="/inbox" className="mt-5 inline-flex rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white">Back to Inbox</Link></div>;

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Link href="/inbox" className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-300">← Back to Inbox</Link><p className="mt-3 text-xs font-semibold uppercase tracking-wider text-gray-400">Ticket #{ticket.ticket_number}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">{ticket.subject}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            {duplicateOf && <span className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">Duplicate of <Link className="underline" href={"/inbox/" + duplicateOf.related_ticket_id}>#{duplicateOf.related_ticket_number} · {duplicateOf.related_subject}</Link></span>}
            {duplicateTickets.length > 0 && <span className="inline-flex rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 dark:bg-orange-500/10 dark:text-orange-300">Has {duplicateTickets.length} linked duplicate{duplicateTickets.length === 1 ? "" : "s"}</span>}
          </div><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{ticket.customer.full_name} · {ticket.customer.email}</p></div>
        <div className="flex flex-wrap gap-2"><span className="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">{ticket.team?.name ?? "No team"}</span><span className="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">{ticket.category?.name ?? "Uncategorized"}</span></div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className={`${panelClass} flex min-h-[650px] flex-col transition-shadow duration-300 hover:shadow-md`}>
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800"><div><h2 className="text-sm font-semibold text-gray-900 dark:text-white">Conversation</h2><p className="mt-1 text-xs text-gray-500">{ticket.messages.length} messages</p></div><span className="text-xs text-gray-400">Oldest first</span></div>
          <div className="flex-1 space-y-4 p-4 sm:p-6">
            {ticket.messages.map((item) => {
              const isCustomer = item.sender_type === "customer";
              return <div key={item.id} className={`flex transition-transform duration-200 hover:-translate-y-px ${isCustomer ? "justify-start" : "justify-end"}`}><article className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[75%] ${item.is_internal ? "border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10" : isCustomer ? "bg-gray-100 dark:bg-gray-800" : "bg-brand-50 dark:bg-brand-500/10"}`}><div className="mb-2 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-gray-800 dark:text-gray-200">{item.is_internal ? "Internal note" : isCustomer ? ticket.customer.full_name : item.sender_type === "system" ? "System" : "Support agent"}</span>{item.is_internal && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">Private</span>}<time className="text-[10px] text-gray-400">{dateLabel(item.created_at)}</time></div><p className="whitespace-pre-wrap break-words text-sm leading-6 text-gray-700 dark:text-gray-200">{item.content}</p></article></div>;
            })}
            {!ticket.messages.length && <p className="py-12 text-center text-sm text-gray-500">No messages in this conversation yet.</p>}
          </div>
          <form onSubmit={submitMessage} className="border-t border-gray-100 p-4 dark:border-gray-800 sm:p-5">
            <div className="mb-3 flex items-center justify-between"><div className="flex rounded-lg bg-gray-100 p-1 dark:bg-gray-800"><button type="button" onClick={() => setInternal(false)} className={`rounded-md px-3 py-1.5 text-xs font-medium ${!internal ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white" : "text-gray-500"}`}>Reply</button><button type="button" onClick={() => setInternal(true)} className={`rounded-md px-3 py-1.5 text-xs font-medium ${internal ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white" : "text-gray-500"}`}>Internal note</button></div><span className="text-xs text-gray-400">{internal ? "Only agents can see this" : "Visible to customer"}</span></div>
            <textarea id="ticket-reply-composer" value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={5000} placeholder={internal ? "Add a private note for your team..." : "Write a reply to the customer..."} className="w-full resize-y rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-700 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200" />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p role="status" className="text-xs text-gray-500">{notice}</p><button type="submit" disabled={!message.trim() || sendMutation.isPending} className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50">{sendMutation.isPending ? "Sending..." : internal ? "Add internal note" : "Send reply"}</button></div>
          </form>
        </section>

        <aside className="space-y-4">
          <section className={`${panelClass} p-5 transition-shadow duration-300 hover:shadow-md`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Similar & Duplicate Tickets</h2>
                <p className="mt-1 text-xs leading-5 text-gray-500">Find semantically related cases. AI recommendations never change ticket status or merge records.</p>
              </div>
              <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-semibold text-orange-700 dark:bg-orange-500/10 dark:text-orange-300">
  AI
</span>
            </div>
            <button type="button" onClick={() => similarTicketsMutation.mutate()} disabled={similarTicketsMutation.isPending}
              className="mt-4 w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
              {similarTicketsMutation.isPending ? "Searching similar tickets..." : similarTicketsMutation.data ? "Refresh similar tickets" : "Find similar tickets"}
            </button>
            {duplicateNotice && <p role="status" className="mt-3 text-xs text-gray-600 dark:text-gray-300">{duplicateNotice}</p>}
            {similarTicketsMutation.data && (
              <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">Similar ticket analysis ready</span>
                  <span className="text-[10px] text-gray-400">{similarTicketsMutation.data.items.length} matches</span>
                </div>
                <button type="button" onClick={() => setIsSimilarTicketsModalOpen(true)}
                  className="mt-3 w-full rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:border-brand-500/30 dark:bg-gray-900 dark:text-brand-300 dark:hover:bg-brand-500/10">
                  View similar & duplicate analysis
                </button>
              </div>
            )}
          </section>
          <section className={`${panelClass} p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">AI routing & risk</h2>
                <p className="mt-1 text-xs leading-5 text-gray-500">Review the suggested team and ticket risk. Nothing changes until you confirm a transfer.</p>
              </div>
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold text-brand-700 dark:bg-brand-200/10 dark:text-brand-300">AI</span>
            </div>
            <button
              type="button"
              onClick={() => routingMutation.mutate()}
              disabled={routingMutation.isPending}
              className="mt-4 w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {routingMutation.isPending ? "Analyzing ticket..." : routingMutation.data ? "Re-analyze ticket" : "Analyze routing & risk"}
            </button>
            {routingMutation.isError && <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-300">{(routingMutation.error as Error).message || "Could not analyze this ticket."}</p>}
            {routingMutation.data && (
              <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">AI analysis ready</span>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${routingMutation.data.risk.level === "high" ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : routingMutation.data.risk.level === "medium" ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"}`}>{routingMutation.data.risk.level} risk</span>
                </div>
                <p className="mt-2 text-xs text-gray-500">{routingMutation.data.suggested_team_name ?? "No reliable team recommendation"} · {Math.round(routingMutation.data.confidence * 100)}% confidence</p>
                <button
                  type="button"
                  onClick={() => setIsRoutingModalOpen(true)}
                  className="mt-3 w-full rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:border-brand-500/30 dark:bg-gray-900 dark:text-brand-300 dark:hover:bg-brand-500/10"
                >
                  View AI analysis
                </button>
              </div>
            )}
          </section>
          <section className={`${panelClass} p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Smart reply</h2>
                <p className="mt-1 text-xs leading-5 text-gray-500">Generate three grounded drafts using the customer-visible conversation and published Knowledge Base.</p>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">AI</span>
            </div>
            <button
              type="button"
              onClick={() => smartReplyMutation.mutate()}
              disabled={smartReplyMutation.isPending}
              className="mt-4 w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {smartReplyMutation.isPending ? "Generating drafts..." : "Generate reply options"}
            </button>
            {smartReplyMutation.isError && (
              <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-300">
                {(smartReplyMutation.error as Error).message || "Could not generate reply options."}
              </p>
            )}
            {smartReplyMutation.data && (
              <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">Reply options ready</span>
                  <span className="text-[10px] text-gray-400">{smartReplyMutation.data.variants.length} drafts</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSmartReplyModalOpen(true)}
                  className="mt-3 w-full rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:border-brand-500/30 dark:bg-gray-900 dark:text-brand-300 dark:hover:bg-brand-500/10"
                >
                  View AI reply options
                </button>
              </div>
            )}
          </section>
          <section className={`${panelClass} p-5`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white">AI Copilot</h2>
                <p className="mt-1 text-xs text-gray-500">Search internal Knowledge Base and the public web for support guidance.</p>
              </div>
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">AI</span>
            </div>
            <form
              className="mt-4 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const question = knowledgeQuestion.trim();
                if (!question || knowledgeMutation.isPending) return;
                knowledgeMutation.mutate(question);
              }}
            >
              <textarea
                value={knowledgeQuestion}
                onChange={(event) => setKnowledgeQuestion(event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Ask Copilot about this issue..."
                className="w-full rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-700 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200"
              />
              <button
                type="submit"
                disabled={knowledgeQuestion.trim().length < 3 || knowledgeMutation.isPending}
                className="w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {knowledgeMutation.isPending ? "Searching..." : "Ask Copilot"}
              </button>
            </form>
            {knowledgeMutation.isError && (
              <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {(knowledgeMutation.error as Error).message || "Copilot search failed. Please try again."}
              </p>
            )}
            {knowledgeMutation.data && (
              <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                    {knowledgeMutation.data.has_sufficient_context ? "Answer ready" : "More research needed"}
                  </span>
                  <span className="text-[10px] text-gray-400">{knowledgeMutation.data.sources.length} sources</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCopilotModalOpen(true)}
                  className="mt-3 w-full rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:border-brand-500/30 dark:bg-gray-900 dark:text-brand-300 dark:hover:bg-brand-500/10"
                >
                  View AI answer
                </button>
              </div>
            )}
          </section>
          <section className={`${panelClass} p-5`}>
            <div className="flex items-center justify-between gap-2">
              <div><h2 className="text-sm font-semibold text-gray-900 dark:text-white">Smart SLA</h2><p className="mt-1 text-xs text-gray-500">Business-hours response and resolution targets.</p></div>
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">SLA</span>
            </div>
            {slaQuery.isPending && <p className="mt-4 text-xs text-gray-500">Loading SLA status…</p>}
            {slaQuery.isError && <p role="alert" className="mt-4 text-xs text-red-600 dark:text-red-300">SLA status is currently unavailable.</p>}
            {!slaQuery.isPending && !slaQuery.isError && !slaQuery.data && <p className="mt-4 text-xs text-gray-500">No SLA policy is assigned to this ticket yet.</p>}
            {slaQuery.data && (
              <div className="mt-4 space-y-4">
                {([
                  { label: "First response", state: slaQuery.data.first_response_status, remaining: slaQuery.data.first_response_remaining_minutes, consumed: slaQuery.data.first_response_consumed_percent, due: slaQuery.data.first_response_due_at },
                  { label: "Resolution", state: slaQuery.data.resolution_status, remaining: slaQuery.data.resolution_remaining_minutes, consumed: slaQuery.data.resolution_consumed_percent, due: slaQuery.data.resolution_due_at },
                ] as const).map((item) => item.state === null ? null : (
                  <div key={item.label}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-gray-700 dark:text-gray-200">{item.label}</span>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${item.state === "breached" ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : item.state === "at_risk" ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" : item.state === "completed" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"}`}>{item.state.replace("_", " ")}</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"><div className={`h-full rounded-full ${item.state === "breached" ? "bg-red-500" : item.state === "at_risk" ? "bg-amber-500" : "bg-brand-500"}`} style={{ width: `${Math.min(100, Math.max(0, item.consumed ?? 0))}%` }} /></div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-gray-500">
                      <span>{item.remaining === null ? "Completed" : item.remaining <= 0 ? "Deadline passed" : `${Math.floor(item.remaining / 60)}h ${item.remaining % 60}m remaining`}</span>
                      <span>{Math.round(item.consumed ?? 0)}% used</span>
                    </div>
                    {item.due && <p className="mt-1 text-[10px] text-gray-400">Due {dateLabel(item.due)}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
          {(duplicateOf || duplicateTickets.length > 0) && (
            <section className={panelClass + " p-5"}>
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Duplicate relationships</h2>
              {duplicateRelationshipsQuery.isError && <p role="alert" className="mt-2 text-xs text-red-600">Could not load duplicate relationships.</p>}
              {duplicateOf && (
                <div className="mt-3 rounded-xl border border-red-100 bg-red-50 p-3 dark:border-red-900/50 dark:bg-red-500/10">
                  <p className="text-xs font-semibold text-red-800 dark:text-red-200">This ticket is a duplicate of</p>
                  <Link href={"/inbox/" + duplicateOf.related_ticket_id} className="mt-1 block text-sm font-semibold text-red-700 hover:underline dark:text-red-300">#{duplicateOf.related_ticket_number} · {duplicateOf.related_subject}</Link>
                  <p className="mt-1 text-[11px] text-red-700/80 dark:text-red-300/80">Reviewed {dateLabel(duplicateOf.reviewed_at)}</p>
                  <button type="button" onClick={() => duplicateReviewMutation.mutate({ similarTicketId: duplicateOf.related_ticket_id, decision: "not_duplicate" })} disabled={duplicateReviewMutation.isPending} className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900 dark:bg-gray-900 dark:text-red-300">Remove duplicate link</button>
                </div>
              )}
              {duplicateTickets.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {duplicateTickets.map((item) => <li key={item.related_ticket_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 p-3 dark:bg-gray-800/70"><Link href={"/inbox/" + item.related_ticket_id} className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-300">#{item.related_ticket_number} · {item.related_subject}</Link><button type="button" onClick={() => duplicateReviewMutation.mutate({ sourceTicketId: item.related_ticket_id, similarTicketId: ticketId, decision: "not_duplicate" })} disabled={duplicateReviewMutation.isPending} className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50 dark:text-red-300">Remove link</button></li>)}
                </ul>
              )}
              {duplicateNotice && <p role="status" className="mt-3 text-xs text-gray-600 dark:text-gray-300">{duplicateNotice}</p>}
            </section>
          )}
          <section className={`${panelClass} p-5`}>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Ticket properties</h2>
            <label className="mt-5 block text-xs font-medium text-gray-500">Status</label>
            <select value={ticket.status} onChange={(e) => updateMutation.mutate({ status: e.target.value as TicketStatus })} disabled={updateMutation.isPending} className={`${selectClass} mt-2`}>{statuses.map((value) => <option key={value} value={value}>{value.replace("_", " ")}</option>)}</select>
            <label className="mt-4 block text-xs font-medium text-gray-500">Priority</label>
            <select value={ticket.priority} onChange={(e) => updateMutation.mutate({ priority: e.target.value as TicketPriority })} disabled={updateMutation.isPending} className={`${selectClass} mt-2`}>{priorities.map((value) => <option key={value} value={value}>{value}</option>)}</select>
            <label className="mt-4 block text-xs font-medium text-gray-500">Category</label>
            <select value={ticket.category?.id ?? ""} onChange={(e) => updateMutation.mutate({ category_id: e.target.value || null })} disabled={updateMutation.isPending || categoriesQuery.isPending} className={`${selectClass} mt-2`}>
              <option value="">Uncategorized</option>
              {(categoriesQuery.data ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
            {categoriesQuery.isError && <p className="mt-2 text-xs text-red-500">Could not load categories.</p>}
            <div className="mt-5 border-t border-gray-100 pt-4 dark:border-gray-800"><p className="text-xs text-gray-500">Source</p><p className="mt-1 text-sm font-medium capitalize text-gray-800 dark:text-gray-200">{ticket.source}</p><p className="mt-4 text-xs text-gray-500">Created</p><p className="mt-1 text-sm text-gray-800 dark:text-gray-200">{dateLabel(ticket.created_at)}</p><p className="mt-4 text-xs text-gray-500">Last updated</p><p className="mt-1 text-sm text-gray-800 dark:text-gray-200">{dateLabel(ticket.updated_at)}</p></div>
          </section>
          <section className={`${panelClass} p-5`}>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Assignment</h2>
            <p className="mt-1 text-xs text-gray-500">Assign this ticket to an active member of its current team.</p>
            <p className="mt-4 text-xs text-gray-500">Current agent</p>
            <p className="mt-1 text-sm font-medium text-gray-800 dark:text-gray-200">{agentName(ticket.assigned_agent_id)}</p>
            <label className="mt-4 block text-xs font-medium text-gray-500">Assign to agent</label>
            <select
              value={ticket.assigned_agent_id ?? ""}
              onChange={(event) => updateMutation.mutate({ assigned_agent_id: event.target.value || null })}
              disabled={updateMutation.isPending || teamsQuery.isPending || !ticket.team}
              className={`${selectClass} mt-2`}
            >
              <option value="">Unassigned</option>
              {teamAgents.map((agent) => <option key={agent.id} value={agent.id}>{agent.full_name || "Unnamed agent"}</option>)}
            </select>
            {!ticket.team && <p className="mt-2 text-xs text-amber-600">Transfer this ticket to a team before assigning an agent.</p>}
            {teamsQuery.isError && <p className="mt-2 text-xs text-red-500">Could not load team members.</p>}
          </section>
          <section className={`${panelClass} p-5`}>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Customer context</h2>
            <p className="mt-3 text-sm font-semibold text-gray-900 dark:text-white">{ticket.customer.full_name}</p>
            <p className="mt-1 break-all text-xs text-gray-500">{ticket.customer.email}</p>
            <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4 dark:border-gray-800">
              <span className="text-xs text-gray-500">Tickets visible to your team</span>
              <span className="text-sm font-semibold text-gray-900 dark:text-white">{customerHistoryQuery.data?.total ?? (customerHistoryQuery.isPending ? "…" : "—")}</span>
            </div>
            {customerHistoryQuery.isPending && <p className="mt-3 text-xs text-gray-500">Loading customer history…</p>}
            {customerHistoryQuery.isError && <p className="mt-3 text-xs text-red-500">Customer history is unavailable.</p>}
            {customerHistoryQuery.data && (
              <ol className="mt-3 space-y-3">
                {customerHistoryQuery.data.items.filter((item) => item.id !== ticket.id).map((item) => (
                  <li key={item.id} className="border-t border-gray-100 pt-3 dark:border-gray-800">
                    <Link href={`/inbox/${item.id}`} className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-300">#{item.ticket_number} · {item.subject}</Link>
                    <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-gray-500"><span>{item.status.replace("_", " ")}</span><span>·</span><span>{item.priority} priority</span></div>
                  </li>
                ))}
                {customerHistoryQuery.data.items.filter((item) => item.id !== ticket.id).length === 0 && <li className="text-xs text-gray-500">No other visible tickets for this customer.</li>}
              </ol>
            )}
          </section>
          <section id="ticket-transfer-panel" className={`${panelClass} p-5`}>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Transfer ticket</h2>
            <p className="mt-1 text-xs text-gray-500">Move this ticket to another support team.</p>
            <label className="mt-4 block text-xs font-medium text-gray-500">Destination team</label>
            <select
              value={destinationTeamId}
              onChange={(event) => setDestinationTeamId(event.target.value)}
              className={`${selectClass} mt-2`}
              disabled={transferMutation.isPending || teamsQuery.isPending}
            >
              <option value="">Select a team</option>
              {(teamsQuery.data?.items ?? []).filter((team) => team.id !== ticket.team?.id).map((team) => (
                <option key={team.id} value={team.id}>{team.name}</option>
              ))}
            </select>
            <label className="mt-4 block text-xs font-medium text-gray-500">Reason</label>
            <textarea
              value={transferReason}
              onChange={(event) => setTransferReason(event.target.value)}
              rows={3}
              minLength={3}
              maxLength={500}
              placeholder="Why is this ticket being transferred?"
              className="mt-2 w-full rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-700 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-200"
            />
            <button
              type="button"
              onClick={() => transferMutation.mutate()}
              disabled={!destinationTeamId || transferReason.trim().length < 3 || transferMutation.isPending}
              className="mt-3 w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {transferMutation.isPending ? "Transferring..." : "Transfer ticket"}
            </button>
            {teamsQuery.isError && <p className="mt-2 text-xs text-red-500">Could not load teams: {(teamsQuery.error as Error).message}</p>}
          </section>
          <ActivityTimeline events={ticket.activity_events ?? []} />
          <section className={`${panelClass} p-5`}>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Assignment history</h2>
            {ticket.assignment_history.length ? <ol className="mt-4 space-y-4">{ticket.assignment_history.map((entry) => (
              <li key={entry.id} className="relative border-l border-gray-200 pl-4 dark:border-gray-700">
                <span className="absolute -left-1 top-1 h-2 w-2 rounded-full bg-brand-500" />
                <p className="text-xs font-medium text-gray-800 dark:text-gray-200">{entry.from_team?.name ?? "Intake"} → {entry.to_team?.name ?? "Team"}</p>
                <p className="mt-1 text-xs text-gray-500">{agentName(entry.from_agent_id)} → {agentName(entry.to_agent_id)}</p>
                {entry.reason && <p className="mt-1 text-xs text-gray-500">{entry.reason}</p>}
                <time className="mt-1 block text-[10px] text-gray-400">{dateLabel(entry.created_at)}</time>
              </li>
            ))}</ol> : <p className="mt-3 text-xs text-gray-500">No assignment changes recorded.</p>}
          </section>
        </aside>
      </div>
      {isSimilarTicketsModalOpen && similarTicketsMutation.data && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsSimilarTicketsModalOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="similar-tickets-modal-title"
            className="flex max-h-[min(85vh,820px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
          >
            <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
              <div>
                <h2 id="similar-tickets-modal-title" className="text-base font-semibold text-gray-900 dark:text-white">Similar & Duplicate Tickets</h2>
                <p className="mt-1 text-xs text-gray-500">AI analysis is advisory. Agent decisions are required; no tickets are merged or closed.</p>
              </div>
              <button type="button" onClick={() => setIsSimilarTicketsModalOpen(false)} aria-label="Close similar ticket analysis" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-gray-800 dark:hover:text-white">
                <span aria-hidden="true" className="text-xl leading-none">×</span>
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
              {duplicateNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-xl border p-3 text-sm ${duplicateReviewMutation.isError ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-500/10 dark:text-red-200" : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"}`}
                >
                  {duplicateNotice}
                </div>
              )}
              {duplicateReviewMutation.isPending && (
                <p role="status" className="text-xs text-gray-500">Saving your duplicate decision…</p>
              )}
              {similarTicketsMutation.data.items.length === 0 && <p className="text-sm text-gray-500">No similar tickets found yet.</p>}
              {similarTicketsMutation.data.items.map((item) => (
                <article key={item.ticket_id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/inbox/${item.ticket_id}`} className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
                      #{item.ticket_number} · {item.subject}
                    </Link>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${item.confidence === "high" ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : item.confidence === "medium" ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"}`}>
                      {item.confidence} confidence
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-gray-500">Status: {item.status} · Priority: {item.priority} · Team: {item.team_name || "Unassigned"}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <p className="rounded-lg bg-gray-50 p-2 dark:bg-gray-800">Similarity <strong>{Math.round(item.similarity * 100)}%</strong></p>
                    <p className="rounded-lg bg-gray-50 p-2 dark:bg-gray-800">Duplicate probability <strong>{Math.round(item.duplicate_probability * 100)}%</strong></p>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-gray-600 dark:text-gray-300">{item.rationale}</p>
                  <div className="mt-2 space-y-1 rounded-lg bg-gray-50 p-3 text-xs dark:bg-gray-800">
                    <p><strong>Problem:</strong> {item.problem_summary}</p>
                    <p><strong>Recorded solution:</strong> {item.solution_summary}</p>
                  </div>
                  <p className="mt-2 text-[11px] text-gray-500">If confirmed, this current ticket will be marked as a duplicate of #{item.ticket_number} (canonical ticket). No merge or closure occurs.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => duplicateReviewMutation.mutate({ similarTicketId: item.ticket_id, decision: "confirmed_duplicate" })}
                      disabled={duplicateReviewMutation.isPending || duplicateRelationshipsQuery.isLoading || duplicateRelationshipsQuery.isError || duplicateTickets.length > 0 || candidateDuplicateRelationshipsQuery.isLoading || candidateDuplicateRelationshipsQuery.isError || candidateAlreadyDuplicate.has(item.ticket_id)}
                      title={duplicateTickets.length > 0 ? "This ticket is already the canonical ticket for other duplicates." : candidateAlreadyDuplicate.has(item.ticket_id) ? "This candidate is already marked as a duplicate of another ticket." : undefined}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300">
                      {duplicateTickets.length > 0 ? "Already canonical" : candidateAlreadyDuplicate.has(item.ticket_id) ? "Candidate is a duplicate" : "Mark as duplicate"}
                    </button>
                    <button type="button" onClick={() => {
                      const reverseRelationship = duplicateTickets.find((relationship) => relationship.related_ticket_id === item.ticket_id);
                      duplicateReviewMutation.mutate({
                        sourceTicketId: reverseRelationship ? item.ticket_id : ticketId,
                        similarTicketId: reverseRelationship ? ticketId : item.ticket_id,
                        decision: "not_duplicate",
                      });
                    }}
                      disabled={duplicateReviewMutation.isPending} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300">
                      {duplicateOf?.related_ticket_id === item.ticket_id || duplicateTickets.some((relationship) => relationship.related_ticket_id === item.ticket_id) ? "Undo duplicate mark" : "Not a duplicate"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
            <footer className="flex justify-end border-t border-gray-100 px-5 py-4 dark:border-gray-800">
              <button type="button" onClick={() => setIsSimilarTicketsModalOpen(false)} className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700">Close</button>
            </footer>
          </section>
        </div>
      )}
      {isRoutingModalOpen && routingMutation.data && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsRoutingModalOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="routing-modal-title"
            className="flex max-h-[min(85vh,820px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
          >
            <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
              <div>
                <h2 id="routing-modal-title" className="text-base font-semibold text-gray-900 dark:text-white">AI routing & risk analysis</h2>
                <p className="mt-1 text-xs text-gray-500">Review the recommendation before taking any action.</p>
              </div>
              <button type="button" onClick={() => setIsRoutingModalOpen(false)} aria-label="Close AI routing analysis" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-gray-800 dark:hover:text-white">
                <span aria-hidden="true" className="text-xl leading-none">×</span>
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <article className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Suggested team</h3>
                <p className="mt-2 text-sm font-semibold text-gray-800 dark:text-gray-200">{routingMutation.data.suggested_team_name ?? "No reliable team recommendation"}</p>
                <p className="mt-1 text-xs text-gray-500">Confidence: {Math.round(routingMutation.data.confidence * 100)}%</p>
                <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-300">{routingMutation.data.rationale}</p>
                {routingMutation.data.alternative_team_ids.length > 0 && <p className="mt-3 text-xs text-gray-500">Alternative teams: {routingMutation.data.alternative_team_ids.map((id) => teamsQuery.data?.items.find((team) => team.id === id)?.name ?? "Other team").join(", ")}</p>}
                {routingMutation.data.suggested_team_id && routingMutation.data.suggested_team_id !== ticket.team?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setDestinationTeamId(routingMutation.data.suggested_team_id ?? "");
                      setTransferReason(`AI routing suggestion: ${routingMutation.data.rationale}`.slice(0, 500));
                      setIsRoutingModalOpen(false);
                      document.getElementById("ticket-transfer-panel")?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    className="mt-4 w-full rounded-lg border border-brand-200 px-3 py-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:border-brand-500/30 dark:text-brand-300 dark:hover:bg-brand-500/10"
                  >
                    Review suggested transfer
                  </button>
                )}
              </article>
              <article className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Ticket risk</h3>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${routingMutation.data.risk.level === "high" ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : routingMutation.data.risk.level === "medium" ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"}`}>{routingMutation.data.risk.level} risk</span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div><p className="text-xs text-gray-500">SLA breach probability</p><p className="mt-1 text-lg font-semibold text-gray-900 dark:text-white">{Math.round(routingMutation.data.risk.breach_probability * 100)}%</p></div>
                  <div><p className="text-xs text-gray-500">Escalation likelihood</p><p className="mt-1 text-lg font-semibold text-gray-900 dark:text-white">{Math.round(routingMutation.data.risk.escalation_likelihood * 100)}%</p></div>
                  <div><p className="text-xs text-gray-500">Delay risk</p><p className="mt-1 text-lg font-semibold text-gray-900 dark:text-white">{Math.round(routingMutation.data.risk.delay_risk * 100)}%</p></div>
                </div>
                {routingMutation.data.risk.reasons.length > 0 && <ul className="mt-4 list-disc space-y-2 pl-4 text-sm leading-5 text-gray-600 dark:text-gray-300">{routingMutation.data.risk.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>}
                <p className="mt-4 text-sm leading-6 text-gray-700 dark:text-gray-200"><span className="font-semibold">Recommended next action:</span> {routingMutation.data.risk.recommended_action}</p>
              </article>
              <p className="text-xs leading-5 text-gray-400">This AI assessment is advisory, not an SLA guarantee. No team transfer or escalation is automatic. Review the ticket context before acting.</p>
            </div>
            <footer className="flex justify-end border-t border-gray-100 px-5 py-4 dark:border-gray-800">
              <button type="button" onClick={() => setIsRoutingModalOpen(false)} className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700">Close</button>
            </footer>
          </section>
        </div>
      )}
      {isSmartReplyModalOpen && smartReplyMutation.data && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsSmartReplyModalOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="smart-reply-modal-title"
            className="flex max-h-[min(85vh,820px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
          >
            <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
              <div>
                <h2 id="smart-reply-modal-title" className="text-base font-semibold text-gray-900 dark:text-white">AI reply options</h2>
                <p className="mt-1 text-xs text-gray-500">
                  Detected language: {smartReplyMutation.data.language} · {smartReplyMutation.data.sources.length} Knowledge Base sources
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSmartReplyModalOpen(false)}
                aria-label="Close AI reply options"
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-gray-800 dark:hover:text-white"
              >
                <span aria-hidden="true" className="text-xl leading-none">×</span>
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              {!smartReplyMutation.data.has_sufficient_context && (
                <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                  No sufficiently relevant Knowledge Base article was found. Review factual claims carefully.
                </p>
              )}
              {smartReplyMutation.data.variants.map((variant) => (
                <article key={variant.tone} className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold capitalize text-gray-900 dark:text-white">{variant.tone}</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setInternal(false);
                        setMessage(variant.content);
                        setIsSmartReplyModalOpen(false);
                        window.setTimeout(() => document.getElementById("ticket-reply-composer")?.focus(), 0);
                      }}
                      className="rounded-lg border border-brand-200 px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:border-brand-500/30 dark:text-brand-300 dark:hover:bg-brand-500/10"
                    >
                      Use draft
                    </button>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-gray-700 dark:text-gray-300">{variant.content}</p>
                </article>
              ))}
              {smartReplyMutation.data.sources.length > 0 && (
                <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
                  <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">Knowledge sources</h3>
                  <ul className="space-y-3">
                    {smartReplyMutation.data.sources.map((source) => (
                      <li key={source.article_id} className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{source.title}</p>
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-gray-500 dark:text-gray-400">{source.excerpt}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-xs leading-5 text-gray-400">Drafts are never sent automatically. Select one to review and edit it in the reply composer.</p>
            </div>
            <footer className="flex justify-end border-t border-gray-100 px-5 py-4 dark:border-gray-800">
              <button
                type="button"
                onClick={() => setIsSmartReplyModalOpen(false)}
                className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
              >
                Close
              </button>
            </footer>
          </section>
        </div>
      )}
      {isCopilotModalOpen && knowledgeMutation.data && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsCopilotModalOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="copilot-modal-title"
            className="flex max-h-[min(85vh,820px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
          >
            <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
              <div>
                <h2 id="copilot-modal-title" className="text-base font-semibold text-gray-900 dark:text-white">AI Copilot answer</h2>
                <p className="mt-1 text-xs text-gray-500">
                  {knowledgeMutation.data.has_sufficient_context ? "Grounded in retrieved sources" : "Insufficient verified context"}
                  {knowledgeMutation.data.model ? ` · ${knowledgeMutation.data.model}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCopilotModalOpen(false)}
                aria-label="Close AI Copilot answer"
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-gray-800 dark:hover:text-white"
              >
                <span aria-hidden="true" className="text-xl leading-none">×</span>
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
              <div className={`rounded-xl p-4 ${knowledgeMutation.data.has_sufficient_context ? "bg-gray-50 dark:bg-gray-800/70" : "bg-amber-50 dark:bg-amber-500/10"}`}>
                <p className="whitespace-pre-wrap break-words text-sm leading-7 text-gray-700 dark:text-gray-200">{knowledgeMutation.data.answer}</p>
              </div>
              {knowledgeMutation.data.sources.length > 0 && (
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">Sources</h3>
                  <ul className="space-y-3">
                    {knowledgeMutation.data.sources.map((source) => (
                      <li key={source.article_id ?? source.url ?? source.title} className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{source.title}</p>
                            <span className="mt-1 inline-flex rounded-full bg-gray-100 px-2 py-1 text-[10px] font-medium text-gray-500 dark:bg-gray-800">
                              {source.source_type === "web" ? "Web source" : "Knowledge Base"}
                              {source.similarity !== null ? ` · ${Math.round(source.similarity * 100)}% match` : ""}
                            </span>
                          </div>
                          {source.domain && <span className="shrink-0 text-[10px] text-gray-400">{source.domain}</span>}
                        </div>
                        {source.category && <p className="mt-1 text-xs text-gray-500">{source.category}</p>}
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-gray-500 dark:text-gray-400">{source.excerpt}</p>
                        {source.url && <a href={source.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex text-xs font-semibold text-brand-600 hover:underline dark:text-brand-300">Open source ↗</a>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-xs leading-5 text-gray-400">AI-generated guidance is a draft for the support agent. Verify the answer and sources before replying to the customer.</p>
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-5 py-4 dark:border-gray-800">
              <span role="status" className="text-xs text-gray-500">{copiedCopilotAnswer ? "Answer copied to clipboard." : "Review before sharing with the customer."}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(knowledgeMutation.data.answer);
                      setCopiedCopilotAnswer(true);
                    } catch {
                      setCopiedCopilotAnswer(false);
                    }
                  }}
                  className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                >
                  {copiedCopilotAnswer ? "Copied" : "Copy answer"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsCopilotModalOpen(false)}
                  className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
                >
                  Close
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
