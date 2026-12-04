import { apiRequest } from "@/lib/api/client";

export type TicketStatus = "open" | "in_progress" | "pending" | "resolved" | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";

export interface Ticket {
  id: string;
  ticket_number: number;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  source: string;
  created_at: string;
  updated_at: string;
  assigned_agent_id: string | null;
  customer: { id: string; full_name: string; email: string };
  team: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
}
export interface TicketMessage {
  id: string;
  sender_type: "customer" | "agent" | "system";
  sender_profile_id: string | null;
  customer_id: string | null;
  content: string;
  is_internal: boolean;
  created_at: string;
}
export interface TicketAssignment {
  id: string;
  from_team_id: string | null;
  to_team_id: string;
  from_agent_id: string | null;
  to_agent_id: string | null;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
  from_team: { id: string; name: string } | null;
  to_team: { id: string; name: string } | null;
}
export interface TicketDetails extends Ticket {
  messages: TicketMessage[];
  assignment_history: TicketAssignment[];
  activity_events: TicketActivityEvent[];
}
export interface TicketActivityEvent {
  id: string;
  event_type: string;
  actor_user_id: string | null;
  actor_label: string;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  created_at: string;
}
export interface TicketDuplicateRelationship {
  ticket_id: string;
  relationship: "duplicate_of" | "has_duplicate";
  related_ticket_id: string;
  related_ticket_number: number;
  related_subject: string;
  reviewed_at: string;
}
export interface TicketDuplicateRelationships {
  items: TicketDuplicateRelationship[];
}

export interface TicketList {
  items: Ticket[];
  total: number;
  page: number;
  page_size: number;
}
export interface SupportTeam {
  id: string;
  name: string;
  members: { id: string; full_name: string | null; role: "agent"; is_active: boolean }[];
}
export interface SupportProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: "admin" | "agent";
  is_active: boolean;
}

export interface TicketFilters {
  view: "mine" | "team";
  status?: TicketStatus | "";
  priority?: TicketPriority | "";
  team_id?: string;
  category_id?: string;
  assigned_agent_id?: string;
  unassigned?: boolean;
  search?: string;
  sort_by?: "created_at" | "updated_at" | "ticket_number";
  sort_order?: "asc" | "desc";
  page?: number;
  page_size?: number;
}

export const inboxService = {
  listTickets(filters: TicketFilters) {
    const params = new URLSearchParams({
      page: String(filters.page ?? 1),
      page_size: String(filters.page_size ?? 20),
      sort_by: filters.sort_by ?? "updated_at",
      sort_order: filters.sort_order ?? "desc",
    });
    if (filters.view === "mine") params.set("my_tickets", "true");
    if (filters.status) params.set("status", filters.status);
    if (filters.priority) params.set("priority", filters.priority);
    if (filters.team_id) params.set("team_id", filters.team_id);
    if (filters.category_id) params.set("category_id", filters.category_id);
    if (filters.unassigned) params.set("unassigned", "true");
    if (filters.assigned_agent_id) params.set("assigned_agent_id", filters.assigned_agent_id);
    if (filters.search?.trim()) params.set("search", filters.search.trim());
    return apiRequest<TicketList>(`/support/tickets?${params.toString()}`);
  },
  getDuplicateRelationships(ticketIds: string[]) {
    const params = new URLSearchParams();
    ticketIds.forEach((id) => params.append("ticket_ids", id));
    return apiRequest<TicketDuplicateRelationships>(`/support/tickets/duplicate-relationships?${params.toString()}`);
  },
  getTicket(id: string) {
    return apiRequest<TicketDetails>(`/support/tickets/${id}`);
  },
  getTeams() {
    return apiRequest<{ items: SupportTeam[] }>("/support/teams");
  },
  getCategories() {
    return apiRequest<{ id: string; name: string }[]>("/support/ticket-categories");
  },
  getCustomerHistory(ticketId: string) {
    return apiRequest<TicketList>(`/support/tickets/${ticketId}/customer-history?page=1&page_size=10`);
  },
  getProfile() {
    return apiRequest<SupportProfile>("/support/me");
  },
  updateTicket(id: string, fields: { status?: TicketStatus; priority?: TicketPriority; category_id?: string | null; assigned_agent_id?: string | null }) {
    return apiRequest<Ticket>(`/support/tickets/${id}`, {
      method: "PATCH",
      body: JSON.stringify(fields),
    });
  },
  sendMessage(id: string, content: string, internal = false) {
    return apiRequest<TicketMessage>(
      `/support/tickets/${id}/${internal ? "internal-notes" : "messages"}`,
      { method: "POST", body: JSON.stringify({ content }) },
    );
  },
  transferTicket(id: string, destination_team_id: string, reason: string) {
    return apiRequest<Ticket>(`/support/tickets/${id}/transfer`, {
      method: "POST",
      body: JSON.stringify({ destination_team_id, reason }),
    });
  },
};


export type SLAMonitoringStatus = "on_track" | "at_risk" | "breached" | "completed";
export interface TicketSLASummary {
  ticket_id: string;
  calendar_id: string;
  policy_id: string;
  first_response_due_at: string | null;
  resolution_due_at: string;
  first_responded_at: string | null;
  resolved_at: string | null;
  first_response_remaining_minutes: number | null;
  resolution_remaining_minutes: number | null;
  first_response_consumed_percent: number | null;
  resolution_consumed_percent: number;
  first_response_status: SLAMonitoringStatus | null;
  resolution_status: SLAMonitoringStatus;
}

export interface SLABusinessCalendar {
  id: string;
  code: string;
  name: string;
  timezone: string;
  workdays: number[];
  opens_at: string;
  closes_at: string;
}
export interface SLAPolicy {
  id: string;
  name: string;
  priority: TicketPriority;
  first_response_minutes: number;
  resolution_minutes: number;
  warning_percent: number;
  is_active: boolean;
}
export interface SLAConfiguration {
  calendars: SLABusinessCalendar[];
  policies: SLAPolicy[];
  team_calendars: { team_id: string; calendar_id: string; team?: { id: string; name: string } }[];
  holidays: { id: string; calendar_id: string; holiday_date: string; name: string; is_working_day: boolean }[];
}

export const slaService = {
  getDashboard() {
    return apiRequest<SLADashboardMetrics>("/support/sla/dashboard");
  },
  getTicketSLA(ticketId: string) {
    return apiRequest<TicketSLASummary | null>(`/support/tickets/${ticketId}/sla`);
  },
  getInboxSummaries(ticketIds: string[]) {
    return apiRequest<TicketSLASummary[]>("/support/sla/inbox-summaries", {
      method: "POST", body: JSON.stringify({ ticket_ids: ticketIds }),
    });
  },
  getConfiguration() {
    return apiRequest<SLAConfiguration>("/support/sla/configuration");
  },
  saveCalendar(payload: Omit<SLABusinessCalendar, "id">) {
    return apiRequest<SLABusinessCalendar>("/support/sla/calendars", {
      method: "PUT", body: JSON.stringify(payload),
    });
  },
  assignTeamCalendar(teamId: string, calendarId: string) {
    return apiRequest("/support/sla/teams/" + teamId + "/calendar", {
      method: "PUT", body: JSON.stringify({ calendar_id: calendarId }),
    });
  },
  savePolicy(payload: Omit<SLAPolicy, "id">) {
    return apiRequest<SLAPolicy>("/support/sla/policies", {
      method: "PUT", body: JSON.stringify(payload),
    });
  },
  saveHoliday(payload: { calendar_id: string; holiday_date: string; name: string; is_working_day: boolean }) {
    return apiRequest("/support/sla/holidays", {
      method: "PUT", body: JSON.stringify(payload),
    });
  },
};

export interface SLATeamPerformance {
  team_id: string | null;
  team_name: string | null;
  active_tickets: number;
  breached_tickets: number;
  at_risk_tickets: number;
  first_response_compliance_percent: number | null;
  resolution_compliance_percent: number | null;
}

export interface SLADashboardMetrics {
  team_performance: SLATeamPerformance[];
  total_active: number;
  breached_tickets: number;
  at_risk_tickets: number;
  first_response_completed: number;
  average_first_response_minutes: number | null;
  resolved_tickets: number;
  average_resolution_minutes: number | null;
  first_response_compliance_percent: number | null;
  resolution_compliance_percent: number | null;
}
