from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status

from app.core.dependencies.support_auth import (
    SupportUser,
    get_current_support_admin,
    get_current_support_user,
)
from app.core.rate_limit import limiter

from app.features.support.schemas.auth import (
    SupportProfileResponse,
)

from app.features.support.schemas.team import (
    TeamListResponse,
    TeamMemberCreateRequest,
    TeamResponse,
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

from app.features.support.services.team_service import (
    add_support_team_member,
    get_support_team,
    list_support_teams,
    remove_support_team_member,
)

from app.features.support.services.ticket_service import (
    get_support_ticket_details,
    list_support_tickets,
    send_agent_message,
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
    "/teams",
    response_model=TeamListResponse,
)
def get_support_teams(
    current_user: SupportUser = Depends(get_current_support_user),
):
    return list_support_teams(current_user)


@router.get(
    "/teams/{team_id}",
    response_model=TeamResponse,
)
def get_support_team_details(
    team_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return get_support_team(current_user, team_id)


@router.post(
    "/teams/{team_id}/members",
    response_model=TeamResponse,
)
def post_support_team_member(
    team_id: UUID,
    payload: TeamMemberCreateRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return add_support_team_member(current_user, team_id, payload.profile_id)


@router.delete(
    "/teams/{team_id}/members/{agent_id}",
    response_model=TeamResponse,
)
def delete_support_team_member(
    team_id: UUID,
    agent_id: UUID,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return remove_support_team_member(current_user, team_id, agent_id)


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


@router.post(
    "/tickets/{ticket_id}/messages",
    response_model=TicketMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("10/minute")
def post_agent_message(
    request: Request,
    ticket_id: UUID,
    payload: AgentMessageCreateRequest,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return send_agent_message(
        current_user,
        ticket_id,
        payload,
        is_internal=False,
    )


@router.post(
    "/tickets/{ticket_id}/internal-notes",
    response_model=TicketMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("10/minute")
def post_agent_internal_note(
    request: Request,
    ticket_id: UUID,
    payload: AgentMessageCreateRequest,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return send_agent_message(
        current_user,
        ticket_id,
        payload,
        is_internal=True,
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
