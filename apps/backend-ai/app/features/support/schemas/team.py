from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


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
    is_active: bool = True
    members: list[TeamMemberResponse] = Field(default_factory=list)


class TeamListResponse(BaseModel):
    items: list[TeamResponse]


class TeamMemberCreateRequest(BaseModel):
    profile_id: UUID


class TeamCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)


class TeamUpdateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)


class TeamActiveUpdateRequest(BaseModel):
    is_active: bool


class TeamAgentListResponse(BaseModel):
    items: list[TeamMemberResponse]
