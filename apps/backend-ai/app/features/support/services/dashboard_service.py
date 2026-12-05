import logging
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status

from app.core.dependencies.support_auth import SupportUser
from app.core.supabase import get_supabase_user_client
from app.features.support.schemas.analytics import SupportAnalyticsQuery
from app.features.support.schemas.dashboard import (
    DashboardOverviewQuery,
    DashboardOverviewResponse,
)
from app.features.support.services.analytics_service import get_support_analytics
from app.features.support.services.sla_service import (
    get_inbox_sla_summaries,
    get_sla_dashboard_metrics,
)

logger = logging.getLogger(__name__)


def _count_tickets(client, *, assigned_agent_id: str | None = None,
                   ticket_status: str | None = None,
                   created_after: str | None = None,
                   created_before: str | None = None,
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
    if created_before:
        query = query.lt("created_at", created_before)
    if active_only:
        query = query.not_.in_("status", ["resolved", "closed"])
    return query.execute().count or 0


def _count_resolved_events(client, query: DashboardOverviewQuery,
                           actor_user_id: str | None = None) -> int:
    request = client.schema("support").table(
        "ticket_activity_events"
    ).select("id", count="exact", head=True).eq(
        "event_type", "ticket.status_changed"
    ).gte("created_at", query.start_at.isoformat()).lt(
        "created_at", query.end_at.isoformat()
    ).contains("new_value", {"status": "resolved"})
    if actor_user_id:
        request = request.eq("actor_user_id", actor_user_id)
    return request.execute().count or 0


def get_support_dashboard_overview(
    user: SupportUser,
    query: DashboardOverviewQuery,
) -> DashboardOverviewResponse:
    """Build role-scoped dashboard metrics using the caller's RLS-bound JWT."""
    try:
        client = get_supabase_user_client(user.access_token.get_secret_value())
        now = datetime.now(timezone.utc)
        agent_id = str(user.id) if user.role == "agent" else None
        period = {
            "start_at": query.start_at,
            "end_at": query.end_at,
            "timezone": query.timezone,
        }

        if user.role == "admin":
            analytics = get_support_analytics(
                user,
                SupportAnalyticsQuery(
                    start_at=query.start_at,
                    end_at=query.end_at,
                    timezone=query.timezone,
                ),
            )
            response_metrics = analytics.response
            metrics = {
                "active_tickets": _count_tickets(client, active_only=True),
                "created_in_period": _count_tickets(
                    client,
                    created_after=query.start_at.isoformat(),
                    created_before=query.end_at.isoformat(),
                ),
                "resolved_in_period": _count_resolved_events(client, query),
                "average_first_response_minutes": response_metrics.get("average_first_response_minutes"),
                "average_resolution_minutes": response_metrics.get("average_resolution_minutes"),
            }
            sla_data = get_sla_dashboard_metrics(user)
            sla = {
                "breached_tickets": sla_data.get("breached_tickets", 0),
                "at_risk_tickets": sla_data.get("at_risk_tickets", 0),
                "first_response_compliance_percent": sla_data.get("first_response_compliance_percent"),
                "resolution_compliance_percent": sla_data.get("resolution_compliance_percent"),
            }
            team_performance = sla_data.get("team_performance", [])
            daily = analytics.daily
        else:
            metrics = {
                "assigned_active": _count_tickets(
                    client, assigned_agent_id=agent_id, active_only=True
                ),
                "awaiting_reply": _count_tickets(
                    client, assigned_agent_id=agent_id, ticket_status="pending"
                ),
                "created_in_period": _count_tickets(
                    client, assigned_agent_id=agent_id,
                    created_after=query.start_at.isoformat(),
                    created_before=query.end_at.isoformat(),
                ),
                "resolved_in_period": _count_resolved_events(
                    client, query, actor_user_id=agent_id
                ),
                "average_first_response_minutes": None,
            }
            sla = None
            team_performance = []
            daily = []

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
        recent_activity = []
        if visible_ticket_ids:
            events = client.schema("support").table(
                "ticket_activity_events"
            ).select(
                "id,ticket_id,event_type,actor_label,created_at,new_value,metadata"
            ).in_("ticket_id", visible_ticket_ids).order(
                "created_at", desc=True
            ).limit(10).execute().data or []
            tickets_by_id = {row["id"]: row for row in recent_tickets}
            recent_activity = [
                {**event, "ticket": tickets_by_id.get(event["ticket_id"])}
                for event in events
            ]

        if user.role == "agent":
            assigned_active = client.schema("support").table("tickets").select(
                "id"
            ).eq("assigned_agent_id", agent_id).not_.in_(
                "status", ["resolved", "closed"]
            ).limit(200).execute().data or []
            active_ids = [UUID(row["id"]) for row in assigned_active]
            summaries = []
            for offset in range(0, len(active_ids), 50):
                summaries.extend(get_inbox_sla_summaries(
                    user, active_ids[offset:offset + 50]
                ))
            breached_ids = {
                item.ticket_id for item in summaries
                if item.first_response_status == "breached"
                or item.resolution_status == "breached"
            }
            at_risk_ids = {
                item.ticket_id for item in summaries
                if item.first_response_status == "at_risk"
                or item.resolution_status == "at_risk"
            }
            breached = len(breached_ids)
            at_risk = len(at_risk_ids)
            sla = {
                "breached_tickets": breached,
                "at_risk_tickets": at_risk,
                "sample_size": len(summaries),
                "truncated": len(assigned_active) == 200,
            }

        return DashboardOverviewResponse(
            role=user.role,
            generated_at=now,
            period=period,
            metrics=metrics,
            sla=sla,
            team_performance=team_performance,
            daily=daily,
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
