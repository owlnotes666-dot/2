"use client";

import { usePathname } from "next/navigation";
import { ThemeToggleButton } from "@/shared/components/ui/common/ThemeToggleButton";
import UserDropdown from "@/shared/components/header/UserDropdown";
import { useSidebar } from "@/context/SidebarContext";

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/inbox": "Inbox",
  "/knowledge": "Knowledge Base",
  "/teams": "Team Management",
};

export default function AppHeader() {
  const pathname = usePathname();
  const { isMobileOpen, toggleSidebar, toggleMobileSidebar } = useSidebar();
  const title = pageTitles[pathname] ?? "Support Desk";

  const handleToggle = () => {
    if (window.innerWidth >= 1024) toggleSidebar();
    else toggleMobileSidebar();
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-gray-200 bg-white/95 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95">
      <div className="flex h-[72px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={handleToggle}
            aria-label={isMobileOpen ? "Close navigation" : "Toggle navigation"}
            aria-expanded={isMobileOpen}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 text-gray-600 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
          >
            {isMobileOpen ? (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            ) : (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
              {title}
            </p>
            <p className="hidden text-xs text-gray-500 dark:text-gray-400 sm:block">
              Customer support workspace
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            disabled
            aria-label="Notifications coming soon"
            title="Notifications coming soon"
            className="relative flex h-10 w-10 cursor-not-allowed items-center justify-center rounded-xl text-gray-400 dark:text-gray-500"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
              <path d="M10 21h4" />
            </svg>
          </button>

          <ThemeToggleButton />
          <span className="hidden h-8 w-px bg-gray-200 dark:bg-gray-700 sm:block" />
          <UserDropdown />
        </div>
      </div>
    </header>
  );
}
