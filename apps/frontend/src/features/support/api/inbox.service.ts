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
