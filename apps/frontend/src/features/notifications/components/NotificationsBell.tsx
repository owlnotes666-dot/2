"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import {
  notificationQueryKeys,
  notificationService,
  type NotificationItem,
} from "@/features/notifications/api/notification.service";

type Props = {
  scope: "support" | "customer";
  ticketHref: (ticketId: string) => string;
  compact?: boolean;
};

function relativeTime(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function NotificationsBell({ scope, ticketHref, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const queryKey = notificationQueryKeys.list(scope);
  const { data } = useQuery({
    queryKey,
    queryFn: () => notificationService.list(scope),
    staleTime: 15_000,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const readMutation = useMutation({
    mutationFn: (id: string) => notificationService.markRead(scope, id),
    onSuccess: refresh,
  });
  const readAllMutation = useMutation({
    mutationFn: () => notificationService.markAllRead(scope),
    onSuccess: refresh,
  });

  useEffect(() => {
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | undefined;
    let active = true;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!active || !user) return;
      channel = supabase
        .channel(`notifications:${scope}:${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "support",
            table: "notifications",
            filter: `recipient_user_id=eq.${user.id}`,
          },
          refresh,
        )
        .subscribe();
    });
    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [scope]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const notifications = data?.items ?? [];
  const unreadCount = data?.unread_count ?? 0;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`relative flex h-10 w-10 items-center justify-center rounded-xl text-gray-600 transition hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/10 ${compact ? "border border-gray-200 dark:border-gray-700" : ""}`}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" />
        </svg>
        {unreadCount > 0 && <span className="absolute -right-1 -top-1 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>

      {open && (
        <section className="absolute right-0 z-50 mt-3 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <div><h2 className="text-sm font-semibold text-gray-900 dark:text-white">Notifications</h2><p className="text-xs text-gray-500">{unreadCount} unread</p></div>
            <button type="button" disabled={!unreadCount || readAllMutation.isPending} onClick={() => readAllMutation.mutate()} className="text-xs font-medium text-brand-600 hover:text-brand-700 disabled:opacity-40">Mark all read</button>
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-gray-500">You’re all caught up.</p>
            ) : notifications.map((item: NotificationItem) => {
              const content = (
                <div className={`flex gap-3 px-4 py-3 transition hover:bg-gray-50 dark:hover:bg-white/5 ${item.is_read ? "" : "bg-blue-50/60 dark:bg-blue-950/20"}`}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.is_read ? "bg-transparent" : "bg-brand-600"}`} />
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-gray-900 dark:text-white">{item.title}</span>{item.body && <span className="mt-0.5 block text-xs leading-5 text-gray-600 dark:text-gray-400">{item.body}</span>}<span className="mt-1 block text-[11px] text-gray-400">{relativeTime(item.created_at)}</span></span>
                </div>
              );
              return item.ticket_id ? (
                <Link key={item.id} href={ticketHref(item.ticket_id)} onClick={() => { if (!item.is_read) readMutation.mutate(item.id); setOpen(false); }}>{content}</Link>
              ) : (
                <button key={item.id} type="button" onClick={() => !item.is_read && readMutation.mutate(item.id)} className="block w-full text-left">{content}</button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
