-- Trusted, append-only activity timeline for Support tickets.
-- Events are written by database triggers, never accepted from clients.
CREATE TABLE IF NOT EXISTS support.ticket_activity_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id uuid NOT NULL REFERENCES support.tickets(id) ON DELETE CASCADE,
    event_type text NOT NULL,
    actor_user_id uuid,
    actor_label text NOT NULL DEFAULT 'System',
    old_value jsonb,
    new_value jsonb,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ticket_activity_events_ticket_created_idx
    ON support.ticket_activity_events (ticket_id, created_at DESC);
ALTER TABLE support.ticket_activity_events ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION support.can_read_ticket_activity(p_ticket_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_role text;
BEGIN
    SELECT p.role::text INTO v_role FROM support.profiles AS p
     WHERE p.id = auth.uid() AND p.is_active = true;
    IF v_role = 'admin' THEN
        RETURN EXISTS (SELECT 1 FROM support.tickets AS t WHERE t.id = p_ticket_id);
    END IF;
    IF v_role <> 'agent' OR v_role IS NULL THEN RETURN false; END IF;
    RETURN EXISTS (
        SELECT 1 FROM support.tickets AS t
         WHERE t.id = p_ticket_id
           AND (t.assigned_agent_id = auth.uid()
                OR EXISTS (SELECT 1 FROM support.team_members AS tm
                            WHERE tm.team_id = t.team_id AND tm.profile_id = auth.uid()))
    );
END;
$$;

CREATE OR REPLACE FUNCTION support.activity_actor_label(p_actor_user_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT COALESCE(
        (SELECT NULLIF(p.full_name, '') FROM support.profiles AS p
          WHERE p.id = p_actor_user_id LIMIT 1),
        (SELECT NULLIF(c.full_name, '') FROM support.customers AS c
          WHERE c.auth_user_id = p_actor_user_id LIMIT 1),
        CASE WHEN p_actor_user_id IS NULL THEN 'System' ELSE 'User' END
    );
$$;

CREATE OR REPLACE FUNCTION support.log_ticket_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_actor uuid := auth.uid(); v_label text;
BEGIN
    v_label := support.activity_actor_label(v_actor);
    IF TG_OP = 'INSERT' THEN
        INSERT INTO support.ticket_activity_events
            (ticket_id,event_type,actor_user_id,actor_label,new_value,metadata)
        VALUES (NEW.id,'ticket.created',v_actor,v_label,
            jsonb_build_object('status',NEW.status,'priority',NEW.priority,
                               'team_id',NEW.team_id,'category_id',NEW.category_id),
            jsonb_build_object('ticket_number',NEW.ticket_number,'subject',NEW.subject));
        RETURN NEW;
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        INSERT INTO support.ticket_activity_events
        VALUES (gen_random_uuid(),NEW.id,'ticket.status_changed',v_actor,v_label,
                jsonb_build_object('status',OLD.status),jsonb_build_object('status',NEW.status),'{}'::jsonb,now());
    END IF;
    IF NEW.priority IS DISTINCT FROM OLD.priority THEN
        INSERT INTO support.ticket_activity_events
        VALUES (gen_random_uuid(),NEW.id,'ticket.priority_changed',v_actor,v_label,
                jsonb_build_object('priority',OLD.priority),jsonb_build_object('priority',NEW.priority),'{}'::jsonb,now());
    END IF;
    IF NEW.category_id IS DISTINCT FROM OLD.category_id THEN
        INSERT INTO support.ticket_activity_events
        VALUES (gen_random_uuid(),NEW.id,'ticket.category_changed',v_actor,v_label,
                jsonb_build_object('category_id',OLD.category_id),jsonb_build_object('category_id',NEW.category_id),'{}'::jsonb,now());
    END IF;
    IF NEW.team_id IS DISTINCT FROM OLD.team_id THEN
        INSERT INTO support.ticket_activity_events
        VALUES (gen_random_uuid(),NEW.id,'ticket.team_changed',v_actor,v_label,
                jsonb_build_object('team_id',OLD.team_id),jsonb_build_object('team_id',NEW.team_id),'{}'::jsonb,now());
    END IF;
    IF NEW.assigned_agent_id IS DISTINCT FROM OLD.assigned_agent_id THEN
        INSERT INTO support.ticket_activity_events
        VALUES (gen_random_uuid(),NEW.id,'ticket.assignee_changed',v_actor,v_label,
                jsonb_build_object('assigned_agent_id',OLD.assigned_agent_id),
                jsonb_build_object('assigned_agent_id',NEW.assigned_agent_id),'{}'::jsonb,now());
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION support.log_message_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_ticket_id uuid; v_actor uuid := auth.uid(); v_label text;
BEGIN
    SELECT conv.ticket_id INTO v_ticket_id FROM support.conversations AS conv
     WHERE conv.id = NEW.conversation_id;
    IF v_ticket_id IS NULL THEN RETURN NEW; END IF;
    v_label := support.activity_actor_label(v_actor);
    INSERT INTO support.ticket_activity_events
        (ticket_id,event_type,actor_user_id,actor_label,metadata)
    VALUES (v_ticket_id,
        CASE WHEN NEW.is_internal THEN 'message.internal_note' ELSE 'message.created' END,
        v_actor,v_label,
        jsonb_build_object('message_id',NEW.id,'sender_type',NEW.sender_type::text,
                           'is_internal',NEW.is_internal));
    RETURN NEW;
END;
$$;

ALTER FUNCTION support.can_read_ticket_activity(uuid) OWNER TO postgres;
ALTER FUNCTION support.activity_actor_label(uuid) OWNER TO postgres;
ALTER FUNCTION support.log_ticket_activity() OWNER TO postgres;
ALTER FUNCTION support.log_message_activity() OWNER TO postgres;
REVOKE ALL ON FUNCTION support.can_read_ticket_activity(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION support.activity_actor_label(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.log_ticket_activity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.log_message_activity() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION support.can_read_ticket_activity(uuid) TO authenticated;
REVOKE ALL ON support.ticket_activity_events FROM anon, authenticated;
GRANT SELECT ON support.ticket_activity_events TO authenticated;
DROP POLICY IF EXISTS ticket_activity_events_select ON support.ticket_activity_events;
CREATE POLICY ticket_activity_events_select ON support.ticket_activity_events
    FOR SELECT TO authenticated USING (support.can_read_ticket_activity(ticket_id));
DROP TRIGGER IF EXISTS support_ticket_activity_created_log ON support.tickets;
CREATE TRIGGER support_ticket_activity_created_log
    AFTER INSERT ON support.tickets
    FOR EACH ROW EXECUTE FUNCTION support.log_ticket_activity();

DROP TRIGGER IF EXISTS support_ticket_activity_updated_log ON support.tickets;
CREATE TRIGGER support_ticket_activity_updated_log
    AFTER UPDATE OF status, priority, category_id, team_id, assigned_agent_id
    ON support.tickets
    FOR EACH ROW EXECUTE FUNCTION support.log_ticket_activity();
DROP TRIGGER IF EXISTS support_message_activity_log ON support.messages;
CREATE TRIGGER support_message_activity_log
    AFTER INSERT ON support.messages FOR EACH ROW EXECUTE FUNCTION support.log_message_activity();
