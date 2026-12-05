"use client";

import type { CSSProperties, ReactNode } from "react";

type PageLoadingVariant = "knowledge" | "teams" | "dashboard" | "analytics" | "performance" | "sla" | "list";

type PageLoadingProps = {
  title: string;
  description?: string;
  variant?: PageLoadingVariant;
};

function Bar({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <div style={style} className={`motion-safe:animate-pulse rounded-lg bg-gray-200 dark:bg-gray-800 ${className}`} />;
}

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900 ${className}`}>{children}</div>;
}

export default function PageLoading({ title, description, variant = "knowledge" }: PageLoadingProps) {
  const showMetrics = ["knowledge", "dashboard", "analytics", "performance"].includes(variant);
  const showWorkspace = variant === "knowledge" || variant === "teams" || variant === "sla";
  const showCharts = variant === "dashboard" || variant === "analytics" || variant === "performance";

  return (
    <section role="status" aria-live="polite" aria-label={`Loading ${title}`} className="mx-auto w-full max-w-[1440px] space-y-6">
      <span className="sr-only">Loading {title}…</span>
      {variant !== "list" && <header className="flex items-center gap-4">
        <Bar className="h-12 w-12 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1 space-y-2">
          <Bar className="h-3 w-28" />
          <Bar className="h-7 w-52 max-w-full" />
          <Bar className="h-3 w-72 max-w-full" />
        </div>
        <Bar className="hidden h-10 w-32 sm:block" />
      </header>}

      {showMetrics && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: variant === "performance" ? 3 : 4 }).map((_, index) => (
            <Panel key={index} className="space-y-3">
              <Bar className="h-3 w-28" />
              <Bar className="h-8 w-24" />
              <Bar className="h-3 w-36 max-w-full" />
            </Panel>
          ))}
        </div>
      )}

      {variant === "list" && (
        <Panel className="space-y-4">
          <div className="flex items-center justify-between"><Bar className="h-5 w-32" /><Bar className="h-9 w-36" /></div>
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 border-t border-gray-100 pt-4 dark:border-gray-800">
              <Bar className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2"><Bar className="h-4 w-2/5" /><Bar className="h-3 w-4/5" /></div>
              <Bar className="hidden h-7 w-20 sm:block" />
            </div>
          ))}
        </Panel>
      )}

      {showWorkspace && (
        <div className={variant === "teams" || variant === "sla" ? "grid gap-4 lg:grid-cols-2" : "space-y-4"}>
          {variant === "knowledge" && <div className="flex flex-wrap gap-3"><Bar className="h-10 w-44" /><Bar className="h-10 w-32" /></div>}
          {Array.from({ length: variant === "knowledge" ? 1 : 2 }).map((_, index) => (
            <Panel key={index} className="space-y-4">
              <div className="flex items-center justify-between"><Bar className="h-5 w-36" /><Bar className="h-8 w-24" /></div>
              {Array.from({ length: variant === "knowledge" ? 5 : 4 }).map((__, row) => (
                <div key={row} className="flex items-center gap-3 border-t border-gray-100 pt-4 dark:border-gray-800">
                  <Bar className="h-9 w-9 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1 space-y-2"><Bar className="h-4 w-2/5" /><Bar className="h-3 w-4/5" /></div>
                  <Bar className="h-7 w-16" />
                </div>
              ))}
            </Panel>
          ))}
        </div>
      )}

      {showCharts && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="space-y-4"><Bar className="h-5 w-40" /><div className="flex h-48 items-end gap-3 border-b border-gray-100 pb-1 dark:border-gray-800">{[42, 68, 52, 86, 60, 74, 48, 92].map((height, index) => <Bar key={index} style={{ height: `${height}%` }} className="flex-1 rounded-t-md rounded-b-none" />)}</div></Panel>
          <Panel className="space-y-4"><Bar className="h-5 w-36" />{Array.from({ length: 4 }).map((_, index) => <div key={index} className="space-y-2"><Bar className="h-3 w-28" /><Bar className="h-2 w-full rounded-full" /></div>)}</Panel>
        </div>
      )}

      {description && <p className="sr-only">{description}</p>}
    </section>
  );
}
