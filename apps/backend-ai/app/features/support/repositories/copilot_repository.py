from uuid import UUID

from supabase import Client


class CopilotRepository:
    def __init__(self, client: Client):
        self.client = client

    def list_teams(self):
        return self.client.schema("support").table("teams").select("id,name").order("name").execute().data

    def list_categories(self):
        return self.client.schema("support").table("ticket_categories").select("id,name").order("name").execute().data

    def list_chunks(self, article_id: UUID):
        return self.client.schema("support").table("article_chunks").select(
            "id,article_id,chunk_index,content,embedding"
        ).eq("article_id", str(article_id)).order("chunk_index").execute().data

    def replace_article_chunks(self, article_id: UUID, chunks: list[dict]):
        return self.client.schema("support").rpc(
            "replace_published_article_chunks",
            {"p_article_id": str(article_id), "p_chunks": chunks},
        ).execute().data

    def search_chunks(self, embedding: str, *, match_count: int = 5, match_threshold: float = 0.2):
        return self.client.schema("support").rpc(
            "search_knowledge_chunks",
            {
                "p_query_embedding": embedding,
                "p_match_count": match_count,
                "p_match_threshold": match_threshold,
            },
        ).execute().data or []

    def list_suggestions(self, ticket_id: UUID):
        return self.client.schema("support").table("ai_suggestions").select(
            "id,ticket_id,message_id,suggestion,status,created_at"
        ).eq("ticket_id", str(ticket_id)).order("created_at", desc=True).execute().data

    def create_suggestion(self, ticket_id: UUID, suggestion: str):
        response = self.client.schema("support").rpc(
            "create_ai_suggestion",
            {"p_ticket_id": str(ticket_id), "p_suggestion": suggestion},
        ).execute()
        return response.data[0] if isinstance(response.data, list) and response.data else response.data

    def update_suggestion(self, suggestion_id: UUID, *, suggestion: str | None, target_status: str | None):
        response = self.client.schema("support").rpc(
            "update_ai_suggestion",
            {
                "p_suggestion_id": str(suggestion_id),
                "p_suggestion": suggestion,
                "p_status": target_status,
            },
        ).execute()
        return response.data[0] if isinstance(response.data, list) and response.data else response.data
