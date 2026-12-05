-- AI-8.1: read-only, admin-scoped support analytics aggregates.
CREATE OR REPLACE FUNCTION support.get_support_analytics(
    p_start_at timestamptz,
    p_end_at timestamptz,
    p_timezone text DEFAULT 'Europe/Berlin',
    p_team_id uuid DEFAULT NULL,
    p_agent_id uuid DEFAULT NULL,
    p_category_id uuid DEFAULT NULL,
    p_priority text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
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
    IF p_start_at IS NULL OR p_end_at IS NULL OR p_start_at >= p_end_at
       OR p_end_at - p_start_at > interval '366 days' THEN
        RAISE EXCEPTION 'Invalid analytics date range.' USING ERRCODE='22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=p_timezone) THEN
        RAISE EXCEPTION 'Invalid IANA timezone.' USING ERRCODE='22023';
    END IF;
    IF p_priority IS NOT NULL AND p_priority NOT IN ('low','normal','high','urgent') THEN
        RAISE EXCEPTION 'Invalid ticket priority.' USING ERRCODE='22023';
    END IF;

    WITH filtered AS (
        SELECT t.id,t.status::text AS status,t.created_at,t.team_id,t.assigned_agent_id,
               t.category_id,t.priority::text AS priority,s.first_responded_at,
               s.first_response_breached_at,s.resolved_at,s.resolution_breached_at,
               first_reply.replied_at
        FROM support.tickets t
        LEFT JOIN support.ticket_sla s ON s.ticket_id=t.id
        LEFT JOIN LATERAL (
            SELECT min(m.created_at) AS replied_at
            FROM support.conversations c
            JOIN support.messages m ON m.conversation_id=c.id
            WHERE c.ticket_id=t.id AND m.sender_type::text='agent'
              AND m.is_internal=false AND m.created_at>=t.created_at
        ) first_reply ON true
        WHERE t.created_at>=p_start_at AND t.created_at<p_end_at
          AND (p_team_id IS NULL OR t.team_id=p_team_id)
          AND (p_agent_id IS NULL OR t.assigned_agent_id=p_agent_id)
          AND (p_category_id IS NULL OR t.category_id=p_category_id)
          AND (p_priority IS NULL OR t.priority::text=p_priority)
    ), daily AS (
        SELECT (created_at AT TIME ZONE p_timezone)::date AS day,count(*) AS created,
               count(*) FILTER (WHERE status IN ('resolved','closed')) AS currently_resolved
        FROM filtered GROUP BY 1
    ), totals AS (
        SELECT count(*) AS created,
               count(*) FILTER (WHERE status IN ('open','in_progress','pending')) AS open_current,
               count(*) FILTER (WHERE status='resolved') AS resolved_current,
               count(*) FILTER (WHERE status='closed') AS closed_current,
               count(*) FILTER (WHERE replied_at IS NOT NULL) AS first_responded,
               round(avg(extract(epoch FROM (replied_at-created_at))/60.0)
                   FILTER (WHERE replied_at IS NOT NULL)::numeric,1) AS avg_first_response_minutes,
               count(*) FILTER (WHERE resolved_at IS NOT NULL) AS resolved_with_sla,
               round(avg(extract(epoch FROM (resolved_at-created_at))/60.0)
                   FILTER (WHERE resolved_at IS NOT NULL)::numeric,1) AS avg_resolution_minutes,
               count(*) FILTER (WHERE first_responded_at IS NOT NULL) AS sla_first_response_completed,
               count(*) FILTER (WHERE first_responded_at IS NOT NULL
                   AND first_response_breached_at IS NULL) AS sla_first_response_met,
               count(*) FILTER (WHERE resolved_at IS NOT NULL) AS sla_resolution_completed,
               count(*) FILTER (WHERE resolved_at IS NOT NULL
                   AND resolution_breached_at IS NULL) AS sla_resolution_met,
               count(*) FILTER (WHERE status NOT IN ('resolved','closed')
                   AND (first_response_breached_at IS NOT NULL OR resolution_breached_at IS NOT NULL)) AS currently_breached
        FROM filtered
    )
    SELECT jsonb_build_object(
        'period',jsonb_build_object('start_at',p_start_at,'end_at',p_end_at,'timezone',p_timezone),
        'tickets',jsonb_build_object(
            'created',totals.created,'open_current',totals.open_current,
            'resolved_current',totals.resolved_current,'closed_current',totals.closed_current,
            'currently_breached',totals.currently_breached),
        'response',jsonb_build_object(
            'first_responded',totals.first_responded,
            'average_first_response_minutes',totals.avg_first_response_minutes,
            'average_resolution_minutes',totals.avg_resolution_minutes),
        'sla',jsonb_build_object(
            'first_response_completed',totals.sla_first_response_completed,
            'first_response_met',totals.sla_first_response_met,
            'first_response_compliance_percent',round(100.0*totals.sla_first_response_met/
                nullif(totals.sla_first_response_completed,0),1),
            'resolution_completed',totals.sla_resolution_completed,
            'resolution_met',totals.sla_resolution_met,
            'resolution_compliance_percent',round(100.0*totals.sla_resolution_met/
                nullif(totals.sla_resolution_completed,0),1)),
        'daily',coalesce((SELECT jsonb_agg(jsonb_build_object(
            'date',day,'created',created,'currently_resolved',currently_resolved) ORDER BY day)
            FROM daily),'[]'::jsonb)
    ) INTO v_result FROM totals;
    RETURN v_result;
END;
$$;
ALTER FUNCTION support.get_support_analytics(timestamptz,timestamptz,text,uuid,uuid,uuid,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.get_support_analytics(timestamptz,timestamptz,text,uuid,uuid,uuid,text)
    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION support.get_support_analytics(timestamptz,timestamptz,text,uuid,uuid,uuid,text)
    TO authenticated, postgres;
