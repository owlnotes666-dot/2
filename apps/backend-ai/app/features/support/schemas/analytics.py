from datetime import datetime
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator, model_validator


AnalyticsPriority = Literal["low", "normal", "high", "urgent"]


class SupportAnalyticsResponse(BaseModel):
    period: dict
    tickets: dict
    response: dict
    sla: dict
    daily: list[dict]


class SupportAnalyticsQuery(BaseModel):
    start_at: datetime
    end_at: datetime
    timezone: str = Field(default="Europe/Berlin", min_length=1, max_length=100)
    team_id: UUID | None = None
    agent_id: UUID | None = None
    category_id: UUID | None = None
    priority: AnalyticsPriority | None = None

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError("Timezone must be a valid IANA timezone.") from exc
        return value

    @model_validator(mode="after")
    def validate_range(self):
        if self.start_at.tzinfo is None or self.end_at.tzinfo is None:
            raise ValueError("Analytics dates must include a timezone.")
        if self.start_at >= self.end_at:
            raise ValueError("start_at must be earlier than end_at.")
        if (self.end_at - self.start_at).total_seconds() > 366 * 86400:
            raise ValueError("Analytics date range cannot exceed 366 days.")
        return self
