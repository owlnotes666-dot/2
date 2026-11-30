from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class TeamMemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str | None = None
    role: Literal["agent"]
    is_active: bool


class TeamResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    is_default_intake: bool
    created_at: datetime
    members: list[TeamMemberResponse] = []


class TeamListResponse(BaseModel):
    items: list[TeamResponse]


class TeamMemberCreateRequest(BaseModel):
    profile_id: UUID
