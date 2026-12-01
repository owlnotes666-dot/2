"use client";

import type { TicketActivityEvent } from "@/features/support/api/inbox.service";

const eventTitles: Record<string, string> = {
  "ticket.created": "Ticket created",
  "ticket.status_changed": "Status changed",
  "ticket.priority_changed": "Priority changed",
  "ticket.category_changed": "Category changed",
  "ticket.team_changed": "Team changed",
  "ticket.assignee_changed": "Assignee changed",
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
  if (event.event_type === "ticket.created") {
    return typeof event.metadata.subject === "string" ? event.metadata.subject : "A new support ticket was created.";
  }
  if (event.event_type === "message.created") return "A public conversation reply was added.";
  if (event.event_type === "message.internal_note") return "A private note was added for the support team.";
  if (event.old_value || event.new_value) return `${readableValue(event.old_value)} → ${readableValue(event.new_value)}`;
  return "Ticket activity recorded.";
}
const dateLabel = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export function ActivityTimeline({ events }: { events: TicketActivityEvent[] }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Activity timeline</h2>
          <p className="mt-1 text-xs text-gray-500">A record of changes and conversation activity.</p>
        </div>
        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">{events.length}</span>
      </div>
      {events.length ? (
        <ol className="mt-5 space-y-4">
          {events.map((event) => (
            <li key={event.id} className="relative border-l border-gray-200 pl-4 last:border-transparent dark:border-gray-700">
              <span className="absolute -left-1 top-1 h-2 w-2 rounded-full bg-brand-500" />
              <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">{eventTitles[event.event_type] ?? "Ticket activity"}</p>
              <p className="mt-1 break-words text-xs leading-5 text-gray-600 dark:text-gray-400">{eventDescription(event)}</p>
              <p className="mt-1 text-[11px] text-gray-500">{event.actor_label}</p>
              <time className="mt-1 block text-[10px] text-gray-400">{dateLabel(event.created_at)}</time>
            </li>
          ))}
        </ol>
      ) : <p className="mt-4 text-xs text-gray-500">No activity has been recorded yet.</p>}
    </section>
  );
}
