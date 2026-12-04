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
