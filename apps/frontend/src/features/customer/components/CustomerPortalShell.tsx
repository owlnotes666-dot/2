"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authService } from "@/features/auth/api/auth.service";
import { customerQueryKeys, customerService } from "@/features/customer/api/customer.service";
import PortalLoading from "@/features/customer/components/PortalLoading";
import { ThemeToggleButton } from "@/shared/components/ui/common/ThemeToggleButton";
import { useCustomerPortalTheme } from "@/features/customer/components/CustomerPortalThemeProvider";
import NotificationsBell from "@/features/notifications/components/NotificationsBell";

const navItems = [
  { href: "/portal", label: "Overview" },
  { href: "/portal/tickets", label: "My tickets" },
];

export default function CustomerPortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isDark, toggleTheme } = useCustomerPortalTheme();
  const { data: profile, isPending: loading, isError, error } = useQuery({
    queryKey: customerQueryKeys.profile(),
    queryFn: customerService.getProfile,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    if (!isError) return;
    if ((error as { status?: number })?.status === 401) router.replace("/signin");
    else router.replace("/");
  }, [isError, error, router]);

  const signOut = async () => {
    try { await authService.logout(); } finally { queryClient.clear(); router.replace("/signin"); router.refresh(); }
  };

  if (loading) return <PortalLoading fullScreen message="Opening your support space" />;

  return (
    <div className="min-h-screen bg-muted text-foreground dark:bg-background dark:text-gray-100">
      <header className="border-b border-border bg-card dark:border-border dark:bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/portal" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white">S</span>
            <span><span className="block text-sm font-semibold">Support Center</span><span className="block text-xs text-gray-500">Customer portal</span></span>
          </Link>
          <div className="flex items-center gap-3">
            <NotificationsBell scope="customer" compact ticketHref={(id) => `/portal/tickets/${id}`} />
            <ThemeToggleButton isDark={isDark} onToggle={toggleTheme} />
            <span className="hidden text-sm text-muted-foreground dark:text-muted-foreground sm:block">{profile?.full_name}</span>
            <button onClick={signOut} className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted dark:border-border dark:hover:bg-card/5">Sign out</button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
        <nav aria-label="Customer navigation" className="mb-6 flex gap-2">
          {navItems.map((item) => {
            const active = item.href === "/portal" ? pathname === item.href : pathname.startsWith(item.href);
            return <Link key={item.href} href={item.href} className={`rounded-xl px-4 py-2 text-sm font-medium transition ${active ? "bg-brand-600 text-white" : "text-muted-foreground hover:bg-card dark:text-muted-foreground dark:hover:bg-gray-900"}`}>{item.label}</Link>;
          })}
        </nav>
        <main>{children}</main>
      </div>
    </div>
  );
}
