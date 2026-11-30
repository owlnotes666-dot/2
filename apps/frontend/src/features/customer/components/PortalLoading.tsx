"use client";

type PortalLoadingProps = {
  message?: string;
  fullScreen?: boolean;
  compact?: boolean;
};

export default function PortalLoading({
  message = "Getting things ready",
  fullScreen = false,
  compact = false,
}: PortalLoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex w-full items-center justify-center ${fullScreen ? "min-h-screen bg-gray-50 px-5 dark:bg-gray-950" : compact ? "py-10" : "min-h-[45vh] py-12"}`}
    >
      <div className={`flex flex-col items-center text-center ${fullScreen ? "w-full max-w-sm rounded-3xl border border-gray-200/80 bg-white/90 px-8 py-10 shadow-xl shadow-gray-200/40 backdrop-blur dark:border-gray-800 dark:bg-gray-900/90 dark:shadow-black/20" : "px-6"}`}>
        <div className="relative mb-5 flex h-16 w-16 items-center justify-center">
        </div>
        <div className="mb-3 flex items-center gap-1.5" aria-hidden="true">
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-500 [animation-delay:-0.25s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-500 [animation-delay:-0.12s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-500" />
        </div>
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{message}</p>
        {fullScreen && <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">Just a moment — your support space is on its way.</p>}
        {!compact && <div className="mt-6 flex w-44 flex-col gap-2 opacity-60" aria-hidden="true"><span className="h-1.5 animate-pulse rounded-full bg-gray-200 dark:bg-gray-700" /><span className="mx-auto h-1.5 w-2/3 animate-pulse rounded-full bg-gray-100 dark:bg-gray-800" /></div>}
        <span className="sr-only">Loading</span>
      </div>
    </div>
  );
}
