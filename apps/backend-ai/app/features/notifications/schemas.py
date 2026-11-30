from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    ticket_id: UUID | None = None
    notification_type: str
    title: str
    body: str
    metadata: dict[str, Any]
    is_read: bool
    created_at: datetime


class NotificationListResponse(BaseModel):
    items: list[NotificationResponse]
    total: int
    unread_count: int
    page: int
    page_size: int


class NotificationReadResponse(BaseModel):
    id: UUID
    is_read: bool


class NotificationReadAllResponse(BaseModel):
    updated_count: int
