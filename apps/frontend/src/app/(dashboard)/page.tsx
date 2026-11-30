import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Agent Dashboard | AI Customer Support",
  description: "Customer support workspace",
};

export default function DashboardPage() {
  return (
    <section className="mx-auto max-w-5xl space-y-3 py-8">
      <p className="text-sm font-medium text-brand-600">Support workspace</p>
      <h1 className="text-3xl font-semibold text-gray-900 dark:text-white">
        Welcome to your Agent Dashboard
      </h1>
      <p className="max-w-2xl text-sm text-gray-600 dark:text-gray-400">
        Your inbox, ticket workspace, team tools, and AI copilot will be available here.
      </p>
    </section>
  );
}
