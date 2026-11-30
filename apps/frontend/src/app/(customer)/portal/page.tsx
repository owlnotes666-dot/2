"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { customerService, type CustomerProfile, type CustomerTicket } from "@/features/customer/api/customer.service";
import PortalLoading from "@/features/customer/components/PortalLoading";

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
}
function statusLabel(status: string) {
  return status.replace("_", " ");
}

export default function CustomerDashboardPage() {
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [tickets, setTickets] = useState<CustomerTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([customerService.getProfile(), customerService.listTickets()])
      .then(([customer, result]) => { setProfile(customer); setTickets(result.items); })
      .catch(() => setError("We couldn't load your support overview. Please refresh and try again."))
      .finally(() => setLoading(false));
  }, []);

  const openCount = tickets.filter((ticket) => !["resolved", "closed"].includes(ticket.status)).length;
  const closedCount = tickets.length - openCount;

  return (
    <div className="space-y-7">
      <section className="rounded-2xl bg-gradient-to-br from-brand-700 to-slate-700 px-6 py-8 text-white sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/70">Your support space</p>
        <h1 className="mt-3 text-2xl font-semibold sm:text-3xl">Hello{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}!</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-white/80">Track your requests, follow replies from our team, or create a new support ticket.</p>
        <Link href="/portal/tickets/new" className="mt-5 inline-flex rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-white/90">Create a ticket</Link>
      </section>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ["Total tickets", String(tickets.length), "All your support requests"],
          ["Open tickets", String(openCount), "Waiting for a resolution"],
          ["Closed tickets", String(closedCount), "Resolved or closed"],
        ].map(([label, value, hint]) => (
          <article key={label} className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-sm text-gray-500">{label}</p><p className="mt-2 text-3xl font-semibold">{loading ? "—" : value}</p><p className="mt-2 text-xs text-gray-400">{hint}</p>
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3"><div><h2 className="font-semibold">Recent tickets</h2><p className="mt-1 text-sm text-gray-500">Your latest support requests</p></div><Link href="/portal/tickets" className="text-sm font-semibold text-brand-600 hover:underline">View all</Link></div>
        {loading ? <PortalLoading compact message="Loading your latest tickets" /> : tickets.length === 0 ? <div className="rounded-xl border border-dashed border-gray-200 px-4 py-10 text-center dark:border-gray-700"><p className="font-medium">No tickets yet</p><p className="mt-1 text-sm text-gray-500">Create a ticket and our team will get back to you.</p></div> : (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {tickets.slice(0, 5).map((ticket) => <Link key={ticket.id} href={`/portal/tickets/${ticket.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0 hover:bg-gray-50 dark:hover:bg-white/[0.02]"><div><p className="text-sm font-semibold">#{ticket.ticket_number} · {ticket.subject}</p><p className="mt-1 text-xs text-gray-500">Updated {formatDate(ticket.updated_at)}</p></div><span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium capitalize text-gray-600 dark:bg-gray-800 dark:text-gray-300">{statusLabel(ticket.status)}</span></Link>)}
          </div>
        )}
      </section>
    </div>
  );
}
