from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class TicketRiskAssessment(BaseModel):
    level: Literal["low", "medium", "high"]
    breach_probability: float = Field(ge=0, le=1, allow_inf_nan=False)
    escalation_likelihood: float = Field(ge=0, le=1, allow_inf_nan=False)
    delay_risk: float = Field(ge=0, le=1, allow_inf_nan=False)
    reasons: list[str] = Field(default_factory=list, max_length=5)
    recommended_action: str = Field(min_length=1, max_length=500)


class IntelligentRoutingAnalysisResponse(BaseModel):
    suggested_team_id: UUID | None = None
    suggested_team_name: str | None = None
    confidence: float = Field(ge=0, le=1, allow_inf_nan=False)
    rationale: str = Field(min_length=1, max_length=1000)
    alternative_team_ids: list[UUID] = Field(default_factory=list, max_length=2)
    requires_human_review: Literal[True] = True
    risk: TicketRiskAssessment
    model: str
