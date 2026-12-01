import logging
import re
import unicodedata
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.core.supabase import get_supabase_user_client
from app.features.support.repositories.knowledge_repository import KnowledgeRepository
from app.features.support.services.knowledge_indexing_service import index_published_article, backfill_published_articles
from app.features.support.schemas.knowledge import (
    ArticleCreateRequest,
    ArticleListResponse,
    ArticleResponse,
    ArticleStatusUpdateResponse,
    ArticleUpdateRequest,
    PublicArticleListResponse,
    PublicArticleResponse,
)


logger = logging.getLogger(__name__)


def _repository(current_user) -> KnowledgeRepository:
    if current_user.access_token is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    client = get_supabase_user_client(
        current_user.access_token.get_secret_value()
    )
    return KnowledgeRepository(client)


def _slugify(title: str, article_id: UUID) -> str:
    normalized = unicodedata.normalize("NFKD", title)
    ascii_title = normalized.encode("ascii", "ignore").decode("ascii").lower()
    base = re.sub(r"[^a-z0-9]+", "-", ascii_title).strip("-") or "article"
    return f"{base[:80]}-{str(article_id)[:8]}"


def _handle_api_error(exc: APIError, *, operation: str):
    code = getattr(exc, "code", None)
    message = getattr(exc, "message", None)
    if not message and exc.args and isinstance(exc.args[0], dict):
        message = exc.args[0].get("message")
        code = exc.args[0].get("code")
    if code == "23505":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An article with this slug already exists.",
        ) from None
    if code == "P0001":
        detail = message or "Article operation was rejected."
        status_code = (
            status.HTTP_404_NOT_FOUND
            if detail == "Knowledge article not found."
            else status.HTTP_403_FORBIDDEN
        )
        raise HTTPException(status_code=status_code, detail=detail) from None
    logger.exception("Database error during knowledge article %s.", operation)
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Unable to complete the knowledge article operation.",
    ) from None


def list_knowledge_articles(
    current_user,
    *,
    status_filter: str | None = None,
    category: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 20,
    sort_by: str = "updated_at",
    sort_order: str = "desc",
) -> ArticleListResponse:
    try:
        result = _repository(current_user).list_articles(
            status=status_filter,
            category=category,
            search=search,
            page=page,
            page_size=page_size,
            sort_by=sort_by,
            sort_order=sort_order,
        )
        return ArticleListResponse(
            items=[ArticleResponse.model_validate(row) for row in result.data],
            total=result.count or 0,
            page=page,
            page_size=page_size,
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to list knowledge articles.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve knowledge articles.",
        ) from None


def search_knowledge_articles(
    current_user,
    *,
    search: str,
    category: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> ArticleListResponse:
    return list_knowledge_articles(
        current_user,
        status_filter="published",
        search=search,
        category=category,
        page=page,
        page_size=page_size,
    )


def get_knowledge_article(current_user, article_id: UUID) -> ArticleResponse:
    try:
        article = _repository(current_user).get_article(article_id)
        if article is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Knowledge article not found.",
            )
        return ArticleResponse.model_validate(article)
    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to retrieve knowledge article.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve knowledge article.",
        ) from None


def create_knowledge_article(current_user, payload: ArticleCreateRequest) -> ArticleResponse:
    title = payload.title.strip()
    content = payload.content.strip()
    if not title or not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Title and content cannot be empty.",
        )
    article_id = uuid4()
    fields = {
        "id": str(article_id),
        "author_id": str(current_user.id),
        "title": title,
        "slug": _slugify(title, article_id),
        "content": content,
        "category": payload.category.strip() if payload.category else None,
        "status": "draft",
    }
    try:
        article = _repository(current_user).create_article(fields)
        if article is None:
            raise RuntimeError("Article creation returned no data.")
        return ArticleResponse.model_validate(article)
    except HTTPException:
        raise
    except APIError as exc:
        _handle_api_error(exc, operation="creation")
    except Exception:
        logger.exception("Failed to create knowledge article.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to create knowledge article.",
        ) from None


async def update_knowledge_article(
    current_user,
    article_id: UUID,
    payload: ArticleUpdateRequest,
) -> ArticleResponse:
    try:
        repository = _repository(current_user)
        existing = repository.get_article(article_id)
        if existing is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Knowledge article not found.",
            )
        fields = payload.model_dump(exclude_unset=True)
        if "title" in fields:
            fields["slug"] = _slugify(fields["title"], article_id)
        if "category" in fields and fields["category"] is not None:
            fields["category"] = fields["category"].strip() or None
        if "content" in fields:
            fields["content"] = fields["content"].strip()
        updated = repository.update_article(article_id, fields)
        if updated is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only draft articles can be edited by agents. Admin access is required for published or archived articles.",
            )
        if existing.get("status") == "published" and any(
            key in fields for key in ("title", "content", "category")
        ):
            await index_published_article(current_user, article_id)
        return ArticleResponse.model_validate(updated)
    except HTTPException:
        raise
    except APIError as exc:
        _handle_api_error(exc, operation="update")
    except Exception:
        logger.exception("Failed to update knowledge article.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to update knowledge article.",
        ) from None


def _set_status(current_user, article_id: UUID, target_status: str):
    try:
        article = _repository(current_user).set_article_status(
            article_id, target_status
        )
        if article is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Knowledge article not found.",
            )
        return ArticleStatusUpdateResponse(
            id=article["id"],
            status=article["status"],
            updated_at=article["updated_at"],
        )
    except HTTPException:
        raise
    except APIError as exc:
        _handle_api_error(exc, operation="status update")
    except Exception:
        logger.exception("Failed to update knowledge article status.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to update article status.",
        ) from None


async def publish_knowledge_article(current_user, article_id: UUID):
    result = _set_status(current_user, article_id, "published")
    await index_published_article(current_user, article_id)
    return result


def archive_knowledge_article(current_user, article_id: UUID):
    return _set_status(current_user, article_id, "archived")


def keep_knowledge_article_draft(current_user, article_id: UUID):
    return _set_status(current_user, article_id, "draft")


def list_public_knowledge_articles(
    current_user,
    *,
    category: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> PublicArticleListResponse:
    try:
        result = _repository(current_user).list_articles(
            status="published",
            category=category,
            search=search,
            page=page,
            page_size=page_size,
            sort_by="updated_at",
            sort_order="desc",
        )
        return PublicArticleListResponse(
            items=[
                PublicArticleResponse.model_validate(row)
                for row in result.data
            ],
            total=result.count or 0,
            page=page,
            page_size=page_size,
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to list public knowledge articles.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve knowledge articles.",
        ) from None


def get_public_knowledge_article(current_user, article_id: UUID) -> PublicArticleResponse:
    try:
        article = _repository(current_user).get_article(article_id)
        if article is None or article.get("status") != "published":
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Knowledge article not found.",
            )
        return PublicArticleResponse.model_validate(article)
    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to retrieve public knowledge article.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve knowledge article.",
        ) from None



async def reindex_published_knowledge_articles(current_user):
    return await backfill_published_articles(current_user)
