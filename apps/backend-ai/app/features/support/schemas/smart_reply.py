from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class SmartReplyVariant(BaseModel):
    id: UUID | None = None
    tone: Literal["professional", "friendly", "concise"]
    content: str = Field(min_length=1, max_length=5000)


class SmartReplySource(BaseModel):
    article_id: UUID
    title: str
    excerpt: str = Field(min_length=1, max_length=1200)
    similarity: float = Field(ge=0, le=1)


class SmartReplyGenerationResponse(BaseModel):
    variants: list[SmartReplyVariant]
    sources: list[SmartReplySource]
    language: Literal["Persian", "English", "Other"]
    has_sufficient_context: bool
    model: str
