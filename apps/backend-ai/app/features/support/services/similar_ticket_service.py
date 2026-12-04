import hashlib
import logging
from uuid import UUID

from fastapi import HTTPException, status

from app.core.dependencies.support_auth import SupportUser
from app.core.providers.exceptions import ProviderError
from app.core.providers.jina_embeddings import JinaEmbeddingProvider
from app.core.supabase import get_supabase_user_client
from app.features.support.repositories.similar_ticket_repository import SimilarTicketRepository
from app.features.support.repositories.ticket_repository import TicketRepository
from app.features.support.schemas.similar_tickets import (
    DuplicateReviewRequest,
    DuplicateReviewResponse,
    SimilarTicketAnalysisResponse,
    SimilarTicketItem,
)

logger = logging.getLogger(__name__)
MAX_CONTEXT_MESSAGES = 30


def _format_ticket_context(ticket: dict, messages: list[dict]) -> str:
    public_messages = [
        message for message in messages
        if not message.get("is_internal")
    ][-MAX_CONTEXT_MESSAGES:]
    parts = [f"Subject: {ticket.get('subject', '')}"]
    parts.extend(
        f"{message.get('sender_type', 'unknown')}: {message.get('content', '')}"
        for message in public_messages
    )
    return "\n".join(parts)[:12000]


def _vector_literal(values: list[float]) -> str:
    if len(values) != 1024 or any(not isinstance(value, (int, float)) for value in values):
        raise ValueError("Embedding must contain exactly 1024 numeric dimensions.")
    return "[" + ",".join(f"{float(value):.8f}" for value in values) + "]"


def _confidence(similarity: float) -> str:
    if similarity >= 0.82:
        return "high"
    if similarity >= 0.68:
        return "medium"
    return "low"


async def analyze_similar_tickets(
    current_user: SupportUser,
    ticket_id: UUID,
) -> SimilarTicketAnalysisResponse:
    if current_user.access_token is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    client = get_supabase_user_client(current_user.access_token.get_secret_value())
    ticket_repo = TicketRepository(client)
    similar_repo = SimilarTicketRepository(client)
    ticket = ticket_repo.get_ticket(ticket_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found.")
    conversation = ticket_repo.get_conversation(ticket_id)
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    messages = ticket_repo.list_messages(UUID(conversation["id"]))
    context = _format_ticket_context(ticket, messages)
    if len(context.strip()) < 12:
        raise HTTPException(status_code=422, detail="Ticket has insufficient public conversation content.")

    try:
        vector = _vector_literal(await JinaEmbeddingProvider().embed_query(context))
        fingerprint = hashlib.sha256(context.encode("utf-8")).hexdigest()
        similar_repo.upsert_embedding(ticket_id, vector, fingerprint)
        rows = similar_repo.search(ticket_id, vector, match_count=5, threshold=0.55)
        items = []
        for row in rows:
            similarity = max(0.0, min(1.0, float(row.get("similarity") or 0)))
            # Similarity is a semantic signal, not a calibrated duplicate probability.
            # Keep duplicate probability conservative and explicitly label its confidence.
            duplicate_probability = max(0.0, min(0.95, (similarity - 0.45) / 0.55))
            items.append(SimilarTicketItem(
                ticket_id=UUID(row["ticket_id"]),
                ticket_number=int(row["ticket_number"]),
                subject=str(row["subject"]),
                status=str(row["status"]),
                priority=str(row["priority"]),
                team_name=row.get("team_name"),
                similarity=similarity,
                duplicate_probability=duplicate_probability,
                confidence=_confidence(similarity),
                rationale=(
                    "High semantic overlap in the ticket subject and customer-visible conversation."
                    if similarity >= 0.68 else
                    "Some semantic overlap was found; review the conversation before deciding."
                ),
                created_at=row["created_at"],
            ))
        return SimilarTicketAnalysisResponse(
            source_ticket_id=ticket_id,
            items=items,
            indexed=True,
            model=JinaEmbeddingProvider.MODEL,
        )
    except HTTPException:
        raise
    except (ValueError, KeyError, TypeError):
        logger.exception("Similar-ticket analysis returned invalid data.")
        raise HTTPException(status_code=502, detail="Unable to process similar-ticket analysis.") from None
    except ProviderError:
        logger.exception("Embedding provider failed during similar-ticket analysis.")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Similar-ticket analysis is temporarily unavailable.") from None
    except Exception:
        logger.exception("Similar-ticket analysis failed.")
        raise HTTPException(status_code=503, detail="Unable to analyze similar tickets at this time.") from None


def review_duplicate_ticket(
    current_user: SupportUser,
    ticket_id: UUID,
    payload: DuplicateReviewRequest,
) -> DuplicateReviewResponse:
    if current_user.access_token is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    client = get_supabase_user_client(current_user.access_token.get_secret_value())
    repository = SimilarTicketRepository(client)
    try:
        row = repository.record_review(ticket_id, payload.similar_ticket_id, payload.decision)
        return DuplicateReviewResponse.model_validate(row)
    except Exception:
        logger.exception("Duplicate-ticket review failed.")
        raise HTTPException(status_code=404, detail="Tickets are unavailable or not accessible for review.") from None
