-- Secure team membership mutations.
-- Keep direct INSERT/DELETE privileges on support.team_members revoked.
-- These RPCs are the only application-level write path for membership.

CREATE OR REPLACE FUNCTION support.add_team_member(
    p_team_id uuid,
    p_profile_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM support.profiles AS admin_profile
        WHERE admin_profile.id = auth.uid()
          AND admin_profile.role = 'admin'
          AND admin_profile.is_active = true
    ) THEN
        RAISE EXCEPTION 'Support admin access required.'
            USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM support.teams AS team
        WHERE team.id = p_team_id
    ) THEN
        RAISE EXCEPTION 'Team not found.'
            USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM support.profiles AS agent_profile
        WHERE agent_profile.id = p_profile_id
          AND agent_profile.role = 'agent'
          AND agent_profile.is_active = true
    ) THEN
        RAISE EXCEPTION 'Only active Support agents can be added to a team.'
            USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO support.team_members (team_id, profile_id)
    VALUES (p_team_id, p_profile_id)
    ON CONFLICT DO NOTHING;
END;
$$;


CREATE OR REPLACE FUNCTION support.remove_team_member(
    p_team_id uuid,
    p_profile_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM support.profiles AS admin_profile
        WHERE admin_profile.id = auth.uid()
          AND admin_profile.role = 'admin'
          AND admin_profile.is_active = true
    ) THEN
        RAISE EXCEPTION 'Support admin access required.'
            USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM support.teams AS team
        WHERE team.id = p_team_id
    ) THEN
        RAISE EXCEPTION 'Team not found.'
            USING ERRCODE = 'P0001';
    END IF;

    DELETE FROM support.team_members
    WHERE team_id = p_team_id
      AND profile_id = p_profile_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Team member not found.'
            USING ERRCODE = 'P0001';
    END IF;
END;
$$;


ALTER FUNCTION support.add_team_member(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION support.remove_team_member(uuid, uuid) OWNER TO postgres;

REVOKE ALL ON FUNCTION support.add_team_member(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION support.remove_team_member(uuid, uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION support.add_team_member(uuid, uuid) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.remove_team_member(uuid, uuid) TO authenticated, postgres;
