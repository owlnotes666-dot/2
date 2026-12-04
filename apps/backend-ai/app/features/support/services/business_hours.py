"""Business-hours arithmetic for Support SLA deadlines.

Uses IANA timezone data so daylight-saving transitions are applied correctly.
Weekdays use ISO numbering (Monday=1).
"""
from __future__ import annotations

import calendar as month_calendar
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


@dataclass(frozen=True)
class BusinessCalendar:
    code: str
    timezone: str
    opens_at: time = time(9, 0)
    closes_at: time = time(17, 0)
    workdays: frozenset[int] = frozenset({1, 2, 3, 4, 5})
    holidays: frozenset[date] = frozenset()
    working_day_overrides: frozenset[date] = frozenset()


DEFAULT_CALENDARS = {
    "europe": BusinessCalendar(code="europe", timezone="Europe/Berlin"),
    "usa": BusinessCalendar(code="usa", timezone="America/New_York"),
}


def _easter_sunday(year: int) -> date:
    a = year % 19
    b, c = divmod(year, 100)
    d, e = divmod(b, 4)
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    month = (h + l - 7 * m + 114) // 31
    day = (h + l - 7 * m + 114) % 31 + 1
    return date(year, month, day)


def _nth_weekday(year: int, month: int, weekday: int, occurrence: int) -> date:
    first_weekday, _ = month_calendar.monthrange(year, month)
    return date(year, month, 1 + (weekday - first_weekday) % 7 + (occurrence - 1) * 7)


def _last_weekday(year: int, month: int, weekday: int) -> date:
    last_day = month_calendar.monthrange(year, month)[1]
    last_weekday = date(year, month, last_day).weekday()
    return date(year, month, last_day - (last_weekday - weekday) % 7)


def default_holidays(code: str, year: int) -> frozenset[date]:
    """Nationwide German public holidays or US federal holidays."""
    if code == "europe":
        easter = _easter_sunday(year)
        return frozenset({
            date(year, 1, 1), easter - timedelta(days=2),
            easter + timedelta(days=1), date(year, 5, 1),
            easter + timedelta(days=39), easter + timedelta(days=50),
            date(year, 10, 3), date(year, 12, 25), date(year, 12, 26),
        })
    if code == "usa":
        fixed = [date(year, 1, 1), date(year, 6, 19),
                 date(year, 7, 4), date(year, 11, 11), date(year, 12, 25)]
        observed = set()
        for holiday in fixed:
            if holiday.weekday() == 5:
                observed.add(holiday - timedelta(days=1))
            elif holiday.weekday() == 6:
                observed.add(holiday + timedelta(days=1))
            else:
                observed.add(holiday)
        observed.update({
            _nth_weekday(year, 1, 0, 3), _nth_weekday(year, 2, 0, 3),
            _last_weekday(year, 5, 0), _nth_weekday(year, 9, 0, 1),
            _nth_weekday(year, 10, 0, 2), _nth_weekday(year, 11, 3, 4),
        })
        # Federal observance can fall on Dec 31 of the prior calendar year.
        if date(year + 1, 1, 1).weekday() == 5:
            observed.add(date(year, 12, 31))
        return frozenset(observed)
    raise ValueError("Unsupported business calendar code.")


def _validate_calendar(calendar: BusinessCalendar) -> ZoneInfo:
    if calendar.opens_at >= calendar.closes_at:
        raise ValueError("Business opening time must be before closing time.")
    if not calendar.workdays or any(day not in range(1, 8) for day in calendar.workdays):
        raise ValueError("Business workdays must use ISO weekday values 1 through 7.")
    try:
        return ZoneInfo(calendar.timezone)
    except ZoneInfoNotFoundError as exc:
        raise ValueError("Unknown IANA timezone for business calendar.") from exc


def _is_working_day(day: date, calendar: BusinessCalendar) -> bool:
    if day in calendar.working_day_overrides:
        return True
    return day.isoweekday() in calendar.workdays and day not in calendar.holidays


def _local_bounds(day: date, calendar: BusinessCalendar, zone: ZoneInfo) -> tuple[datetime, datetime]:
    return (
        datetime.combine(day, calendar.opens_at, tzinfo=zone),
        datetime.combine(day, calendar.closes_at, tzinfo=zone),
    )


def add_business_minutes(start_at: datetime, minutes: int, calendar: BusinessCalendar) -> datetime:
    """Add business minutes, skipping weekends, holidays and off-hours."""
    if isinstance(minutes, bool) or not isinstance(minutes, int) or minutes < 0:
        raise ValueError("Business minutes must be a non-negative integer.")
    if start_at.tzinfo is None or start_at.utcoffset() is None:
        raise ValueError("start_at must be timezone-aware.")
    zone = _validate_calendar(calendar)
    current = start_at.astimezone(zone)
    remaining = minutes
    if remaining == 0:
        return current.astimezone(timezone.utc)

    for _ in range(3660):
        if not _is_working_day(current.date(), calendar):
            current = datetime.combine(current.date() + timedelta(days=1), calendar.opens_at, tzinfo=zone)
            continue
        opening, closing = _local_bounds(current.date(), calendar, zone)
        if current < opening:
            current = opening
        elif current >= closing:
            current = datetime.combine(current.date() + timedelta(days=1), calendar.opens_at, tzinfo=zone)
            continue
        current_utc = current.astimezone(timezone.utc)
        opening_utc = opening.astimezone(timezone.utc)
        closing_utc = closing.astimezone(timezone.utc)
        if current_utc < opening_utc:
            current = opening
            current_utc = opening_utc
        elif current_utc >= closing_utc:
            current = datetime.combine(current.date() + timedelta(days=1), calendar.opens_at, tzinfo=zone)
            continue
        available = int((closing_utc - current_utc).total_seconds() // 60)
        if remaining <= available:
            return (current_utc + timedelta(minutes=remaining)).astimezone(timezone.utc)
        remaining -= available
        current = datetime.combine(current.date() + timedelta(days=1), calendar.opens_at, tzinfo=zone)
    raise ValueError("Unable to calculate business deadline within the supported horizon.")


def business_minutes_between(start_at: datetime, end_at: datetime, calendar: BusinessCalendar) -> int:
    """Count whole business minutes in [start_at, end_at)."""
    if start_at.tzinfo is None or end_at.tzinfo is None:
        raise ValueError("Both datetimes must be timezone-aware.")
    if end_at <= start_at:
        return 0
    zone = _validate_calendar(calendar)
    cursor = start_at.astimezone(zone)
    finish = end_at.astimezone(zone)
    total = 0
    while cursor.date() <= finish.date():
        if _is_working_day(cursor.date(), calendar):
            opening, closing = _local_bounds(cursor.date(), calendar, zone)
            left = max(cursor.astimezone(timezone.utc), opening.astimezone(timezone.utc))
            right = min(finish.astimezone(timezone.utc), closing.astimezone(timezone.utc))
            if right > left:
                total += int((right - left).total_seconds() // 60)
        cursor = datetime.combine(cursor.date() + timedelta(days=1), time.min, tzinfo=zone)
    return total


def default_calendar(
    code: str, *, holidays: frozenset[date] = frozenset(),
    working_day_overrides: frozenset[date] = frozenset(),
) -> BusinessCalendar:
    if code not in DEFAULT_CALENDARS:
        raise ValueError("Calendar must be 'europe' or 'usa'.")
    base = DEFAULT_CALENDARS[code]
    return BusinessCalendar(
        code=base.code, timezone=base.timezone, opens_at=base.opens_at,
        closes_at=base.closes_at, workdays=base.workdays, holidays=holidays,
        working_day_overrides=working_day_overrides,
    )
