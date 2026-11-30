from dataclasses import dataclass

from app.core.guardrails.pii_guardrails import inspect_pii


@dataclass
class OutputGuardrailResult:
    is_safe: bool
    flags: list[str]
    sanitized_content: str


def inspect_ai_output(content: str, max_length: int = 12000) -> OutputGuardrailResult:
    normalized = content.strip()
    flags: list[str] = []
    if not normalized:
        flags.append("empty_output")
    if len(normalized) > max_length:
        flags.append("output_too_long")

    pii = inspect_pii(normalized)
    if pii.contains_pii:
        flags.append("possible_sensitive_data")

    return OutputGuardrailResult(
        is_safe=not flags,
        flags=flags,
        sanitized_content=pii.redacted_content,
    )
