import logging

from fastapi import HTTPException, status

from app.core.dependencies.support_auth import SupportUser
from app.core.supabase import get_supabase_user_client
from app.features.support.schemas.performance_intelligence import (
    SupportPerformanceIntelligenceQuery,
    SupportPerformanceIntelligenceResponse,
)

logger = logging.getLogger(__name__)


def get_support_performance_intelligence(
    user: SupportUser,
    query: SupportPerformanceIntelligenceQuery,
) -> SupportPerformanceIntelligenceResponse:
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Support admin access required.",
        )
    try:
        client = get_supabase_user_client(user.access_token.get_secret_value())
        result = client.schema("support").rpc(
            "get_support_performance_intelligence",
            {
                "p_start_at": query.start_at.isoformat(),
                "p_end_at": query.end_at.isoformat(),
                "p_timezone": query.timezone,
                "p_team_id": str(query.team_id) if query.team_id else None,
                "p_agent_id": str(query.agent_id) if query.agent_id else None,
                "p_category_id": str(query.category_id) if query.category_id else None,
                "p_priority": query.priority,
            },
        ).execute().data
        if not isinstance(result, dict):
            raise RuntimeError("Performance intelligence RPC returned an invalid response.")
        return SupportPerformanceIntelligenceResponse.model_validate(result)
    except HTTPException:
        raise
    except Exception:
        logger.exception("Unable to retrieve Support performance intelligence.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve Support performance intelligence.",
        ) from None
