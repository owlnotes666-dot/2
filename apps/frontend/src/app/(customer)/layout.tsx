import type { Metadata } from "next";
import CustomerPortalThemeProvider from "@/features/customer/components/CustomerPortalThemeProvider";
import CustomerPortalShell from "@/features/customer/components/CustomerPortalShell";

export const metadata: Metadata = { title: "Customer Portal" };

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <CustomerPortalThemeProvider>
      <CustomerPortalShell>{children}</CustomerPortalShell>
    </CustomerPortalThemeProvider>
  );
}
