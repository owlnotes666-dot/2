-- Admin-only configuration RPCs for Support SLA calendars and policies.
-- Writes are intentionally not granted directly to authenticated clients.

CREATE OR REPLACE FUNCTION support.admin_upsert_business_calendar(
    p_code text,
    p_name text,
    p_timezone text,
    p_opens_at time,
    p_closes_at time,
    p_workdays smallint[]
)
RETURNS support.business_calendars
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_row support.business_calendars;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role = 'admin'::support.support_role
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.' USING ERRCODE = 'P0001';
    END IF;
    IF length(trim(coalesce(p_code, ''))) NOT BETWEEN 1 AND 80
       OR length(trim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 120
       OR length(trim(coalesce(p_timezone, ''))) NOT BETWEEN 1 AND 100
       OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names z WHERE z.name = trim(p_timezone))
       OR p_opens_at IS NULL OR p_closes_at IS NULL OR p_opens_at >= p_closes_at
       OR p_workdays IS NULL OR cardinality(p_workdays) NOT BETWEEN 1 AND 7
       OR array_position(p_workdays, NULL::smallint) IS NOT NULL
       OR EXISTS (
           SELECT 1 FROM unnest(p_workdays) d
           WHERE d < 1 OR d > 7
       )
       OR cardinality(ARRAY(SELECT DISTINCT d FROM unnest(p_workdays) d)) <> cardinality(p_workdays)
    THEN
        RAISE EXCEPTION 'Invalid business calendar configuration.' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO support.business_calendars(code, name, timezone, opens_at, closes_at, workdays, updated_at)
    VALUES (lower(trim(p_code)), trim(p_name), trim(p_timezone), p_opens_at, p_closes_at, p_workdays, now())
    ON CONFLICT (code) DO UPDATE
    SET name = EXCLUDED.name, timezone = EXCLUDED.timezone,
        opens_at = EXCLUDED.opens_at, closes_at = EXCLUDED.closes_at,
        workdays = EXCLUDED.workdays, updated_at = now()
    RETURNING * INTO v_row;
    RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION support.admin_set_team_business_calendar(
    p_team_id uuid,
    p_calendar_id uuid
)
RETURNS support.team_business_calendars
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_row support.team_business_calendars;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role = 'admin'::support.support_role
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.' USING ERRCODE = 'P0001';
    END IF;
    IF p_team_id IS NULL OR p_calendar_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM support.teams t WHERE t.id = p_team_id)
       OR NOT EXISTS (SELECT 1 FROM support.business_calendars c WHERE c.id = p_calendar_id)
    THEN
        RAISE EXCEPTION 'Valid team and business calendar are required.' USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO support.team_business_calendars(team_id, calendar_id, updated_at)
    VALUES (p_team_id, p_calendar_id, now())
    ON CONFLICT (team_id) DO UPDATE
    SET calendar_id = EXCLUDED.calendar_id, updated_at = now()
    RETURNING * INTO v_row;
    RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION support.admin_upsert_sla_policy(
    p_name text,
    p_priority text,
    p_first_response_minutes integer,
    p_resolution_minutes integer,
    p_warning_percent smallint,
    p_is_active boolean
)
RETURNS support.sla_policies
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_row support.sla_policies;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role = 'admin'::support.support_role
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.' USING ERRCODE = 'P0001';
    END IF;
    IF length(trim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 120
       OR p_priority NOT IN ('low', 'normal', 'high', 'urgent')
       OR p_first_response_minutes NOT BETWEEN 1 AND 100800
       OR p_resolution_minutes NOT BETWEEN 1 AND 100800
       OR p_warning_percent NOT BETWEEN 1 AND 99
       OR p_is_active IS NULL
    THEN
        RAISE EXCEPTION 'Invalid SLA policy configuration.' USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO support.sla_policies(
        name, priority, first_response_minutes, resolution_minutes,
        warning_percent, is_active, updated_at
    )
    VALUES (
        trim(p_name), p_priority, p_first_response_minutes, p_resolution_minutes,
        p_warning_percent, p_is_active, now()
    )
    ON CONFLICT (priority) DO UPDATE
    SET name = EXCLUDED.name,
        first_response_minutes = EXCLUDED.first_response_minutes,
        resolution_minutes = EXCLUDED.resolution_minutes,
        warning_percent = EXCLUDED.warning_percent,
        is_active = EXCLUDED.is_active,
        updated_at = now()
    RETURNING * INTO v_row;
    RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION support.admin_upsert_business_calendar_holiday(
    p_calendar_id uuid,
    p_holiday_date date,
    p_name text,
    p_is_working_day boolean
)
RETURNS support.business_calendar_holidays
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_row support.business_calendar_holidays;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role = 'admin'::support.support_role
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.' USING ERRCODE = 'P0001';
    END IF;
    IF p_calendar_id IS NULL OR p_holiday_date IS NULL
       OR length(trim(coalesce(p_name, ''))) NOT BETWEEN 1 AND 120
       OR p_is_working_day IS NULL
       OR NOT EXISTS (SELECT 1 FROM support.business_calendars c WHERE c.id = p_calendar_id)
    THEN
        RAISE EXCEPTION 'Invalid business calendar holiday.' USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO support.business_calendar_holidays(
        calendar_id, holiday_date, name, is_working_day
    )
    VALUES (p_calendar_id, p_holiday_date, trim(p_name), p_is_working_day)
    ON CONFLICT (calendar_id, holiday_date) DO UPDATE
    SET name = EXCLUDED.name, is_working_day = EXCLUDED.is_working_day
    RETURNING * INTO v_row;
    RETURN v_row;
END;
$$;

ALTER FUNCTION support.admin_upsert_business_calendar(text, text, text, time, time, smallint[]) OWNER TO postgres;
ALTER FUNCTION support.admin_set_team_business_calendar(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION support.admin_upsert_sla_policy(text, text, integer, integer, smallint, boolean) OWNER TO postgres;
ALTER FUNCTION support.admin_upsert_business_calendar_holiday(uuid, date, text, boolean) OWNER TO postgres;

REVOKE ALL ON FUNCTION support.admin_upsert_business_calendar(text, text, text, time, time, smallint[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION support.admin_set_team_business_calendar(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION support.admin_upsert_sla_policy(text, text, integer, integer, smallint, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION support.admin_upsert_business_calendar_holiday(uuid, date, text, boolean) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION support.admin_upsert_business_calendar(text, text, text, time, time, smallint[]) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.admin_set_team_business_calendar(uuid, uuid) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.admin_upsert_sla_policy(text, text, integer, integer, smallint, boolean) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.admin_upsert_business_calendar_holiday(uuid, date, text, boolean) TO authenticated, postgres;
