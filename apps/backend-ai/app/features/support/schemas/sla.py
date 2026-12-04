from datetime import date, datetime, time
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator, model_validator


Priority = Literal["low", "normal", "high", "urgent"]


class BusinessCalendarResponse(BaseModel):
    id: UUID
    code: str
    name: str
    timezone: str
    workdays: list[int]
    opens_at: time
    closes_at: time


class BusinessCalendarUpsertRequest(BaseModel):
    code: str = Field(min_length=1, max_length=80, pattern=r"^[a-z0-9][a-z0-9_-]*$")
    name: str = Field(min_length=1, max_length=120)
    timezone: str = Field(min_length=1, max_length=100)
    workdays: list[int] = Field(min_length=1, max_length=7)

    @field_validator("timezone")
    @classmethod
    def validate_iana_timezone(cls, value: str) -> str:
        normalized = value.strip()
        try:
            ZoneInfo(normalized)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("Timezone must be a valid IANA timezone.") from exc
        return normalized
    opens_at: time
    closes_at: time

    @field_validator("workdays")
    @classmethod
    def validate_workdays(cls, value: list[int]) -> list[int]:
        if len(set(value)) != len(value) or any(day not in range(1, 8) for day in value):
            raise ValueError("Workdays must be unique ISO weekdays from 1 to 7.")
        return value

    @model_validator(mode="after")
    def validate_hours(self):
        if self.opens_at >= self.closes_at:
            raise ValueError("Opening time must be earlier than closing time.")
        return self


class TeamBusinessCalendarRequest(BaseModel):
    calendar_id: UUID


class SLAPolicyResponse(BaseModel):
    id: UUID
    name: str
    priority: Priority
    first_response_minutes: int
    resolution_minutes: int
    warning_percent: int
    is_active: bool


class SLAPolicyUpsertRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    priority: Priority
    first_response_minutes: int = Field(ge=1, le=100800)
    resolution_minutes: int = Field(ge=1, le=100800)
    warning_percent: int = Field(default=75, ge=1, le=99)
    is_active: bool = True


class TicketSLASummary(BaseModel):
    ticket_id: UUID
    calendar_id: UUID
    policy_id: UUID
    first_response_due_at: datetime | None = None
    resolution_due_at: datetime
    first_responded_at: datetime | None = None
    resolved_at: datetime | None = None
    first_response_remaining_minutes: int | None = None
    resolution_remaining_minutes: int | None = None
    first_response_consumed_percent: float | None = None
    resolution_consumed_percent: float
    first_response_status: Literal["on_track", "at_risk", "breached", "completed"] | None = None
    resolution_status: Literal["on_track", "at_risk", "breached", "completed"]


class BusinessCalendarHolidayUpsertRequest(BaseModel):
    calendar_id: UUID
    holiday_date: date
    name: str = Field(min_length=1, max_length=120)
    is_working_day: bool = False

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Holiday name cannot be empty.")
        return normalized



class InboxSLASummaryRequest(BaseModel):
    ticket_ids: list[UUID] = Field(min_length=1, max_length=50)

    @field_validator("ticket_ids")
    @classmethod
    def unique_ticket_ids(cls, value: list[UUID]) -> list[UUID]:
        if len(set(value)) != len(value):
            raise ValueError("Ticket IDs must be unique.")
        return value
