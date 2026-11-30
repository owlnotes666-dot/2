"use client";

import Link from "next/link";
import { GridIcon } from "@/icons";
import { useSidebar } from "@/context/SidebarContext";

export default function AppSidebar() {
  const { isExpanded, isMobileOpen, isHovered, setIsHovered } = useSidebar();
  const expanded = isExpanded || isHovered || isMobileOpen;

  return (
    <aside
      className={`fixed left-0 top-0 z-50 flex h-screen flex-col border-r border-gray-200 bg-white px-5 pt-8 text-gray-900 transition-all duration-300 dark:border-gray-800 dark:bg-gray-900 ${expanded ? "w-72.5" : "w-22.5"} ${isMobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Link href="/" className={`mb-10 flex items-center gap-3 px-2 ${expanded ? "" : "justify-center"}`}>
        <GridIcon />
        {expanded && (
          <span className="text-lg font-semibold text-gray-900 dark:text-white">
            Support Desk
          </span>
        )}
      </Link>
      <nav aria-label="Main navigation">
        <Link
          href="/"
          className="menu-item menu-item-active"
          aria-current="page"
        >
          <span className="menu-item-icon-active"><GridIcon /></span>
          {expanded && <span className="menu-item-text">Dashboard</span>}
        </Link>
      </nav>
    </aside>
  );
}
