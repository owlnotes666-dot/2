import React from "react";

import AdminLayoutClient from "../../layout/AdminLayoutClient";
import SupportRouteGuard from "@/features/auth/components/SupportRouteGuard";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SupportRouteGuard>
      <AdminLayoutClient>{children}</AdminLayoutClient>
    </SupportRouteGuard>
  );
}
