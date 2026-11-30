"use client";

import { useLogout } from "@/features/auth/hooks/useLogout";

export default function UserDropdown() {
  const { mutate: logout, isPending } = useLogout();

  return (
    <button
      type="button"
      onClick={() => logout()}
      disabled={isPending}
      aria-busy={isPending}
      className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
    >
      {isPending ? "Signing out..." : "Sign out"}
    </button>
  );
}
