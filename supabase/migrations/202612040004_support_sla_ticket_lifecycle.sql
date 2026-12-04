-- Seed nationwide German and US federal holidays through 2035.
-- State-specific German holidays and future exceptions remain admin-editable.
INSERT INTO support.business_calendar_holidays(calendar_id, holiday_date, name)
VALUES
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2026-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2026-04-03', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2026-04-06', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2026-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2026-05-14', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2026-05-25', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2026-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2026-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2026-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-06-19', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-07-03', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-11-11', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-01-19', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-02-16', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-05-25', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-09-07', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-10-12', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2026-11-26', 'Thanksgiving Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2027-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2027-03-26', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2027-03-29', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2027-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2027-05-06', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2027-05-17', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2027-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2027-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2027-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-06-18', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-07-05', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-11-11', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-12-24', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-01-18', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-02-15', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-05-31', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-09-06', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-10-11', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-11-25', 'Thanksgiving Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2028-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2028-04-14', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2028-04-17', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2028-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2028-05-25', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2028-06-05', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2028-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2028-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2028-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2027-12-31', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-06-19', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-07-04', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-11-10', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-01-17', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-02-21', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-05-29', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-09-04', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-10-09', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2028-11-23', 'Thanksgiving Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2029-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2029-03-30', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2029-04-02', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2029-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2029-05-10', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2029-05-21', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2029-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2029-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2029-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-06-19', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-07-04', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-11-12', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-01-15', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-02-19', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-05-28', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-09-03', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-10-08', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2029-11-22', 'Thanksgiving Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2030-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2030-04-19', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2030-04-22', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2030-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2030-05-30', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2030-06-10', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2030-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2030-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2030-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-06-19', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-07-04', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-11-11', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-01-21', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-02-18', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-05-27', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-09-02', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-10-14', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2030-11-28', 'Thanksgiving Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2031-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2031-04-11', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2031-04-14', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2031-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2031-05-22', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2031-06-02', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2031-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2031-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2031-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-06-19', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-07-04', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-11-11', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-01-20', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-02-17', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-05-26', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-09-01', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-10-13', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2031-11-27', 'Thanksgiving Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2032-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2032-03-26', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2032-03-29', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2032-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2032-05-06', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2032-05-17', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2032-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2032-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2032-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-06-18', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-07-05', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-11-11', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-12-24', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-01-19', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-02-16', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-05-31', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-09-06', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-10-11', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-11-25', 'Thanksgiving Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2033-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2033-04-15', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2033-04-18', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2033-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2033-05-26', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2033-06-06', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2033-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2033-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2033-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2032-12-31', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-06-20', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-07-04', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-11-11', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-12-26', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-01-17', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-02-21', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-05-30', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-09-05', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-10-10', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2033-11-24', 'Thanksgiving Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2034-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2034-04-07', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2034-04-10', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2034-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2034-05-18', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2034-05-29', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2034-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2034-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2034-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-01-02', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-06-19', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-07-04', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-11-10', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-01-16', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-02-20', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-05-29', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-09-04', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-10-09', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2034-11-23', 'Thanksgiving Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2035-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2035-03-23', 'Good Friday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2035-03-26', 'Easter Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2035-05-01', 'Labour Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2035-05-03', 'Ascension Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2035-05-14', 'Whit Monday'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2035-10-03', 'German Unity Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2035-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='europe'), DATE '2035-12-26', 'Second Day of Christmas'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-01-01', 'New Year''s Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-06-19', 'Juneteenth'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-07-04', 'Independence Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-11-12', 'Veterans Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-12-25', 'Christmas Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-01-15', 'Martin Luther King Jr. Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-02-19', 'Washington''s Birthday'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-05-28', 'Memorial Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-09-03', 'Labor Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-10-08', 'Columbus Day'),
((SELECT id FROM support.business_calendars WHERE code='usa'), DATE '2035-11-22', 'Thanksgiving Day')
ON CONFLICT (calendar_id, holiday_date) DO NOTHING;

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
    v_local_date date;
    v_local_time time;
    v_open time;
    v_close time;
    v_available integer;
    v_remaining integer := p_minutes;
    v_is_workday boolean;
BEGIN
    IF p_start_at IS NULL OR p_minutes < 0 THEN
        RAISE EXCEPTION 'Invalid business-time calculation input.' USING ERRCODE='22023';
    END IF;
    SELECT * INTO v_calendar FROM support.business_calendars WHERE id=p_calendar_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Business calendar not found.' USING ERRCODE='P0002'; END IF;
    IF v_remaining = 0 THEN RETURN p_start_at; END IF;

    v_local_date := (p_start_at AT TIME ZONE v_calendar.timezone)::date;
    v_local_time := (p_start_at AT TIME ZONE v_calendar.timezone)::time;
    FOR i IN 1..3660 LOOP
        SELECT (
            EXTRACT(ISODOW FROM v_local_date)::integer = ANY(v_calendar.workdays)
            AND NOT EXISTS (
                SELECT 1 FROM support.business_calendar_holidays h
                WHERE h.calendar_id=p_calendar_id AND h.holiday_date=v_local_date
                  AND h.is_working_day=false
            )
        ) OR EXISTS (
            SELECT 1 FROM support.business_calendar_holidays h
            WHERE h.calendar_id=p_calendar_id AND h.holiday_date=v_local_date
              AND h.is_working_day=true
        ) INTO v_is_workday;

        IF v_is_workday THEN
            v_open := v_calendar.opens_at;
            v_close := v_calendar.closes_at;
            IF v_local_time < v_open THEN v_local_time := v_open; END IF;
            IF v_local_time < v_close THEN
                v_available := FLOOR(EXTRACT(EPOCH FROM (v_close-v_local_time))/60)::integer;
                IF v_remaining <= v_available THEN
                    RETURN (v_local_date + v_local_time + make_interval(mins=>v_remaining))
                        AT TIME ZONE v_calendar.timezone;
                END IF;
                v_remaining := v_remaining - v_available;
            END IF;
        END IF;
        v_local_date := v_local_date + 1;
        v_local_time := time '00:00';
    END LOOP;
    RAISE EXCEPTION 'Business deadline exceeds supported calculation horizon.' USING ERRCODE='22023';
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
BEGIN
    SELECT tbc.calendar_id INTO v_calendar_id
    FROM support.team_business_calendars tbc
    WHERE tbc.team_id=NEW.team_id;

    IF v_calendar_id IS NULL THEN
        SELECT id INTO v_calendar_id
        FROM support.business_calendars WHERE code='europe';
    END IF;

    SELECT * INTO v_policy FROM support.sla_policies
    WHERE priority=NEW.priority::text AND is_active=true;

    IF v_calendar_id IS NULL OR v_policy.id IS NULL THEN
        RETURN NEW;
    END IF;

    INSERT INTO support.ticket_sla(
        ticket_id,calendar_id,policy_id,first_response_due_at,resolution_due_at
    ) VALUES (
        NEW.id,v_calendar_id,v_policy.id,
        support.add_business_minutes(NEW.created_at,v_policy.first_response_minutes,v_calendar_id),
        support.add_business_minutes(NEW.created_at,v_policy.resolution_minutes,v_calendar_id)
    )
    ON CONFLICT(ticket_id) DO UPDATE SET
        calendar_id=EXCLUDED.calendar_id,
        policy_id=EXCLUDED.policy_id,
        first_response_due_at=CASE WHEN support.ticket_sla.first_responded_at IS NULL
            THEN EXCLUDED.first_response_due_at ELSE support.ticket_sla.first_response_due_at END,
        resolution_due_at=CASE WHEN support.ticket_sla.resolved_at IS NULL
            THEN EXCLUDED.resolution_due_at ELSE support.ticket_sla.resolution_due_at END,
        updated_at=now();
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION support.refresh_ticket_sla_on_ticket_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.priority IS DISTINCT FROM OLD.priority OR NEW.team_id IS DISTINCT FROM OLD.team_id THEN
        PERFORM support.initialize_ticket_sla_for_id(NEW.id);
    END IF;

    IF NEW.status::text IN ('resolved','closed') AND OLD.status::text NOT IN ('resolved','closed') THEN
        UPDATE support.ticket_sla SET resolved_at=now(),updated_at=now()
        WHERE ticket_id=NEW.id AND resolved_at IS NULL;
    ELSIF NEW.status::text NOT IN ('resolved','closed') AND OLD.status::text IN ('resolved','closed') THEN
        UPDATE support.ticket_sla SET resolved_at=NULL,
            resolution_due_at=support.add_business_minutes(now(),
                (SELECT p.resolution_minutes FROM support.sla_policies p WHERE p.id=ticket_sla.policy_id),
                ticket_sla.calendar_id),
            updated_at=now()
        WHERE ticket_id=NEW.id;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION support.initialize_ticket_sla_for_id(p_ticket_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_ticket support.tickets;
BEGIN
    SELECT * INTO v_ticket FROM support.tickets WHERE id=p_ticket_id;
    IF NOT FOUND THEN RETURN; END IF;
    PERFORM support.initialize_ticket_sla_from_row(v_ticket);
END;
$$;

CREATE OR REPLACE FUNCTION support.initialize_ticket_sla_from_row(p_ticket support.tickets)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_calendar_id uuid;
    v_policy support.sla_policies;
BEGIN
    SELECT tbc.calendar_id INTO v_calendar_id
    FROM support.team_business_calendars tbc WHERE tbc.team_id=p_ticket.team_id;
    IF v_calendar_id IS NULL THEN
        SELECT id INTO v_calendar_id FROM support.business_calendars WHERE code='europe';
    END IF;
    SELECT * INTO v_policy FROM support.sla_policies
    WHERE priority=p_ticket.priority::text AND is_active=true;
    IF v_calendar_id IS NULL OR v_policy.id IS NULL THEN RETURN; END IF;

    INSERT INTO support.ticket_sla(ticket_id,calendar_id,policy_id,first_response_due_at,resolution_due_at)
    VALUES (
        p_ticket.id,v_calendar_id,v_policy.id,
        CASE WHEN EXISTS (SELECT 1 FROM support.ticket_sla s WHERE s.ticket_id=p_ticket.id AND s.first_responded_at IS NOT NULL)
             THEN NULL ELSE support.add_business_minutes(p_ticket.created_at,v_policy.first_response_minutes,v_calendar_id) END,
        support.add_business_minutes(
            COALESCE((SELECT s.created_at FROM support.ticket_sla s WHERE s.ticket_id=p_ticket.id),p_ticket.created_at),
            v_policy.resolution_minutes,v_calendar_id)
    )
    ON CONFLICT(ticket_id) DO UPDATE SET
        calendar_id=EXCLUDED.calendar_id,policy_id=EXCLUDED.policy_id,
        first_response_due_at=CASE WHEN support.ticket_sla.first_responded_at IS NULL THEN EXCLUDED.first_response_due_at ELSE support.ticket_sla.first_response_due_at END,
        resolution_due_at=CASE WHEN support.ticket_sla.resolved_at IS NULL THEN EXCLUDED.resolution_due_at ELSE support.ticket_sla.resolution_due_at END,
        updated_at=now();
END;
$$;

CREATE OR REPLACE FUNCTION support.capture_first_response_for_sla()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_ticket_id uuid;
BEGIN
    IF NEW.sender_type='agent' AND NEW.is_internal=false THEN
        SELECT c.ticket_id INTO v_ticket_id
        FROM support.conversations c WHERE c.id=NEW.conversation_id;
        UPDATE support.ticket_sla SET first_responded_at=NEW.created_at,updated_at=now()
        WHERE ticket_id=v_ticket_id AND first_responded_at IS NULL;
    END IF;
    RETURN NEW;
END;
$$;

ALTER FUNCTION support.add_business_minutes(timestamptz,integer,uuid) OWNER TO postgres;
ALTER FUNCTION support.initialize_ticket_sla() OWNER TO postgres;
ALTER FUNCTION support.initialize_ticket_sla_for_id(uuid) OWNER TO postgres;
ALTER FUNCTION support.initialize_ticket_sla_from_row(support.tickets) OWNER TO postgres;
ALTER FUNCTION support.refresh_ticket_sla_on_ticket_change() OWNER TO postgres;
ALTER FUNCTION support.capture_first_response_for_sla() OWNER TO postgres;

REVOKE ALL ON FUNCTION support.add_business_minutes(timestamptz,integer,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION support.initialize_ticket_sla() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION support.initialize_ticket_sla_for_id(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION support.initialize_ticket_sla_from_row(support.tickets) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION support.refresh_ticket_sla_on_ticket_change() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION support.capture_first_response_for_sla() FROM PUBLIC,anon,authenticated;

DROP TRIGGER IF EXISTS tickets_initialize_sla ON support.tickets;
CREATE TRIGGER tickets_initialize_sla
AFTER INSERT ON support.tickets
FOR EACH ROW EXECUTE FUNCTION support.initialize_ticket_sla();

DROP TRIGGER IF EXISTS tickets_refresh_sla ON support.tickets;
CREATE TRIGGER tickets_refresh_sla
AFTER UPDATE OF priority,team_id,status ON support.tickets
FOR EACH ROW EXECUTE FUNCTION support.refresh_ticket_sla_on_ticket_change();

DROP TRIGGER IF EXISTS messages_capture_first_response_sla ON support.messages;
CREATE TRIGGER messages_capture_first_response_sla
AFTER INSERT ON support.messages
FOR EACH ROW EXECUTE FUNCTION support.capture_first_response_for_sla();
