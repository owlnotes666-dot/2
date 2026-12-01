import { apiRequest } from "@/lib/api/client";

export interface KnowledgeSource {
  article_id: string;
  title: string;
  category: string | null;
  excerpt: string;
  similarity: number;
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
