import { apiRequest } from "@/lib/api/client";

export type AnalyticsPriority = "low" | "normal" | "high" | "urgent";

export interface SupportAnalyticsQuery {
  start_at: string;
  end_at: string;
  timezone: string;
  team_id?: string;
  agent_id?: string;
  category_id?: string;
  priority?: AnalyticsPriority;
}

export interface SupportAnalyticsResponse {
  period: { start_at: string; end_at: string; timezone: string };
  tickets: {
    created: number;
    open_current: number;
    closed_current: number;
    resolved_current: number;
    currently_breached: number;
  };
  response: {
    first_responded: number;
    average_resolution_minutes: number | null;
    average_first_response_minutes: number | null;
  };
  sla: {
    resolution_met: number;
    first_response_met: number;
    resolution_completed: number;
    first_response_completed: number;
    resolution_compliance_percent: number | null;
    first_response_compliance_percent: number | null;
  };
  daily: { date: string; created: number; currently_resolved: number }[];
}

export const analyticsService = {
  getOverview(query: SupportAnalyticsQuery) {
    const params = new URLSearchParams({
      start_at: query.start_at,
      end_at: query.end_at,
      timezone: query.timezone,
    });
    if (query.team_id) params.set("team_id", query.team_id);
    if (query.agent_id) params.set("agent_id", query.agent_id);
    if (query.category_id) params.set("category_id", query.category_id);
    if (query.priority) params.set("priority", query.priority);
    return apiRequest<SupportAnalyticsResponse>(`/support/analytics/overview?${params.toString()}`);
  },
};
