"use client";

import { FormEvent, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { inboxService } from "@/features/support/api/inbox.service";
import {
  knowledgeService,
  KnowledgeArticle,
  KnowledgeArticleStatus,
} from "@/features/support/api/knowledge.service";

const fieldClass = "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100";
const buttonClass = "inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

const statusLabels: Record<KnowledgeArticleStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

function StatusBadge({ status }: { status: KnowledgeArticleStatus }) {
  const styles: Record<KnowledgeArticleStatus, string> = {
    draft: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    published: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    archived: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status]}`}>{statusLabels[status]}</span>;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function BookIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" /><path d="M4 5.5V22M8 7h8M8 11h8M8 15h5" /></svg>;
}

export default function KnowledgeBasePage() {
  const reduceMotion = useReducedMotion();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<KnowledgeArticleStatus | "">("");
  const [category, setCategory] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<KnowledgeArticle | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [articleCategory, setArticleCategory] = useState("");
  const [actionError, setActionError] = useState("");
  const [indexResult, setIndexResult] = useState<string>("");

  const profileQuery = useQuery({
    queryKey: ["support-profile"],
    queryFn: inboxService.getProfile,
  });
  const isAdmin = profileQuery.data?.role === "admin";

  const articlesQuery = useQuery({
    queryKey: ["knowledge-articles", { status, category, search, page }],
    queryFn: () => knowledgeService.listArticles({
      status,
      category,
      search,
      page,
      page_size: 20,
    }),
    enabled: isAdmin,
    placeholderData: (previous) => previous,
  });

  const refreshArticles = () => queryClient.invalidateQueries({ queryKey: ["knowledge-articles"] });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: title.trim(),
        content: content.trim(),
        category: articleCategory.trim() || null,
      };
      if (editingArticle) return knowledgeService.updateArticle(editingArticle.id, payload);
      return knowledgeService.createArticle(payload);
    },
    onSuccess: async () => {
      setEditorOpen(false);
      setEditingArticle(null);
      setActionError("");
      await refreshArticles();
    },
    onError: (error: Error) => setActionError(error.message || "Unable to save the article."),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: "publish" | "archive" | "draft" }) => {
      if (action === "publish") return knowledgeService.publishArticle(id);
      if (action === "archive") return knowledgeService.archiveArticle(id);
      return knowledgeService.keepArticleDraft(id);
    },
    onSuccess: async () => {
      setActionError("");
      await refreshArticles();
    },
    onError: (error: Error) => setActionError(error.message || "Unable to update article status."),
  });

  const reindexMutation = useMutation({
    mutationFn: knowledgeService.reindexPublishedArticles,
    onSuccess: (result) => {
      setIndexResult(`Scanned ${result.articles_scanned} · Indexed ${result.articles_indexed} · Chunks ${result.chunks_indexed}`);
      setActionError("");
    },
    onError: (error: Error) => setActionError(error.message || "Reindexing failed."),
  });

  const total = articlesQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));

  function openCreateEditor() {
    setEditingArticle(null);
    setTitle("");
    setContent("");
    setArticleCategory("");
    setActionError("");
    setEditorOpen(true);
  }

  function openEditEditor(article: KnowledgeArticle) {
    setEditingArticle(article);
    setTitle(article.title);
    setContent(article.content);
    setArticleCategory(article.category ?? "");
    setActionError("");
    setEditorOpen(true);
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  }

  function submitArticle(event: FormEvent) {
    event.preventDefault();
    setActionError("");
    saveMutation.mutate();
  }

  if (profileQuery.isPending) {
    return <div className="mx-auto max-w-7xl animate-pulse space-y-4"><div className="h-8 w-56 rounded-lg bg-gray-200 dark:bg-gray-800" /><div className="h-40 rounded-2xl bg-gray-100 dark:bg-gray-900" /></div>;
  }

  if (profileQuery.isError) {
    return <div role="alert" className="mx-auto max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">Unable to verify your support permissions: {(profileQuery.error as Error).message}</div>;
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-xl flex-col items-center justify-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300"><BookIcon /></div>
        <h1 className="mt-5 text-xl font-semibold text-gray-900 dark:text-white">Admin access required</h1>
        <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">Knowledge Base management is available to workspace administrators only.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-brand-600 dark:text-brand-300"><BookIcon /> Workspace resources</div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-gray-900 dark:text-white sm:text-3xl">Knowledge Base</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Create and maintain trusted answers used by your support team and AI Copilot.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setActionError(""); setIndexResult(""); reindexMutation.mutate(); }}
            disabled={reindexMutation.isPending}
            className={`${buttonClass} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800`}
          >
            {reindexMutation.isPending ? "Reindexing…" : "Reindex published"}
          </button>
          <button type="button" onClick={openCreateEditor} className={`${buttonClass} bg-brand-600 text-white hover:bg-brand-700`}>＋ New article</button>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {([
          ["All articles", total, "Total matching articles"],
          ["Current status", status ? statusLabels[status] : "All", "Use filters to narrow the list"],
          ["Knowledge search", "RAG", "Published content powers AI answers"],
        ] as const).map(([label, value, detail]) => (
          <article key={label} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</p>
            <p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-white">{value}</p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{detail}</p>
          </article>
        ))}
      </section>

      {actionError && <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"><span>{actionError}</span><button onClick={() => setActionError("")} aria-label="Dismiss error">×</button></div>}
      {indexResult && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">Reindex complete — {indexResult}</div>}

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-4 dark:border-gray-800 sm:px-5">
          <div><h2 className="font-semibold text-gray-900 dark:text-white">Articles</h2><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{total} article{total === 1 ? "" : "s"} found</p></div>
          <form onSubmit={submitSearch} className="flex w-full gap-2 sm:w-auto">
            <input aria-label="Search articles" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by title or content" className={`${fieldClass} min-w-0 sm:w-64`} />
            <button type="submit" className={`${buttonClass} bg-gray-900 text-white hover:bg-gray-700 dark:bg-gray-100 dark:text-gray-900`}>Search</button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
          <select aria-label="Filter by status" value={status} onChange={(event) => { setStatus(event.target.value as KnowledgeArticleStatus | ""); setPage(1); }} className={`${fieldClass} w-auto min-w-36`}>
            <option value="">All statuses</option>
            <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
          </select>
          <input aria-label="Filter by category" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} placeholder="Category filter" className={`${fieldClass} w-48`} />
          <button type="button" onClick={() => { setStatus(""); setCategory(""); setSearch(""); setSearchInput(""); setPage(1); }} className="rounded-xl px-3 py-2.5 text-sm font-medium text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800">Clear filters</button>
        </div>

        {articlesQuery.isPending ? (
          <div className="space-y-3 p-5">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-20 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />)}</div>
        ) : articlesQuery.isError ? (
          <div className="p-10 text-center"><p className="font-semibold text-red-600">Could not load articles</p><p className="mt-1 text-sm text-gray-500">{(articlesQuery.error as Error).message}</p><button onClick={() => articlesQuery.refetch()} className="mt-4 rounded-xl border border-gray-200 px-4 py-2 text-sm dark:border-gray-700">Try again</button></div>
        ) : articlesQuery.data?.items.length ? (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {articlesQuery.data.items.map((article) => (
              <article key={article.id} className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-sm font-semibold text-gray-900 dark:text-white">{article.title}</h3><StatusBadge status={article.status} /></div>
                  <p className="mt-1 line-clamp-2 text-sm text-gray-500 dark:text-gray-400">{article.content}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400"><span>{article.category || "Uncategorized"}</span><span>Updated {formatDate(article.updated_at)}</span></div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => openEditEditor(article)} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800">Edit</button>
                  {article.status === "draft" && <button type="button" disabled={statusMutation.isPending} onClick={() => { setActionError(""); statusMutation.mutate({ id: article.id, action: "publish" }); }} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">Publish</button>}
                  {article.status === "published" && <button type="button" disabled={statusMutation.isPending} onClick={() => { setActionError(""); statusMutation.mutate({ id: article.id, action: "draft" }); }} className="rounded-lg border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-50 dark:border-amber-900 dark:text-amber-300">Move to draft</button>}
                  {article.status !== "archived" && <button type="button" disabled={statusMutation.isPending} onClick={() => { setActionError(""); statusMutation.mutate({ id: article.id, action: "archive" }); }} className="rounded-lg px-3 py-2 text-xs font-semibold text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800">Archive</button>}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="px-5 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-500 dark:bg-gray-800"><BookIcon /></div>
            <h3 className="mt-4 text-sm font-semibold text-gray-900 dark:text-white">No articles found</h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Create your first article or adjust the filters.</p>
            <button onClick={openCreateEditor} className={`${buttonClass} mt-4 bg-brand-600 text-white hover:bg-brand-700`}>Create article</button>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-5">
          <p className="text-xs text-gray-500 dark:text-gray-400">Page {page} of {totalPages}</p>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300">Previous</button>
            <button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300">Next</button>
          </div>
        </div>
      </section>

      <AnimatePresence>{editorOpen && (
        <motion.div initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduceMotion ? undefined : { opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18 }} className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-gray-950/55 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saveMutation.isPending) setEditorOpen(false); }}>
          <motion.section role="dialog" aria-modal="true" aria-labelledby="article-editor-title" initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.99 }} transition={{ duration: reduceMotion ? 0 : 0.22 }} className="my-auto w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-gray-700 dark:bg-gray-900 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div><h2 id="article-editor-title" className="text-lg font-semibold text-gray-900 dark:text-white">{editingArticle ? "Edit article" : "Create article"}</h2><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Articles are saved as drafts. Publish when the content is ready.</p></div>
              <button type="button" aria-label="Close editor" disabled={saveMutation.isPending} onClick={() => setEditorOpen(false)} className="rounded-lg px-2 py-1 text-xl text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800">×</button>
            </div>
            <form onSubmit={submitArticle} className="mt-6 space-y-4">
              <label className="block"><span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-200">Title</span><input required minLength={3} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className={fieldClass} placeholder="e.g. Troubleshooting customer login problems" /></label>
              <label className="block"><span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-200">Category</span><input maxLength={100} value={articleCategory} onChange={(event) => setArticleCategory(event.target.value)} className={fieldClass} placeholder="e.g. Account & Login" /></label>
              <label className="block"><span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-200">Article content</span><textarea required maxLength={30000} rows={12} value={content} onChange={(event) => setContent(event.target.value)} className={`${fieldClass} resize-y leading-6`} placeholder="Write clear, helpful instructions for your support team…" /><span className="mt-1 block text-right text-xs text-gray-400">{content.length.toLocaleString()} / 30,000</span></label>
              {saveMutation.isError && <p role="alert" className="text-sm text-red-600">{(saveMutation.error as Error).message}</p>}
              <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
                <button type="button" disabled={saveMutation.isPending} onClick={() => setEditorOpen(false)} className={`${buttonClass} border border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800`}>Cancel</button>
                <button type="submit" disabled={saveMutation.isPending || !title.trim() || !content.trim()} className={`${buttonClass} bg-brand-600 text-white hover:bg-brand-700`}>{saveMutation.isPending ? "Saving…" : editingArticle ? "Save changes" : "Save draft"}</button>
              </div>
            </form>
          </motion.section>
        </motion.div>
      )}</AnimatePresence>
    </div>
  );
}
