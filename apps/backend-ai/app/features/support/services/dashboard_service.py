import logging
from datetime import datetime, time, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status

from app.core.dependencies.support_auth import SupportUser
from app.core.supabase import get_supabase_user_client
from app.features.support.schemas.dashboard import DashboardOverviewResponse
from app.features.support.services.sla_service import (
    get_inbox_sla_summaries,
    get_sla_dashboard_metrics,
)

logger = logging.getLogger(__name__)


def _count_tickets(client, *, assigned_agent_id: str | None = None,
                   ticket_status: str | None = None,
                   created_after: str | None = None,
                   active_only: bool = False) -> int:
    query = client.schema("support").table("tickets").select(
        "id", count="exact", head=True
    )
    if assigned_agent_id:
        query = query.eq("assigned_agent_id", assigned_agent_id)
    if ticket_status:
        query = query.eq("status", ticket_status)
    if created_after:
        query = query.gte("created_at", created_after)
    if active_only:
        query = query.not_.in_("status", ["resolved", "closed"])
    response = query.execute()
    return response.count or 0


def get_support_dashboard_overview(user: SupportUser) -> DashboardOverviewResponse:
    """Build role-scoped dashboard metrics using the caller's RLS-bound JWT."""
    try:
        client = get_supabase_user_client(user.access_token.get_secret_value())
        now = datetime.now(timezone.utc)
        today_start = datetime.combine(now.date(), time.min, tzinfo=timezone.utc)
        agent_id = str(user.id) if user.role == "agent" else None

        if user.role == "admin":
            metrics = {
                "active_tickets": _count_tickets(client, active_only=True),
                "created_today": _count_tickets(client, created_after=today_start.isoformat()),
                "pending_tickets": _count_tickets(client, ticket_status="pending"),
                "resolved_today": _count_resolved_events(client, today_start.isoformat()),
            }
            sla_data = get_sla_dashboard_metrics(user)
            sla = {
                "breached_tickets": sla_data.get("breached_tickets", 0),
                "at_risk_tickets": sla_data.get("at_risk_tickets", 0),
                "average_first_response_minutes": sla_data.get("average_first_response_minutes"),
                "average_resolution_minutes": sla_data.get("average_resolution_minutes"),
                "first_response_compliance_percent": sla_data.get("first_response_compliance_percent"),
                "resolution_compliance_percent": sla_data.get("resolution_compliance_percent"),
            }
            team_performance = sla_data.get("team_performance", [])
        else:
            metrics = {
                "assigned_active": _count_tickets(
                    client, assigned_agent_id=agent_id, active_only=True
                ),
                "pending_tickets": _count_tickets(
                    client, assigned_agent_id=agent_id, ticket_status="pending"
                ),
                "resolved_today": _count_resolved_events(
                    client, today_start.isoformat(), assigned_agent_id=agent_id
                ),
                "created_today": _count_tickets(
                    client, assigned_agent_id=agent_id,
                    created_after=today_start.isoformat()
                ),
            }
            sla = None
            team_performance = []

        ticket_query = client.schema("support").table("tickets").select(
            "id,ticket_number,subject,status,priority,created_at,updated_at,"
            "assigned_agent_id,team:teams!tickets_team_id_fkey(id,name),"
            "customer:customers!tickets_customer_id_fkey(id,full_name)"
        )
        if agent_id:
            ticket_query = ticket_query.eq("assigned_agent_id", agent_id)
        recent_tickets = ticket_query.order(
            "updated_at", desc=True
        ).limit(8).execute().data or []

        visible_ticket_ids = [row["id"] for row in recent_tickets]
        activity_query = client.schema("support").table(
            "ticket_activity_events"
        ).select(
            "id,ticket_id,event_type,actor_label,created_at,new_value,metadata"
        ).order("created_at", desc=True).limit(10)
        if agent_id and visible_ticket_ids:
            activity_query = activity_query.in_("ticket_id", visible_ticket_ids)
        elif agent_id:
            activity_query = None

        recent_activity = []
        if activity_query is not None:
            events = activity_query.execute().data or []
            tickets_by_id = {row["id"]: row for row in recent_tickets}
            recent_activity = [
                {
                    **event,
                    "ticket": tickets_by_id.get(event["ticket_id"]),
                }
                for event in events
            ]

        if user.role == "agent":
            active_ids = [
                row["id"] for row in recent_tickets
                if row["status"] not in {"resolved", "closed"}
            ][:50]
            summaries = get_inbox_sla_summaries(
                user, [__import__("uuid").UUID(item) for item in active_ids]
            ) if active_ids else []
            sla = {
                "breached_tickets": sum(
                    1 for item in summaries
                    if item.first_response_status == "breached"
                    or item.resolution_status == "breached"
                ),
                "at_risk_tickets": sum(
                    1 for item in summaries
                    if item.first_response_status == "at_risk"
                    or item.resolution_status == "at_risk"
                ),
                "sample_size": len(summaries),
            }

        return DashboardOverviewResponse(
            role=user.role,
            generated_at=now,
            metrics=metrics,
            sla=sla,
            team_performance=team_performance,
            recent_tickets=recent_tickets,
            recent_activity=recent_activity,
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unable to retrieve Support dashboard overview.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve dashboard overview.",
        ) from None


def _count_resolved_events(client, start_at: str,
                           assigned_agent_id: str | None = None) -> int:
    query = client.schema("support").table(
        "ticket_activity_events"
    ).select("id", count="exact", head=True).eq(
        "event_type", "ticket.status_changed"
    ).gte("created_at", start_at).contains(
        "new_value", {"status": "resolved"}
    )
    if assigned_agent_id:
        # Count only events for tickets currently assigned to this agent.
        assigned = client.schema("support").table("tickets").select(
            "id"
        ).eq("assigned_agent_id", assigned_agent_id).execute().data or []
        ids = [row["id"] for row in assigned]
        if not ids:
            return 0
        query = query.in_("ticket_id", ids)
    response = query.execute()
    return response.count or 0
