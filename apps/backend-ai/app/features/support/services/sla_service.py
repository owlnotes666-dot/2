import logging
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from uuid import UUID

from fastapi import HTTPException, status

from app.core.dependencies.support_auth import SupportUser
from app.core.supabase import get_supabase_user_client
from app.features.support.services.business_hours import (
    BusinessCalendar,
    business_minutes_between,
    default_holidays,
)
from app.features.support.schemas.sla import (
    BusinessCalendarResponse,
    BusinessCalendarUpsertRequest,
    SLAPolicyResponse,
    SLAPolicyUpsertRequest,
    TeamBusinessCalendarRequest,
    BusinessCalendarHolidayUpsertRequest,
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
        ZoneInfo(payload.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        raise HTTPException(status_code=422, detail="Timezone must be a valid IANA timezone.") from None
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



def _sla_metric(start_at: datetime, due_at: datetime, completed_at: datetime | None,
                target_minutes: int, warning_percent: int, calendar: BusinessCalendar,
                now: datetime) -> tuple[str, int | None, float]:
    elapsed = business_minutes_between(start_at, min(completed_at or now, due_at), calendar)
    consumed = round(min(100.0, max(0.0, elapsed / max(target_minutes, 1) * 100)), 1)
    if completed_at is not None:
        if completed_at > due_at:
            return "breached", 0, 100.0
        return "completed", 0, consumed
    if now >= due_at:
        return "breached", 0, 100.0
    remaining = business_minutes_between(now, due_at, calendar)
    state = "at_risk" if consumed >= warning_percent else "on_track"
    return state, remaining, consumed


def get_ticket_sla_summary(user: SupportUser, ticket_id: UUID):
    from fastapi import HTTPException
    from app.features.support.schemas.sla import TicketSLASummary

    try:
        client = _client(user)
        ticket = client.schema("support").table("tickets").select(
            "id,created_at,status"
        ).eq("id", str(ticket_id)).limit(1).execute().data
        if not ticket:
            raise HTTPException(status_code=404, detail="Ticket not found.")
        row = client.schema("support").table("ticket_sla").select(
            "ticket_id,calendar_id,policy_id,first_response_due_at,resolution_due_at,"
            "first_responded_at,resolved_at,resolution_started_at,created_at,"
            "calendar:business_calendars!ticket_sla_calendar_id_fkey(code,timezone,opens_at,closes_at,workdays),"
            "policy:sla_policies!ticket_sla_policy_id_fkey(first_response_minutes,resolution_minutes,warning_percent)"
        ).eq("ticket_id", str(ticket_id)).limit(1).execute().data
        if not row:
            return None
        row = row[0]
        calendar_row = row["calendar"]
        policy = row["policy"]
        zone = ZoneInfo(calendar_row["timezone"])
        start_at = datetime.fromisoformat(row["created_at"].replace("Z", "+00:00"))
        now = datetime.now(timezone.utc)
        start_date = (start_at.astimezone(zone).date() - timedelta(days=1)).isoformat()
        end_date = (max(now, datetime.fromisoformat(row["resolution_due_at"].replace("Z", "+00:00"))).astimezone(zone).date() + timedelta(days=2)).isoformat()
        holiday_rows = client.schema("support").table("business_calendar_holidays").select(
            "holiday_date,is_working_day"
        ).eq("calendar_id", row["calendar_id"]).gte("holiday_date", start_date).lte(
            "holiday_date", end_date
        ).execute().data or []
        configured_holidays = {
            date.fromisoformat(item["holiday_date"]): item
            for item in holiday_rows
        }
        # National holidays are defaults, not hard-coded exclusions: admins
        # can override any date through the calendar holiday editor.
        default_dates: set[date] = set()
        if calendar_row["code"] in {"europe", "usa"}:
            deadline_year = datetime.fromisoformat(
                row["resolution_due_at"].replace("Z", "+00:00")
            ).astimezone(zone).year
            for year in range(start_at.astimezone(zone).year, deadline_year + 1):
                default_dates.update(default_holidays(calendar_row["code"], year))
        holidays = frozenset(
            (default_dates - {
                day for day, item in configured_holidays.items()
                if item["is_working_day"]
            }) | {
                day for day, item in configured_holidays.items()
                if not item["is_working_day"]
            }
        )
        working_overrides = frozenset(
            day for day, item in configured_holidays.items()
            if item["is_working_day"]
        )
        calendar = BusinessCalendar(
            code=calendar_row["code"], timezone=calendar_row["timezone"],
            opens_at=time.fromisoformat(calendar_row["opens_at"]),
            closes_at=time.fromisoformat(calendar_row["closes_at"]),
            workdays=frozenset(calendar_row["workdays"]),
            holidays=holidays, working_day_overrides=working_overrides,
        )
        first_due = datetime.fromisoformat(row["first_response_due_at"].replace("Z", "+00:00")) if row["first_response_due_at"] else None
        resolution_due = datetime.fromisoformat(row["resolution_due_at"].replace("Z", "+00:00"))
        first_completed = datetime.fromisoformat(row["first_responded_at"].replace("Z", "+00:00")) if row["first_responded_at"] else None
        resolved = datetime.fromisoformat(row["resolved_at"].replace("Z", "+00:00")) if row["resolved_at"] else None
        first_status = first_remaining = first_consumed = None
        if first_due is not None:
            first_status, first_remaining, first_consumed = _sla_metric(
                start_at, first_due, first_completed,
                policy["first_response_minutes"], policy["warning_percent"], calendar, now
            )
        resolution_started = datetime.fromisoformat(row["resolution_started_at"].replace("Z", "+00:00"))
        resolution_status, resolution_remaining, resolution_consumed = _sla_metric(
            resolution_started, resolution_due, resolved,
            policy["resolution_minutes"], policy["warning_percent"], calendar, now
        )
        return TicketSLASummary(
            ticket_id=ticket_id, calendar_id=row["calendar_id"], policy_id=row["policy_id"],
            first_response_due_at=first_due, resolution_due_at=resolution_due,
            first_responded_at=first_completed, resolved_at=resolved,
            first_response_remaining_minutes=first_remaining,
            resolution_remaining_minutes=resolution_remaining,
            first_response_consumed_percent=first_consumed,
            resolution_consumed_percent=resolution_consumed,
            first_response_status=first_status, resolution_status=resolution_status,
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unable to calculate ticket SLA summary.")
        raise HTTPException(status_code=503, detail="Unable to retrieve ticket SLA.") from None


def upsert_business_calendar_holiday(user: SupportUser, payload: BusinessCalendarHolidayUpsertRequest):
    try:
        data = _rpc(_client(user), "admin_upsert_business_calendar_holiday", {
            "p_calendar_id": str(payload.calendar_id),
            "p_holiday_date": payload.holiday_date.isoformat(),
            "p_name": payload.name,
            "p_is_working_day": payload.is_working_day,
        })
        if not data:
            raise RuntimeError("Holiday RPC returned no row.")
        return data
    except Exception:
        logger.exception("Unable to save business calendar holiday.")
        raise HTTPException(status_code=503, detail="Unable to save business calendar holiday.") from None


def get_sla_dashboard_metrics(user: SupportUser):
    """Return admin-only SLA dashboard aggregates from the secured database RPC."""
    try:
        data = _rpc(_client(user), "get_sla_dashboard_metrics", {})
        if not isinstance(data, dict):
            raise RuntimeError("SLA dashboard RPC returned an invalid payload.")

        # Dashboard averages must use business-time semantics, not elapsed
        # wall-clock minutes across nights and weekends.
        client = _client(user)
        rows = []
        page_size = 500
        offset = 0
        while True:
            page_rows = client.schema("support").table("ticket_sla").select(
                "created_at,first_responded_at,resolution_started_at,resolved_at,calendar_id,"
                "calendar:business_calendars!ticket_sla_calendar_id_fkey(code,timezone,opens_at,closes_at,workdays)"
            ).order("created_at").range(offset, offset + page_size - 1).execute().data or []
            rows.extend(page_rows)
            if len(page_rows) < page_size:
                break
            offset += page_size
        calendar_ids = list({row["calendar_id"] for row in rows})
        holiday_rows = []
        if calendar_ids:
            holiday_rows = client.schema("support").table("business_calendar_holidays").select(
                "calendar_id,holiday_date,is_working_day"
            ).in_("calendar_id", calendar_ids).execute().data or []
        holidays_by_calendar: dict[str, dict[date, dict]] = {}
        for item in holiday_rows:
            holidays_by_calendar.setdefault(item["calendar_id"], {})[
                date.fromisoformat(item["holiday_date"])
            ] = item

        first_response_minutes: list[int] = []
        resolution_minutes: list[int] = []
        now = datetime.now(timezone.utc)
        for row in rows:
            calendar_row = row["calendar"]
            zone = ZoneInfo(calendar_row["timezone"])
            configured = holidays_by_calendar.get(row["calendar_id"], {})
            start_at = datetime.fromisoformat(row["created_at"].replace("Z", "+00:00"))
            end_reference = datetime.fromisoformat(
                (row.get("resolved_at") or row.get("first_responded_at") or row["created_at"]).replace("Z", "+00:00")
            )
            default_dates: set[date] = set()
            if calendar_row["code"] in {"europe", "usa"}:
                last_year = max(now, end_reference).astimezone(zone).year
                for year in range(start_at.astimezone(zone).year, last_year + 1):
                    default_dates.update(default_holidays(calendar_row["code"], year))
            holidays = frozenset(
                (default_dates - {day for day, item in configured.items() if item["is_working_day"]})
                | {day for day, item in configured.items() if not item["is_working_day"]}
            )
            calendar = BusinessCalendar(
                code=calendar_row["code"], timezone=calendar_row["timezone"],
                opens_at=time.fromisoformat(calendar_row["opens_at"]),
                closes_at=time.fromisoformat(calendar_row["closes_at"]),
                workdays=frozenset(calendar_row["workdays"]), holidays=holidays,
                working_day_overrides=frozenset(
                    day for day, item in configured.items() if item["is_working_day"]
                ),
            )
            first_responded = row.get("first_responded_at")
            if first_responded:
                first_response_minutes.append(business_minutes_between(
                    start_at, datetime.fromisoformat(first_responded.replace("Z", "+00:00")), calendar
                ))
            resolved_at = row.get("resolved_at")
            if resolved_at:
                resolution_started = datetime.fromisoformat(row["resolution_started_at"].replace("Z", "+00:00"))
                resolution_minutes.append(business_minutes_between(
                    resolution_started, datetime.fromisoformat(resolved_at.replace("Z", "+00:00")), calendar
                ))
        data["average_first_response_minutes"] = (
            round(sum(first_response_minutes) / len(first_response_minutes), 1)
            if first_response_minutes else None
        )
        data["average_resolution_minutes"] = (
            round(sum(resolution_minutes) / len(resolution_minutes), 1)
            if resolution_minutes else None
        )
        return data
    except Exception:
        logger.exception("Unable to retrieve SLA dashboard metrics.")
        raise HTTPException(status_code=503, detail="Unable to retrieve SLA dashboard metrics.") from None



def get_inbox_sla_summaries(user: SupportUser, ticket_ids: list[UUID]):
    """Calculate one inbox page using batched, RLS-scoped PostgREST reads."""
    if not ticket_ids or len(ticket_ids) > 50 or len(set(ticket_ids)) != len(ticket_ids):
        raise HTTPException(status_code=422, detail="Provide 1 to 50 unique ticket IDs.")

    from app.features.support.schemas.sla import TicketSLASummary

    try:
        client = _client(user)
        visible = client.schema("support").table("tickets").select("id").in_(
            "id", [str(ticket_id) for ticket_id in ticket_ids]
        ).execute().data or []
        visible_ids = [row["id"] for row in visible]
        if not visible_ids:
            return []

        rows = client.schema("support").table("ticket_sla").select(
            "ticket_id,calendar_id,policy_id,first_response_due_at,resolution_due_at,"
            "first_responded_at,resolved_at,resolution_started_at,created_at,"
            "calendar:business_calendars!ticket_sla_calendar_id_fkey(code,timezone,opens_at,closes_at,workdays),"
            "policy:sla_policies!ticket_sla_policy_id_fkey(first_response_minutes,resolution_minutes,warning_percent)"
        ).in_("ticket_id", visible_ids).execute().data or []
        if not rows:
            return []

        now = datetime.now(timezone.utc)
        calendar_ids = list({row["calendar_id"] for row in rows})
        zones = {row["calendar_id"]: ZoneInfo(row["calendar"]["timezone"]) for row in rows}
        starts = [
            datetime.fromisoformat(row["created_at"].replace("Z", "+00:00"))
            for row in rows
        ]
        dues = [
            datetime.fromisoformat(row["resolution_due_at"].replace("Z", "+00:00"))
            for row in rows
        ]
        local_start = min(
            starts[i].astimezone(zones[rows[i]["calendar_id"]]).date() - timedelta(days=1)
            for i in range(len(rows))
        )
        local_end = max(
            max(now, dues[i]).astimezone(zones[rows[i]["calendar_id"]]).date() + timedelta(days=2)
            for i in range(len(rows))
        )
        holiday_rows = client.schema("support").table("business_calendar_holidays").select(
            "calendar_id,holiday_date,is_working_day"
        ).in_("calendar_id", calendar_ids).gte("holiday_date", local_start.isoformat()).lte(
            "holiday_date", local_end.isoformat()
        ).execute().data or []
        holidays_by_calendar: dict[str, dict[date, dict]] = {}
        for item in holiday_rows:
            holidays_by_calendar.setdefault(item["calendar_id"], {})[
                date.fromisoformat(item["holiday_date"])
            ] = item

        summaries = []
        for row in rows:
            calendar_row, policy = row["calendar"], row["policy"]
            zone = zones[row["calendar_id"]]
            start_at = datetime.fromisoformat(row["created_at"].replace("Z", "+00:00"))
            resolution_due = datetime.fromisoformat(row["resolution_due_at"].replace("Z", "+00:00"))
            first_due = datetime.fromisoformat(row["first_response_due_at"].replace("Z", "+00:00")) if row["first_response_due_at"] else None
            first_completed = datetime.fromisoformat(row["first_responded_at"].replace("Z", "+00:00")) if row["first_responded_at"] else None
            resolved = datetime.fromisoformat(row["resolved_at"].replace("Z", "+00:00")) if row["resolved_at"] else None
            resolution_started = datetime.fromisoformat(row["resolution_started_at"].replace("Z", "+00:00"))
            configured = holidays_by_calendar.get(row["calendar_id"], {})
            default_dates: set[date] = set()
            if calendar_row["code"] in {"europe", "usa"}:
                last_year = max(now, resolution_due).astimezone(zone).year
                for year in range(start_at.astimezone(zone).year, last_year + 1):
                    default_dates.update(default_holidays(calendar_row["code"], year))
            holidays = frozenset(
                (default_dates - {day for day, item in configured.items() if item["is_working_day"]})
                | {day for day, item in configured.items() if not item["is_working_day"]}
            )
            working_overrides = frozenset(
                day for day, item in configured.items() if item["is_working_day"]
            )
            calendar = BusinessCalendar(
                code=calendar_row["code"], timezone=calendar_row["timezone"],
                opens_at=time.fromisoformat(calendar_row["opens_at"]),
                closes_at=time.fromisoformat(calendar_row["closes_at"]),
                workdays=frozenset(calendar_row["workdays"]),
                holidays=holidays, working_day_overrides=working_overrides,
            )
            first_status = first_remaining = first_consumed = None
            if first_due is not None:
                first_status, first_remaining, first_consumed = _sla_metric(
                    start_at, first_due, first_completed, policy["first_response_minutes"],
                    policy["warning_percent"], calendar, now
                )
            resolution_status, resolution_remaining, resolution_consumed = _sla_metric(
                resolution_started, resolution_due, resolved, policy["resolution_minutes"],
                policy["warning_percent"], calendar, now
            )
            summaries.append(TicketSLASummary(
                ticket_id=UUID(row["ticket_id"]), calendar_id=UUID(row["calendar_id"]),
                policy_id=UUID(row["policy_id"]), first_response_due_at=first_due,
                resolution_due_at=resolution_due, first_responded_at=first_completed,
                resolved_at=resolved, first_response_remaining_minutes=first_remaining,
                resolution_remaining_minutes=resolution_remaining,
                first_response_consumed_percent=first_consumed,
                resolution_consumed_percent=resolution_consumed,
                first_response_status=first_status, resolution_status=resolution_status,
            ))
        return summaries
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unable to calculate inbox SLA summaries.")
        raise HTTPException(status_code=503, detail="Unable to retrieve inbox SLA summaries.") from None
