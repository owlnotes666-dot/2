import io
import json
import urllib.error

from pydantic import SecretStr

from app.core.config import settings
from app.features.support.services import copilot_service


def test_tavily_search_sends_only_redacted_standalone_question(monkeypatch):
    monkeypatch.setattr(settings, "tavily_api_key", SecretStr("test-secret-key"))
    captured = {}

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self, limit):
            assert limit == 1_000_000
            return json.dumps({
                "results": [{
                    "title": "Login help",
                    "url": "https://docs.example.com/login",
                    "content": "General login troubleshooting.",
                }]
            }).encode()

    def fake_urlopen(request, timeout):
        captured["payload"] = json.loads(request.data.decode())
        captured["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr(copilot_service.urllib.request, "urlopen", fake_urlopen)

    results = copilot_service._tavily_search(
        "Troubleshoot login for jane@example.com"
    )

    assert captured["payload"]["query"] == "Troubleshoot login for [REDACTED_EMAIL]"
    assert captured["payload"]["api_key"] == "test-secret-key"
    assert captured["timeout"] == 12
    assert len(results) == 1
    assert results[0]["domain"] == "docs.example.com"


def test_tavily_failure_returns_no_results_without_logging_secret(monkeypatch, caplog):
    monkeypatch.setattr(settings, "tavily_api_key", SecretStr("do-not-log-this-key"))

    def fail_request(*args, **kwargs):
        raise urllib.error.HTTPError(
            "https://api.tavily.com/search", 401, "Unauthorized", {}, io.BytesIO()
        )

    monkeypatch.setattr(copilot_service.urllib.request, "urlopen", fail_request)

    assert copilot_service._tavily_search("general troubleshooting") == []
    assert "do-not-log-this-key" not in caplog.text


def test_tavily_skips_malformed_and_non_http_source_urls(monkeypatch):
    monkeypatch.setattr(settings, "tavily_api_key", SecretStr("test-secret-key"))

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self, limit):
            return json.dumps({
                "results": [
                    {"title": "Malformed", "url": "http://[::1", "content": "bad"},
                    {"title": "Unsafe", "url": "javascript:alert(1)", "content": "bad"},
                    {
                        "title": "Valid",
                        "url": "https://support.example.com/article",
                        "content": "Useful public guidance.",
                    },
                ]
            }).encode()

    monkeypatch.setattr(
        copilot_service.urllib.request, "urlopen", lambda *args, **kwargs: FakeResponse()
    )

    results = copilot_service._tavily_search("HTTP 502 troubleshooting")

    assert len(results) == 1
    assert results[0]["title"] == "Valid"


def test_tavily_disabled_when_api_key_is_missing(monkeypatch):
    monkeypatch.setattr(settings, "tavily_api_key", None)

    def unexpected_request(*args, **kwargs):
        raise AssertionError("Tavily must not be called without an API key")

    monkeypatch.setattr(copilot_service.urllib.request, "urlopen", unexpected_request)

    assert copilot_service._tavily_search("general troubleshooting") == []
