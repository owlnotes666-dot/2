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

_HEADING_PATTERNS = (
    re.compile(r"^#{1,6}\s+.+$"),
    re.compile(r"^\d+(?:\.\d+)*[.)]?\s+.{2,120}$"),
    re.compile(r"^.{2,100}:$"),
)
_SENTENCE_BOUNDARY = re.compile(r"(?<=[.!?])\s+(?=[\w\"'(“])")


def _repositories(current_user: SupportUser):
    if current_user.access_token is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    client = get_supabase_user_client(current_user.access_token.get_secret_value())
    return KnowledgeRepository(client), CopilotRepository(client)


def _is_heading(paragraph: str) -> bool:
    value = paragraph.strip()
    if not value or len(value) > 140 or "\n" in value:
        return False
    return any(pattern.match(value) for pattern in _HEADING_PATTERNS)


def _split_long_text(text: str, limit: int = CHUNK_SIZE) -> list[str]:
    """Split oversized text at sentence and then whitespace boundaries, never mid-word."""
    sentences = [part.strip() for part in _SENTENCE_BOUNDARY.split(text) if part.strip()]
    pieces: list[str] = []
    for sentence in sentences:
        if len(sentence) <= limit:
            pieces.append(sentence)
            continue

        remaining = sentence
        while len(remaining) > limit:
            boundary = remaining.rfind(" ", 0, limit + 1)
            if boundary <= 0:
                # A single unbroken token cannot be kept under the target size without
                # corrupting it, so preserve the token intact.
                boundary = remaining.find(" ")
                if boundary < 0:
                    break
            pieces.append(remaining[:boundary].strip())
            remaining = remaining[boundary:].strip()
        if remaining:
            pieces.append(remaining)
    return pieces


def _tail_overlap(units: list[str], limit: int = CHUNK_OVERLAP) -> list[str]:
    """Return a word-safe suffix of prior content for semantic continuity."""
    selected: list[str] = []
    total = 0
    for unit in reversed(units):
        separator = 2 if selected else 0
        available = limit - total - separator
        if available <= 0:
            break
        if len(unit) <= available:
            selected.insert(0, unit)
            total += len(unit) + separator
            continue
        # Begin the suffix at the next word boundary after the overlap window.
        start = max(0, len(unit) - available)
        boundary = unit.find(" ", start)
        if boundary >= 0:
            tail = unit[boundary + 1 :]
            if tail:
                selected.insert(0, tail)
        break
    return selected


def _split_section(heading: str | None, paragraphs: list[str]) -> list[str]:
    prefix = heading.strip() if heading else ""
    content_limit = max(1, CHUNK_SIZE - len(prefix) - (2 if prefix else 0))
    units: list[str] = []
    for paragraph in paragraphs:
        if len(paragraph) <= content_limit:
            units.append(paragraph)
        else:
            units.extend(_split_long_text(paragraph, content_limit))

    if not units:
        return []

    chunks: list[str] = []
    current: list[str] = []
    current_length = len(prefix)

    for unit in units:
        addition = len(unit) + (2 if current else 0)
        if current and current_length + addition > CHUNK_SIZE:
            body = "\n\n".join(current)
            chunks.append(f"{prefix}\n\n{body}".strip() if prefix else body)
            current = _tail_overlap(current)
            current_length = len(prefix) + sum(len(item) for item in current) + max(0, len(current) - 1) * 2

        addition = len(unit) + (2 if current else 0)
        if current_length + addition > CHUNK_SIZE and current:
            body = "\n\n".join(current)
            chunks.append(f"{prefix}\n\n{body}".strip() if prefix else body)
            current = []
            current_length = len(prefix)

        current.append(unit)
        current_length += addition

    if current:
        body = "\n\n".join(current)
        chunks.append(f"{prefix}\n\n{body}".strip() if prefix else body)

    return chunks


def _split_text(text: str) -> list[str]:
    """Chunk article text while retaining paragraph, sentence, and heading boundaries."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n").strip()
    if not normalized:
        return []

    paragraphs = [
        re.sub(r"[ \t]+", " ", paragraph).strip()
        for paragraph in re.split(r"\n\s*\n", normalized)
        if paragraph.strip()
    ]

    sections: list[tuple[str | None, list[str]]] = []
    active_heading: str | None = None
    active_paragraphs: list[str] = []

    def flush_section():
        nonlocal active_paragraphs
        if active_heading is not None or active_paragraphs:
            sections.append((active_heading, active_paragraphs))
        active_paragraphs = []

    for paragraph in paragraphs:
        # Also recognize a heading on its own line when source text has single newlines.
        lines = [line.strip() for line in paragraph.splitlines() if line.strip()]
        if len(lines) > 1:
            for line in lines:
                if _is_heading(line):
                    flush_section()
                    active_heading = line
                else:
                    active_paragraphs.append(line)
            continue

        if _is_heading(paragraph):
            flush_section()
            active_heading = paragraph
        else:
            active_paragraphs.append(paragraph)

    flush_section()

    chunks: list[str] = []
    for heading, section_paragraphs in sections:
        chunks.extend(_split_section(heading, section_paragraphs))
    return chunks


def _format_vector(values: list[float]) -> str:
    if len(values) != 1024:
        raise ValueError("Jina embedding must contain exactly 1024 dimensions.")
    return "[" + ",".join(f"{float(value):.8f}" for value in values) + "]"


async def _index_article(article: dict, copilot_repo: CopilotRepository, provider: JinaEmbeddingProvider):
    article_id = UUID(article["id"])
    expected = _split_text(
        f"{article['title']}\n\nCategory: {article.get('category') or 'General'}\n\n{article['content']}"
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
