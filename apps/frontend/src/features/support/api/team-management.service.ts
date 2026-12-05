import { apiRequest } from "@/lib/api/client";

export interface TeamAgent {
  id: string;
  full_name: string | null;
  role: "agent";
  is_active: boolean;
}
export interface ManagedTeam {
  id: string;
  name: string;
  is_active: boolean;
  members: TeamAgent[];
}
export interface TeamList { items: ManagedTeam[] }

export const teamManagementService = {
  list() {
    return apiRequest<TeamList>("/support/teams");
  },
  availableAgents() {
    return apiRequest<{ items: TeamAgent[] }>("/support/teams/agents/available");
  },
  create(name: string) {
    return apiRequest<ManagedTeam>("/support/teams", {
      method: "POST", body: JSON.stringify({ name }),
    });
  },
  update(teamId: string, name: string) {
    return apiRequest<ManagedTeam>(`/support/teams/${teamId}`, {
      method: "PATCH", body: JSON.stringify({ name }),
    });
  },
  setActive(teamId: string, is_active: boolean) {
    return apiRequest<ManagedTeam>(`/support/teams/${teamId}/status`, {
      method: "PATCH", body: JSON.stringify({ is_active }),
    });
  },
  addMember(teamId: string, profile_id: string) {
    return apiRequest<ManagedTeam>(`/support/teams/${teamId}/members`, {
      method: "POST", body: JSON.stringify({ profile_id }),
    });
  },
  removeMember(teamId: string, agentId: string) {
    return apiRequest<ManagedTeam>(`/support/teams/${teamId}/members/${agentId}`, {
      method: "DELETE",
    });
  },
};
