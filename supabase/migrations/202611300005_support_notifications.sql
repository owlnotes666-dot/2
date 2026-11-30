-- Private in-app notifications for Support agents and customers.
-- Application users can only read their own notifications and update the
-- read flag. Notification creation is reserved for trusted database triggers.

CREATE TABLE support.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    ticket_id uuid REFERENCES support.tickets(id) ON DELETE CASCADE,
    notification_type text NOT NULL,
    title text NOT NULL,
    body text NOT NULL DEFAULT '',
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT notifications_type_not_empty
        CHECK (length(trim(notification_type)) BETWEEN 1 AND 80),
    CONSTRAINT notifications_title_not_empty
        CHECK (length(trim(title)) BETWEEN 1 AND 200),
    CONSTRAINT notifications_body_length
        CHECK (length(body) <= 1000),
    CONSTRAINT notifications_metadata_object
        CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX notifications_recipient_created_idx
    ON support.notifications (recipient_user_id, created_at DESC);

CREATE INDEX notifications_recipient_unread_idx
    ON support.notifications (recipient_user_id, created_at DESC)
    WHERE is_read = false;

CREATE INDEX notifications_ticket_idx
    ON support.notifications (ticket_id)
    WHERE ticket_id IS NOT NULL;

ALTER TABLE support.notifications ENABLE ROW LEVEL SECURITY;

-- No direct inserts or deletes from application roles. The only mutable
-- column exposed to a recipient is is_read.
REVOKE ALL ON TABLE support.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE support.notifications TO authenticated;
GRANT UPDATE (is_read) ON TABLE support.notifications TO authenticated;

CREATE POLICY notifications_select_own
    ON support.notifications
    FOR SELECT
    TO authenticated
    USING (recipient_user_id = (SELECT auth.uid()));

CREATE POLICY notifications_update_own_read_state
    ON support.notifications
    FOR UPDATE
    TO authenticated
    USING (recipient_user_id = (SELECT auth.uid()))
    WITH CHECK (recipient_user_id = (SELECT auth.uid()));

-- Keep notification rows private even when a user can access the related
-- ticket through another role or a shared team.
