-- Keep active ticket deadlines synchronized with calendar, holiday, team and policy edits.
-- All objects remain isolated in the Support schema.

ALTER TABLE support.ticket_sla
    ADD COLUMN resolution_cycle integer NOT NULL DEFAULT 1 CHECK (resolution_cycle >= 1),
    ADD COLUMN sla_revision integer NOT NULL DEFAULT 1 CHECK (sla_revision >= 1);

-- A reopened ticket starts a new resolution SLA cycle. Incrementing the cycle
-- allows a new warning/breach notification without duplicating prior history.
CREATE OR REPLACE FUNCTION support.capture_ticket_resolution()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $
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
            resolution_cycle = resolution_cycle + 1,
            sla_revision = sla_revision + 1,
            updated_at = now()
        WHERE ticket_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$;
ALTER FUNCTION support.capture_ticket_resolution() OWNER TO postgres;
REVOKE ALL ON FUNCTION support.capture_ticket_resolution() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION support.recalculate_ticket_sla(p_ticket_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_ticket support.tickets;
    v_sla support.ticket_sla;
    v_calendar_id uuid;
    v_policy support.sla_policies;
BEGIN
    SELECT * INTO v_ticket FROM support.tickets WHERE id = p_ticket_id;
    IF NOT FOUND THEN RETURN; END IF;

    SELECT * INTO v_sla FROM support.ticket_sla WHERE ticket_id = p_ticket_id;
    IF NOT FOUND THEN
        PERFORM support.initialize_ticket_sla_row(
            v_ticket.id, v_ticket.team_id, v_ticket.priority::text, v_ticket.created_at
        );
        RETURN;
    END IF;

    SELECT tbc.calendar_id INTO v_calendar_id
    FROM support.team_business_calendars tbc
    WHERE tbc.team_id = v_ticket.team_id;
    IF v_calendar_id IS NULL THEN
        SELECT id INTO v_calendar_id FROM support.business_calendars WHERE code = 'europe';
    END IF;

    SELECT * INTO v_policy FROM support.sla_policies
    WHERE priority = v_ticket.priority::text AND is_active = true LIMIT 1;
    IF v_calendar_id IS NULL OR v_policy.id IS NULL THEN RETURN; END IF;

    UPDATE support.ticket_sla
    SET calendar_id = v_calendar_id,
        policy_id = v_policy.id,
        first_response_due_at = CASE
            WHEN first_responded_at IS NULL
            THEN support.add_business_minutes(v_sla.created_at, v_policy.first_response_minutes, v_calendar_id)
            ELSE first_response_due_at
        END,
        resolution_due_at = CASE
            WHEN resolved_at IS NULL
            THEN support.add_business_minutes(resolution_started_at, v_policy.resolution_minutes, v_calendar_id)
            ELSE resolution_due_at
        END,
        first_response_breached_at = CASE
            WHEN first_responded_at IS NULL THEN NULL
            WHEN first_responded_at > CASE
                WHEN first_responded_at IS NULL
                THEN support.add_business_minutes(v_sla.created_at, v_policy.first_response_minutes, v_calendar_id)
                ELSE first_response_due_at
            END THEN COALESCE(first_response_breached_at, first_responded_at)
            ELSE NULL
        END,
        resolution_breached_at = CASE
            WHEN resolved_at IS NULL THEN NULL
            WHEN resolved_at > resolution_due_at THEN COALESCE(resolution_breached_at, resolved_at)
            ELSE NULL
        END,
        sla_revision = sla_revision + 1,
        updated_at = now()
    WHERE ticket_id = p_ticket_id;
END;
$$;

CREATE OR REPLACE FUNCTION support.recalculate_ticket_sla_after_ticket_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    PERFORM support.recalculate_ticket_sla(NEW.id);
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION support.recalculate_sla_for_team_calendar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_team_id uuid;
BEGIN
    v_team_id := COALESCE(NEW.team_id, OLD.team_id);
    UPDATE support.ticket_sla s
    SET calendar_id = COALESCE(NEW.calendar_id, s.calendar_id)
    FROM support.tickets t
    WHERE t.id = s.ticket_id AND t.team_id = v_team_id;
    PERFORM support.recalculate_ticket_sla(t.id)
    FROM support.tickets t
    WHERE t.team_id = v_team_id;
    RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION support.recalculate_sla_for_calendar_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_calendar_id uuid;
BEGIN
    v_calendar_id := COALESCE(NEW.id, OLD.id);
    PERFORM support.recalculate_ticket_sla(t.id)
    FROM support.tickets t
    WHERE EXISTS (
        SELECT 1 FROM support.team_business_calendars tc
        WHERE tc.team_id = t.team_id AND tc.calendar_id = v_calendar_id
    ) OR (
        NOT EXISTS (SELECT 1 FROM support.team_business_calendars tc WHERE tc.team_id = t.team_id)
        AND EXISTS (SELECT 1 FROM support.business_calendars bc WHERE bc.id = v_calendar_id AND bc.code = 'europe')
    );
    RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION support.recalculate_sla_for_holiday_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_calendar_id uuid;
BEGIN
    v_calendar_id := COALESCE(NEW.calendar_id, OLD.calendar_id);
    PERFORM support.recalculate_ticket_sla(t.id)
    FROM support.tickets t
    WHERE EXISTS (
        SELECT 1 FROM support.team_business_calendars tc
        WHERE tc.team_id = t.team_id AND tc.calendar_id = v_calendar_id
    ) OR (
        NOT EXISTS (SELECT 1 FROM support.team_business_calendars tc WHERE tc.team_id = t.team_id)
        AND EXISTS (SELECT 1 FROM support.business_calendars bc WHERE bc.id = v_calendar_id AND bc.code = 'europe')
    );
    RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION support.recalculate_sla_for_policy_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    PERFORM support.recalculate_ticket_sla(t.id)
    FROM support.tickets t
    WHERE t.priority::text = COALESCE(NEW.priority, OLD.priority);
    RETURN COALESCE(NEW, OLD);
END;
$$;

-- Replace the earlier lifecycle trigger so each priority/team change recalculates once.
DROP TRIGGER IF EXISTS tickets_refresh_sla_policy ON support.tickets;
DROP TRIGGER IF EXISTS tickets_recalculate_sla_after_change ON support.tickets;
CREATE TRIGGER tickets_recalculate_sla_after_change
AFTER UPDATE OF priority, team_id ON support.tickets
FOR EACH ROW
WHEN (OLD.priority IS DISTINCT FROM NEW.priority OR OLD.team_id IS DISTINCT FROM NEW.team_id)
EXECUTE FUNCTION support.recalculate_ticket_sla_after_ticket_change();

DROP TRIGGER IF EXISTS team_calendar_recalculate_sla ON support.team_business_calendars;
CREATE TRIGGER team_calendar_recalculate_sla
AFTER INSERT OR UPDATE OR DELETE ON support.team_business_calendars
FOR EACH ROW EXECUTE FUNCTION support.recalculate_sla_for_team_calendar();

DROP TRIGGER IF EXISTS business_calendar_recalculate_sla ON support.business_calendars;
CREATE TRIGGER business_calendar_recalculate_sla
AFTER UPDATE OF timezone, opens_at, closes_at, workdays ON support.business_calendars
FOR EACH ROW EXECUTE FUNCTION support.recalculate_sla_for_calendar_change();

DROP TRIGGER IF EXISTS business_holiday_recalculate_sla ON support.business_calendar_holidays;
CREATE TRIGGER business_holiday_recalculate_sla
AFTER INSERT OR UPDATE OR DELETE ON support.business_calendar_holidays
FOR EACH ROW EXECUTE FUNCTION support.recalculate_sla_for_holiday_change();

DROP TRIGGER IF EXISTS sla_policy_recalculate_tickets ON support.sla_policies;
CREATE TRIGGER sla_policy_recalculate_tickets
AFTER UPDATE ON support.sla_policies
FOR EACH ROW EXECUTE FUNCTION support.recalculate_sla_for_policy_change();

ALTER FUNCTION support.recalculate_ticket_sla(uuid) OWNER TO postgres;
ALTER FUNCTION support.recalculate_ticket_sla_after_ticket_change() OWNER TO postgres;
ALTER FUNCTION support.recalculate_sla_for_team_calendar() OWNER TO postgres;
ALTER FUNCTION support.recalculate_sla_for_calendar_change() OWNER TO postgres;
ALTER FUNCTION support.recalculate_sla_for_holiday_change() OWNER TO postgres;
ALTER FUNCTION support.recalculate_sla_for_policy_change() OWNER TO postgres;

REVOKE ALL ON FUNCTION support.recalculate_ticket_sla(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.recalculate_ticket_sla_after_ticket_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.recalculate_sla_for_team_calendar() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.recalculate_sla_for_calendar_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.recalculate_sla_for_holiday_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.recalculate_sla_for_policy_change() FROM PUBLIC, anon, authenticated;
