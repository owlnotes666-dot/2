"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSidebar } from "@/context/SidebarContext";
import { useQuery } from "@tanstack/react-query";
import { inboxService } from "@/features/support/api/inbox.service";

const navigation = [
  { label: "Dashboard", href: "/", icon: "dashboard", available: true },
  { label: "Inbox", href: "/inbox", icon: "inbox", available: true },
  { label: "Knowledge Base", href: "/knowledge", icon: "knowledge", available: true },
  { label: "Team Management", href: "/teams", icon: "team", available: true },
  { label: "SLA Settings", href: "/sla", icon: "sla", available: true },
  { label: "Analytics", href: "/analytics", icon: "analytics", available: true },
  {
    label: "Performance Intelligence",
    href: "/performance-intelligence",
    icon: "performance",
    available: true,
  },
] as const;

function NavigationIcon({ name }: { name: string }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="8" height="8" rx="2" />
          <rect x="13" y="3" width="8" height="5" rx="2" />
          <rect x="13" y="10" width="8" height="11" rx="2" />
          <rect x="3" y="13" width="8" height="8" rx="2" />
        </svg>
      );

    case "inbox":
      return (
        <svg {...common}>
          <path d="M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z" />
          <path d="M3 9h5l2 3h4l2-3h5" />
          <path d="M12 9v3" />
        </svg>
      );

    case "knowledge":
      return (
        <svg {...common}>
          <path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v18H7.5A2.5 2.5 0 0 0 5 22.5z" />
          <path d="M5 4.5V22.5" />
          <path d="M9 7h8" />
          <path d="M9 11h8" />
          <path d="M9 15h5" />
        </svg>
      );

    case "team":
      return (
        <svg {...common}>
          <circle cx="9" cy="7" r="3.5" />
          <path d="M2 20v-1.5A4.5 4.5 0 0 1 6.5 14h5A4.5 4.5 0 0 1 16 18.5V20" />
          <circle cx="17.5" cy="8.5" r="2.5" />
          <path d="M19 14h.5a3.5 3.5 0 0 1 3.5 3.5V20" />
        </svg>
      );

    case "sla":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.5 2" />
          <path d="M12 3v2" />
          <path d="M12 19v2" />
          <path d="M3 12h2" />
          <path d="M19 12h2" />
        </svg>
      );

    case "analytics":
      return (
        <svg {...common}>
          <path d="M4 19V5" />
          <path d="M4 19h16" />
          <path d="M8 16v-5" />
          <path d="M12 16V8" />
          <path d="M16 16v-3" />
          <path d="M8 9l4-4 4 3" />
        </svg>
      );

    case "performance":
      return (
        <svg {...common}>
          <path d="M13 3l-1 5h4l-5 13 1-7H8l5-11z" />
          <path d="M5 19h14" />
        </svg>
      );

    default:
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
  }
}

export default function AppSidebar() {
  const pathname = usePathname();
  const {
    isExpanded,
    isMobileOpen,
    isHovered,
    setIsHovered,
    toggleMobileSidebar,
  } = useSidebar();
  const expanded = isExpanded || isHovered || isMobileOpen;

  const profileQuery = useQuery({
    queryKey: ["support-profile"],
    queryFn: inboxService.getProfile,
  });

  const visibleNavigation = navigation.filter(
    (item) =>
      (item.href !== "/knowledge" || profileQuery.data?.role === "admin") &&
      (item.href !== "/sla" || profileQuery.data?.role === "admin") &&
      (item.href !== "/analytics" || profileQuery.data?.role === "admin") &&
      (item.href !== "/performance-intelligence" ||
        profileQuery.data?.role === "admin"),
  );

  return (
    <aside
      className={`fixed left-0 top-0 z-50 flex h-screen flex-col border-r border-gray-200 bg-white px-4 pt-6 text-gray-900 transition-all duration-300 dark:border-gray-800 dark:bg-gray-900 ${
        expanded ? "w-72" : "w-[88px]"
      } ${isMobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Link
        href="/"
        className={`mb-9 flex h-12 items-center gap-3 px-2 ${
          expanded ? "" : "justify-center"
        }`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 6h16v12H4z" />
            <path d="M4 10h16" />
            <path d="M9 6v4" />
            <path d="M15 6v4" />
            <path d="m9 15 2 2 4-4" />
          </svg>
        </span>
        {expanded && (
          <span className="text-base font-semibold tracking-tight text-gray-900 dark:text-white">
            Support Desk
          </span>
        )}
      </Link>

      {expanded && (
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-400">
          Workspace
        </p>
      )}

      <nav aria-label="Main navigation" className="space-y-1">
        {visibleNavigation.map((item) => {
          const active = item.available && pathname === item.href;

          const classes = `group flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
            active
              ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
              : item.available
                ? "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                : "cursor-not-allowed text-gray-400 dark:text-gray-600"
          } ${expanded ? "" : "justify-center"}`;

          const content = (
            <>
              <span
                className={
                  active ? "text-brand-600 dark:text-brand-300" : ""
                }
              >
                <NavigationIcon name={item.icon} />
              </span>
              {expanded && (
                <>
                  <span className="flex-1 text-left">{item.label}</span>
                  {!item.available && (
                    <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-gray-400 dark:bg-gray-800 dark:text-gray-500">
                      Soon
                    </span>
                  )}
                </>
              )}
            </>
          );

          return item.available ? (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isMobileOpen && toggleMobileSidebar()}
              className={classes}
              aria-current={active ? "page" : undefined}
            >
              {content}
            </Link>
          ) : (
            <div
              key={item.href}
              className={classes}
              aria-disabled="true"
              title={`${item.label} — coming soon`}
            >
              {content}
            </div>
          );
        })}
      </nav>

    </aside>
  );
}