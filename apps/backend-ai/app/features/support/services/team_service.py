import logging
from uuid import UUID

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.core.dependencies.support_auth import SupportUser
from app.core.supabase import get_supabase_user_client
from app.features.support.repositories.team_repository import TeamRepository
from app.features.support.schemas.team import (
    TeamAgentListResponse,
    TeamListResponse,
    TeamMemberResponse,
    TeamResponse,
)


logger = logging.getLogger(__name__)


def _get_repository(current_user: SupportUser) -> TeamRepository:
    client = get_supabase_user_client(current_user.access_token.get_secret_value())
    return TeamRepository(client)


def _build_team(repository: TeamRepository, team: dict) -> TeamResponse:
    members = repository.list_team_members(UUID(str(team["id"])))
    return TeamResponse(
        **team,
        members=[TeamMemberResponse.model_validate(member) for member in members],
    )


def _raise_team_rpc_error(exc: APIError) -> None:
    message = getattr(exc, "message", None)
    code = getattr(exc, "code", None)
    if not message and exc.args and isinstance(exc.args[0], dict):
        message = exc.args[0].get("message")
        code = exc.args[0].get("code")
    if code == "P0001":
        detail = message or "Team operation was rejected."
        status_code = status.HTTP_404_NOT_FOUND if detail == "Team not found." else status.HTTP_422_UNPROCESSABLE_ENTITY
        raise HTTPException(status_code=status_code, detail=detail) from None
    logger.exception("Database error during Support team operation.")
    raise HTTPException(status_code=503, detail="Unable to update team at this time.") from None


def list_support_teams(current_user: SupportUser) -> TeamListResponse:
    try:
        repository = _get_repository(current_user)
        teams = repository.list_teams()
        return TeamListResponse(items=[_build_team(repository, team) for team in teams])
    except Exception:
        logger.exception("Failed to retrieve Support teams.")
        raise HTTPException(status_code=503, detail="Unable to retrieve teams at this time.") from None


def get_support_team(current_user: SupportUser, team_id: UUID) -> TeamResponse:
    try:
        repository = _get_repository(current_user)
        team = repository.get_team(team_id)
        if team is None:
            raise HTTPException(status_code=404, detail="Team not found.")
        return _build_team(repository, team)
    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to retrieve Support team.")
        raise HTTPException(status_code=503, detail="Unable to retrieve team at this time.") from None


def list_support_team_agents(current_user: SupportUser) -> TeamAgentListResponse:
    try:
        agents = _get_repository(current_user).list_available_agents()
        return TeamAgentListResponse(items=[TeamMemberResponse.model_validate(a) for a in agents])
    except Exception:
        logger.exception("Failed to retrieve available Support agents.")
        raise HTTPException(status_code=503, detail="Unable to retrieve agents at this time.") from None


def create_support_team(current_user: SupportUser, name: str) -> TeamResponse:
    try:
        repository = _get_repository(current_user)
        response = repository.create_team(name.strip())
        team = response.data
        if isinstance(team, list):
            team = team[0] if team else None
        if not team:
            raise HTTPException(status_code=503, detail="Team was created but could not be loaded.")
        return _build_team(repository, team)
    except HTTPException:
        raise
    except APIError as exc:
        _raise_team_rpc_error(exc)
    except Exception:
        logger.exception("Failed to create Support team.")
        raise HTTPException(status_code=503, detail="Unable to create team at this time.") from None


def update_support_team(current_user: SupportUser, team_id: UUID, name: str) -> TeamResponse:
    try:
        repository = _get_repository(current_user)
        response = repository.update_team(team_id, name.strip())
        team = response.data
        if isinstance(team, list):
            team = team[0] if team else None
        if not team:
            raise HTTPException(status_code=404, detail="Team not found.")
        return _build_team(repository, team)
    except HTTPException:
        raise
    except APIError as exc:
        _raise_team_rpc_error(exc)
    except Exception:
        logger.exception("Failed to update Support team.")
        raise HTTPException(status_code=503, detail="Unable to update team at this time.") from None


def set_support_team_active(current_user: SupportUser, team_id: UUID, is_active: bool) -> TeamResponse:
    try:
        repository = _get_repository(current_user)
        response = repository.set_team_active(team_id, is_active)
        team = response.data
        if isinstance(team, list):
            team = team[0] if team else None
        if not team:
            raise HTTPException(status_code=404, detail="Team not found.")
        return _build_team(repository, team)
    except HTTPException:
        raise
    except APIError as exc:
        _raise_team_rpc_error(exc)
    except Exception:
        logger.exception("Failed to change Support team status.")
        raise HTTPException(status_code=503, detail="Unable to change team status at this time.") from None


def add_support_team_member(current_user: SupportUser, team_id: UUID, profile_id: UUID) -> TeamResponse:
    try:
        repository = _get_repository(current_user)
        team = repository.get_team(team_id)
        if team is None:
            raise HTTPException(status_code=404, detail="Team not found.")
        repository.add_team_member(team_id, profile_id)
        return _build_team(repository, repository.get_team(team_id))
    except HTTPException:
        raise
    except APIError as exc:
        _raise_team_rpc_error(exc)
    except Exception:
        logger.exception("Failed to add Support team member.")
        raise HTTPException(status_code=503, detail="Unable to add team member at this time.") from None


def remove_support_team_member(current_user: SupportUser, team_id: UUID, profile_id: UUID) -> TeamResponse:
    try:
        repository = _get_repository(current_user)
        if repository.get_team(team_id) is None:
            raise HTTPException(status_code=404, detail="Team not found.")
        repository.remove_team_member(team_id, profile_id)
        return _build_team(repository, repository.get_team(team_id))
    except HTTPException:
        raise
    except APIError as exc:
        _raise_team_rpc_error(exc)
    except Exception:
        logger.exception("Failed to remove Support team member.")
        raise HTTPException(status_code=503, detail="Unable to remove team member at this time.") from None
