from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class SimilarTicketItem(BaseModel):
    ticket_id: UUID
    ticket_number: int
    subject: str
    status: str
    priority: str
    team_name: str | None = None
    similarity: float = Field(ge=0, le=1)
    duplicate_probability: float = Field(ge=0, le=1)
    confidence: Literal["low", "medium", "high"]
    rationale: str
    problem_summary: str
    solution_summary: str
    created_at: datetime


class SimilarTicketAnalysisResponse(BaseModel):
    source_ticket_id: UUID
    items: list[SimilarTicketItem]
    indexed: bool
    model: str


class DuplicateReviewRequest(BaseModel):
    similar_ticket_id: UUID
    decision: Literal["confirmed_duplicate", "not_duplicate"]


class DuplicateReviewResponse(BaseModel):
    id: UUID
    ticket_id: UUID
    similar_ticket_id: UUID
    decision: Literal["confirmed_duplicate", "not_duplicate"]
    created_by: UUID
    created_at: datetime


class SimilarTicketIndexResponse(BaseModel):
    indexed: int
    skipped: int
    total: int
    page: int
    page_size: int


class DuplicateRelationshipItem(BaseModel):
    ticket_id: UUID
    relationship: Literal["duplicate_of", "has_duplicate"]
    related_ticket_id: UUID
    related_ticket_number: int
    related_subject: str
    reviewed_at: datetime


class DuplicateRelationshipsResponse(BaseModel):
    items: list[DuplicateRelationshipItem]
