"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { customerQueryKeys, customerService } from "@/features/customer/api/customer.service";

export default function CreateTicketPage() {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const queryClient = useQueryClient();
  const createMutation = useMutation({
    mutationFn: ({ title, description }: { title: string; description: string }) => customerService.createTicket(title, description),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: customerQueryKeys.tickets() });
    },
  });
  const submitting = createMutation.isPending;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    if (subject.trim().length < 3 || !message.trim()) { setError("Please enter a subject (at least 3 characters) and describe your issue."); return; }
    try {
      const ticket = await createMutation.mutateAsync({ title: subject.trim(), description: message.trim() });
      router.replace(`/portal/tickets/${ticket.ticket_id}`);
    } catch (e: any) {
      setError(e?.message || "We couldn't create your ticket. Please try again.");
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div><Link href="/portal/tickets" className="text-sm font-medium text-brand-600 hover:underline">← Back to my tickets</Link><h1 className="mt-4 text-2xl font-semibold">Create a support ticket</h1><p className="mt-1 text-sm text-gray-500">Tell us what you need help with. Our team will respond as soon as possible.</p></div>
      <form onSubmit={submit} className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 sm:p-7">
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div><label htmlFor="subject" className="mb-2 block text-sm font-medium">Subject</label><input id="subject" required minLength={3} maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Briefly describe your issue" className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-950" /></div>
        <div><label htmlFor="message" className="mb-2 block text-sm font-medium">Description</label><textarea id="message" required maxLength={5000} rows={7} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Include any details that will help us understand the issue…" className="w-full resize-y rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-950" /><p className="mt-1 text-right text-xs text-gray-400">{message.length}/5000</p></div>
        <div className="flex flex-wrap justify-end gap-3"><Link href="/portal/tickets" className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium dark:border-gray-700">Cancel</Link><button disabled={submitting} className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{submitting ? "Submitting…" : "Submit ticket"}</button></div>
      </form>
    </div>
  );
}
