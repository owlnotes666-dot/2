import { apiRequest } from "@/lib/api/client";

export interface DashboardOverviewQuery {
  start_at: string;
  end_at: string;
  timezone: string;
}
export interface DashboardTicket {
  id: string;
  ticket_number: number;
  subject: string;
  status: string;
  priority: string;
  created_at: string;
  updated_at: string;
  assigned_agent_id: string | null;
  team: { id: string; name: string } | null;
  customer: { id: string; full_name: string | null } | null;
}
export interface DashboardActivity {
  id: string;
  ticket_id: string;
  event_type: string;
  actor_label: string;
  created_at: string;
  new_value: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  ticket: DashboardTicket | null;
}
export interface DashboardOverview {
  role: "admin" | "agent";
  generated_at: string;
  period: { start_at: string; end_at: string; timezone: string };
  metrics: Record<string, number | null>;
  sla: {
    breached_tickets: number;
    at_risk_tickets: number;
    first_response_compliance_percent?: number | null;
    resolution_compliance_percent?: number | null;
    sample_size?: number;
    truncated?: boolean;
  } | null;
  team_performance: {
    team_id: string | null;
    team_name: string | null;
    active_tickets: number;
    breached_tickets: number;
    at_risk_tickets: number;
    first_response_compliance_percent: number | null;
    resolution_compliance_percent: number | null;
  }[];
  daily: { date: string; created: number; currently_resolved: number }[];
  recent_tickets: DashboardTicket[];
  recent_activity: DashboardActivity[];
}
export interface DashboardNotifications {
  items: {
    id: string;
    ticket_id: string | null;
    notification_type: string;
    title: string;
    body: string;
    metadata: Record<string, unknown>;
    is_read: boolean;
    created_at: string;
  }[];
  total: number;
  unread_count: number;
  page: number;
  page_size: number;
}
export const dashboardService = {
  getOverview(query: DashboardOverviewQuery) {
    const params = new URLSearchParams({
      start_at: query.start_at,
      end_at: query.end_at,
      timezone: query.timezone,
    });
    return apiRequest<DashboardOverview>("/support/dashboard/overview?" + params.toString());
  },
  getNotifications() {
    return apiRequest<DashboardNotifications>("/support/notifications?page=1&page_size=5");
  },
};
