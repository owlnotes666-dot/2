import CustomerPortalThemeProvider from "@/features/customer/components/CustomerPortalThemeProvider";
import CustomerPortalShell from "@/features/customer/components/CustomerPortalShell";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <CustomerPortalThemeProvider>
      <CustomerPortalShell>{children}</CustomerPortalShell>
    </CustomerPortalThemeProvider>
  );
}
