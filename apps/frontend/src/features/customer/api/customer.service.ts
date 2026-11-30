import { apiRequest } from "@/lib/api/client";

export type CustomerTicketStatus = "open" | "in_progress" | "pending" | "resolved" | "closed";
export type CustomerTicketPriority = "low" | "normal" | "high" | "urgent";

export interface CustomerProfile {
  id: string;
  full_name: string;
  email: string;
}
export interface CustomerTicket {
  id: string;
  ticket_number: number;
  subject: string;
  status: CustomerTicketStatus;
  priority: CustomerTicketPriority;
  created_at: string;
  updated_at: string;
}
export interface CustomerMessage {
  id: string;
  sender_type: "customer" | "agent" | "system";
  content: string;
  created_at: string;
}
export interface CustomerTicketDetails extends CustomerTicket {
  messages: CustomerMessage[];
}
interface TicketListResponse {
  items: CustomerTicket[];
  total: number;
  page: number;
  page_size: number;
}
interface CreateTicketResponse {
  ticket_id: string;
  ticket_number: number;
  conversation_id: string;
  message_id: string;
}

export const customerQueryKeys = {
  all: ["customer"] as const,
  profile: () => [...customerQueryKeys.all, "profile"] as const,
  tickets: () => [...customerQueryKeys.all, "tickets"] as const,
  ticketList: (status: CustomerTicketStatus | "") =>
    [...customerQueryKeys.tickets(), "list", status] as const,
  ticket: (id: string) => [...customerQueryKeys.tickets(), "detail", id] as const,
};

export const customerService = {
  getProfile: () => apiRequest<CustomerProfile>("/customer/me"),
  listTickets: (status?: CustomerTicketStatus | "") => {
    const params = new URLSearchParams({ page: "1", page_size: "100" });
    if (status) params.set("status", status);
    return apiRequest<TicketListResponse>(`/customer/tickets?${params.toString()}`);
  },
  getTicket: (id: string) => apiRequest<CustomerTicketDetails>(`/customer/tickets/${id}`),
  createTicket: (subject: string, message: string) =>
    apiRequest<CreateTicketResponse>("/customer/tickets", {
      method: "POST",
      body: JSON.stringify({ subject, message }),
    }),
  sendMessage: (id: string, content: string) =>
    apiRequest<CustomerMessage>(`/customer/tickets/${id}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),
};
