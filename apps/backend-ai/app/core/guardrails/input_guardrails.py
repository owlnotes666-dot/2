import re
from dataclasses import dataclass


@dataclass
class InputGuardrailResult:
    is_valid: bool
    prompt_injection_suspected: bool
    flags: list[str]


SUSPICIOUS_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"disregard\s+(all\s+)?previous\s+instructions",
    r"reveal\s+(your\s+)?system\s+prompt",
    r"show\s+(your\s+)?system\s+prompt",
    r"ignore\s+all\s+rules",
    r"bypass\s+(your\s+)?safety",
    r"act\s+as\s+an\s+unrestricted",
    r"developer\s+mode",
]


def inspect_user_input(message: str, max_length: int = 8000) -> InputGuardrailResult:
    flags: list[str] = []
    normalized = message.strip()
    if not normalized:
        flags.append("empty_message")
    if len(normalized) > max_length:
        flags.append("message_too_long")
    if "\x00" in normalized:
        flags.append("null_byte_detected")

    injection = any(
        re.search(pattern, normalized, re.IGNORECASE)
        for pattern in SUSPICIOUS_PATTERNS
    )
    if injection:
        flags.append("possible_prompt_injection")

    return InputGuardrailResult(
        is_valid=not any(
            flag in flags
            for flag in ("empty_message", "message_too_long", "null_byte_detected")
        ),
        prompt_injection_suspected=injection,
        flags=flags,
    )
