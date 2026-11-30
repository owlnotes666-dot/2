import CustomerPortalShell from "@/features/customer/components/CustomerPortalShell";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return <CustomerPortalShell>{children}</CustomerPortalShell>;
}
