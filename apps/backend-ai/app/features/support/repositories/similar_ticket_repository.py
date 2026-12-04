from uuid import UUID

from supabase import Client


class SimilarTicketRepository:
    def __init__(self, client: Client):
        self.client = client

    def upsert_embedding(self, ticket_id: UUID, embedding: str, fingerprint: str):
        self.client.schema("support").rpc(
            "upsert_ticket_embedding",
            {
                "p_ticket_id": str(ticket_id),
                "p_embedding": embedding,
                "p_content_fingerprint": fingerprint,
            },
        ).execute()

    def get_fingerprints(self, ticket_ids: list[UUID]) -> dict[str, str]:
        if not ticket_ids:
            return {}
        response = self.client.schema("support").rpc(
            "get_ticket_embedding_fingerprints",
            {"p_ticket_ids": [str(ticket_id) for ticket_id in ticket_ids]},
        ).execute()
        return {
            str(row["ticket_id"]): str(row["content_fingerprint"])
            for row in (response.data or [])
        }

    def search(self, ticket_id: UUID, embedding: str, *, match_count: int = 5, threshold: float = 0.55):
        response = self.client.schema("support").rpc(
            "search_similar_tickets",
            {
                "p_source_ticket_id": str(ticket_id),
                "p_query_embedding": embedding,
                "p_match_count": match_count,
                "p_match_threshold": threshold,
            },
        ).execute()
        return response.data or []

    def record_review(self, ticket_id: UUID, similar_ticket_id: UUID, decision: str):
        response = self.client.schema("support").rpc(
            "record_ticket_duplicate_review",
            {
                "p_ticket_id": str(ticket_id),
                "p_similar_ticket_id": str(similar_ticket_id),
                "p_decision": decision,
            },
        ).execute()
        return response.data[0] if isinstance(response.data, list) and response.data else response.data


    def list_relationships(self, ticket_ids: list[UUID]) -> list[dict]:
        if not ticket_ids:
            return []
        response = self.client.schema("support").rpc(
            "get_ticket_duplicate_relationships",
            {"p_ticket_ids": [str(ticket_id) for ticket_id in ticket_ids]},
        ).execute()
        return response.data or []
