import logging
from datetime import time
from uuid import UUID

from fastapi import HTTPException, status

from app.core.dependencies.support_auth import SupportUser
from app.core.supabase import get_supabase_user_client
from app.features.support.schemas.sla import (
    BusinessCalendarResponse,
    BusinessCalendarUpsertRequest,
    SLAPolicyResponse,
    SLAPolicyUpsertRequest,
    TeamBusinessCalendarRequest,
)

logger = logging.getLogger(__name__)


def _client(user: SupportUser):
    return get_supabase_user_client(user.access_token.get_secret_value())


def _rpc(client, name: str, params: dict):
    return client.schema("support").rpc(name, params).execute().data


def list_sla_configuration(user: SupportUser):
    try:
        client = _client(user)
        calendars = client.schema("support").table("business_calendars").select(
            "id,code,name,timezone,workdays,opens_at,closes_at"
        ).order("name").execute().data or []
        policies = client.schema("support").table("sla_policies").select(
            "id,name,priority,first_response_minutes,resolution_minutes,warning_percent,is_active"
        ).order("priority").execute().data or []
        team_calendars = client.schema("support").table("team_business_calendars").select(
            "team_id,calendar_id,team:teams!team_business_calendars_team_id_fkey(id,name)"
        ).execute().data or []
        return {
            "calendars": [BusinessCalendarResponse.model_validate(row) for row in calendars],
            "policies": [SLAPolicyResponse.model_validate(row) for row in policies],
            "team_calendars": team_calendars,
        }
    except Exception:
        logger.exception("Unable to retrieve SLA configuration.")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                            detail="Unable to retrieve SLA configuration.") from None


def upsert_business_calendar(user: SupportUser, payload: BusinessCalendarUpsertRequest):
    try:
        data = _rpc(_client(user), "admin_upsert_business_calendar", {
            "p_code": payload.code,
            "p_name": payload.name,
            "p_timezone": payload.timezone,
            "p_opens_at": payload.opens_at.isoformat(),
            "p_closes_at": payload.closes_at.isoformat(),
            "p_workdays": payload.workdays,
        })
        if not data:
            raise RuntimeError("Calendar RPC returned no row.")
        return BusinessCalendarResponse.model_validate(data)
    except Exception:
        logger.exception("Unable to save business calendar.")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                            detail="Unable to save business calendar.") from None


def set_team_business_calendar(user: SupportUser, team_id: UUID, payload: TeamBusinessCalendarRequest):
    try:
        data = _rpc(_client(user), "admin_set_team_business_calendar", {
            "p_team_id": str(team_id), "p_calendar_id": str(payload.calendar_id),
        })
        if not data:
            raise RuntimeError("Team calendar RPC returned no row.")
        return data
    except Exception:
        logger.exception("Unable to assign team business calendar.")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                            detail="Unable to assign team business calendar.") from None


def upsert_sla_policy(user: SupportUser, payload: SLAPolicyUpsertRequest):
    try:
        data = _rpc(_client(user), "admin_upsert_sla_policy", {
            "p_name": payload.name,
            "p_priority": payload.priority,
            "p_first_response_minutes": payload.first_response_minutes,
            "p_resolution_minutes": payload.resolution_minutes,
            "p_warning_percent": payload.warning_percent,
            "p_is_active": payload.is_active,
        })
        if not data:
            raise RuntimeError("SLA policy RPC returned no row.")
        return SLAPolicyResponse.model_validate(data)
    except Exception:
        logger.exception("Unable to save SLA policy.")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                            detail="Unable to save SLA policy.") from None
