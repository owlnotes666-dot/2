import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Agent Dashboard | AI Customer Support",
  description: "Your customer support workspace overview",
};

const overviewCards = [
  { label: "Assigned to me", value: "—", detail: "Ticket totals will appear in Inbox", icon: "ticket" },
  { label: "Awaiting reply", value: "—", detail: "Conversations needing attention", icon: "clock" },
  { label: "Resolved today", value: "—", detail: "Your daily resolution count", icon: "check" },
];

function MetricIcon({ name }: { name: string }) {
  if (name === "clock") return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
  if (name === "check") return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></svg>;
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 5h16v14H4z" /><path d="M4 9h16M8 5v4m8-4v4" /></svg>;
}

export default function DashboardPage() {
  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-7">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-slate-700 px-6 py-8 text-white shadow-sm sm:px-8 sm:py-10">
        <div className="relative z-10 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">Support workspace</p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Welcome to your Agent Dashboard</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-white/80 sm:text-base">Your workspace is ready. From here, you’ll be able to manage customer conversations, collaborate with your team, and use AI Copilot to resolve requests faster.</p>
        </div>
        <div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-2 -top-14 h-52 w-52 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -bottom-28 right-28 h-64 w-64 rounded-full bg-white/5 blur-2xl" />
      </section>

      <section aria-label="Ticket overview">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Your overview</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">A snapshot of your support activity</p>
          </div>
          <span className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-500 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400">Live data · Coming soon</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {overviewCards.map((card) => (
            <article key={card.label} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{card.label}</p>
                  <p className="mt-3 text-3xl font-semibold tracking-tight text-gray-900 dark:text-white">{card.value}</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300"><MetricIcon name={card.icon} /></span>
              </div>
              <p className="mt-4 text-xs text-gray-500 dark:text-gray-500">{card.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
        <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">Recent activity</h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Your latest ticket updates will show here</p>
            </div>
            <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400">Inbox integration pending</span>
          </div>
          <div className="mt-6 flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 px-4 text-center dark:border-gray-700">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"><MetricIcon name="ticket" /></span>
            <p className="mt-3 text-sm font-medium text-gray-700 dark:text-gray-200">No activity to display yet</p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-gray-500 dark:text-gray-400">Once the Agent Inbox is connected, recent assignments, replies, and ticket updates will appear here.</p>
          </div>
        </article>

        <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-6">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">Coming up next</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Tools being added to your workspace</p>
          <div className="mt-5 space-y-4">
            {[
              ["01", "Unified inbox", "View, filter, and manage customer tickets."],
              ["02", "Team collaboration", "Transfer tickets and work with teammates."],
              ["03", "AI Copilot", "Review ticket insights and suggested replies."],
            ].map(([number, title, description]) => (
              <div key={number} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-xs font-semibold text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">{number}</span>
                <div><p className="text-sm font-medium text-gray-800 dark:text-gray-200">{title}</p><p className="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">{description}</p></div>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
