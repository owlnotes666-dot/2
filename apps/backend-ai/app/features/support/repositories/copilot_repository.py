from uuid import UUID

from supabase import Client


class CopilotRepository:
    def __init__(self, client: Client):
        self.client = client

    def list_teams(self):
        response = (
            self.client.schema("support")
            .table("teams")
            .select("id,name")
            .order("name")
            .execute()
        )
        return response.data

    def list_categories(self):
        response = (
            self.client.schema("support")
            .table("ticket_categories")
            .select("id,name")
            .order("name")
            .execute()
        )
        return response.data

    def list_chunks(self, article_id: UUID):
        response = (
            self.client.schema("support")
            .table("article_chunks")
            .select("id,article_id,chunk_index,content,embedding")
            .eq("article_id", str(article_id))
            .order("chunk_index")
            .execute()
        )
        return response.data

    def insert_chunks(self, rows: list[dict]):
        response = (
            self.client.schema("support")
            .table("article_chunks")
            .insert(rows)
            .execute()
        )
        return response.data

    def update_chunk_embedding(self, chunk_id: UUID, embedding: str):
        response = (
            self.client.schema("support")
            .table("article_chunks")
            .update({"embedding": embedding})
            .eq("id", str(chunk_id))
            .execute()
        )
        return response.data

    def search_chunks(
        self,
        embedding: str,
        *,
        match_count: int = 5,
        match_threshold: float = 0.2,
    ):
        response = self.client.schema("support").rpc(
            "search_knowledge_chunks",
            {
                "p_query_embedding": embedding,
                "p_match_count": match_count,
                "p_match_threshold": match_threshold,
            },
        ).execute()
        return response.data or []

    def list_suggestions(self, ticket_id: UUID):
        response = (
            self.client.schema("support")
            .table("ai_suggestions")
            .select("id,ticket_id,message_id,suggestion,status,created_at")
            .eq("ticket_id", str(ticket_id))
            .order("created_at", desc=True)
            .execute()
        )
        return response.data

    def create_suggestion(self, ticket_id: UUID, suggestion: str):
        response = self.client.schema("support").rpc(
            "create_ai_suggestion",
            {
                "p_ticket_id": str(ticket_id),
                "p_suggestion": suggestion,
            },
        ).execute()
        if isinstance(response.data, list):
            return response.data[0] if response.data else None
        return response.data

    def update_suggestion(
        self,
        suggestion_id: UUID,
        *,
        suggestion: str | None,
        target_status: str | None,
    ):
        response = self.client.schema("support").rpc(
            "update_ai_suggestion",
            {
                "p_suggestion_id": str(suggestion_id),
                "p_suggestion": suggestion,
                "p_status": target_status,
            },
        ).execute()
        if isinstance(response.data, list):
            return response.data[0] if response.data else None
        return response.data
