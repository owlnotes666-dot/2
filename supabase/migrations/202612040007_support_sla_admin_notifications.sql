-- Ensure every active Support admin receives SLA warning and breach notifications.
-- Existing assigned-agent and team-member delivery remains unchanged.
-- Team Lead is not a distinct support role in the current schema; team leads
-- who are team members continue to receive notifications through team_members.

CREATE OR REPLACE FUNCTION support.process_sla_alerts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_processed integer := 0;
    v_alert record;
    v_recipient uuid;
    v_title text;
    v_body text;
BEGIN
    IF current_user <> 'postgres'
       AND coalesce(auth.role(), '') <> 'service_role'
       AND NOT EXISTS (
          SELECT 1 FROM support.profiles p
          WHERE p.id=auth.uid() AND p.is_active=true
            AND p.role='admin'::support.support_role
       ) THEN
        RAISE EXCEPTION 'Trusted SLA processor access required.' USING ERRCODE='P0001';
    END IF;

    -- Materialize deterministic warning and breach candidates. Unique alert
    -- rows prevent duplicate notification delivery on subsequent scheduler runs.
    FOR v_alert IN
        SELECT s.ticket_id, s.resolution_cycle, s.sla_revision, t.ticket_number, t.subject, t.assigned_agent_id, t.team_id,
               candidate.alert_type
        FROM support.ticket_sla s
        JOIN support.tickets t ON t.id=s.ticket_id
        JOIN support.sla_policies p ON p.id=s.policy_id
        CROSS JOIN LATERAL (
            SELECT 'first_response_breached'::text AS alert_type
            WHERE s.first_response_breached_at IS NOT NULL
               OR (s.first_responded_at IS NULL
                   AND s.first_response_due_at < now())
            UNION ALL
            SELECT 'resolution_breached'::text
            WHERE s.resolution_breached_at IS NOT NULL
               OR (s.resolved_at IS NULL
                   AND t.status::text NOT IN ('resolved','closed')
                   AND s.resolution_due_at < now())
            UNION ALL
            SELECT 'first_response_at_risk'::text
            WHERE s.first_responded_at IS NULL
              AND s.first_response_due_at > now()
              AND now() >= support.add_business_minutes(
                  s.created_at,
                  floor(p.first_response_minutes * p.warning_percent / 100.0)::integer,
                  s.calendar_id
              )
            UNION ALL
            SELECT 'resolution_at_risk'::text
            WHERE s.resolved_at IS NULL
              AND t.status::text NOT IN ('resolved','closed')
              AND s.resolution_due_at > now()
              AND now() >= support.add_business_minutes(
                  s.resolution_started_at,
                  floor(p.resolution_minutes * p.warning_percent / 100.0)::integer,
                  s.calendar_id
              )
        ) candidate
        WHERE t.status::text NOT IN ('resolved','closed')
           OR s.first_response_breached_at IS NOT NULL
           OR s.resolution_breached_at IS NOT NULL
           OR (s.first_responded_at IS NULL AND s.first_response_due_at < now())
        LOOP
        IF v_alert.alert_type IS NULL THEN CONTINUE; END IF;

        INSERT INTO support.sla_alerts(ticket_id, alert_type, cycle_number, revision_number)
        VALUES(
            v_alert.ticket_id,
            v_alert.alert_type,
            CASE WHEN v_alert.alert_type LIKE 'resolution_%' THEN v_alert.resolution_cycle ELSE 1 END,
            v_alert.sla_revision
        )
        ON CONFLICT(ticket_id, alert_type, cycle_number) DO NOTHING;

        IF NOT FOUND THEN CONTINUE; END IF;

        IF v_alert.alert_type = 'first_response_breached' THEN
            UPDATE support.ticket_sla SET first_response_breached_at=now(),updated_at=now()
            WHERE ticket_id=v_alert.ticket_id AND first_response_breached_at IS NULL;
            v_title := 'First response SLA breached';
            v_body := 'The first response deadline has passed for ticket #' || v_alert.ticket_number || '.';
        ELSIF v_alert.alert_type = 'resolution_breached' THEN
            UPDATE support.ticket_sla SET resolution_breached_at=now(),updated_at=now()
            WHERE ticket_id=v_alert.ticket_id AND resolution_breached_at IS NULL;
            v_title := 'Resolution SLA breached';
            v_body := 'The resolution deadline has passed for ticket #' || v_alert.ticket_number || '.';
        ELSIF v_alert.alert_type = 'first_response_at_risk' THEN
            v_title := 'First response SLA at risk';
            v_body := 'The first response deadline is approaching for ticket #' || v_alert.ticket_number || '.';
        ELSE
            v_title := 'Resolution SLA at risk';
            v_body := 'The resolution deadline is approaching for ticket #' || v_alert.ticket_number || '.';
        END IF;

        FOR v_recipient IN
            SELECT DISTINCT recipients.user_id
            FROM (
                SELECT v_alert.assigned_agent_id AS user_id
                UNION
                SELECT tm.profile_id
                FROM support.team_members tm
                WHERE tm.team_id=v_alert.team_id
                UNION
                SELECT admin_profile.id
                FROM support.profiles admin_profile
                WHERE admin_profile.is_active = true
                  AND admin_profile.role = 'admin'::support.support_role
            ) recipients
            JOIN support.profiles p ON p.id=recipients.user_id
            WHERE recipients.user_id IS NOT NULL AND p.is_active=true
        LOOP
            INSERT INTO support.notifications(
                recipient_user_id,ticket_id,notification_type,title,body,metadata
            ) VALUES (
                v_recipient,v_alert.ticket_id,'sla_' || v_alert.alert_type,
                v_title,v_body,
                jsonb_build_object('ticket_number',v_alert.ticket_number,'alert_type',v_alert.alert_type)
            );
        END LOOP;

        INSERT INTO support.sla_escalation_history(ticket_id,event_type,details)
        VALUES (
            v_alert.ticket_id,
            CASE WHEN v_alert.alert_type LIKE '%breached' THEN
                CASE WHEN v_alert.alert_type='first_response_breached' THEN 'first_response_breached' ELSE 'resolution_breached' END
            ELSE 'warning' END,
            jsonb_build_object('alert_type',v_alert.alert_type,'ticket_number',v_alert.ticket_number)
        );
        v_processed := v_processed + 1;
    END LOOP;
    RETURN v_processed;
END;
$$;


-- Backfill notifications for active admins for alerts already materialized before
-- this migration. The NOT EXISTS guard makes this safe to re-run.
INSERT INTO support.notifications(
    recipient_user_id, ticket_id, notification_type, title, body, metadata
)
SELECT
    admin_profile.id,
    alert.ticket_id,
    'sla_' || alert.alert_type,
    CASE alert.alert_type
        WHEN 'first_response_breached' THEN 'First response SLA breached'
        WHEN 'resolution_breached' THEN 'Resolution SLA breached'
        WHEN 'first_response_at_risk' THEN 'First response SLA at risk'
        ELSE 'Resolution SLA at risk'
    END,
    CASE alert.alert_type
        WHEN 'first_response_breached' THEN 'The first response deadline has passed for ticket #' || ticket.ticket_number || '.'
        WHEN 'resolution_breached' THEN 'The resolution deadline has passed for ticket #' || ticket.ticket_number || '.'
        WHEN 'first_response_at_risk' THEN 'The first response deadline is approaching for ticket #' || ticket.ticket_number || '.'
        ELSE 'The resolution deadline is approaching for ticket #' || ticket.ticket_number || '.'
    END,
    jsonb_build_object('ticket_number', ticket.ticket_number, 'alert_type', alert.alert_type)
FROM support.sla_alerts alert
JOIN support.tickets ticket ON ticket.id = alert.ticket_id
CROSS JOIN support.profiles admin_profile
WHERE admin_profile.is_active = true
  AND admin_profile.role = 'admin'::support.support_role
  AND NOT EXISTS (
      SELECT 1
      FROM support.notifications existing
      WHERE existing.recipient_user_id = admin_profile.id
        AND existing.ticket_id = alert.ticket_id
        AND existing.notification_type = 'sla_' || alert.alert_type
        AND existing.metadata->>'alert_type' = alert.alert_type
  );

ALTER FUNCTION support.process_sla_alerts() OWNER TO postgres;
REVOKE ALL ON FUNCTION support.process_sla_alerts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION support.process_sla_alerts() TO service_role, postgres;
