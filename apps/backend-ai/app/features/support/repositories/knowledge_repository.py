from uuid import UUID

from supabase import Client


ARTICLE_FIELDS = """
    id,
    author_id,
    title,
    slug,
    content,
    category,
    status,
    created_at,
    updated_at
"""


class KnowledgeRepository:
    def __init__(self, client: Client):
        self.client = client

    def list_articles(
        self,
        *,
        status: str | None = None,
        category: str | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
        sort_by: str = "updated_at",
        sort_order: str = "desc",
    ):
        query = (
            self.client.schema("support")
            .table("knowledge_articles")
            .select(ARTICLE_FIELDS, count="exact")
        )
        if status:
            query = query.eq("status", status)
        if category:
            query = query.eq("category", category)
        if search:
            # Keep PostgREST filter grammar out of the user-supplied term.
            safe_search = "".join(
                char for char in search
                if char.isalnum() or char.isspace() or char in "-_"
            ).strip()
            if safe_search:
                pattern = f"%{safe_search}%"
                query = query.or_(
                    f"title.ilike.{pattern},content.ilike.{pattern}"
                )
        start = (page - 1) * page_size
        end = start + page_size - 1
        return (
            query.order(sort_by, desc=(sort_order == "desc"))
            .range(start, end)
            .execute()
        )

    def get_article(self, article_id: UUID):
        response = (
            self.client.schema("support")
            .table("knowledge_articles")
            .select(ARTICLE_FIELDS)
            .eq("id", str(article_id))
            .limit(1)
            .execute()
        )
        return response.data[0] if response.data else None

    def create_article(self, fields: dict):
        response = (
            self.client.schema("support")
            .table("knowledge_articles")
            .insert(fields)
            .select(ARTICLE_FIELDS)
            .execute()
        )
        return response.data[0] if response.data else None

    def update_article(self, article_id: UUID, fields: dict):
        response = (
            self.client.schema("support")
            .table("knowledge_articles")
            .update(fields)
            .eq("id", str(article_id))
            .select(ARTICLE_FIELDS)
            .execute()
        )
        return response.data[0] if response.data else None

    def set_article_status(self, article_id: UUID, target_status: str):
        response = (
            self.client.schema("support")
            .rpc(
                "set_knowledge_article_status",
                {
                    "p_article_id": str(article_id),
                    "p_status": target_status,
                },
            )
            .execute()
        )
        if isinstance(response.data, list):
            return response.data[0] if response.data else None
        return response.data
