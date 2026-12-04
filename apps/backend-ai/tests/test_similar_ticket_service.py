import math

import pytest

from app.features.support.services.similar_ticket_service import (
    _format_ticket_context,
    _vector_literal,
)


def test_ticket_context_excludes_internal_notes():
    messages = [
        {"sender_type": "customer", "content": "Login fails after reset.", "is_internal": False},
        {"sender_type": "agent", "content": "Private escalation note.", "is_internal": True},
        {"sender_type": "agent", "content": "Please share the error code.", "is_internal": False},
    ]

    context = _format_ticket_context({"subject": "Cannot sign in"}, messages)

    assert "Cannot sign in" in context
    assert "Login fails after reset." in context
    assert "Please share the error code." in context
    assert "Private escalation note." not in context


def test_ticket_context_limits_to_latest_thirty_public_messages():
    messages = [
        {"sender_type": "customer", "content": f"message-{index}", "is_internal": False}
        for index in range(35)
    ]

    context = _format_ticket_context({"subject": "Subject"}, messages)

    assert "message-0" not in context
    assert "message-4" in context
    assert "message-34" in context


def test_vector_literal_requires_exactly_1024_finite_values():
    vector = _vector_literal([0.125] * 1024)

    assert vector.startswith("[0.12500000,")
    assert vector.endswith("]")


@pytest.mark.parametrize("values", [[], [0.1] * 1023, [0.1] * 1025])
def test_vector_literal_rejects_wrong_dimensions(values):
    with pytest.raises(ValueError):
        _vector_literal(values)


@pytest.mark.parametrize("value", [math.nan, math.inf, -math.inf])
def test_vector_literal_rejects_non_finite_values(value):
    with pytest.raises(ValueError):
        _vector_literal([value] + [0.0] * 1023)
