-- Team lifecycle management: reversible deactivation, secure admin RPCs,
-- and protection against assigning new tickets to inactive teams.

ALTER TABLE support.teams
    ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION support.create_team(p_name text)
RETURNS support.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_team support.teams;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'admin'
          AND p.is_active = true
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_name IS NULL OR length(btrim(p_name)) < 2 OR length(btrim(p_name)) > 80 THEN
        RAISE EXCEPTION 'Team name must contain between 2 and 80 characters.'
            USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1 FROM support.teams t
        WHERE lower(btrim(t.name)) = lower(btrim(p_name))
    ) THEN
        RAISE EXCEPTION 'A team with this name already exists.'
            USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO support.teams(name, is_active)
    VALUES (btrim(p_name), true)
    RETURNING * INTO v_team;

    RETURN v_team;
END;
$$;

CREATE OR REPLACE FUNCTION support.update_team(p_team_id uuid, p_name text)
RETURNS support.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_team support.teams;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'admin'
          AND p.is_active = true
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_name IS NULL OR length(btrim(p_name)) < 2 OR length(btrim(p_name)) > 80 THEN
        RAISE EXCEPTION 'Team name must contain between 2 and 80 characters.'
            USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
        SELECT 1 FROM support.teams t
        WHERE lower(btrim(t.name)) = lower(btrim(p_name))
          AND t.id <> p_team_id
    ) THEN
        RAISE EXCEPTION 'A team with this name already exists.'
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE support.teams
    SET name = btrim(p_name)
    WHERE id = p_team_id
    RETURNING * INTO v_team;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Team not found.'
            USING ERRCODE = 'P0001';
    END IF;

    RETURN v_team;
END;
$$;

CREATE OR REPLACE FUNCTION support.set_team_active(p_team_id uuid, p_is_active boolean)
RETURNS support.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_team support.teams;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'admin'
          AND p.is_active = true
    ) THEN
        RAISE EXCEPTION 'Active Support admin access required.'
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE support.teams
    SET is_active = p_is_active
    WHERE id = p_team_id
    RETURNING * INTO v_team;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Team not found.'
            USING ERRCODE = 'P0001';
    END IF;

    RETURN v_team;
END;
$$;

-- Replace the membership RPC so inactive teams cannot receive new members.
CREATE OR REPLACE FUNCTION support.add_team_member(p_team_id uuid, p_profile_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.role = 'admin' AND p.is_active = true
    ) THEN
        RAISE EXCEPTION 'Support admin access required.' USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM support.teams t
        WHERE t.id = p_team_id AND t.is_active = true
    ) THEN
        RAISE EXCEPTION 'Active team not found.' USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = p_profile_id AND p.role = 'agent' AND p.is_active = true
    ) THEN
        RAISE EXCEPTION 'Only active Support agents can be added to a team.'
            USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO support.team_members(team_id, profile_id)
    VALUES (p_team_id, p_profile_id)
    ON CONFLICT DO NOTHING;
END;
$$;

-- Guard both ticket creation and team transfers against inactive destinations.
CREATE OR REPLACE FUNCTION support.prevent_inactive_team_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.team_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM support.teams t
        WHERE t.id = NEW.team_id AND t.is_active = true
    ) THEN
        RAISE EXCEPTION 'Tickets cannot be assigned to an inactive team.'
            USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_inactive_team_assignment ON support.tickets;
CREATE TRIGGER prevent_inactive_team_assignment
BEFORE INSERT OR UPDATE OF team_id ON support.tickets
FOR EACH ROW
EXECUTE FUNCTION support.prevent_inactive_team_assignment();

ALTER FUNCTION support.create_team(text) OWNER TO postgres;
ALTER FUNCTION support.update_team(uuid, text) OWNER TO postgres;
ALTER FUNCTION support.set_team_active(uuid, boolean) OWNER TO postgres;
ALTER FUNCTION support.add_team_member(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION support.prevent_inactive_team_assignment() OWNER TO postgres;

REVOKE ALL ON FUNCTION support.create_team(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION support.update_team(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION support.set_team_active(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION support.add_team_member(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION support.create_team(text) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.update_team(uuid, text) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.set_team_active(uuid, boolean) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.add_team_member(uuid, uuid) TO authenticated, postgres;
