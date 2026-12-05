from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status

from app.core.dependencies.support_auth import (
    SupportUser,
    get_current_support_admin,
    get_current_support_user,
)
from app.core.rate_limit import limiter
from app.features.notifications.schemas import (
    NotificationListResponse,
    NotificationReadAllResponse,
    NotificationReadResponse,
)
from app.features.notifications.service import (
    list_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)

from app.features.support.schemas.dashboard import DashboardOverviewQuery, DashboardOverviewResponse
from app.features.support.services.dashboard_service import get_support_dashboard_overview

from app.features.support.schemas.analytics import (
    SupportAnalyticsQuery,
    SupportAnalyticsResponse,
)
from app.features.support.services.analytics_service import get_support_analytics
from app.features.support.schemas.performance_intelligence import (
    SupportPerformanceIntelligenceQuery,
    SupportPerformanceIntelligenceResponse,
)
from app.features.support.services.performance_intelligence_service import (
    get_support_performance_intelligence,
)
from app.features.support.schemas.performance_insights import SupportPerformanceInsightsResponse
from app.features.support.services.performance_insights_service import get_support_performance_insights

from app.features.support.schemas.sla import (
    BusinessCalendarResponse,
    BusinessCalendarUpsertRequest,
    BusinessCalendarHolidayUpsertRequest,
    SLAPolicyResponse,
    SLAPolicyUpsertRequest,
    TeamBusinessCalendarRequest,
    TicketSLASummary,
    InboxSLASummaryRequest,
)
from app.features.support.services.sla_service import (
    get_ticket_sla_summary,
    get_inbox_sla_summaries,
    get_sla_dashboard_metrics,
    list_sla_configuration,
    set_team_business_calendar,
    upsert_business_calendar,
    upsert_business_calendar_holiday,
    upsert_sla_policy,
)

from app.features.support.schemas.auth import (
    SupportProfileResponse,
)

from app.features.support.schemas.team import (
    TeamActiveUpdateRequest,
    TeamCreateRequest,
    TeamListResponse,
    TeamMemberCreateRequest,
    TeamResponse,
    TeamUpdateRequest,
    TeamAgentListResponse,
)

from app.features.support.schemas.knowledge import (
    ArticleCreateRequest,
    ArticleListResponse,
    ArticleResponse,
    ArticleStatusUpdateResponse,
    ArticleUpdateRequest,
    KnowledgeIndexResponse,
)

from app.features.support.services.knowledge_service import (
    archive_knowledge_article,
    create_knowledge_article,
    get_knowledge_article,
    list_knowledge_articles,
    publish_knowledge_article,
    reindex_published_knowledge_articles,
    search_knowledge_articles,
    keep_knowledge_article_draft,
    update_knowledge_article,
)

from app.features.support.schemas.smart_reply import SmartReplyGenerationResponse
from app.features.support.schemas.routing import IntelligentRoutingAnalysisResponse
from app.features.support.schemas.similar_tickets import (
    DuplicateReviewRequest,
    DuplicateReviewResponse,
    DuplicateRelationshipsResponse,
    SimilarTicketAnalysisResponse,
    SimilarTicketIndexResponse,
)
from app.features.support.services.similar_ticket_service import (
    analyze_similar_tickets,
    index_similar_tickets,
    review_duplicate_ticket,
    get_duplicate_relationships,
)
from app.features.support.services.routing_service import analyze_ticket_routing
from app.features.support.schemas.copilot import (
    KnowledgeAnswerResponse,
    KnowledgeQuestionRequest,
    ReplySuggestionGenerationResponse,
    ReplySuggestionListResponse,
    ReplySuggestionUpdateRequest,
    ReplySuggestionResponse,
    TicketAnalysisResponse,
)
from app.features.support.services.smart_reply_service import generate_smart_reply_suggestions

from app.features.support.services.copilot_service import (
    analyze_support_ticket,
    answer_knowledge_question,
    generate_reply_suggestions,
    list_reply_suggestions,
    update_reply_suggestion,
)

from app.features.support.schemas.ticket import (
    AgentMessageCreateRequest,
    TicketDetailsResponse,
    TicketListResponse,
    TicketMessageResponse,
    TicketResponse,
    TicketUpdateRequest,
    TicketTransferRequest,
    TicketCategoryResponse,
)

from app.features.support.services.team_service import (
    add_support_team_member,
    create_support_team,
    get_support_team,
    list_support_team_agents,
    list_support_teams,
    remove_support_team_member,
    set_support_team_active,
    update_support_team,
)

from app.features.support.services.ticket_service import (
    get_support_ticket_details,
    list_support_tickets,
    send_agent_message,
    update_support_ticket,
    transfer_support_ticket,
    list_customer_ticket_history,
    list_support_ticket_categories,
)


router = APIRouter(
    prefix="/support",
    tags=["Support"],
)


@router.get("/dashboard/overview", response_model=DashboardOverviewResponse)
def get_support_dashboard(
    query: Annotated[DashboardOverviewQuery, Depends()],
    current_user: SupportUser = Depends(get_current_support_user),
):
    return get_support_dashboard_overview(current_user, query)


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
    "/teams/agents/available",
    response_model=TeamAgentListResponse,
)
def get_available_support_team_agents(
    current_user: SupportUser = Depends(get_current_support_user),
):
    return list_support_team_agents(current_user)


@router.post(
    "/teams",
    response_model=TeamResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_support_team(
    payload: TeamCreateRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return create_support_team(current_user, payload.name)


@router.patch(
    "/teams/{team_id}",
    response_model=TeamResponse,
)
def patch_support_team(
    team_id: UUID,
    payload: TeamUpdateRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return update_support_team(current_user, team_id, payload.name)


@router.patch(
    "/teams/{team_id}/status",
    response_model=TeamResponse,
)
def patch_support_team_status(
    team_id: UUID,
    payload: TeamActiveUpdateRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return set_support_team_active(current_user, team_id, payload.is_active)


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
    "/knowledge/articles",
    response_model=ArticleListResponse,
)
def get_knowledge_articles(
    current_user: SupportUser = Depends(get_current_support_user),
    status_filter: Literal["draft", "published", "archived"] | None = Query(default=None, alias="status"),
    category: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    search: Annotated[str | None, Query(min_length=1, max_length=200)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    sort_by: Literal["created_at", "updated_at", "title"] = "updated_at",
    sort_order: Literal["asc", "desc"] = "desc",
):
    return list_knowledge_articles(
        current_user,
        status_filter=status_filter,
        category=category,
        search=search,
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.get(
    "/knowledge/search",
    response_model=ArticleListResponse,
)
def search_knowledge(
    current_user: SupportUser = Depends(get_current_support_user),
    q: Annotated[str, Query(min_length=1, max_length=200)] = ...,
    category: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
):
    return search_knowledge_articles(
        current_user,
        search=q,
        category=category,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/knowledge/reindex",
    response_model=KnowledgeIndexResponse,
)
@limiter.limit("2/minute")
async def post_reindex_published_knowledge(
    request: Request,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return await reindex_published_knowledge_articles(current_user)


@router.post(
    "/knowledge/ask",
    response_model=KnowledgeAnswerResponse,
)
@limiter.limit("10/minute")
async def post_knowledge_question(
    request: Request,
    payload: KnowledgeQuestionRequest,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return await answer_knowledge_question(current_user, payload.question)


@router.post(
    "/knowledge/articles",
    response_model=ArticleResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_knowledge_article(
    payload: ArticleCreateRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return create_knowledge_article(current_user, payload)


@router.get(
    "/knowledge/articles/{article_id}",
    response_model=ArticleResponse,
)
def get_knowledge_article_details(
    article_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return get_knowledge_article(current_user, article_id)


@router.patch(
    "/knowledge/articles/{article_id}",
    response_model=ArticleResponse,
)
async def patch_knowledge_article(
    article_id: UUID,
    payload: ArticleUpdateRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return await update_knowledge_article(current_user, article_id, payload)


@router.post(
    "/knowledge/articles/{article_id}/publish",
    response_model=ArticleStatusUpdateResponse,
)
async def post_publish_knowledge_article(
    article_id: UUID,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return await publish_knowledge_article(current_user, article_id)


@router.post(
    "/knowledge/articles/{article_id}/archive",
    response_model=ArticleStatusUpdateResponse,
)
def post_archive_knowledge_article(
    article_id: UUID,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return archive_knowledge_article(current_user, article_id)


@router.post(
    "/knowledge/articles/{article_id}/draft",
    response_model=ArticleStatusUpdateResponse,
)
def post_keep_knowledge_article_draft(
    article_id: UUID,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return keep_knowledge_article_draft(current_user, article_id)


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
    category_id: UUID | None = None,
    unassigned: bool = False,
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
        category_id=category_id,
        unassigned=unassigned,
        search=search,
        page=page,
        page_size=page_size,
        my_tickets=my_tickets,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.get(
    "/ticket-categories",
    response_model=list[TicketCategoryResponse],
)
def get_support_ticket_categories(
    current_user: SupportUser = Depends(get_current_support_user),
):
    return list_support_ticket_categories(current_user)


@router.get(
    "/tickets/{ticket_id}/customer-history",
    response_model=TicketListResponse,
)
def get_support_customer_ticket_history(
    ticket_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 10,
):
    return list_customer_ticket_history(
        current_user, ticket_id, page=page, page_size=page_size
    )


@router.get(
    "/tickets/duplicate-relationships",
    response_model=DuplicateRelationshipsResponse,
)
def get_support_duplicate_relationships(
    ticket_ids: Annotated[list[UUID], Query()],
    current_user: SupportUser = Depends(get_current_support_user),
):
    return get_duplicate_relationships(current_user, ticket_ids)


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



@router.post(
    "/tickets/{ticket_id}/ai-analysis",
    response_model=TicketAnalysisResponse,
)
@limiter.limit("5/minute")
async def post_ticket_ai_analysis(
    request: Request,
    ticket_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return await analyze_support_ticket(current_user, ticket_id)


@router.post(
    "/tickets/index-similar",
    response_model=SimilarTicketIndexResponse,
)
@limiter.limit("2/minute")
async def post_index_similar_tickets(
    request: Request,
    current_user: SupportUser = Depends(get_current_support_admin),
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 20,
):
    return await index_similar_tickets(
        current_user,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/tickets/{ticket_id}/similar-tickets",
    response_model=SimilarTicketAnalysisResponse,
)
@limiter.limit("5/minute")
async def post_similar_ticket_analysis(
    request: Request,
    ticket_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return await analyze_similar_tickets(current_user, ticket_id)


@router.post(
    "/tickets/{ticket_id}/duplicate-review",
    response_model=DuplicateReviewResponse,
)
@limiter.limit("10/minute")
def post_duplicate_ticket_review(
    request: Request,
    ticket_id: UUID,
    payload: DuplicateReviewRequest,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return review_duplicate_ticket(current_user, ticket_id, payload)


@router.post(
    "/tickets/{ticket_id}/routing-analysis",
    response_model=IntelligentRoutingAnalysisResponse,
)
@limiter.limit("5/minute")
async def post_ticket_routing_analysis(
    request: Request,
    ticket_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return await analyze_ticket_routing(current_user, ticket_id)


@router.post(
    "/tickets/{ticket_id}/reply-suggestions",
    response_model=ReplySuggestionGenerationResponse,
)
@limiter.limit("5/minute")
async def post_ticket_reply_suggestions(
    request: Request,
    ticket_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return await generate_reply_suggestions(current_user, ticket_id)


@router.get(
    "/tickets/{ticket_id}/ai-suggestions",
    response_model=ReplySuggestionListResponse,
)
def get_ticket_ai_suggestions(
    ticket_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return list_reply_suggestions(current_user, ticket_id)


@router.patch(
    "/ai-suggestions/{suggestion_id}",
    response_model=ReplySuggestionResponse,
)
def patch_ai_suggestion(
    suggestion_id: UUID,
    payload: ReplySuggestionUpdateRequest,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return update_reply_suggestion(current_user, suggestion_id, payload)


@router.get(
    "/notifications",
    response_model=NotificationListResponse,
)
def get_support_notifications(
    current_user: SupportUser = Depends(get_current_support_user),
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    unread_only: bool = False,
):
    return list_notifications(
        current_user,
        page=page,
        page_size=page_size,
        unread_only=unread_only,
    )


@router.post(
    "/notifications/read-all",
    response_model=NotificationReadAllResponse,
)
def post_mark_all_support_notifications_read(
    current_user: SupportUser = Depends(get_current_support_user),
):
    return mark_all_notifications_read(current_user)


@router.patch(
    "/notifications/{notification_id}/read",
    response_model=NotificationReadResponse,
)
def patch_support_notification_read(
    notification_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return mark_notification_read(current_user, notification_id)


@router.post(
    "/tickets/{ticket_id}/smart-replies",
    response_model=SmartReplyGenerationResponse,
)
@limiter.limit("5/minute")
async def post_ticket_smart_replies(
    request: Request,
    ticket_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return await generate_smart_reply_suggestions(current_user, ticket_id)


@router.get(
    "/analytics/overview",
    response_model=SupportAnalyticsResponse,
)
def get_support_analytics_overview(
    query: Annotated[SupportAnalyticsQuery, Depends()],
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return get_support_analytics(current_user, query)


@router.get(
    "/analytics/performance-intelligence",
    response_model=SupportPerformanceIntelligenceResponse,
)
def get_support_performance_intelligence_overview(
    query: Annotated[SupportPerformanceIntelligenceQuery, Depends()],
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return get_support_performance_intelligence(current_user, query)


@router.get(
    "/analytics/performance-insights",
    response_model=SupportPerformanceInsightsResponse,
)
async def get_support_performance_insights_overview(
    query: Annotated[SupportPerformanceIntelligenceQuery, Depends()],
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return await get_support_performance_insights(current_user, query)


@router.get("/sla/dashboard")
def get_support_sla_dashboard(
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return get_sla_dashboard_metrics(current_user)


@router.get("/sla/configuration")
def get_sla_configuration(
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return list_sla_configuration(current_user)


@router.put("/sla/calendars", response_model=BusinessCalendarResponse)
def put_sla_calendar(
    payload: BusinessCalendarUpsertRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return upsert_business_calendar(current_user, payload)


@router.put("/sla/teams/{team_id}/calendar")
def put_team_sla_calendar(
    team_id: UUID,
    payload: TeamBusinessCalendarRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return set_team_business_calendar(current_user, team_id, payload)


@router.put("/sla/policies", response_model=SLAPolicyResponse)
def put_sla_policy(
    payload: SLAPolicyUpsertRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return upsert_sla_policy(current_user, payload)


@router.get("/tickets/{ticket_id}/sla", response_model=TicketSLASummary | None)
def get_support_ticket_sla(
    ticket_id: UUID,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return get_ticket_sla_summary(current_user, ticket_id)


@router.put("/sla/holidays")
def put_sla_calendar_holiday(
    payload: BusinessCalendarHolidayUpsertRequest,
    current_user: SupportUser = Depends(get_current_support_admin),
):
    return upsert_business_calendar_holiday(current_user, payload)


@router.post("/sla/inbox-summaries", response_model=list[TicketSLASummary])
def post_inbox_sla_summaries(
    payload: InboxSLASummaryRequest,
    current_user: SupportUser = Depends(get_current_support_user),
):
    return get_inbox_sla_summaries(current_user, payload.ticket_ids)
