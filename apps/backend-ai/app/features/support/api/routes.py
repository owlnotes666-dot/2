from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.dependencies.support_auth import (
    SupportUser,
    get_current_support_user,
)

from app.features.support.schemas.auth import (
    SupportProfileResponse,
)

from app.features.support.schemas.ticket import (
    TicketDetailsResponse,
    TicketListResponse,
    TicketResponse,
    TicketUpdateRequest,
    TicketTransferRequest,
)

from app.features.support.services.ticket_service import (
    get_support_ticket_details,
    list_support_tickets,
    update_support_ticket,
    transfer_support_ticket,
)


router = APIRouter(
    prefix="/support",
    tags=["Support"],
)


@router.get(
    "/me",
    response_model=SupportProfileResponse,
)
def get_support_profile(
    current_user: SupportUser = Depends(get_current_support_user),
):
    return SupportProfileResponse(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        is_active=current_user.is_active,
    )


@router.get(
    "/tickets",
    response_model=TicketListResponse,
)
def get_support_tickets(
    current_user: SupportUser = Depends(get_current_support_user),
    status_filter: Annotated[
        str | None,
        Query(alias="status"),
    ] = None,
    priority: str | None = None,
    team_id: UUID | None = None,
    assigned_agent_id: UUID | None = None,
    search: Annotated[
        str | None,
        Query(min_length=1, max_length=100),
    ] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    my_tickets: bool = False,
    sort_by: Literal["created_at", "updated_at", "ticket_number"] = "created_at",
    sort_order: Literal["asc", "desc"] = "desc",
):
    return list_support_tickets(
        current_user,
        status_filter=status_filter,
        priority=priority,
        team_id=team_id,
        assigned_agent_id=assigned_agent_id,
        search=search,
        page=page,
        page_size=page_size,
        my_tickets=my_tickets,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.get(
    "/tickets/{ticket_id}",
    response_model=TicketDetailsResponse,
)
def get_support_ticket(
    ticket_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return get_support_ticket_details(
        current_user,
        ticket_id,
    )


@router.patch(
    "/tickets/{ticket_id}",
    response_model=TicketResponse,
)
def patch_support_ticket(
    ticket_id: UUID,
    payload: TicketUpdateRequest,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return update_support_ticket(
        current_user,
        ticket_id,
        payload,
    )



@router.post(
    "/tickets/{ticket_id}/transfer",
    response_model=TicketResponse,
)
def post_support_ticket_transfer(
    ticket_id: UUID,
    payload: TicketTransferRequest,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return transfer_support_ticket(
        current_user,
        ticket_id,
        payload,
    )
