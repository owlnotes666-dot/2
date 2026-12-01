from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


class TicketAnalysisResponse(BaseModel):
    category: str | None = None
    priority: Literal["low", "normal", "high", "urgent"]
    sentiment: Literal["positive", "neutral", "negative"]
    summary: str = Field(min_length=1, max_length=2000)
    suggested_team_id: UUID | None = None
    suggested_team_name: str | None = None
    confidence: float = Field(ge=0, le=1)
    rationale: str | None = Field(default=None, max_length=1000)
    model: str


class ReplySuggestionResponse(BaseModel):
    id: UUID
    ticket_id: UUID
    message_id: UUID | None = None
    suggestion: str
    status: Literal["pending", "accepted", "rejected"]
    created_at: datetime


class ReplySuggestionListResponse(BaseModel):
    items: list[ReplySuggestionResponse]


class ReplySuggestionUpdateRequest(BaseModel):
    suggestion: str | None = Field(default=None, min_length=1, max_length=5000)
    status: Literal["accepted", "rejected"] | None = None

    @field_validator("suggestion", mode="before")
    @classmethod
    def strip_suggestion(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def require_change(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided.")
        if "suggestion" in self.model_fields_set and not self.suggestion:
            raise ValueError("Suggestion cannot be empty.")
        return self


class ReplySuggestionGenerationResponse(BaseModel):
    items: list[ReplySuggestionResponse]
    knowledge_articles_used: list[str]
    model: str


class KnowledgeQuestionRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)

    @field_validator("question")
    @classmethod
    def strip_question(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise ValueError("Question must contain at least 3 characters.")
        return value


class KnowledgeSourceResponse(BaseModel):
    source_type: Literal["knowledge_base", "web"] = "knowledge_base"
    article_id: UUID | None = None
    title: str
    category: str | None = None
    excerpt: str = Field(min_length=1, max_length=1200)
    similarity: float | None = Field(default=None, ge=0, le=1)
    url: str | None = None
    domain: str | None = None


class KnowledgeAnswerResponse(BaseModel):
    answer: str
    has_sufficient_context: bool
    sources: list[KnowledgeSourceResponse]
    model: str | None = None
