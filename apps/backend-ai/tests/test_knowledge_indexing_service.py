from app.features.support.services.knowledge_indexing_service import (
    CHUNK_SIZE,
    _split_text,
)


def test_split_text_returns_no_chunks_for_empty_input():
    assert _split_text("   \n\n  ") == []


def test_split_text_preserves_paragraph_boundaries():
    chunks = _split_text("First paragraph with context.\n\nSecond paragraph with details.")
    assert len(chunks) == 1
    assert "First paragraph with context.\n\nSecond paragraph with details." in chunks[0]


def test_split_text_repeats_section_heading_across_chunks():
    content = " ".join(f"Sentence {index} has useful support guidance." for index in range(100))
    chunks = _split_text(f"## Troubleshooting\n\n{content}")

    assert len(chunks) > 1
    assert all(chunk.startswith("## Troubleshooting") for chunk in chunks)


def test_split_text_keeps_normal_chunks_within_target_size():
    content = " ".join(f"Sentence {index} has useful support guidance." for index in range(100))
    chunks = _split_text(f"## Troubleshooting\n\n{content}")

    assert all(len(chunk) <= CHUNK_SIZE for chunk in chunks)


def test_split_text_does_not_break_an_unbroken_token():
    token = "x" * (CHUNK_SIZE + 50)
    chunks = _split_text(token)

    assert chunks == [token]
