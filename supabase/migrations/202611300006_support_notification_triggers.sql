-- Generate in-app notifications from trusted Support data changes.
-- All functions run with a fixed search_path and write through the table owner.

CREATE OR REPLACE FUNCTION support.notify_ticket_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO support.notifications (
        recipient_user_id, ticket_id, notification_type, title, body
    )
    SELECT DISTINCT p.id, NEW.id, 'ticket_created',
           'New ticket received',
           'Ticket #' || NEW.ticket_number::text || ': ' || NEW.subject
    FROM support.profiles p
    LEFT JOIN support.team_members tm
      ON tm.profile_id = p.id
     AND tm.team_id = NEW.team_id
    WHERE p.is_active = true
      AND (
          p.role = 'admin'
          OR (p.role = 'agent' AND tm.profile_id IS NOT NULL)
      );

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION support.notify_ticket_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.team_id IS DISTINCT FROM OLD.team_id THEN
        INSERT INTO support.notifications (
            recipient_user_id, ticket_id, notification_type, title, body
        )
        SELECT DISTINCT p.id, NEW.id, 'ticket_transferred',
               'Ticket transferred',
               'Ticket #' || NEW.ticket_number::text || ' was moved to a team you belong to.'
        FROM support.profiles p
        JOIN support.team_members tm ON tm.profile_id = p.id
        WHERE tm.team_id = NEW.team_id
          AND p.is_active = true
          AND p.role = 'agent';

        INSERT INTO support.notifications (
            recipient_user_id, ticket_id, notification_type, title, body
        )
        SELECT p.id, NEW.id, 'ticket_transferred',
               'Ticket transferred',
               'Ticket #' || NEW.ticket_number::text || ' was transferred to another team.'
        FROM support.profiles p
        WHERE p.role = 'admin' AND p.is_active = true;
    END IF;

    IF NEW.assigned_agent_id IS DISTINCT FROM OLD.assigned_agent_id
       AND NEW.assigned_agent_id IS NOT NULL THEN
        INSERT INTO support.notifications (
            recipient_user_id, ticket_id, notification_type, title, body
        )
        SELECT p.id, NEW.id, 'ticket_assigned',
               'Ticket assigned to you',
               'Ticket #' || NEW.ticket_number::text || ': ' || NEW.subject
        FROM support.profiles p
        WHERE p.id = NEW.assigned_agent_id
          AND p.is_active = true
          AND p.role = 'agent';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
        INSERT INTO support.notifications (
            recipient_user_id, ticket_id, notification_type, title, body
        )
        SELECT DISTINCT p.id, NEW.id, 'ticket_status_changed',
               'Ticket status updated',
               'Ticket #' || NEW.ticket_number::text || ' status changed to ' || NEW.status::text || '.'
        FROM support.profiles p
        LEFT JOIN support.team_members tm
          ON tm.profile_id = p.id
         AND tm.team_id = NEW.team_id
        WHERE p.is_active = true
          AND (
              p.role = 'admin'
              OR (p.role = 'agent' AND tm.profile_id IS NOT NULL)
          );

        INSERT INTO support.notifications (
            recipient_user_id, ticket_id, notification_type, title, body
        )
        SELECT c.auth_user_id, NEW.id, 'ticket_status_changed',
               'Ticket status updated',
               'Your ticket "' || NEW.subject || '" is now ' || NEW.status::text || '.'
        FROM support.customers c
        WHERE c.id = NEW.customer_id
          AND c.auth_user_id IS NOT NULL;
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION support.notify_message_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_ticket support.tickets%ROWTYPE;
BEGIN
    IF NEW.is_internal THEN
        RETURN NEW;
    END IF;

    SELECT t.* INTO v_ticket
    FROM support.conversations conv
    JOIN support.tickets t ON t.id = conv.ticket_id
    WHERE conv.id = NEW.conversation_id;

    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    IF NEW.sender_type::text = 'customer' THEN
        IF v_ticket.assigned_agent_id IS NOT NULL THEN
            INSERT INTO support.notifications (
                recipient_user_id, ticket_id, notification_type, title, body
            )
            SELECT p.id, v_ticket.id, 'customer_message',
                   'New customer reply',
                   'Ticket #' || v_ticket.ticket_number::text || ': ' || left(NEW.content, 180)
            FROM support.profiles p
            WHERE p.id = v_ticket.assigned_agent_id
              AND p.is_active = true;
        ELSE
            INSERT INTO support.notifications (
                recipient_user_id, ticket_id, notification_type, title, body
            )
            SELECT DISTINCT p.id, v_ticket.id, 'customer_message',
                   'New customer reply',
                   'Ticket #' || v_ticket.ticket_number::text || ': ' || left(NEW.content, 180)
            FROM support.profiles p
            JOIN support.team_members tm
              ON tm.profile_id = p.id
             AND tm.team_id = v_ticket.team_id
            WHERE p.is_active = true
              AND p.role = 'agent';
        END IF;
    ELSIF NEW.sender_type::text = 'agent' THEN
        INSERT INTO support.notifications (
            recipient_user_id, ticket_id, notification_type, title, body
        )
        SELECT c.auth_user_id, v_ticket.id, 'agent_reply',
               'New reply from Support',
               left(NEW.content, 180)
        FROM support.customers c
        WHERE c.id = v_ticket.customer_id
          AND c.auth_user_id IS NOT NULL;
    END IF;

    RETURN NEW;
END;
$$;

ALTER FUNCTION support.notify_ticket_created() OWNER TO postgres;
ALTER FUNCTION support.notify_ticket_changes() OWNER TO postgres;
ALTER FUNCTION support.notify_message_created() OWNER TO postgres;

REVOKE ALL ON FUNCTION support.notify_ticket_created() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.notify_ticket_changes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION support.notify_message_created() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS support_ticket_created_notification ON support.tickets;
CREATE TRIGGER support_ticket_created_notification
AFTER INSERT ON support.tickets
FOR EACH ROW EXECUTE FUNCTION support.notify_ticket_created();

DROP TRIGGER IF EXISTS support_ticket_changed_notification ON support.tickets;
CREATE TRIGGER support_ticket_changed_notification
AFTER UPDATE OF team_id, assigned_agent_id, status ON support.tickets
FOR EACH ROW EXECUTE FUNCTION support.notify_ticket_changes();

DROP TRIGGER IF EXISTS support_message_created_notification ON support.messages;
CREATE TRIGGER support_message_created_notification
AFTER INSERT ON support.messages
FOR EACH ROW EXECUTE FUNCTION support.notify_message_created();

-- Supabase Realtime is optional in non-Supabase PostgreSQL environments.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
    ) AND NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'support'
          AND tablename = 'notifications'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE support.notifications;
    END IF;
END;
$$;
