from datetime import date, datetime, time, timezone

import pytest

from app.features.support.services.business_hours import (
    BusinessCalendar,
    add_business_minutes,
    business_minutes_between,
    default_calendar,
    default_holidays,
)


def test_europe_friday_deadline_skips_weekend():
    calendar = default_calendar("europe")
    start = datetime(2026, 12, 4, 16, 0, tzinfo=timezone.utc)  # 17:00 Berlin
    assert add_business_minutes(start, 120, calendar) == datetime(2026, 12, 7, 10, 0, tzinfo=timezone.utc)


def test_deadline_starts_at_opening_when_created_outside_hours():
    calendar = default_calendar("usa")
    start = datetime(2026, 12, 7, 12, 0, tzinfo=timezone.utc)  # 07:00 New York
    assert add_business_minutes(start, 60, calendar) == datetime(2026, 12, 7, 15, 0, tzinfo=timezone.utc)


def test_deadline_skips_german_public_holiday():
    calendar = default_calendar("europe", holidays=default_holidays("europe", 2026))
    start = datetime(2026, 12, 24, 15, 0, tzinfo=timezone.utc)  # 16:00 Berlin
    assert add_business_minutes(start, 480, calendar) == datetime(2026, 12, 28, 15, 0, tzinfo=timezone.utc)


def test_us_federal_holidays_include_observed_independence_day():
    assert date(2026, 7, 3) in default_holidays("usa", 2026)


def test_dst_uses_iana_timezone():
    calendar = default_calendar("europe")
    start = datetime(2026, 3, 27, 8, 0, tzinfo=timezone.utc)
    assert add_business_minutes(start, 480, calendar) == datetime(2026, 3, 27, 16, 0, tzinfo=timezone.utc)


def test_business_minutes_count_only_open_window():
    calendar = default_calendar("europe")
    start = datetime(2026, 12, 7, 7, 0, tzinfo=timezone.utc)  # 08:00 Berlin
    end = datetime(2026, 12, 7, 17, 0, tzinfo=timezone.utc)   # 18:00 Berlin
    assert business_minutes_between(start, end, calendar) == 480


def test_invalid_naive_datetime_is_rejected():
    with pytest.raises(ValueError):
        add_business_minutes(datetime(2026, 1, 1), 30, default_calendar("usa"))


def test_custom_weekday_calendar_and_working_day_override():
    override = date(2026, 12, 12)  # Saturday, explicitly opened by admin
    calendar = BusinessCalendar(
        code="custom", timezone="Europe/Berlin", opens_at=time(10),
        closes_at=time(16), workdays=frozenset({1, 2, 3, 4, 5}),
        holidays=frozenset({override}), working_day_overrides=frozenset({override}),
    )
    start = datetime(2026, 12, 12, 9, 0, tzinfo=timezone.utc)
    assert add_business_minutes(start, 60, calendar) == datetime(2026, 12, 12, 10, 0, tzinfo=timezone.utc)


def test_negative_business_minutes_are_rejected():
    with pytest.raises(ValueError):
        add_business_minutes(datetime(2026, 1, 1, tzinfo=timezone.utc), -1, default_calendar("usa"))
