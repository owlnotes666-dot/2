from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel


class DashboardOverviewResponse(BaseModel):
    role: Literal["admin", "agent"]
    generated_at: datetime
    metrics: dict[str, int | float | None]
    sla: dict[str, Any] | None = None
    team_performance: list[dict[str, Any]] = []
    recent_tickets: list[dict[str, Any]] = []
    recent_activity: list[dict[str, Any]] = []
