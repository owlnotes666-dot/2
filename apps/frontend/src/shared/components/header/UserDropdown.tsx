"use client";

import { useLogout } from "@/features/auth/hooks/useLogout";

export default function UserDropdown() {
  const { mutate: logout, isPending } = useLogout();

  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">Agent workspace</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">Support Agent</p>
      </div>
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300" aria-hidden="true">A</span>
      <button
        type="button"
        onClick={() => logout()}
        disabled={isPending}
        aria-busy={isPending}
        className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5 sm:px-4 sm:text-sm"
      >
        {isPending ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
