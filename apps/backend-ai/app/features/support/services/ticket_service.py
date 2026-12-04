import logging
from uuid import UUID

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.core.supabase import get_supabase_user_client
from app.core.dependencies.support_auth import SupportUser

from app.features.support.repositories.ticket_repository import (
    TicketRepository,
)

from app.features.support.schemas.ticket import (
    AgentMessageCreateRequest,
    TicketDetailsResponse,
    TicketListResponse,
    TicketMessageResponse,
    TicketResponse,
    TicketUpdateRequest,
    TicketTransferRequest,
)


logger = logging.getLogger(__name__)


def _get_repository(current_user: SupportUser):
    supabase = get_supabase_user_client(
        current_user.access_token.get_secret_value()
    )

    return TicketRepository(supabase)


def list_support_tickets(
    current_user: SupportUser,
    *,
    status_filter: str | None = None,
    priority: str | None = None,
    team_id: UUID | None = None,
    assigned_agent_id: UUID | None = None,
    category_id: UUID | None = None,
    unassigned: bool = False,
    search: str | None = None,
    page: int = 1,
    page_size: int = 20,
    my_tickets: bool = False,
    sort_by: str = "created_at",
    sort_order: str = "desc",
) -> TicketListResponse:
    try:
        repository = _get_repository(current_user)

        if my_tickets:
            if assigned_agent_id is not None and assigned_agent_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="my_tickets cannot be combined with a different assigned_agent_id.",
                )
            assigned_agent_id = current_user.id

        response = repository.list_tickets(
            status=status_filter,
            priority=priority,
            team_id=team_id,
            assigned_agent_id=assigned_agent_id,
            category_id=category_id,
            unassigned=unassigned,
            search=search,
            page=page,
            page_size=page_size,
            sort_by=sort_by,
            sort_order=sort_order,
        )

        items = [
            TicketResponse.model_validate(ticket)
            for ticket in response.data
        ]

        return TicketListResponse(
            items=items,
            total=response.count or 0,
            page=page,
            page_size=page_size,
        )

    except HTTPException:
        raise

    except Exception:
        logger.exception("Failed to retrieve Support tickets.")

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve tickets at this time.",
        ) from None



def list_customer_ticket_history(
    current_user: SupportUser,
    ticket_id: UUID,
    *,
    page: int = 1,
    page_size: int = 10,
) -> TicketListResponse:
    """Return only customer tickets visible under the current agent's RLS scope."""
    try:
        repository = _get_repository(current_user)
        current_ticket = repository.get_ticket(ticket_id)
        if current_ticket is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Ticket not found.",
            )
        customer_id = UUID(current_ticket["customer"]["id"])
        response = repository.list_tickets(
            customer_id=customer_id,
            page=page,
            page_size=page_size,
            sort_by="updated_at",
            sort_order="desc",
        )
        return TicketListResponse(
            items=[TicketResponse.model_validate(ticket) for ticket in response.data],
            total=response.count or 0,
            page=page,
            page_size=page_size,
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to retrieve customer ticket history.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve customer ticket history.",
        ) from None


def list_support_ticket_categories(current_user: SupportUser):
    try:
        return [
            {"id": item["id"], "name": item["name"]}
            for item in _get_repository(current_user).list_categories()
        ]
    except Exception:
        logger.exception("Failed to retrieve ticket categories.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve ticket categories.",
        ) from None


def get_support_ticket_details(
    current_user: SupportUser,
    ticket_id: UUID,
) -> TicketDetailsResponse:
    try:
        repository = _get_repository(current_user)

        ticket = repository.get_ticket(ticket_id)

        if ticket is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Ticket not found.",
            )

        conversation = repository.get_conversation(ticket_id)

        messages = []

        if conversation:
            messages = repository.list_messages(
                UUID(conversation["id"])
            )

        assignment_history = (
            repository.list_assignment_history(ticket_id)
        )
        activity_events = repository.list_ticket_activity(ticket_id)

        return TicketDetailsResponse(
            **ticket,
            messages=messages,
            assignment_history=assignment_history,
            activity_events=activity_events,
        )

    except HTTPException:
        raise

    except Exception:
        logger.exception(
            "Failed to retrieve Support ticket details."
        )

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve ticket details at this time.",
        ) from None


def send_agent_message(
    current_user: SupportUser,
    ticket_id: UUID,
    payload: AgentMessageCreateRequest,
    *,
    is_internal: bool,
) -> TicketMessageResponse:
    content = payload.content.strip()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Message must contain non-whitespace characters.",
        )

    try:
        repository = _get_repository(current_user)

        # RLS-backed ticket lookup prevents agents from messaging tickets
        # outside their assignment/team scope.
        ticket = repository.get_ticket(ticket_id)
        if ticket is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Ticket not found.",
            )

        conversation = repository.get_conversation(ticket_id)
        if conversation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found.",
            )

        message = repository.create_message(
            conversation_id=UUID(conversation["id"]),
            sender_profile_id=current_user.id,
            content=content,
            is_internal=is_internal,
        )

        if message is None:
            raise RuntimeError("Message creation returned no data.")

        return TicketMessageResponse.model_validate(message)

    except HTTPException:
        raise

    except Exception:
        logger.exception("Failed to send Support ticket message.")

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to send message at this time.",
        ) from None


def update_support_ticket(
    current_user: SupportUser,
    ticket_id: UUID,
    payload: TicketUpdateRequest,
) -> TicketResponse:
    try:
        repository = _get_repository(current_user)
        current_ticket = repository.get_ticket(ticket_id)

        if current_ticket is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Ticket not found.",
            )

        fields = payload.model_dump(exclude_unset=True)

        # PostgREST's JSON payload must contain serializable scalar values.
        # Pydantic keeps UUID instances in model_dump(), so normalize them
        # before passing the update dictionary to the Supabase client.
        fields = {
            key: str(value) if isinstance(value, UUID) else value
            for key, value in fields.items()
        }

        category_id = fields.get("category_id")
        if category_id is not None and not repository.category_exists(
            category_id
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid ticket category.",
            )

        # Agent validity and team membership are checked inside the
        # SECURITY DEFINER assignment RPC, where RLS cannot hide valid rows.
        # Assignment changes must go through the database RPC so that
        # membership is revalidated and assignment history is written atomically.
        assignment_requested = "assigned_agent_id" in fields
        agent_id = fields.pop("assigned_agent_id", None)

        if assignment_requested:
            repository.assign_ticket_agent(
                ticket_id,
                UUID(agent_id) if agent_id is not None else None,
            )

        if fields:
            updated = repository.update_ticket(ticket_id, fields)
            if updated is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Ticket not found or you do not have permission to update it.",
                )
        else:
            updated = repository.get_ticket(ticket_id)

        if updated is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Ticket not found or you do not have permission to update it.",
            )

        return TicketResponse.model_validate(updated)

    except HTTPException:
        raise

    except APIError as exc:
        # PostgreSQL raises P0001 for expected business-rule rejections
        # from SECURITY DEFINER RPCs. Translate the assignment validation
        # error into a client-facing 422 instead of an opaque 503.
        error_message = getattr(exc, "message", None)
        if not error_message and exc.args:
            raw_error = exc.args[0]
            if isinstance(raw_error, dict):
                error_message = raw_error.get("message")
        if error_message == "Assigned agent must be active and belong to the ticket team.":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Assigned agent must be active and belong to the ticket team.",
            ) from None
        logger.exception("Database error while updating Support ticket.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to update ticket at this time.",
        ) from None

    except Exception:
        logger.exception("Failed to update Support ticket.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to update ticket at this time.",
        ) from None



def transfer_support_ticket(
    current_user: SupportUser,
    ticket_id: UUID,
    payload: TicketTransferRequest,
) -> TicketResponse:
    try:
        repository = _get_repository(current_user)
        current_ticket = repository.get_ticket(ticket_id)

        if current_ticket is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Ticket not found.",
            )

        repository.transfer_ticket(
            ticket_id,
            payload.destination_team_id,
            payload.reason.strip(),
        )

        updated = repository.get_ticket(ticket_id)
        if updated is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Ticket not found after transfer.",
            )

        return TicketResponse.model_validate(updated)

    except HTTPException:
        raise

    except APIError as exc:
        error_message = getattr(exc, "message", None)
        error_code = getattr(exc, "code", None)
        if not error_message and exc.args and isinstance(exc.args[0], dict):
            error_message = exc.args[0].get("message")
            error_code = exc.args[0].get("code")

        if error_code == "P0001":
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=error_message or "Ticket transfer was rejected.",
            ) from None

        logger.exception("Database error while transferring Support ticket.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to transfer ticket at this time.",
        ) from None

    except Exception:
        logger.exception("Failed to transfer Support ticket.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to transfer ticket at this time.",
        ) from None
