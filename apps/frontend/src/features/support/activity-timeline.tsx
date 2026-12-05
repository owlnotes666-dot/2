"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { TicketActivityEvent } from "@/features/support/api/inbox.service";

const eventTitles: Record<string, string> = {
  "ticket.created": "Ticket created",
  "ticket.status_changed": "Status changed",
  "ticket.priority_changed": "Priority changed",
  "ticket.category_changed": "Category changed",
  "ticket.team_changed": "Team changed",
  "ticket.assignee_changed": "Assignee changed",
  "ticket.duplicate_reviewed": "Duplicate relationship reviewed",
  "message.created": "Reply sent",
  "message.internal_note": "Internal note added",
};
function readableValue(value: Record<string, unknown> | null) {
  if (!value) return "—";
  const raw = Object.values(value)[0];
  if (raw === null || raw === undefined) return "Unassigned / none";
  if (typeof raw === "string" && raw.length > 24) return `${raw.slice(0, 8)}…`;
  return String(raw).replaceAll("_", " ");
}
function eventDescription(event: TicketActivityEvent) {
  if (event.event_type === "ticket.created") return typeof event.metadata.subject === "string" ? event.metadata.subject : "A new support ticket was created.";
  if (event.event_type === "message.created") return "A public conversation reply was added.";
  if (event.event_type === "message.internal_note") return "A private note was added for the support team.";
  if (event.event_type === "ticket.duplicate_reviewed") {
    const confirmed = event.new_value?.decision === "confirmed_duplicate";
    const number = event.metadata.related_ticket_number;
    const relatedTicket = typeof number === "number" ? `#${number}` : "the related ticket";
    if (event.metadata.relationship === "has_duplicate") {
      return confirmed
        ? `Ticket ${relatedTicket} was marked as a duplicate of this ticket.`
        : `The duplicate link to ticket ${relatedTicket} was removed.`;
    }
    return confirmed
      ? `This ticket was marked as a duplicate of ${relatedTicket}.`
      : `The duplicate link to ${relatedTicket} was removed.`;
  }
  if (event.old_value || event.new_value) return `${readableValue(event.old_value)} → ${readableValue(event.new_value)}`;
  return "Ticket activity recorded.";
}
const dateLabel = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export function ActivityTimeline({ events }: { events: TicketActivityEvent[] }) {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const reduceMotion = useReducedMotion();
  return (
    <>
      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-center justify-between gap-3">
          <div><h2 className="text-sm font-semibold text-gray-900 dark:text-white">Activity timeline</h2><p className="mt-1 text-xs text-gray-500">A record of changes and conversation activity.</p></div>
          <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">{events.length}</span>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="mt-4 w-full rounded-xl border border-brand-200 px-3 py-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:border-brand-500/30 dark:text-brand-300 dark:hover:bg-brand-500/10">View activity timeline</button>
      </section>
      <AnimatePresence>{open && (
        <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduceMotion ? undefined : { opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18 }} className="fixed inset-0 z-[110] flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <motion.section role="dialog" aria-modal="true" aria-labelledby="activity-timeline-title" initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.99 }} transition={{ duration: reduceMotion ? 0 : 0.22 }} className="flex max-h-[min(85vh,820px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900">
            <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800"><div><h2 id="activity-timeline-title" className="text-base font-semibold text-gray-900 dark:text-white">Activity timeline</h2><p className="mt-1 text-xs text-gray-500">{events.length} recorded events</p></div><button type="button" onClick={() => setOpen(false)} aria-label="Close activity timeline" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"><span aria-hidden="true" className="text-xl">×</span></button></header>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {events.length ? <ol className="space-y-4">{events.map((event) => <li key={event.id} className="relative border-l border-gray-200 pl-4 last:border-transparent dark:border-gray-700"><span className="absolute -left-1 top-1 h-2 w-2 rounded-full bg-brand-500" /><p className="text-xs font-semibold text-gray-800 dark:text-gray-200">{eventTitles[event.event_type] ?? "Ticket activity"}</p><p className="mt-1 break-words text-xs leading-5 text-gray-600 dark:text-gray-400">{eventDescription(event)}</p><p className="mt-1 text-[11px] text-gray-500">{event.actor_label}</p><time className="mt-1 block text-[10px] text-gray-400">{dateLabel(event.created_at)}</time></li>)}</ol> : <p className="text-xs text-gray-500">No activity has been recorded yet.</p>}
            </div>
            <footer className="flex justify-end border-t border-gray-100 px-5 py-4 dark:border-gray-800"><button type="button" onClick={() => setOpen(false)} className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700">Close</button></footer>
          </motion.section>
        </motion.div>
      )}</AnimatePresence>
    </>
  );
}
