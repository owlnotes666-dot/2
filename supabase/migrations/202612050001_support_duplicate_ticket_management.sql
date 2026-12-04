-- Durable duplicate review history, trusted activity events, and RLS-scoped relationship summaries.
-- Duplicate decisions never change ticket status or merge ticket records.

CREATE TABLE IF NOT EXISTS support.ticket_duplicate_review_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- UUID snapshots intentionally have no foreign keys so audit history survives
    -- ticket/profile cleanup and cannot block deletion of operational records.
    review_id uuid NOT NULL,
    ticket_id uuid NOT NULL,
    similar_ticket_id uuid NOT NULL,
    previous_decision text,
    decision text NOT NULL CHECK (decision IN ('confirmed_duplicate', 'not_duplicate')),
    changed_by uuid NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ticket_duplicate_review_history_ticket_idx
    ON support.ticket_duplicate_review_history(ticket_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS ticket_duplicate_review_history_similar_idx
    ON support.ticket_duplicate_review_history(similar_ticket_id, changed_at DESC);

ALTER TABLE support.ticket_duplicate_review_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE support.ticket_duplicate_review_history FROM PUBLIC, anon, authenticated;

-- Preserve the latest existing decision as the initial audit entry.
INSERT INTO support.ticket_duplicate_review_history
    (review_id, ticket_id, similar_ticket_id, previous_decision, decision, changed_by, changed_at)
SELECT r.id, r.ticket_id, r.similar_ticket_id, NULL, r.decision, r.created_by, r.created_at
FROM support.ticket_duplicate_reviews r
WHERE NOT EXISTS (
    SELECT 1 FROM support.ticket_duplicate_review_history h WHERE h.review_id = r.id
);

CREATE OR REPLACE FUNCTION support.log_ticket_duplicate_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor_label text;
    v_related_number bigint;
    v_previous text;
    v_actor_id uuid;
    v_changed_at timestamptz;
BEGIN
    v_previous := CASE WHEN TG_OP = 'UPDATE' THEN OLD.decision ELSE NULL END;
    -- auth.uid() is the authenticated actor; fall back to created_by for trusted
    -- server-side operations where no request JWT is present.
    v_actor_id := COALESCE(auth.uid(), NEW.created_by);
    v_changed_at := now();

    INSERT INTO support.ticket_duplicate_review_history
        (review_id, ticket_id, similar_ticket_id, previous_decision, decision, changed_by, changed_at)
    VALUES
        (NEW.id, NEW.ticket_id, NEW.similar_ticket_id, v_previous, NEW.decision, v_actor_id, v_changed_at);

    v_actor_label := support.activity_actor_label(v_actor_id);
    SELECT t.ticket_number INTO v_related_number
    FROM support.tickets t WHERE t.id = NEW.similar_ticket_id;

    INSERT INTO support.ticket_activity_events
        (ticket_id, event_type, actor_user_id, actor_label, old_value, new_value, metadata, created_at)
    VALUES
        (NEW.ticket_id, 'ticket.duplicate_reviewed', v_actor_id, v_actor_label,
         CASE WHEN v_previous IS NULL THEN NULL ELSE jsonb_build_object('decision', v_previous) END,
         jsonb_build_object('decision', NEW.decision),
         jsonb_build_object('related_ticket_id', NEW.similar_ticket_id,
                            'related_ticket_number', v_related_number,
                            'relationship', 'duplicate_of'),
         v_changed_at);

    SELECT t.ticket_number INTO v_related_number
    FROM support.tickets t WHERE t.id = NEW.ticket_id;

    INSERT INTO support.ticket_activity_events
        (ticket_id, event_type, actor_user_id, actor_label, old_value, new_value, metadata, created_at)
    VALUES
        (NEW.similar_ticket_id, 'ticket.duplicate_reviewed', v_actor_id, v_actor_label,
         CASE WHEN v_previous IS NULL THEN NULL ELSE jsonb_build_object('decision', v_previous) END,
         jsonb_build_object('decision', NEW.decision),
         jsonb_build_object('related_ticket_id', NEW.ticket_id,
                            'related_ticket_number', v_related_number,
                            'relationship', 'has_duplicate'),
         v_changed_at);

    RETURN NEW;
END;
$$;

ALTER FUNCTION support.log_ticket_duplicate_review() OWNER TO postgres;
REVOKE ALL ON FUNCTION support.log_ticket_duplicate_review() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS support_ticket_duplicate_review_log ON support.ticket_duplicate_reviews;
CREATE TRIGGER support_ticket_duplicate_review_log
    AFTER INSERT OR UPDATE ON support.ticket_duplicate_reviews
    FOR EACH ROW EXECUTE FUNCTION support.log_ticket_duplicate_review();

-- Backfill timeline visibility for decisions that predate this migration.
INSERT INTO support.ticket_activity_events
    (ticket_id, event_type, actor_user_id, actor_label, new_value, metadata, created_at)
SELECT r.ticket_id, 'ticket.duplicate_reviewed', r.created_by,
       support.activity_actor_label(r.created_by),
       jsonb_build_object('decision', r.decision),
       jsonb_build_object('related_ticket_id', r.similar_ticket_id,
                          'related_ticket_number', related.ticket_number,
                          'relationship', 'duplicate_of'),
       r.created_at
FROM support.ticket_duplicate_reviews r
JOIN support.tickets related ON related.id = r.similar_ticket_id
WHERE NOT EXISTS (
    SELECT 1 FROM support.ticket_activity_events e
    WHERE e.ticket_id = r.ticket_id
      AND e.event_type = 'ticket.duplicate_reviewed'
      AND e.metadata->>'related_ticket_id' = r.similar_ticket_id::text
      AND e.created_at = r.created_at
);

INSERT INTO support.ticket_activity_events
    (ticket_id, event_type, actor_user_id, actor_label, new_value, metadata, created_at)
SELECT r.similar_ticket_id, 'ticket.duplicate_reviewed', r.created_by,
       support.activity_actor_label(r.created_by),
       jsonb_build_object('decision', r.decision),
       jsonb_build_object('related_ticket_id', r.ticket_id,
                          'related_ticket_number', source.ticket_number,
                          'relationship', 'has_duplicate'),
       r.created_at
FROM support.ticket_duplicate_reviews r
JOIN support.tickets source ON source.id = r.ticket_id
WHERE NOT EXISTS (
    SELECT 1 FROM support.ticket_activity_events e
    WHERE e.ticket_id = r.similar_ticket_id
      AND e.event_type = 'ticket.duplicate_reviewed'
      AND e.metadata->>'related_ticket_id' = r.ticket_id::text
      AND e.created_at = r.created_at
);

CREATE OR REPLACE FUNCTION support.get_ticket_duplicate_relationships(p_ticket_ids uuid[])
RETURNS TABLE (
    ticket_id uuid,
    relationship text,
    related_ticket_id uuid,
    related_ticket_number bigint,
    related_subject text,
    reviewed_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
    ) THEN
        RAISE EXCEPTION 'Active Support access required.' USING ERRCODE = 'P0001';
    END IF;
    IF p_ticket_ids IS NULL OR cardinality(p_ticket_ids) < 1 OR cardinality(p_ticket_ids) > 100 THEN
        RAISE EXCEPTION 'Provide between 1 and 100 ticket ids.' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (
        SELECT 1 FROM unnest(p_ticket_ids) requested(id)
        WHERE NOT support.can_access_ticket(requested.id)
    ) THEN
        RAISE EXCEPTION 'All requested tickets must be accessible.' USING ERRCODE = 'P0001';
    END IF;

    RETURN QUERY
    SELECT r.ticket_id, 'duplicate_of'::text, related.id, related.ticket_number,
           related.subject, r.created_at
    FROM support.ticket_duplicate_reviews r
    JOIN support.tickets related ON related.id = r.similar_ticket_id
    WHERE r.ticket_id = ANY(p_ticket_ids)
      AND r.decision = 'confirmed_duplicate'
      AND support.can_access_ticket(related.id)
    UNION ALL
    SELECT r.similar_ticket_id, 'has_duplicate'::text, duplicate.id, duplicate.ticket_number,
           duplicate.subject, r.created_at
    FROM support.ticket_duplicate_reviews r
    JOIN support.tickets duplicate ON duplicate.id = r.ticket_id
    WHERE r.similar_ticket_id = ANY(p_ticket_ids)
      AND r.decision = 'confirmed_duplicate'
      AND support.can_access_ticket(duplicate.id);
END;
$$;

ALTER FUNCTION support.get_ticket_duplicate_relationships(uuid[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.get_ticket_duplicate_relationships(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION support.get_ticket_duplicate_relationships(uuid[]) TO authenticated, postgres;
