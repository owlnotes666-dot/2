import { apiRequest } from "@/lib/api/client";

export type KnowledgeArticleStatus = "draft" | "published" | "archived";

export interface KnowledgeArticle {
  id: string;
  author_id: string | null;
  title: string;
  slug: string;
  content: string;
  category: string | null;
  status: KnowledgeArticleStatus;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeArticleList {
  items: KnowledgeArticle[];
  total: number;
  page: number;
  page_size: number;
}

export interface KnowledgeIndexResult {
  articles_scanned: number;
  articles_indexed: number;
  chunks_indexed: number;
}

export interface KnowledgeArticleFilters {
  status?: KnowledgeArticleStatus | "";
  category?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

export const knowledgeService = {
  listArticles(filters: KnowledgeArticleFilters = {}) {
    const params = new URLSearchParams({
      page: String(filters.page ?? 1),
      page_size: String(filters.page_size ?? 20),
      sort_by: "updated_at",
      sort_order: "desc",
    });
    if (filters.status) params.set("status", filters.status);
    if (filters.category?.trim()) params.set("category", filters.category.trim());
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    return apiRequest<KnowledgeArticleList>(`/support/knowledge/articles?${params.toString()}`);
  },

  createArticle(payload: { title: string; content: string; category: string | null }) {
    return apiRequest<KnowledgeArticle>("/support/knowledge/articles", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateArticle(id: string, payload: { title: string; content: string; category: string | null }) {
    return apiRequest<KnowledgeArticle>(`/support/knowledge/articles/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  publishArticle(id: string) {
    return apiRequest<{ id: string; status: KnowledgeArticleStatus; updated_at: string }>(
      `/support/knowledge/articles/${id}/publish`,
      { method: "POST" },
    );
  },

  archiveArticle(id: string) {
    return apiRequest<{ id: string; status: KnowledgeArticleStatus; updated_at: string }>(
      `/support/knowledge/articles/${id}/archive`,
      { method: "POST" },
    );
  },

  keepArticleDraft(id: string) {
    return apiRequest<{ id: string; status: KnowledgeArticleStatus; updated_at: string }>(
      `/support/knowledge/articles/${id}/draft`,
      { method: "POST" },
    );
  },

  reindexPublishedArticles() {
    return apiRequest<KnowledgeIndexResult>("/support/knowledge/reindex", { method: "POST" });
  },
};
