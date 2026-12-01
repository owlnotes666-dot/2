import { apiRequest } from "@/lib/api/client";

export interface KnowledgeSource {
  source_type: "knowledge_base" | "web";
  article_id: string | null;
  title: string;
  category: string | null;
  excerpt: string;
  similarity: number | null;
  url: string | null;
  domain: string | null;
}

export interface KnowledgeAnswer {
  answer: string;
  has_sufficient_context: boolean;
  sources: KnowledgeSource[];
  model: string | null;
}

export const copilotService = {
  askKnowledgeQuestion(question: string) {
    return apiRequest<KnowledgeAnswer>("/support/knowledge/ask", {
      method: "POST",
      body: JSON.stringify({ question }),
    });
  },
};
