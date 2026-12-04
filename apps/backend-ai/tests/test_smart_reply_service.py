from uuid import uuid4

from app.features.support.schemas.smart_reply import (
    SmartReplyGenerationResponse,
    SmartReplyVariant,
)
from app.features.support.services.smart_reply_service import (
    _customer_visible_context,
    _detect_language,
    _latest_customer_message,
)


def test_detects_persian_and_english():
    assert _detect_language("سلام، سفارش من کجاست؟") == "Persian"
    assert _detect_language("Where is my order?") == "English"
    assert _detect_language("12345") == "Other"


def test_internal_notes_are_excluded_from_reply_context():
    messages = [
        {"sender_type": "customer", "content": "My account is locked.", "is_internal": False},
        {"sender_type": "agent", "content": "Internal escalation details.", "is_internal": True},
        {"sender_type": "agent", "content": "Can you share the error?", "is_internal": False},
    ]

    context = _customer_visible_context(messages)

    assert "My account is locked." in context
    assert "Can you share the error?" in context
    assert "Internal escalation details." not in context


def test_language_uses_latest_customer_message_not_agent_message():
    messages = [
        {"sender_type": "customer", "content": "سلام، مشکل دارم", "is_internal": False},
        {"sender_type": "agent", "content": "Hello, how can I help?", "is_internal": False},
    ]

    assert _detect_language(_latest_customer_message(messages)) == "Persian"


def test_smart_reply_schema_accepts_three_distinct_tones():
    response = SmartReplyGenerationResponse(
        variants=[
            SmartReplyVariant(tone="professional", content="Dear customer, we can help."),
            SmartReplyVariant(tone="friendly", content="Hi there! Happy to help."),
            SmartReplyVariant(tone="concise", content="Please share the error message."),
        ],
        sources=[],
        language="English",
        has_sufficient_context=False,
        model="test-model",
    )

    assert [variant.tone for variant in response.variants] == [
        "professional",
        "friendly",
        "concise",
    ]
