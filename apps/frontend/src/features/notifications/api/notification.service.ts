import { apiRequest } from "@/lib/api/client";

export interface NotificationItem {
  id: string;
  recipient_user_id: string;
  ticket_id: string | null;
  notification_type: string;
  title: string;
  body: string | null;
  metadata: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface NotificationList {
  items: NotificationItem[];
  total: number;
  unread_count: number;
  page: number;
  page_size: number;
}

export const notificationQueryKeys = {
  all: ["notifications"] as const,
  list: (scope: "support" | "customer") => [...notificationQueryKeys.all, scope] as const,
};

export const notificationService = {
  list(scope: "support" | "customer") {
    return apiRequest<NotificationList>(`/${scope}/notifications?page=1&page_size=20`);
  },
  markRead(scope: "support" | "customer", id: string) {
    return apiRequest<{ success: boolean }>(`/${scope}/notifications/${id}/read`, { method: "PATCH" });
  },
  markAllRead(scope: "support" | "customer") {
    return apiRequest<{ updated_count: number }>(`/${scope}/notifications/read-all`, { method: "POST" });
  },
};
