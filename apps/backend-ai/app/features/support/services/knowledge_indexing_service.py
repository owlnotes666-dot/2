import logging
import re
from uuid import UUID

from fastapi import HTTPException, status

from app.core.dependencies.support_auth import SupportUser
from app.core.providers.jina_embeddings import JinaEmbeddingProvider
from app.core.supabase import get_supabase_user_client
from app.features.support.repositories.copilot_repository import CopilotRepository
from app.features.support.repositories.knowledge_repository import KnowledgeRepository


logger = logging.getLogger(__name__)
CHUNK_SIZE = 1200
CHUNK_OVERLAP = 160


def _repositories(current_user: SupportUser):
    if current_user.access_token is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    client = get_supabase_user_client(current_user.access_token.get_secret_value())
    return KnowledgeRepository(client), CopilotRepository(client)


def _split_text(text: str) -> list[str]:
    normalized = re.sub(r"\s+", " ", text).strip()
    if not normalized:
        return []
    chunks = []
    start = 0
    while start < len(normalized):
        end = min(start + CHUNK_SIZE, len(normalized))
        if end < len(normalized):
            boundary = normalized.rfind(" ", start + CHUNK_SIZE // 2, end)
            if boundary > start:
                end = boundary
        chunk = normalized[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(normalized):
            break
        start = max(end - CHUNK_OVERLAP, start + 1)
    return chunks


def _format_vector(values: list[float]) -> str:
    if len(values) != 1024:
        raise ValueError("Jina embedding must contain exactly 1024 dimensions.")
    return "[" + ",".join(f"{float(value):.8f}" for value in values) + "]"


async def _index_article(article: dict, copilot_repo: CopilotRepository, provider: JinaEmbeddingProvider):
    article_id = UUID(article["id"])
    expected = _split_text(
        f"{article['title']}\nCategory: {article.get('category') or 'General'}\n{article['content']}"
    )
    existing = [
        row for row in copilot_repo.list_chunks(article_id)
        if row.get("embedding") is not None
    ]
    existing.sort(key=lambda row: row.get("chunk_index", 0))
    if len(existing) == len(expected) and [
        row.get("content") for row in existing
    ] == expected:
        return False, len(expected)

    vectors = await provider.embed_documents(expected)
    payload = [
        {
            "chunk_index": index,
            "content": chunk,
            "embedding": _format_vector(vectors[index]),
        }
        for index, chunk in enumerate(expected)
    ]
    copilot_repo.replace_article_chunks(article_id, payload)
    return True, len(payload)


async def index_published_article(current_user: SupportUser, article_id: UUID) -> dict:
    knowledge_repo, copilot_repo = _repositories(current_user)
    article = knowledge_repo.get_article(article_id)
    if article is None:
        raise HTTPException(status_code=404, detail="Knowledge article not found.")
    if article.get("status") != "published":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only published articles can be indexed.",
        )
    try:
        changed, chunks = await _index_article(
            article, copilot_repo, JinaEmbeddingProvider()
        )
        return {"articles_scanned": 1, "articles_indexed": int(changed), "chunks_indexed": chunks}
    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to index published knowledge article %s.", article_id)
        raise HTTPException(
            status_code=503,
            detail="Unable to index the published knowledge article.",
        ) from None


async def backfill_published_articles(current_user: SupportUser) -> dict:
    knowledge_repo, copilot_repo = _repositories(current_user)
    try:
        provider = JinaEmbeddingProvider()
        page = 1
        scanned = indexed = chunks_indexed = 0
        while page <= 10:
            result = knowledge_repo.list_articles(
                status="published",
                page=page,
                page_size=100,
                sort_by="updated_at",
                sort_order="desc",
            )
            articles = result.data or []
            if not articles:
                break
            for article in articles:
                changed, chunk_count = await _index_article(article, copilot_repo, provider)
                scanned += 1
                indexed += int(changed)
                chunks_indexed += chunk_count
            if len(articles) < 100:
                break
            page += 1
        return {
            "articles_scanned": scanned,
            "articles_indexed": indexed,
            "chunks_indexed": chunks_indexed,
        }
    except Exception:
        logger.exception("Failed to backfill published knowledge article embeddings.")
        raise HTTPException(
            status_code=503,
            detail="Unable to backfill the published Knowledge Base index.",
        ) from None
