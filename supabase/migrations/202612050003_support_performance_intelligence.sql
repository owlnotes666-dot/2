-- AI-8.3: read-only, admin-scoped operational performance intelligence.
CREATE OR REPLACE FUNCTION support.get_support_performance_intelligence(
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
       OR p_end_at-p_start_at > interval '366 days' THEN
        RAISE EXCEPTION 'Invalid analytics date range.' USING ERRCODE='22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=p_timezone) THEN
        RAISE EXCEPTION 'Invalid IANA timezone.' USING ERRCODE='22023';
    END IF;
    IF p_priority IS NOT NULL AND p_priority NOT IN ('low','normal','high','urgent') THEN
        RAISE EXCEPTION 'Invalid ticket priority.' USING ERRCODE='22023';
    END IF;

    WITH filtered AS (
        SELECT t.id,t.created_at,t.team_id,t.assigned_agent_id,t.priority::text AS priority,
               teams.name AS team_name, profiles.full_name AS agent_name,
               first_reply.replied_at
        FROM support.tickets t
        LEFT JOIN support.teams teams ON teams.id=t.team_id
        LEFT JOIN support.profiles profiles ON profiles.id=t.assigned_agent_id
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
        SELECT (created_at AT TIME ZONE p_timezone)::date AS day,count(*)::integer AS created
        FROM filtered GROUP BY 1
    ), hourly AS (
        SELECT extract(isodow FROM created_at AT TIME ZONE p_timezone)::integer AS weekday,
               extract(hour FROM created_at AT TIME ZONE p_timezone)::integer AS hour,
               count(*)::integer AS tickets
        FROM filtered GROUP BY 1,2
    ), bottlenecks AS (
        SELECT team_id, max(team_name) AS team_name,
               assigned_agent_id AS agent_id, max(agent_name) AS agent_name,
               count(*)::integer AS tickets_with_response,
               round(avg(extract(epoch FROM (replied_at-created_at))/60.0)::numeric,1)
                   AS average_first_response_minutes
        FROM filtered
        WHERE replied_at IS NOT NULL
        GROUP BY team_id,assigned_agent_id
        HAVING count(*) >= 2
    ), history AS (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'date', d.day, 'created', coalesce(daily.created,0)
        ) ORDER BY d.day),'[]'::jsonb) AS rows
        FROM generate_series(
            (p_start_at AT TIME ZONE p_timezone)::date,
            ((p_end_at - interval '1 microsecond') AT TIME ZONE p_timezone)::date,
            interval '1 day'
        ) d(day)
        LEFT JOIN daily ON daily.day=d.day::date
    ), baseline AS (
        SELECT count(*)::integer AS observed_days,
               coalesce(sum(created),0)::integer AS total_tickets,
               round(avg(created)::numeric,2) AS average_daily
        FROM daily
        WHERE day >= ((p_end_at AT TIME ZONE p_timezone)::date - 27)
    )
    SELECT jsonb_build_object(
        'period',jsonb_build_object('start_at',p_start_at,'end_at',p_end_at,'timezone',p_timezone),
        'data_quality',jsonb_build_object(
            'tickets_observed',(SELECT count(*) FROM filtered),
            'days_with_ticket_activity',(SELECT count(*) FROM daily),
            'forecast_ready',(SELECT observed_days >= 14 FROM baseline),
            'forecast_note',CASE WHEN (SELECT observed_days >= 14 FROM baseline)
                THEN 'Forecast uses the average daily ticket volume over observed activity days in the recent 28-day window.'
                ELSE 'At least 14 days with ticket activity in the recent 28-day window are required for a forecast.' END
        ),
        'peak_hours',coalesce((SELECT jsonb_agg(jsonb_build_object(
            'weekday',weekday,'hour',hour,'tickets',tickets
        ) ORDER BY tickets DESC,weekday,hour) FROM hourly),'[]'::jsonb),
        'daily_history',(SELECT rows FROM history),
        'forecast',CASE WHEN (SELECT observed_days >= 14 FROM baseline)
            THEN jsonb_build_object(
                'method','recent_28_day_activity_average',
                'average_daily_tickets',(SELECT average_daily FROM baseline),
                'forecast_days',7,
                'daily_forecast',coalesce((
                    SELECT jsonb_agg(jsonb_build_object(
                        'date', forecast_day::date,
                        'expected_tickets', round((SELECT average_daily FROM baseline),1)
                    ) ORDER BY forecast_day)
                    FROM generate_series(
                        (p_end_at AT TIME ZONE p_timezone)::date,
                        (p_end_at AT TIME ZONE p_timezone)::date + interval '6 days',
                        interval '1 day'
                    ) forecast_day
                ),'[]'::jsonb),
                'confidence','low',
                'confidence_reason','Simple baseline forecast; confidence remains low until a dedicated time-series model is validated.'
            )
            ELSE jsonb_build_object(
                'method','insufficient_data','forecast_days',0,
                'daily_forecast','[]'::jsonb,'confidence','unavailable',
                'confidence_reason','Insufficient historical activity for a responsible forecast.'
            ) END,
        'response_bottlenecks',coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                'team_id',team_id,'team_name',team_name,
                'agent_id',agent_id,'agent_name',agent_name,
                'tickets_with_response',tickets_with_response,
                'average_first_response_minutes',average_first_response_minutes
            ) ORDER BY average_first_response_minutes DESC)
            FROM bottlenecks
        ),'[]'::jsonb)
    ) INTO v_result;
    RETURN v_result;
END;
$$;

ALTER FUNCTION support.get_support_performance_intelligence(timestamptz,timestamptz,text,uuid,uuid,uuid,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.get_support_performance_intelligence(timestamptz,timestamptz,text,uuid,uuid,uuid,text)
    FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION support.get_support_performance_intelligence(timestamptz,timestamptz,text,uuid,uuid,uuid,text)
    TO authenticated, postgres;
