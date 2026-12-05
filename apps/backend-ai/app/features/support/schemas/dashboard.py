from datetime import datetime
from typing import Any, Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator, model_validator


class DashboardOverviewQuery(BaseModel):
    start_at: datetime
    end_at: datetime
    timezone: str = Field(default="Europe/Berlin", min_length=1, max_length=100)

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
            raise ValueError("Dashboard dates must include a timezone.")
        if self.start_at >= self.end_at:
            raise ValueError("start_at must be earlier than end_at.")
        if (self.end_at - self.start_at).total_seconds() > 366 * 86400:
            raise ValueError("Dashboard date range cannot exceed 366 days.")
        return self


class DashboardOverviewResponse(BaseModel):
    role: Literal["admin", "agent"]
    generated_at: datetime
    period: dict[str, Any]
    metrics: dict[str, int | float | None]
    sla: dict[str, Any] | None = None
    team_performance: list[dict[str, Any]] = Field(default_factory=list)
    daily: list[dict[str, Any]] = Field(default_factory=list)
    recent_tickets: list[dict[str, Any]] = Field(default_factory=list)
    recent_activity: list[dict[str, Any]] = Field(default_factory=list)
