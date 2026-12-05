"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSidebar } from "@/context/SidebarContext";
import { useQuery } from "@tanstack/react-query";
import { inboxService } from "@/features/support/api/inbox.service";

const navigation = [
  { label: "Dashboard", href: "/", icon: "grid", available: true },
  { label: "Inbox", href: "/inbox", icon: "inbox", available: true },
  { label: "Knowledge Base", href: "/knowledge", icon: "book", available: true },
  { label: "Team Management", href: "/teams", icon: "users", available: false },
  { label: "SLA Settings", href: "/sla", icon: "settings", available: true },
  { label: "Analytics", href: "/analytics", icon: "grid", available: true },
  { label: "Performance Intelligence", href: "/performance-intelligence", icon: "grid", available: true },
] as const;

function NavigationIcon({ name }: { name: string }) {
  const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "inbox") return <svg {...common}><path d="M4 4h16v16H4z" /><path d="M4 13h4l2 3h4l2-3h4" /></svg>;
  if (name === "book") return <svg {...common}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" /><path d="M4 5.5V22M8 7h8M8 11h8" /></svg>;
  if (name === "users") return <svg {...common}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
  if (name === "settings") return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4L7.3 15a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2Z" /></svg>;
  return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>;
}

export default function AppSidebar() {
  const pathname = usePathname();
  const { isExpanded, isMobileOpen, isHovered, setIsHovered, toggleMobileSidebar } = useSidebar();
  const expanded = isExpanded || isHovered || isMobileOpen;
  const profileQuery = useQuery({ queryKey: ["support-profile"], queryFn: inboxService.getProfile });
  const visibleNavigation = navigation.filter((item) => (item.href !== "/knowledge" || profileQuery.data?.role === "admin") && (item.href !== "/sla" || profileQuery.data?.role === "admin") && (item.href !== "/analytics" || profileQuery.data?.role === "admin") && (item.href !== "/performance-intelligence" || profileQuery.data?.role === "admin"));

  return (
    <aside
      className={`fixed left-0 top-0 z-50 flex h-screen flex-col border-r border-gray-200 bg-white px-4 pt-6 text-gray-900 transition-all duration-300 dark:border-gray-800 dark:bg-gray-900 ${expanded ? "w-72" : "w-[88px]"} ${isMobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Link href="/" className={`mb-9 flex h-12 items-center gap-3 px-2 ${expanded ? "" : "justify-center"}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 5h16v14H4z" /><path d="M4 9h16M8 5v4m8-4v4" /><path d="m8 14 2 2 5-5" /></svg>
        </span>
        {expanded && <span className="text-base font-semibold tracking-tight text-gray-900 dark:text-white">Support Desk</span>}
      </Link>

      {expanded && <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">Workspace</p>}
      <nav aria-label="Main navigation" className="space-y-1">
        {visibleNavigation.map((item) => {
          const active = item.available && pathname === item.href;
          const classes = `group flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${active ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" : item.available ? "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5" : "cursor-not-allowed text-gray-400 dark:text-gray-600"} ${expanded ? "" : "justify-center"}`;
          const content = <><span className={active ? "text-brand-600 dark:text-brand-300" : ""}><NavigationIcon name={item.icon} /></span>{expanded && <><span className="flex-1 text-left">{item.label}</span>{!item.available && <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-gray-400 dark:bg-gray-800 dark:text-gray-500">Soon</span>}</>}</>;
          return item.available ? (
            <Link key={item.href} href={item.href} onClick={() => isMobileOpen && toggleMobileSidebar()} className={classes} aria-current={active ? "page" : undefined}>{content}</Link>
          ) : (
            <div key={item.href} className={classes} aria-disabled="true" title={item.label + " — coming soon"}>{content}</div>
          );
        })}
      </nav>

      {expanded && (
        <div className="mt-auto mb-5 rounded-2xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/50">
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">Your support workspace</p>
          <p className="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">Your team inbox and customer conversations will live here.</p>
        </div>
      )}
    </aside>
  );
}
