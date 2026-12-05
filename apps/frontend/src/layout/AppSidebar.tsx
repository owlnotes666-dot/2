"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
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

function SupportLogo({ expanded }: { expanded: boolean }) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center"
      initial={false}
      animate={reduceMotion ? { scale: expanded ? 1 : 0.94 } : {
        scale: expanded ? [1, 1.035, 1] : [0.94, 0.98, 0.94],
        y: [0, -2, 0],
        rotate: expanded ? [0, 1.5, 0] : [0, -1.5, 0],
      }}
      transition={reduceMotion
        ? { duration: 0.25 }
        : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
    >
      <motion.svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 40 32"
        width={expanded ? 66 : 44}
        height={expanded ? 53 : 35}
        fill="#808184"
        initial={false}
        animate={reduceMotion ? undefined : { scale: expanded ? 1.04 : 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
      >
        <path
          fill="#808184"
          d="M34.91,14.667c-0.067-3.497-1.359-6.884-3.691-9.549c-2.84-3.248-6.938-5.111-11.242-5.111c-4.311,0-8.408,1.859-11.242,5.1c-2.355,2.693-3.63,6.121-3.673,9.651c-2.922,0.5-5.084,2.941-5.124,5.919c-0.012,0.042-0.018,0.086-0.018,0.13C-0.08,24.222,2.672,27,6.055,27h4.539c2.056,3.03,5.527,5,9.383,5c5.647,0,10.476-4.221,11.229-9.819l0.758-5.633c0.466-3.458-0.585-6.948-2.882-9.574s-5.615-4.133-9.104-4.133s-6.808,1.506-9.104,4.133S7.524,13.09,7.99,16.548l0.758,5.633c0.184,1.37,0.616,2.656,1.24,3.819H7.919c-0.486-1.093-0.824-2.292-0.996-3.573l-0.758-5.631c-0.064-0.474-0.099-0.948-0.114-1.421c0.037-0.078,0.062-0.162,0.053-0.255c-0.005-0.059-0.026-0.113-0.05-0.163C6.05,11.598,7.248,8.325,9.486,5.766c2.645-3.024,6.468-4.758,10.49-4.758c4.017,0,7.84,1.738,10.49,4.769c2.22,2.538,3.429,5.777,3.445,9.11C33.887,14.94,33.87,15,33.865,15.063c-0.008,0.088,0.009,0.173,0.043,0.248c-0.013,0.503-0.053,1.007-0.12,1.511l-0.758,5.661c-0.205,1.526-0.607,2.936-1.076,3.772c-0.086,0.155-0.085,0.344,0.005,0.498C32.049,26.906,32.213,27,32.391,27h1.555C37.284,27,40,24.215,40,20.735C40,17.674,37.846,15.15,34.91,14.667z M9.738,22.047L8.98,16.415c-0.426-3.172,0.537-6.373,2.645-8.782c2.106-2.409,5.15-3.791,8.352-3.791s6.245,1.382,8.352,3.791c2.107,2.41,3.07,5.61,2.645,8.782l-0.758,5.633C29.527,27.151,25.126,31,19.977,31c-3.272,0-6.238-1.557-8.145-4H15c0.018,0,0.032-0.008,0.049-0.01C15.278,28.134,16.289,29,17.5,29h4c1.379,0,2.5-1.122,2.5-2.5S22.879,24,21.5,24h-4c-1.211,0-2.222,0.866-2.451,2.01C15.032,26.008,15.018,26,15,26h-3.853C10.429,24.819,9.932,23.486,9.738,22.047z M16,26.5c0-0.827,0.673-1.5,1.5-1.5h4c0.827,0,1.5,0.673,1.5,1.5S22.327,28,21.5,28h-4C16.673,28,16,27.327,16,26.5z M6.836,26H6.055c-2.804,0-5.091-2.285-5.134-5.111c0.01-0.041,0.016-0.083,0.016-0.125c0-2.472,1.75-4.516,4.145-4.996c0.022,0.387,0.041,0.774,0.093,1.162l0.758,5.631C6.096,23.78,6.404,24.93,6.836,26z M33.945,26h-0.767c0.37-0.917,0.673-2.12,0.842-3.384l0.758-5.661c0.058-0.425,0.097-0.851,0.117-1.275C37.271,16.145,39,18.228,39,20.792C39,23.664,36.732,26,33.945,26z"
        />
      </motion.svg>
    </motion.span>
  );
}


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
      <Link href="/" aria-label="Go to dashboard" title="Dashboard" className="mb-9 flex h-14 w-full items-center justify-center">
        <SupportLogo expanded={expanded} />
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


      {expanded && (
        <div className="mt-auto mb-5 rounded-2xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-800 dark:bg-gray-800/50">
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">Your support workspace</p>
          <p className="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">Your team inbox and customer conversations will live here.</p>
        </div>
      )}
    </aside>
  );
}