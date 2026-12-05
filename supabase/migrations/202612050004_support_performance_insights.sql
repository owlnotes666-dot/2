-- AI-8.3: aggregate-only inputs for emerging category trends and team workload.
CREATE OR REPLACE FUNCTION support.get_support_performance_insight_inputs(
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
DECLARE v_result jsonb; v_duration interval;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id=auth.uid() AND p.is_active=true
          AND p.role='admin'::support.support_role
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.' USING ERRCODE='P0001';
    END IF;
    IF p_start_at IS NULL OR p_end_at IS NULL OR p_start_at >= p_end_at
       OR p_end_at-p_start_at > interval '366 days' THEN
        RAISE EXCEPTION 'Invalid analytics date range.' USING ERRCODE='22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=p_timezone) THEN
        RAISE EXCEPTION 'Invalid IANA timezone.' USING ERRCODE='22023';
    END IF;
    IF p_priority IS NOT NULL AND p_priority NOT IN ('low','normal','high','urgent') THEN
        RAISE EXCEPTION 'Invalid ticket priority.' USING ERRCODE='22023';
    END IF;
    v_duration := p_end_at-p_start_at;

    WITH category_counts AS (
        SELECT c.id AS category_id, c.name AS category_name,
               count(*) FILTER (WHERE t.created_at>=p_start_at AND t.created_at<p_end_at)::integer AS current_tickets,
               count(*) FILTER (WHERE t.created_at>=p_start_at-v_duration AND t.created_at<p_start_at)::integer AS previous_tickets
        FROM support.ticket_categories c
        LEFT JOIN support.tickets t ON t.category_id=c.id
          AND t.created_at>=p_start_at-v_duration AND t.created_at<p_end_at
          AND (p_team_id IS NULL OR t.team_id=p_team_id)
          AND (p_agent_id IS NULL OR t.assigned_agent_id=p_agent_id)
          AND (p_category_id IS NULL OR t.category_id=p_category_id)
          AND (p_priority IS NULL OR t.priority::text=p_priority)
        GROUP BY c.id,c.name
    ), category_rows AS (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'category_id',category_id,'category_name',category_name,
            'current_tickets',current_tickets,'previous_tickets',previous_tickets
        ) ORDER BY current_tickets DESC,category_name),'[]'::jsonb) AS rows
        FROM category_counts WHERE current_tickets>0 OR previous_tickets>0
    ), team_rows AS (
        SELECT tm.team_id,tm.team_name,tm.active_agents,tm.open_tickets,
               round(tm.open_tickets::numeric / greatest(tm.active_agents,1),2) AS open_tickets_per_agent
        FROM (
            SELECT teams.id AS team_id,teams.name AS team_name,
                   count(DISTINCT members.profile_id) FILTER (
                       WHERE profiles.is_active=true
                         AND (p_agent_id IS NULL OR members.profile_id=p_agent_id)
                   )::integer AS active_agents,
                   count(DISTINCT tickets.id) FILTER (
                       WHERE tickets.status::text NOT IN ('resolved','closed')
                   )::integer AS open_tickets
            FROM support.teams teams
            LEFT JOIN support.team_members members ON members.team_id=teams.id
            LEFT JOIN support.profiles profiles ON profiles.id=members.profile_id
            LEFT JOIN support.tickets tickets ON tickets.team_id=teams.id
              AND (p_agent_id IS NULL OR tickets.assigned_agent_id=p_agent_id)
              AND (p_category_id IS NULL OR tickets.category_id=p_category_id)
              AND (p_priority IS NULL OR tickets.priority::text=p_priority)
            WHERE (p_team_id IS NULL OR teams.id=p_team_id)
            GROUP BY teams.id,teams.name
        ) tm
    )
    SELECT jsonb_build_object(
        'category_trends',(SELECT rows FROM category_rows),
        'team_capacity',coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                'team_id',team_id,'team_name',team_name,
                'active_agents',active_agents,'open_tickets',open_tickets,
                'open_tickets_per_agent',open_tickets_per_agent
            ) ORDER BY open_tickets_per_agent DESC,team_name)
            FROM team_rows
        ),'[]'::jsonb)
    ) INTO v_result;
    RETURN v_result;
END;
$$;

ALTER FUNCTION support.get_support_performance_insight_inputs(timestamptz,timestamptz,text,uuid,uuid,uuid,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.get_support_performance_insight_inputs(timestamptz,timestamptz,text,uuid,uuid,uuid,text)
    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION support.get_support_performance_insight_inputs(timestamptz,timestamptz,text,uuid,uuid,uuid,text)
    TO authenticated, postgres;
