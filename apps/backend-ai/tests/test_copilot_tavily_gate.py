from app.features.support.services.copilot_service import (
    TAVILY_FALLBACK_SIMILARITY_THRESHOLD,
    _should_use_tavily,
)


def test_tavily_runs_when_no_internal_knowledge_matches():
    assert _should_use_tavily([]) is True


def test_tavily_skips_when_internal_match_meets_threshold():
    assert _should_use_tavily([{"similarity": TAVILY_FALLBACK_SIMILARITY_THRESHOLD}]) is False
    assert _should_use_tavily([{"similarity": 0.72}, {"similarity": 0.41}]) is False


def test_tavily_runs_when_best_internal_match_is_below_threshold():
    assert _should_use_tavily([{"similarity": 0.449}]) is True


def test_tavily_treats_missing_similarity_as_zero():
    assert _should_use_tavily([{}]) is True
