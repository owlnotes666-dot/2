from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.features.support.schemas.performance_intelligence import (
    SupportPerformanceIntelligenceQuery,
)


class EmergingTopicInsight(BaseModel):
    category_id: UUID
    category_name: str
    current_tickets: int = Field(ge=0)
    previous_tickets: int = Field(ge=0)
    change_percent: float | None = None
    signal: Literal["new", "growing", "spiking", "stable", "declining"]
    explanation: str


class PerformanceAnomaly(BaseModel):
    severity: Literal["low", "medium", "high"]
    title: str
    evidence: str
    recommendation: str


class TeamCapacityRecommendation(BaseModel):
    team_id: UUID
    team_name: str
    active_agents: int = Field(ge=0)
    open_tickets: int = Field(ge=0)
    open_tickets_per_agent: float = Field(ge=0)
    load_level: Literal["overloaded", "balanced", "underutilized", "no_capacity_data"]
    recommendation: str


class SupportPerformanceInsightsResponse(BaseModel):
    executive_summary: str
    emerging_topics: list[EmergingTopicInsight]
    anomalies: list[PerformanceAnomaly]
    capacity_recommendations: list[TeamCapacityRecommendation]
    methodology_notes: list[str]
    ai_model: str | None = None


