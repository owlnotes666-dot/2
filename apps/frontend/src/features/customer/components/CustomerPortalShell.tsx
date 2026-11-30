"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authService } from "@/features/auth/api/auth.service";
import { customerService, type CustomerProfile } from "@/features/customer/api/customer.service";

const navItems = [
  { href: "/portal", label: "Overview" },
  { href: "/portal/tickets", label: "My tickets" },
];

export default function CustomerPortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    customerService.getProfile().then((value) => {
      if (active) { setProfile(value); setReady(true); }
    }).catch((error) => {
      if (!active) return;
      if (error?.status === 401) router.replace("/signin");
      else router.replace("/");
    });
    return () => { active = false; };
  }, [router]);

  const signOut = async () => {
    try { await authService.logout(); } finally { router.replace("/signin"); router.refresh(); }
  };

  if (!ready) return <div className="flex min-h-screen items-center justify-center bg-gray-50 text-sm text-gray-500 dark:bg-gray-950">Loading your support portal…</div>;

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <header className="border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/portal" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white">S</span>
            <span><span className="block text-sm font-semibold">Support Center</span><span className="block text-xs text-gray-500">Customer portal</span></span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-gray-600 dark:text-gray-300 sm:block">{profile?.full_name}</span>
            <button onClick={signOut} className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-white/5">Sign out</button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
        <nav aria-label="Customer navigation" className="mb-6 flex gap-2">
          {navItems.map((item) => {
            const active = item.href === "/portal" ? pathname === item.href : pathname.startsWith(item.href);
            return <Link key={item.href} href={item.href} className={`rounded-xl px-4 py-2 text-sm font-medium transition ${active ? "bg-brand-600 text-white" : "text-gray-600 hover:bg-white dark:text-gray-300 dark:hover:bg-gray-900"}`}>{item.label}</Link>;
          })}
        </nav>
        <main>{children}</main>
      </div>
    </div>
  );
}
