"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customerQueryKeys, customerService } from "@/features/customer/api/customer.service";
import PortalLoading from "@/features/customer/components/PortalLoading";

export default function CustomerTicketDetailsPage() {
  const params = useParams<{ ticketId: string }>();
  const ticketId = params.ticketId;
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { data: ticket, isPending: loading } = useQuery({
    queryKey: customerQueryKeys.ticket(ticketId),
    queryFn: () => customerService.getTicket(ticketId),
    enabled: Boolean(ticketId),
    staleTime: 60 * 1000,
  });
  const sendMutation = useMutation({
    mutationFn: (content: string) => customerService.sendMessage(ticketId, content),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: customerQueryKeys.ticket(ticketId) }),
        queryClient.invalidateQueries({ queryKey: customerQueryKeys.tickets() }),
      ]);
      setMessage("");
    },
  });
  const sending = sendMutation.isPending;

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim()) return;
    setError("");
    try {
      await sendMutation.mutateAsync(message.trim());
    } catch (e: any) {
      setError(e?.message || "Unable to send your reply. Please try again.");
    }
  };

  if (loading) return <PortalLoading message="Opening your conversation" />;
  if (!ticket) return <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-gray-900"><p className="font-semibold">Ticket unavailable</p><p className="mt-2 text-sm text-gray-500">{error}</p><Link href="/portal/tickets" className="mt-4 inline-block text-sm font-semibold text-brand-600">Back to my tickets</Link></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div><Link href="/portal/tickets" className="text-sm font-medium text-brand-600 hover:underline">← Back to my tickets</Link><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs text-gray-500">Ticket #{ticket.ticket_number}</p><h1 className="mt-1 text-2xl font-semibold">{ticket.subject}</h1></div><span className="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium capitalize text-gray-600 dark:bg-gray-800 dark:text-gray-300">{ticket.status.replace("_", " ")}</span></div><p className="mt-2 text-xs text-gray-500">Created {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ticket.created_at))}</p></div>

      <section className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-6">
        <h2 className="mb-5 font-semibold">Conversation</h2>
        {ticket.messages.length === 0 ? <p className="py-8 text-center text-sm text-gray-500">No messages yet.</p> : <div className="space-y-4">{ticket.messages.map((item) => {
          const mine = item.sender_type === "customer";
          return <div key={item.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}><div className={`max-w-[88%] rounded-2xl px-4 py-3 ${mine ? "bg-brand-600 text-white" : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-100"}`}><p className="mb-1 text-[11px] font-semibold opacity-70">{mine ? "You" : item.sender_type === "system" ? "Update" : "Support team"}</p><p className="whitespace-pre-wrap text-sm leading-6">{item.content}</p><p className="mt-2 text-right text-[10px] opacity-60">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</p></div></div>;
        })}</div>}
      </section>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {ticket.status !== "closed" && ticket.status !== "resolved" ? <form onSubmit={send} className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:p-5"><label htmlFor="reply" className="mb-2 block text-sm font-semibold">Reply to support</label><textarea id="reply" rows={4} maxLength={5000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write your reply…" className="w-full resize-y rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-950" /><div className="mt-3 flex justify-end"><button disabled={sending || !message.trim()} className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">{sending ? "Sending…" : "Send reply"}</button></div></form> : <p className="rounded-xl bg-gray-100 p-4 text-sm text-gray-600 dark:bg-gray-900 dark:text-gray-300">This ticket is {ticket.status}. Replies are currently disabled.</p>}
    </div>
  );
}
