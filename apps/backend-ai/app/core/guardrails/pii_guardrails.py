import re
from dataclasses import dataclass


@dataclass
class PIIGuardrailResult:
    contains_pii: bool
    redacted_content: str
    detected_types: list[str]


PII_PATTERNS = {
    "email": r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b",
    "phone": r"(?<!\w)(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{2,4}\)?[-.\s]?)?\d{3,4}[-.\s]?\d{3,4}(?!\w)",
    "ssn": r"\b\d{3}-\d{2}-\d{4}\b",
}


def inspect_pii(content: str) -> PIIGuardrailResult:
    redacted = content
    detected: list[str] = []
    for pii_type, pattern in PII_PATTERNS.items():
        if re.search(pattern, redacted, re.IGNORECASE):
            detected.append(pii_type)
            redacted = re.sub(
                pattern,
                f"[REDACTED_{pii_type.upper()}]",
                redacted,
                flags=re.IGNORECASE,
            )
    return PIIGuardrailResult(bool(detected), redacted, detected)
