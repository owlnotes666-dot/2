import pytest
from pydantic import ValidationError

from app.features.support.schemas.routing import (
    IntelligentRoutingAnalysisResponse,
    TicketRiskAssessment,
)


def valid_risk_payload():
    return {
        "level": "medium",
        "breach_probability": 0.6,
        "escalation_likelihood": 0.4,
        "delay_risk": 0.5,
        "reasons": ["Resolution deadline is approaching."],
        "recommended_action": "Review workload and assign an available agent.",
    }


@pytest.mark.parametrize("field", [
    "breach_probability",
    "escalation_likelihood",
    "delay_risk",
])
@pytest.mark.parametrize("value", [float("nan"), float("inf"), float("-inf")])
def test_risk_probabilities_reject_non_finite_values(field, value):
    payload = valid_risk_payload()
    payload[field] = value

    with pytest.raises(ValidationError):
        TicketRiskAssessment.model_validate(payload)


def test_risk_probabilities_accept_values_at_bounds():
    payload = valid_risk_payload()
    payload.update({
        "breach_probability": 0,
        "escalation_likelihood": 1,
        "delay_risk": 0.5,
    })

    result = TicketRiskAssessment.model_validate(payload)

    assert result.breach_probability == 0
    assert result.escalation_likelihood == 1


def test_routing_confidence_rejects_non_finite_values():
    from uuid import uuid4

    for value in (float("nan"), float("inf"), float("-inf")):
        with pytest.raises(ValidationError):
            IntelligentRoutingAnalysisResponse.model_validate({
                "suggested_team_id": None,
                "suggested_team_name": None,
                "confidence": value,
                "rationale": "Insufficient evidence.",
                "alternative_team_ids": [],
                "requires_human_review": True,
                "risk": valid_risk_payload(),
                "model": "test-model",
            })
