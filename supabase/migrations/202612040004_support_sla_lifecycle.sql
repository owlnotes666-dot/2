-- Deterministic SLA lifecycle: business-time deadlines, first response and resolution.
-- SECURITY DEFINER trigger functions keep lifecycle writes out of direct client access.

CREATE OR REPLACE FUNCTION support.gregorian_easter_sunday(p_year integer)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    a integer; b integer; c integer; d integer; e integer;
    f integer; g integer; h integer; i integer; k integer;
    l integer; m integer; month_no integer; day_no integer;
BEGIN
    a := p_year % 19;
    b := p_year / 100;
    c := p_year % 100;
    d := b / 4;
    e := b % 4;
    f := (b + 8) / 25;
    g := (b - f + 1) / 3;
    h := (19 * a + b - d - g + 15) % 30;
    i := c / 4;
    k := c % 4;
    l := (32 + 2 * e + 2 * i - h - k) % 7;
    m := (a + 11 * h + 22 * l) / 451;
    month_no := (h + l - 7 * m + 114) / 31;
    day_no := ((h + l - 7 * m + 114) % 31) + 1;
    RETURN make_date(p_year, month_no, day_no);
END;
$$;

CREATE OR REPLACE FUNCTION support.is_default_business_holiday(
    p_calendar_code text,
    p_day date
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
    y integer := extract(year FROM p_day)::integer;
    easter date;
    observed date;
BEGIN
    easter := support.gregorian_easter_sunday(y);
    IF p_calendar_code = 'europe' THEN
        RETURN p_day IN (
            make_date(y, 1, 1), easter - 2, easter + 1,
            make_date(y, 5, 1), easter + 39, easter + 50,
            make_date(y, 10, 3), make_date(y, 12, 25), make_date(y, 12, 26)
        );
    ELSIF p_calendar_code = 'usa' THEN
        -- Fixed federal holidays with nearest-weekday observance.
        FOREACH observed IN ARRAY ARRAY[
            CASE WHEN extract(isodow FROM make_date(y,1,1)) = 6 THEN make_date(y,1,1)-1
                 WHEN extract(isodow FROM make_date(y,1,1)) = 7 THEN make_date(y,1,2)
                 ELSE make_date(y,1,1) END,
            CASE WHEN extract(isodow FROM make_date(y,6,19)) = 6 THEN make_date(y,6,18)
                 WHEN extract(isodow FROM make_date(y,6,19)) = 7 THEN make_date(y,6,20)
                 ELSE make_date(y,6,19) END,
            CASE WHEN extract(isodow FROM make_date(y,7,4)) = 6 THEN make_date(y,7,3)
                 WHEN extract(isodow FROM make_date(y,7,4)) = 7 THEN make_date(y,7,5)
                 ELSE make_date(y,7,4) END,
            CASE WHEN extract(isodow FROM make_date(y,11,11)) = 6 THEN make_date(y,11,10)
                 WHEN extract(isodow FROM make_date(y,11,11)) = 7 THEN make_date(y,11,12)
                 ELSE make_date(y,11,11) END,
            CASE WHEN extract(isodow FROM make_date(y,12,25)) = 6 THEN make_date(y,12,24)
                 WHEN extract(isodow FROM make_date(y,12,25)) = 7 THEN make_date(y,12,26)
                 ELSE make_date(y,12,25) END
        ] LOOP
            IF p_day = observed THEN RETURN true; END IF;
        END LOOP;
        RETURN p_day IN (
            make_date(y,1,1) + ((8 - extract(isodow FROM make_date(y,1,1))::integer) % 7) + 14,
            make_date(y,2,1) + ((8 - extract(isodow FROM make_date(y,2,1))::integer) % 7) + 14,
            make_date(y,5,31) - ((extract(isodow FROM make_date(y,5,31))::integer + 6) % 7),
            make_date(y,9,1) + ((8 - extract(isodow FROM make_date(y,9,1))::integer) % 7),
            make_date(y,10,1) + ((8 - extract(isodow FROM make_date(y,10,1))::integer) % 7) + 7,
            make_date(y,11,1) + ((11 - extract(isodow FROM make_date(y,11,1))::integer + 7) % 7) + 21
        ) OR (
            p_day = make_date(y,12,31)
            AND extract(isodow FROM make_date(y + 1,1,1)) = 6
        );
    END IF;
    RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION support.add_business_minutes(
    p_start_at timestamptz,
    p_minutes integer,
    p_calendar_id uuid
)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_calendar support.business_calendars;
    v_local timestamp without time zone;
    v_day date;
    v_open timestamp without time zone;
    v_close timestamp without time zone;
    v_available integer;
    v_remaining integer := p_minutes;
    v_override support.business_calendar_holidays;
    v_is_workday boolean;
    v_iterations integer := 0;
BEGIN
    IF p_start_at IS NULL OR p_minutes < 0 OR p_calendar_id IS NULL THEN
        RAISE EXCEPTION 'Invalid business-time calculation input.' USING ERRCODE = 'P0001';
    END IF;
    SELECT * INTO v_calendar FROM support.business_calendars WHERE id = p_calendar_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Business calendar not found.' USING ERRCODE = 'P0001';
    END IF;
    IF v_remaining = 0 THEN RETURN p_start_at; END IF;

    v_local := p_start_at AT TIME ZONE v_calendar.timezone;
    LOOP
        v_iterations := v_iterations + 1;
        IF v_iterations > 3660 THEN
            RAISE EXCEPTION 'Business deadline exceeds supported horizon.' USING ERRCODE = 'P0001';
        END IF;
        v_day := v_local::date;

        SELECT * INTO v_override
        FROM support.business_calendar_holidays
        WHERE calendar_id = p_calendar_id AND holiday_date = v_day;

        IF FOUND THEN
            v_is_workday := v_override.is_working_day;
        ELSE
            v_is_workday := extract(isodow FROM v_day)::integer = ANY(v_calendar.workdays)
                AND NOT support.is_default_business_holiday(v_calendar.code, v_day);
        END IF;

        IF NOT v_is_workday THEN
            v_local := (v_day + 1) + v_calendar.opens_at;
            CONTINUE;
        END IF;

        v_open := v_day + v_calendar.opens_at;
        v_close := v_day + v_calendar.closes_at;
        IF v_local < v_open THEN
            v_local := v_open;
        ELSIF v_local >= v_close THEN
            v_local := (v_day + 1) + v_calendar.opens_at;
            CONTINUE;
        END IF;

        v_available := floor(extract(epoch FROM (v_close - v_local)) / 60)::integer;
        IF v_remaining <= v_available THEN
            RETURN (v_local + make_interval(mins => v_remaining)) AT TIME ZONE v_calendar.timezone;
        END IF;
        v_remaining := v_remaining - v_available;
        v_local := (v_day + 1) + v_calendar.opens_at;
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION support.initialize_ticket_sla_row(
    p_ticket_id uuid,
    p_team_id uuid,
    p_priority text,
    p_created_at timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_calendar_id uuid;
    v_policy support.sla_policies;
BEGIN
    IF p_ticket_id IS NULL OR p_created_at IS NULL THEN
        RAISE EXCEPTION 'Ticket and creation timestamp are required.' USING ERRCODE = 'P0001';
    END IF;

    SELECT tbc.calendar_id INTO v_calendar_id
    FROM support.team_business_calendars tbc
    WHERE tbc.team_id = p_team_id;

    IF v_calendar_id IS NULL THEN
        SELECT id INTO v_calendar_id
        FROM support.business_calendars
        WHERE code = 'europe';
    END IF;

    SELECT * INTO v_policy
    FROM support.sla_policies
    WHERE priority = p_priority AND is_active = true
    LIMIT 1;

    IF v_calendar_id IS NULL OR v_policy.id IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO support.ticket_sla(
        ticket_id, calendar_id, policy_id,
        first_response_due_at, resolution_due_at, resolution_started_at, created_at, updated_at
    )
    VALUES (
        p_ticket_id, v_calendar_id, v_policy.id,
        support.add_business_minutes(p_created_at, v_policy.first_response_minutes, v_calendar_id),
        support.add_business_minutes(p_created_at, v_policy.resolution_minutes, v_calendar_id),
        p_created_at, p_created_at, now()
    )
    ON CONFLICT (ticket_id) DO NOTHING;
END;
$$;
CREATE OR REPLACE FUNCTION support.initialize_ticket_sla()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_calendar_id uuid;
    v_policy support.sla_policies;
    v_created timestamptz := COALESCE(NEW.created_at, now());
BEGIN
    SELECT tbc.calendar_id INTO v_calendar_id
    FROM support.team_business_calendars tbc
    WHERE tbc.team_id = NEW.team_id;

    IF v_calendar_id IS NULL THEN
        SELECT id INTO v_calendar_id FROM support.business_calendars WHERE code = 'europe';
    END IF;

    SELECT * INTO v_policy
    FROM support.sla_policies
    WHERE priority = NEW.priority::text AND is_active = true
    LIMIT 1;

    IF v_calendar_id IS NULL OR NOT FOUND THEN
        RETURN NEW;
    END IF;

    INSERT INTO support.ticket_sla(
        ticket_id, calendar_id, policy_id,
        first_response_due_at, resolution_due_at, resolution_started_at, created_at, updated_at
    )
    VALUES (
        NEW.id, v_calendar_id, v_policy.id,
        support.add_business_minutes(v_created, v_policy.first_response_minutes, v_calendar_id),
        support.add_business_minutes(v_created, v_policy.resolution_minutes, v_calendar_id),
        v_created, v_created, now()
    )
    ON CONFLICT (ticket_id) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION support.refresh_ticket_sla_policy()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_calendar_id uuid;
    v_policy support.sla_policies;
BEGIN
    SELECT tbc.calendar_id INTO v_calendar_id
    FROM support.team_business_calendars tbc WHERE tbc.team_id = NEW.team_id;
    IF v_calendar_id IS NULL THEN
        SELECT id INTO v_calendar_id FROM support.business_calendars WHERE code = 'europe';
    END IF;
    SELECT * INTO v_policy FROM support.sla_policies
    WHERE priority = NEW.priority::text AND is_active = true LIMIT 1;
    IF v_calendar_id IS NULL OR v_policy.id IS NULL THEN RETURN NEW; END IF;

    UPDATE support.ticket_sla
    SET calendar_id = v_calendar_id,
        policy_id = v_policy.id,
        first_response_due_at = CASE WHEN first_responded_at IS NULL
            THEN support.add_business_minutes(NEW.created_at, v_policy.first_response_minutes, v_calendar_id)
            ELSE first_response_due_at END,
        resolution_due_at = CASE WHEN resolved_at IS NULL
            THEN support.add_business_minutes(resolution_started_at, v_policy.resolution_minutes, v_calendar_id)
            ELSE resolution_due_at END,
        updated_at = now()
    WHERE ticket_id = NEW.id;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION support.capture_ticket_first_response()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_ticket_id uuid;
BEGIN
    IF NEW.sender_type::text <> 'agent' OR NEW.is_internal = true THEN RETURN NEW; END IF;
    SELECT ticket_id INTO v_ticket_id
    FROM support.conversations WHERE id = NEW.conversation_id;
    IF v_ticket_id IS NOT NULL THEN
        UPDATE support.ticket_sla
        SET first_responded_at = NEW.created_at,
            first_response_breached_at = CASE
                WHEN NEW.created_at > first_response_due_at
                THEN COALESCE(first_response_breached_at, NEW.created_at)
                ELSE first_response_breached_at
            END,
            updated_at = now()
        WHERE ticket_id = v_ticket_id AND first_responded_at IS NULL;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION support.capture_ticket_resolution()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.status::text IN ('resolved', 'closed') THEN
        UPDATE support.ticket_sla
        SET resolved_at = COALESCE(resolved_at, now()),
            resolution_breached_at = CASE
                WHEN COALESCE(resolved_at, now()) > resolution_due_at
                THEN COALESCE(resolution_breached_at, COALESCE(resolved_at, now()))
                ELSE resolution_breached_at
            END,
            updated_at = now()
        WHERE ticket_id = NEW.id;
    ELSIF OLD.status::text IN ('resolved', 'closed') THEN
        UPDATE support.ticket_sla s
        SET resolved_at = NULL,
            resolution_started_at = now(),
            resolution_due_at = support.add_business_minutes(
                now(),
                (SELECT p.resolution_minutes FROM support.sla_policies p WHERE p.id = s.policy_id),
                s.calendar_id
            ),
            resolution_breached_at = NULL,
            updated_at = now()
        WHERE ticket_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;

ALTER FUNCTION support.gregorian_easter_sunday(integer) OWNER TO postgres;
ALTER FUNCTION support.is_default_business_holiday(text, date) OWNER TO postgres;
ALTER FUNCTION support.add_business_minutes(timestamptz, integer, uuid) OWNER TO postgres;
ALTER FUNCTION support.initialize_ticket_sla_row(uuid, uuid, text, timestamptz) OWNER TO postgres;
ALTER FUNCTION support.initialize_ticket_sla() OWNER TO postgres;
ALTER FUNCTION support.refresh_ticket_sla_policy() OWNER TO postgres;
ALTER FUNCTION support.capture_ticket_first_response() OWNER TO postgres;
ALTER FUNCTION support.capture_ticket_resolution() OWNER TO postgres;

REVOKE ALL ON FUNCTION support.gregorian_easter_sunday(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.is_default_business_holiday(text, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.add_business_minutes(timestamptz, integer, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.initialize_ticket_sla_row(uuid, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tickets_initialize_sla ON support.tickets;
CREATE TRIGGER tickets_initialize_sla
AFTER INSERT ON support.tickets
FOR EACH ROW EXECUTE FUNCTION support.initialize_ticket_sla();

DROP TRIGGER IF EXISTS tickets_refresh_sla_policy ON support.tickets;
CREATE TRIGGER tickets_refresh_sla_policy
AFTER UPDATE OF priority, team_id ON support.tickets
FOR EACH ROW WHEN (OLD.priority IS DISTINCT FROM NEW.priority OR OLD.team_id IS DISTINCT FROM NEW.team_id)
EXECUTE FUNCTION support.refresh_ticket_sla_policy();

DROP TRIGGER IF EXISTS messages_capture_first_response ON support.messages;
CREATE TRIGGER messages_capture_first_response
AFTER INSERT ON support.messages
FOR EACH ROW EXECUTE FUNCTION support.capture_ticket_first_response();

DROP TRIGGER IF EXISTS tickets_capture_resolution ON support.tickets;
CREATE TRIGGER tickets_capture_resolution
AFTER UPDATE OF status ON support.tickets
FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION support.capture_ticket_resolution();

-- Backfill existing tickets that do not yet have an SLA record.
DO $$
DECLARE r record;
BEGIN
    FOR r IN SELECT * FROM support.tickets t
             WHERE NOT EXISTS (SELECT 1 FROM support.ticket_sla s WHERE s.ticket_id = t.id)
    LOOP
        PERFORM support.initialize_ticket_sla_row(r.id, r.team_id, r.priority::text, r.created_at);
    END LOOP;
END;
$$;
