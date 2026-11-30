from uuid import UUID

from supabase import Client


class TeamRepository:
    def __init__(self, client: Client):
        self.client = client

    def list_teams(self):
        response = (
            self.client.schema("support")
            .table("teams")
            .select("id, name, is_default_intake, created_at")
            .order("name")
            .execute()
        )
        return response.data

    def get_team(self, team_id: UUID):
        response = (
            self.client.schema("support")
            .table("teams")
            .select("id, name, is_default_intake, created_at")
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
        profile_ids = [row["profile_id"] for row in response.data]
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
        return [
            profile for profile in profiles.data
            if profile.get("role") == "agent"
        ]

    def add_team_member(self, team_id: UUID, profile_id: UUID) -> None:
        self.client.schema("support").rpc(
            "add_team_member",
            {
                "p_team_id": str(team_id),
                "p_profile_id": str(profile_id),
            },
        ).execute()

    def remove_team_member(self, team_id: UUID, profile_id: UUID) -> None:
        self.client.schema("support").rpc(
            "remove_team_member",
            {
                "p_team_id": str(team_id),
                "p_profile_id": str(profile_id),
            },
        ).execute()
