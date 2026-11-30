"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { customerService, type CustomerTicket, type CustomerTicketStatus } from "@/features/customer/api/customer.service";

const statuses: { label: string; value: CustomerTicketStatus | "" }[] = [
  { label: "All tickets", value: "" }, { label: "Open", value: "open" }, { label: "In progress", value: "in_progress" }, { label: "Pending", value: "pending" }, { label: "Resolved", value: "resolved" }, { label: "Closed", value: "closed" },
];
const pretty = (value: string) => value.replace("_", " ");

export default function MyTicketsPage() {
  const [tickets, setTickets] = useState<CustomerTicket[]>([]);
  const [status, setStatus] = useState<CustomerTicketStatus | "">("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    customerService.listTickets(status).then((result) => { if (active) setTickets(result.items); })
      .catch(() => { if (active) setError("Unable to load your tickets. Please try again."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status]);

  const filtered = useMemo(() => tickets.filter((ticket) => `#${ticket.ticket_number} ${ticket.subject}`.toLowerCase().includes(search.toLowerCase())), [tickets, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-medium text-brand-600">Support center</p><h1 className="mt-1 text-2xl font-semibold">My tickets</h1><p className="mt-1 text-sm text-gray-500">View and follow up on your support requests.</p></div><Link href="/portal/tickets/new" className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">New ticket</Link></div>
      <section className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by ticket number or subject…" className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-950" /><select value={status} onChange={(e) => setStatus(e.target.value as CustomerTicketStatus | "")} className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm capitalize outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-950">{statuses.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
        {loading ? <p className="py-12 text-center text-sm text-gray-500">Loading tickets…</p> : filtered.length === 0 ? <div className="py-14 text-center"><p className="font-medium">No matching tickets</p><p className="mt-1 text-sm text-gray-500">{search ? "Try a different search." : "Your support requests will appear here."}</p></div> : (
          <div className="mt-4 divide-y divide-gray-100 dark:divide-gray-800">
            {filtered.map((ticket) => <Link key={ticket.id} href={`/portal/tickets/${ticket.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-4 hover:bg-gray-50 dark:hover:bg-white/[0.02]"><div className="min-w-0"><p className="text-xs text-gray-500">Ticket #{ticket.ticket_number}</p><p className="mt-1 truncate text-sm font-semibold">{ticket.subject}</p><p className="mt-1 text-xs text-gray-500">Last updated {new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(ticket.updated_at))}</p></div><div className="flex items-center gap-3"><span className="rounded-full bg-gray-100 px-3 py-1 text-xs capitalize text-gray-600 dark:bg-gray-800 dark:text-gray-300">{pretty(ticket.status)}</span><span className="hidden text-xs capitalize text-gray-500 sm:inline">{ticket.priority} priority</span></div></Link>)}
          </div>
        )}
      </section>
    </div>
  );
}
