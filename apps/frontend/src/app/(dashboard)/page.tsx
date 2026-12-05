import type { Metadata } from "next";
import DashboardClient from "./DashboardClient";

export const metadata: Metadata = {
  title: "Dashboard | AI Customer Support",
  description: "Support workspace overview",
};

export default function DashboardPage() {
  return <DashboardClient />;
}
