import logging
from uuid import UUID

from fastapi import HTTPException, status

from app.core.dependencies.auth import AuthenticatedUser
from app.core.supabase import get_supabase_user_client

from app.features.notifications.schemas import (
    NotificationListResponse,
    NotificationReadAllResponse,
    NotificationReadResponse,
    NotificationResponse,
)


logger = logging.getLogger(__name__)

NOTIFICATION_SELECT = """
    id,
    ticket_id,
    notification_type,
    title,
    body,
    metadata,
    is_read,
    created_at
"""


def _get_client(current_user: AuthenticatedUser):
    if current_user.access_token is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    return get_supabase_user_client(
        current_user.access_token.get_secret_value()
    )


def list_notifications(
    current_user: AuthenticatedUser,
    *,
    page: int = 1,
    page_size: int = 20,
    unread_only: bool = False,
) -> NotificationListResponse:
    try:
        client = _get_client(current_user)
        table = client.schema("support").table("notifications")

        query = table.select(NOTIFICATION_SELECT, count="exact")
        if unread_only:
            query = query.eq("is_read", False)

        start = (page - 1) * page_size
        response = (
            query.order("created_at", desc=True)
            .range(start, start + page_size - 1)
            .execute()
        )

        unread_response = (
            table.select("id", count="exact", head=True)
            .eq("is_read", False)
            .execute()
        )

        return NotificationListResponse(
            items=[
                NotificationResponse.model_validate(item)
                for item in response.data
            ],
            total=response.count or 0,
            unread_count=unread_response.count or 0,
            page=page,
            page_size=page_size,
        )

    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to list notifications.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to retrieve notifications.",
        ) from None


def mark_notification_read(
    current_user: AuthenticatedUser,
    notification_id: UUID,
) -> NotificationReadResponse:
    try:
        response = (
            _get_client(current_user)
            .schema("support")
            .table("notifications")
            .update({"is_read": True})
            .eq("id", str(notification_id))
            .select("id, is_read")
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Notification not found.",
            )

        return NotificationReadResponse.model_validate(response.data[0])

    except HTTPException:
        raise
    except Exception:
        logger.exception("Failed to update notification read state.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to update notification.",
        ) from None


def mark_all_notifications_read(
    current_user: AuthenticatedUser,
) -> NotificationReadAllResponse:
    try:
        response = (
            _get_client(current_user)
            .schema("support")
            .table("notifications")
            .update({"is_read": True})
            .eq("is_read", False)
            .select("id")
            .execute()
        )

        return NotificationReadAllResponse(
            updated_count=len(response.data)
        )

    except Exception:
        logger.exception("Failed to mark all notifications as read.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to update notifications.",
        ) from None
