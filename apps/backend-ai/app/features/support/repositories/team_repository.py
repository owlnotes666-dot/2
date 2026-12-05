from uuid import UUID

from supabase import Client


class TeamRepository:
    def __init__(self, client: Client):
        self.client = client

    def list_teams(self):
        response = (
            self.client.schema("support")
            .table("teams")
            .select("id, name, is_active")
            .order("name")
            .execute()
        )
        return response.data or []

    def get_team(self, team_id: UUID):
        response = (
            self.client.schema("support")
            .table("teams")
            .select("id, name, is_active")
            .eq("id", str(team_id))
            .limit(1)
            .execute()
        )
        return response.data[0] if response.data else None

    def list_team_members(self, team_id: UUID):
        response = (
            self.client.schema("support")
            .table("team_members")
            .select("profile_id")
            .eq("team_id", str(team_id))
            .execute()
        )
        profile_ids = [row["profile_id"] for row in (response.data or [])]
        if not profile_ids:
            return []
        profiles = (
            self.client.schema("support")
            .table("profiles")
            .select("id, full_name, role, is_active")
            .in_("id", profile_ids)
            .order("full_name")
            .execute()
        )
        return [p for p in (profiles.data or []) if p.get("role") == "agent"]

    def list_available_agents(self):
        response = (
            self.client.schema("support")
            .table("profiles")
            .select("id, full_name, role, is_active")
            .eq("role", "agent")
            .eq("is_active", True)
            .order("full_name")
            .execute()
        )
        return response.data or []

    def create_team(self, name: str):
        return self.client.schema("support").rpc(
            "create_team", {"p_name": name}
        ).execute()

    def update_team(self, team_id: UUID, name: str):
        return self.client.schema("support").rpc(
            "update_team", {"p_team_id": str(team_id), "p_name": name}
        ).execute()

    def set_team_active(self, team_id: UUID, is_active: bool):
        return self.client.schema("support").rpc(
            "set_team_active",
            {"p_team_id": str(team_id), "p_is_active": is_active},
        ).execute()

    def add_team_member(self, team_id: UUID, profile_id: UUID) -> None:
        self.client.schema("support").rpc(
            "add_team_member",
            {"p_team_id": str(team_id), "p_profile_id": str(profile_id)},
        ).execute()

    def remove_team_member(self, team_id: UUID, profile_id: UUID) -> None:
        self.client.schema("support").rpc(
            "remove_team_member",
            {"p_team_id": str(team_id), "p_profile_id": str(profile_id)},
        ).execute()
