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


export interface SmartReplyVariant {
  id: string | null;
  tone: "professional" | "friendly" | "concise";
  content: string;
}

export interface SmartReplySource {
  article_id: string;
  title: string;
  excerpt: string;
  similarity: number;
}

export interface SmartReplyGeneration {
  variants: SmartReplyVariant[];
  sources: SmartReplySource[];
  language: "Persian" | "English" | "Other";
  has_sufficient_context: boolean;
  model: string;
}

export const copilotService = {
  generateSmartReplies(ticketId: string) {
    return apiRequest<SmartReplyGeneration>(`/support/tickets/${ticketId}/smart-replies`, {
      method: "POST",
    });
  },
  askKnowledgeQuestion(question: string) {
    return apiRequest<KnowledgeAnswer>("/support/knowledge/ask", {
      method: "POST",
      body: JSON.stringify({ question }),
    });
  },
};
