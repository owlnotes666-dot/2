-- Idempotent SLA alert delivery and aggregate dashboard metrics.
-- The processor is designed for a trusted scheduler (service_role/postgres).
CREATE TABLE support.sla_alerts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id uuid NOT NULL REFERENCES support.tickets(id) ON DELETE CASCADE,
    alert_type text NOT NULL CHECK (alert_type IN (
        'first_response_at_risk','resolution_at_risk',
        'first_response_breached','resolution_breached'
    )),
    cycle_number integer NOT NULL DEFAULT 1 CHECK (cycle_number >= 1),
    revision_number integer NOT NULL DEFAULT 1 CHECK (revision_number >= 1),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(ticket_id, alert_type, cycle_number, revision_number)
);
ALTER TABLE support.sla_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE support.sla_alerts FROM PUBLIC, anon, authenticated;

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
        ON CONFLICT(ticket_id, alert_type, cycle_number, revision_number) DO NOTHING;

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

CREATE OR REPLACE FUNCTION support.get_sla_dashboard_metrics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_result jsonb;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id=auth.uid() AND p.is_active=true
          AND p.role='admin'::support.support_role
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.' USING ERRCODE='P0001';
    END IF;

    SELECT jsonb_build_object(
        'total_active', count(*) FILTER (WHERE t.status::text NOT IN ('resolved','closed')),
        'breached_tickets', count(*) FILTER (
            WHERE s.first_response_breached_at IS NOT NULL OR s.resolution_breached_at IS NOT NULL
              OR (s.first_responded_at IS NULL AND s.first_response_due_at < now())
              OR (s.resolved_at IS NULL AND t.status::text NOT IN ('resolved','closed') AND s.resolution_due_at < now())
        ),
        'at_risk_tickets', count(*) FILTER (
            WHERE t.status::text NOT IN ('resolved','closed')
              AND (
                (s.first_responded_at IS NULL AND s.first_response_due_at > now()
                 AND now() >= support.add_business_minutes(s.created_at,
                    floor(p.first_response_minutes*p.warning_percent/100.0)::integer,s.calendar_id))
                OR
                (s.resolved_at IS NULL AND s.resolution_due_at > now()
                 AND now() >= support.add_business_minutes(s.resolution_started_at,
                    floor(p.resolution_minutes*p.warning_percent/100.0)::integer,s.calendar_id))
              )
        ),
        'first_response_completed', count(*) FILTER (WHERE s.first_responded_at IS NOT NULL),
        'average_first_response_minutes', round(avg(
            CASE WHEN s.first_responded_at IS NOT NULL THEN
                EXTRACT(EPOCH FROM (s.first_responded_at-s.created_at))/60.0 END
        )::numeric,1),
        'resolved_tickets', count(*) FILTER (WHERE s.resolved_at IS NOT NULL),
        'average_resolution_minutes', round(avg(
            CASE WHEN s.resolved_at IS NOT NULL THEN
                EXTRACT(EPOCH FROM (s.resolved_at-s.resolution_started_at))/60.0 END
        )::numeric,1),
        'first_response_compliance_percent', round(
            100.0 * count(*) FILTER (WHERE s.first_responded_at IS NOT NULL AND
                (s.first_response_breached_at IS NULL OR s.first_responded_at <= s.first_response_due_at))
            / nullif(count(*) FILTER (WHERE s.first_responded_at IS NOT NULL),0),1
        ),
        'resolution_compliance_percent', round(
            100.0 * count(*) FILTER (WHERE s.resolved_at IS NOT NULL AND
                (s.resolution_breached_at IS NULL OR s.resolved_at <= s.resolution_due_at))
            / nullif(count(*) FILTER (WHERE s.resolved_at IS NOT NULL),0),1
        ),
        'team_performance', coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                'team_id', team_stats.team_id,
                'team_name', team_stats.team_name,
                'active_tickets', team_stats.active_tickets,
                'breached_tickets', team_stats.breached_tickets,
                'at_risk_tickets', team_stats.at_risk_tickets,
                'first_response_compliance_percent', team_stats.first_response_compliance_percent,
                'resolution_compliance_percent', team_stats.resolution_compliance_percent
            ) ORDER BY team_stats.team_name)
            FROM (
                SELECT t.team_id, teams.name AS team_name,
                    count(*) FILTER (WHERE t.status::text NOT IN ('resolved','closed')) AS active_tickets,
                    count(*) FILTER (WHERE s.first_response_breached_at IS NOT NULL
                        OR s.resolution_breached_at IS NOT NULL
                        OR (s.first_responded_at IS NULL AND s.first_response_due_at < now())
                        OR (s.resolved_at IS NULL AND t.status::text NOT IN ('resolved','closed')
                            AND s.resolution_due_at < now())) AS breached_tickets,
                    count(*) FILTER (WHERE t.status::text NOT IN ('resolved','closed') AND (
                        (s.first_responded_at IS NULL AND s.first_response_due_at > now()
                            AND now() >= support.add_business_minutes(s.created_at,
                                floor(p.first_response_minutes*p.warning_percent/100.0)::integer,s.calendar_id))
                        OR (s.resolved_at IS NULL AND s.resolution_due_at > now()
                            AND now() >= support.add_business_minutes(s.resolution_started_at,
                                floor(p.resolution_minutes*p.warning_percent/100.0)::integer,s.calendar_id))
                    )) AS at_risk_tickets,
                    round(100.0 * count(*) FILTER (WHERE s.first_responded_at IS NOT NULL
                        AND (s.first_response_breached_at IS NULL OR s.first_responded_at <= s.first_response_due_at))
                        / nullif(count(*) FILTER (WHERE s.first_responded_at IS NOT NULL),0),1)
                        AS first_response_compliance_percent,
                    round(100.0 * count(*) FILTER (WHERE s.resolved_at IS NOT NULL
                        AND (s.resolution_breached_at IS NULL OR s.resolved_at <= s.resolution_due_at))
                        / nullif(count(*) FILTER (WHERE s.resolved_at IS NOT NULL),0),1)
                        AS resolution_compliance_percent
                FROM support.ticket_sla s
                JOIN support.tickets t ON t.id=s.ticket_id
                JOIN support.sla_policies p ON p.id=s.policy_id
                LEFT JOIN support.teams teams ON teams.id=t.team_id
                GROUP BY t.team_id, teams.name
            ) team_stats
        ), '[]'::jsonb)
    ) INTO v_result
    FROM support.ticket_sla s
    JOIN support.tickets t ON t.id=s.ticket_id
    JOIN support.sla_policies p ON p.id=s.policy_id;

    RETURN coalesce(v_result,'{}'::jsonb);
END;
$$;

ALTER FUNCTION support.process_sla_alerts() OWNER TO postgres;
ALTER FUNCTION support.get_sla_dashboard_metrics() OWNER TO postgres;
REVOKE ALL ON FUNCTION support.process_sla_alerts() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.get_sla_dashboard_metrics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION support.process_sla_alerts() TO service_role, postgres;
GRANT EXECUTE ON FUNCTION support.get_sla_dashboard_metrics() TO authenticated, postgres;


-- Run the alert processor every minute. The job executes as the migration owner
-- (postgres), while the processor itself is not executable by end users.
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
DO $$
DECLARE v_job_id bigint;
BEGIN
    SELECT jobid INTO v_job_id FROM cron.job
    WHERE jobname = 'support-sla-alerts-every-minute'
    LIMIT 1;
    IF v_job_id IS NOT NULL THEN
        PERFORM cron.unschedule(v_job_id);
    END IF;
    PERFORM cron.schedule(
        'support-sla-alerts-every-minute',
        '* * * * *',
        'SELECT support.process_sla_alerts();'
    );
END;
$$;
