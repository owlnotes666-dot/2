from datetime import datetime, time, timezone

import pytest

from app.features.support.services.business_hours import BusinessCalendar
from app.features.support.services.sla_service import _sla_metric


CALENDAR = BusinessCalendar(
    code="test",
    timezone="Europe/Berlin",
    opens_at=time(9, 0),
    closes_at=time(17, 0),
)


def utc(value: str) -> datetime:
    return datetime.fromisoformat(value).replace(tzinfo=timezone.utc)


def test_sla_metric_on_track_reports_remaining_business_minutes():
    start = utc("2026-12-07T08:00:00")
    due = utc("2026-12-07T12:00:00")
    now = utc("2026-12-07T09:00:00")

    status, remaining, consumed = _sla_metric(
        start, due, None, 240, 80, CALENDAR, now
    )

    assert status == "on_track"
    assert remaining == 180
    assert consumed == 25.0


def test_sla_metric_becomes_at_risk_at_configured_consumption_threshold():
    start = utc("2026-12-07T08:00:00")
    due = utc("2026-12-07T12:00:00")
    now = utc("2026-12-07T11:15:00")

    status, remaining, consumed = _sla_metric(
        start, due, None, 240, 80, CALENDAR, now
    )

    assert status == "at_risk"
    assert remaining == 45
    assert consumed == 81.2


def test_sla_metric_marks_open_ticket_breached_after_deadline():
    start = utc("2026-12-07T08:00:00")
    due = utc("2026-12-07T12:00:00")
    now = utc("2026-12-07T12:01:00")

    status, remaining, consumed = _sla_metric(
        start, due, None, 240, 80, CALENDAR, now
    )

    assert status == "breached"
    assert remaining == 0
    assert consumed == 100.0


def test_sla_metric_marks_late_completion_as_breached():
    start = utc("2026-12-07T08:00:00")
    due = utc("2026-12-07T12:00:00")
    completed = utc("2026-12-07T12:30:00")
    now = utc("2026-12-07T13:00:00")

    status, remaining, consumed = _sla_metric(
        start, due, completed, 240, 80, CALENDAR, now
    )

    assert status == "breached"
    assert remaining == 0
    assert consumed == 100.0


def test_sla_metric_marks_on_time_completion_as_completed():
    start = utc("2026-12-07T08:00:00")
    due = utc("2026-12-07T12:00:00")
    completed = utc("2026-12-07T10:00:00")
    now = utc("2026-12-07T13:00:00")

    status, remaining, consumed = _sla_metric(
        start, due, completed, 240, 80, CALENDAR, now
    )

    assert status == "completed"
    assert remaining == 0
    assert consumed == 50.0
