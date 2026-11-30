import logging
from uuid import UUID

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.core.dependencies.support_auth import SupportUser
from app.core.supabase import get_supabase_user_client
from app.features.support.repositories.team_repository import TeamRepository
from app.features.support.schemas.team import (
    TeamListResponse,
    TeamMemberResponse,
    TeamResponse,
)


logger = logging.getLogger(__name__)


def _get_repository(current_user: SupportUser) -> TeamRepository:
    client = get_supabase_user_client(
        current_user.access_token.get_secret_value()
    )
    return TeamRepository(client)


def _build_team(repository: TeamRepository, team: dict) -> TeamResponse:
    members = repository.list_team_members(UUID(team["id"]))
    return TeamResponse(
        **team,
        members=[
            TeamMemberResponse.model_validate(member)
            for member in members
        ],
    )


def list_support_teams(current_user: SupportUser) -> TeamListResponse:
    try:
        repository = _get_repository(current_user)
        teams = repository.list_teams()
        return TeamListResponse(
            items=[_build_team(repository, team) for team in teams]
        )
    except Exception:
        logger.exception("Failed to retrieve Support teams.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve teams at this time.",
        ) from None


def get_support_team(
    current_user: SupportUser,
    team_id: UUID,
) -> TeamResponse:
    try:
        repository = _get_repository(current_user)
        team = repository.get_team(team_id)
        if team is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Team not found.",
            )
        return _build_team(repository, team)
    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to retrieve Support team.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve team at this time.",
        ) from None


def add_support_team_member(
    current_user: SupportUser,
    team_id: UUID,
    profile_id: UUID,
) -> TeamResponse:
    try:
        repository = _get_repository(current_user)
        if repository.get_team(team_id) is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Team not found.",
            )
        repository.add_team_member(team_id, profile_id)
        team = repository.get_team(team_id)
        return _build_team(repository, team)
    except HTTPException:
        raise
    except APIError as exc:
        _raise_team_rpc_error(exc)
    except Exception:
        logger.exception("Failed to add Support team member.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to add team member at this time.",
        ) from None


def remove_support_team_member(
    current_user: SupportUser,
    team_id: UUID,
    profile_id: UUID,
) -> TeamResponse:
    try:
        repository = _get_repository(current_user)
        if repository.get_team(team_id) is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Team not found.",
            )
        repository.remove_team_member(team_id, profile_id)
        team = repository.get_team(team_id)
        return _build_team(repository, team)
    except HTTPException:
        raise
    except APIError as exc:
        _raise_team_rpc_error(exc)
    except Exception:
        logger.exception("Failed to remove Support team member.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to remove team member at this time.",
        ) from None


def _raise_team_rpc_error(exc: APIError) -> None:
    message = getattr(exc, "message", None)
    code = getattr(exc, "code", None)
    if not message and exc.args and isinstance(exc.args[0], dict):
        message = exc.args[0].get("message")
        code = exc.args[0].get("code")

    if code == "P0001":
        detail = message or "Team membership operation was rejected."
        status_code = (
            status.HTTP_404_NOT_FOUND
            if detail == "Team member not found."
            else status.HTTP_422_UNPROCESSABLE_ENTITY
        )
        raise HTTPException(status_code=status_code, detail=detail) from None

    logger.exception("Database error during Support team membership operation.")
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Unable to update team membership at this time.",
    ) from None
