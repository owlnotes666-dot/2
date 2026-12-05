import { apiRequest } from "@/lib/api/client";

export interface PerformanceIntelligenceQuery {
  start_at: string;
  end_at: string;
  timezone: string;
  team_id?: string;
  agent_id?: string;
  category_id?: string;
  priority?: "low" | "normal" | "high" | "urgent";
}

export interface PerformanceIntelligenceResponse {
  period: { start_at: string; end_at: string; timezone: string };
  data_quality: {
    tickets_observed: number;
    days_with_ticket_activity: number;
    forecast_ready: boolean;
    forecast_note: string;
  };
  peak_hours: { weekday: number; hour: number; tickets: number }[];
  daily_history: { date: string; created: number }[];
  forecast: {
    method: string;
    average_daily_tickets?: number;
    forecast_days: number;
    daily_forecast: { date: string; expected_tickets: number }[];
    confidence: "low" | "medium" | "high" | "unavailable";
    confidence_reason: string;
  };
  response_bottlenecks: {
    team_id: string | null;
    team_name: string | null;
    agent_id: string | null;
    agent_name: string | null;
    tickets_with_response: number;
    average_first_response_minutes: number;
  }[];
}

export const performanceIntelligenceService = {
  getOverview(query: PerformanceIntelligenceQuery) {
    const params = new URLSearchParams({
      start_at: query.start_at,
      end_at: query.end_at,
      timezone: query.timezone,
    });
    if (query.team_id) params.set("team_id", query.team_id);
    if (query.agent_id) params.set("agent_id", query.agent_id);
    if (query.category_id) params.set("category_id", query.category_id);
    if (query.priority) params.set("priority", query.priority);
    return apiRequest<PerformanceIntelligenceResponse>(
      `/support/analytics/performance-intelligence?${params.toString()}`,
    );
  },
  getInsights(query: PerformanceIntelligenceQuery) {
    const params = new URLSearchParams({
      start_at: query.start_at,
      end_at: query.end_at,
      timezone: query.timezone,
    });
    if (query.team_id) params.set("team_id", query.team_id);
    if (query.agent_id) params.set("agent_id", query.agent_id);
    if (query.category_id) params.set("category_id", query.category_id);
    if (query.priority) params.set("priority", query.priority);
    return apiRequest<PerformanceInsightsResponse>(
      `/support/analytics/performance-insights?${params.toString()}`,
    );
  },
};

export interface PerformanceInsightsResponse {
  executive_summary: string;
  emerging_topics: {
    category_id: string;
    category_name: string;
    current_tickets: number;
    previous_tickets: number;
    change_percent: number | null;
    signal: "new" | "growing" | "spiking" | "stable" | "declining";
    explanation: string;
  }[];
  anomalies: {
    severity: "low" | "medium" | "high";
    title: string;
    evidence: string;
    recommendation: string;
  }[];
  capacity_recommendations: {
    team_id: string;
    team_name: string;
    active_agents: number;
    open_tickets: number;
    open_tickets_per_agent: number;
    load_level: "overloaded" | "balanced" | "underutilized" | "no_capacity_data";
    recommendation: string;
  }[];
  methodology_notes: string[];
  ai_model: string | null;
}
