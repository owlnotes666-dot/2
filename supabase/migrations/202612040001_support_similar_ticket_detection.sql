-- Similar-ticket embeddings and agent-reviewed duplicate decisions.
-- Embeddings are stored separately from ticket content and are only searchable
-- when the requesting agent can already access both tickets.

CREATE TABLE IF NOT EXISTS support.ticket_embeddings (
    ticket_id uuid PRIMARY KEY REFERENCES support.tickets(id) ON DELETE CASCADE,
    embedding extensions.vector(1024) NOT NULL,
    content_fingerprint text NOT NULL,
    indexed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_ticket_embeddings_hnsw_idx
    ON support.ticket_embeddings
    USING hnsw (embedding extensions.vector_cosine_ops);

ALTER TABLE support.ticket_embeddings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE support.ticket_embeddings FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS support.ticket_duplicate_reviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id uuid NOT NULL REFERENCES support.tickets(id) ON DELETE CASCADE,
    similar_ticket_id uuid NOT NULL REFERENCES support.tickets(id) ON DELETE CASCADE,
    decision text NOT NULL CHECK (decision IN ('confirmed_duplicate', 'not_duplicate')),
    created_by uuid NOT NULL REFERENCES support.profiles(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ticket_duplicate_reviews_not_self CHECK (ticket_id <> similar_ticket_id),
    CONSTRAINT ticket_duplicate_reviews_unique UNIQUE (ticket_id, similar_ticket_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS support_ticket_one_confirmed_duplicate_idx
    ON support.ticket_duplicate_reviews(ticket_id)
    WHERE decision = 'confirmed_duplicate';

ALTER TABLE support.ticket_duplicate_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE support.ticket_duplicate_reviews FROM anon, authenticated;
GRANT SELECT ON TABLE support.ticket_duplicate_reviews TO authenticated;

CREATE POLICY ticket_duplicate_reviews_select_accessible
ON support.ticket_duplicate_reviews FOR SELECT TO authenticated
USING (support.can_access_ticket(ticket_id)
   AND support.can_access_ticket(similar_ticket_id));

CREATE OR REPLACE FUNCTION support.upsert_ticket_embedding(
    p_ticket_id uuid,
    p_embedding extensions.vector(1024),
    p_content_fingerprint text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
    ) OR NOT support.can_access_ticket(p_ticket_id) THEN
        RAISE EXCEPTION 'Accessible Support ticket required.' USING ERRCODE = 'P0001';
    END IF;
    IF p_embedding IS NULL OR length(coalesce(p_content_fingerprint, '')) NOT BETWEEN 1 AND 128 THEN
        RAISE EXCEPTION 'Invalid ticket embedding payload.' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO support.ticket_embeddings(ticket_id, embedding, content_fingerprint, indexed_at)
    VALUES (p_ticket_id, p_embedding, p_content_fingerprint, now())
    ON CONFLICT (ticket_id) DO UPDATE
    SET embedding = EXCLUDED.embedding,
        content_fingerprint = EXCLUDED.content_fingerprint,
        indexed_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION support.get_ticket_embedding_fingerprints(
    p_ticket_ids uuid[]
)
RETURNS TABLE (ticket_id uuid, content_fingerprint text)
LANGUAGE plpgsql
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
    IF p_ticket_ids IS NULL OR cardinality(p_ticket_ids) > 500 THEN
        RAISE EXCEPTION 'Invalid ticket id batch.' USING ERRCODE = 'P0001';
    END IF;

    RETURN QUERY
    SELECT e.ticket_id, e.content_fingerprint
    FROM support.ticket_embeddings e
    WHERE e.ticket_id = ANY(p_ticket_ids)
      AND support.can_access_ticket(e.ticket_id);
END;
$$;

CREATE OR REPLACE FUNCTION support.search_similar_tickets(
    p_source_ticket_id uuid,
    p_query_embedding extensions.vector(1024),
    p_match_count integer DEFAULT 5,
    p_match_threshold double precision DEFAULT 0.55
)
RETURNS TABLE (
    ticket_id uuid,
    ticket_number bigint,
    subject text,
    status text,
    priority text,
    team_name text,
    similarity double precision,
    created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
    ) OR NOT support.can_access_ticket(p_source_ticket_id) THEN
        RAISE EXCEPTION 'Accessible Support ticket required.' USING ERRCODE = 'P0001';
    END IF;
    IF p_match_count NOT BETWEEN 1 AND 5 OR p_match_threshold NOT BETWEEN 0 AND 1 THEN
        RAISE EXCEPTION 'Invalid similar-ticket search parameters.' USING ERRCODE = 'P0001';
    END IF;

    RETURN QUERY
    SELECT t.id, t.ticket_number, t.subject, t.status::text, t.priority::text,
           tm.name,
           (1 - (e.embedding OPERATOR(extensions.<=>) p_query_embedding))::double precision,
           t.created_at
    FROM support.ticket_embeddings e
    JOIN support.tickets t ON t.id = e.ticket_id
    LEFT JOIN support.teams tm ON tm.id = t.team_id
    WHERE e.ticket_id <> p_source_ticket_id
      AND support.can_access_ticket(e.ticket_id)
      AND (1 - (e.embedding OPERATOR(extensions.<=>) p_query_embedding)) >= p_match_threshold
    ORDER BY e.embedding OPERATOR(extensions.<=>) p_query_embedding
    LIMIT p_match_count;
END;
$$;

CREATE OR REPLACE FUNCTION support.record_ticket_duplicate_review(
    p_ticket_id uuid,
    p_similar_ticket_id uuid,
    p_decision text
)
RETURNS support.ticket_duplicate_reviews
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_row support.ticket_duplicate_reviews;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1 FROM support.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
          AND p.role IN ('admin'::support.support_role, 'agent'::support.support_role)
    ) OR NOT support.can_access_ticket(p_ticket_id)
      OR NOT support.can_access_ticket(p_similar_ticket_id) THEN
        RAISE EXCEPTION 'Both tickets must be accessible to the active agent.' USING ERRCODE = 'P0001';
    END IF;
    IF p_ticket_id = p_similar_ticket_id
       OR p_decision NOT IN ('confirmed_duplicate', 'not_duplicate') THEN
        RAISE EXCEPTION 'Invalid duplicate review.' USING ERRCODE = 'P0001';
    END IF;

    -- Keep duplicate relationships one-level deep: a canonical ticket cannot
    -- itself be a duplicate, and a ticket already serving as canonical cannot
    -- later be marked as a duplicate.
    IF p_decision = 'confirmed_duplicate' AND (
        EXISTS (
            SELECT 1 FROM support.ticket_duplicate_reviews r
            WHERE r.ticket_id = p_similar_ticket_id
              AND r.decision = 'confirmed_duplicate'
              AND (r.ticket_id, r.similar_ticket_id) <> (p_ticket_id, p_similar_ticket_id)
        )
        OR EXISTS (
            SELECT 1 FROM support.ticket_duplicate_reviews r
            WHERE r.similar_ticket_id = p_ticket_id
              AND r.decision = 'confirmed_duplicate'
              AND (r.ticket_id, r.similar_ticket_id) <> (p_ticket_id, p_similar_ticket_id)
        )
    ) THEN
        RAISE EXCEPTION 'A canonical ticket cannot itself be a duplicate.' USING ERRCODE = 'P0001';
    END IF;

    IF p_decision = 'confirmed_duplicate' THEN
        UPDATE support.ticket_duplicate_reviews
        SET decision = 'not_duplicate',
            created_by = auth.uid(),
            created_at = now()
        WHERE ticket_id = p_ticket_id
          AND decision = 'confirmed_duplicate'
          AND similar_ticket_id <> p_similar_ticket_id;
    END IF;

    INSERT INTO support.ticket_duplicate_reviews(ticket_id, similar_ticket_id, decision, created_by)
    VALUES (p_ticket_id, p_similar_ticket_id, p_decision, auth.uid())
    ON CONFLICT (ticket_id, similar_ticket_id) DO UPDATE
    SET decision = EXCLUDED.decision, created_by = auth.uid(), created_at = now()
    RETURNING * INTO v_row;
    RETURN v_row;
END;
$$;

ALTER FUNCTION support.upsert_ticket_embedding(uuid, extensions.vector, text) OWNER TO postgres;
ALTER FUNCTION support.search_similar_tickets(uuid, extensions.vector, integer, double precision) OWNER TO postgres;
ALTER FUNCTION support.get_ticket_embedding_fingerprints(uuid[]) OWNER TO postgres;
ALTER FUNCTION support.record_ticket_duplicate_review(uuid, uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.upsert_ticket_embedding(uuid, extensions.vector, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION support.search_similar_tickets(uuid, extensions.vector, integer, double precision) FROM PUBLIC;
REVOKE ALL ON FUNCTION support.get_ticket_embedding_fingerprints(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION support.record_ticket_duplicate_review(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION support.upsert_ticket_embedding(uuid, extensions.vector, text) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.search_similar_tickets(uuid, extensions.vector, integer, double precision) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.get_ticket_embedding_fingerprints(uuid[]) TO authenticated, postgres;
GRANT EXECUTE ON FUNCTION support.record_ticket_duplicate_review(uuid, uuid, text) TO authenticated, postgres;
