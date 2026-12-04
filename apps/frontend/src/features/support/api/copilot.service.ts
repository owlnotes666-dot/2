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

export interface TicketRiskAssessment {
  level: "low" | "medium" | "high";
  breach_probability: number;
  escalation_likelihood: number;
  delay_risk: number;
  reasons: string[];
  recommended_action: string;
}

export interface IntelligentRoutingAnalysis {
  suggested_team_id: string | null;
  suggested_team_name: string | null;
  confidence: number;
  rationale: string;
  alternative_team_ids: string[];
  requires_human_review: true;
  risk: TicketRiskAssessment;
  model: string;
}

export const copilotService = {
  findSimilarTickets(ticketId: string) {
    return apiRequest<SimilarTicketAnalysis>(`/support/tickets/${ticketId}/similar-tickets`, { method: "POST" });
  },
  reviewDuplicate(ticketId: string, similarTicketId: string, decision: "confirmed_duplicate" | "not_duplicate") {
    return apiRequest<DuplicateReview>(`/support/tickets/${ticketId}/duplicate-review`, {
      method: "POST",
      body: JSON.stringify({ similar_ticket_id: similarTicketId, decision }),
    });
  },
  analyzeTicketRouting(ticketId: string) {
    return apiRequest<IntelligentRoutingAnalysis>(`/support/tickets/${ticketId}/routing-analysis`, {
      method: "POST",
    });
  },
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

export interface SimilarTicketItem {
  ticket_id: string;
  ticket_number: number;
  subject: string;
  status: string;
  priority: string;
  team_name: string | null;
  similarity: number;
  duplicate_probability: number;
  confidence: "low" | "medium" | "high";
  rationale: string;
  problem_summary: string;
  solution_summary: string;
  created_at: string;
}

export interface SimilarTicketAnalysis {
  source_ticket_id: string;
  items: SimilarTicketItem[];
  indexed: boolean;
  model: string;
}

export interface DuplicateReview {
  id: string;
  ticket_id: string;
  similar_ticket_id: string;
  decision: "confirmed_duplicate" | "not_duplicate";
  created_by: string;
  created_at: string;
}
