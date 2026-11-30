-- Support-only vector retrieval and human-reviewed AI reply suggestions.
-- Existing chunks have no embeddings, so narrowing the unconstrained vector
-- column to the configured Jina 1024 dimensions is lossless.
ALTER TABLE support.article_chunks
    ALTER COLUMN embedding TYPE extensions.vector(1024)
    USING embedding::extensions.vector(1024);

CREATE INDEX IF NOT EXISTS support_article_chunks_embedding_hnsw_idx
    ON support.article_chunks
    USING hnsw (embedding extensions.vector_cosine_ops)
    WHERE embedding IS NOT NULL;

-- Only the authenticated Support team can replace chunks, and only for
-- currently published articles. The API supplies chunks derived from content.
CREATE OR REPLACE FUNCTION support.replace_published_article_chunks(
    p_article_id uuid,
    p_chunks jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_count integer;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1
        FROM support.profiles p
        WHERE p.id = auth.uid()
          AND p.is_active = true
          AND p.role IN (
              'admin'::support.support_role,
              'agent'::support.support_role
          )
    ) THEN
        RAISE EXCEPTION 'Active Support access required.'
            USING ERRCODE = 'P0001';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM support.knowledge_articles a
        WHERE a.id = p_article_id
          AND a.status = 'published'::support.article_status
    ) THEN
        RAISE EXCEPTION 'Published knowledge article not found.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_chunks IS NULL
       OR jsonb_typeof(p_chunks) IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_chunks) > 200 THEN
        RAISE EXCEPTION 'Invalid article chunk payload.'
            USING ERRCODE = 'P0001';
    END IF;

    -- Upsert active chunk positions. Old trailing positions are retained
    -- without embeddings so they cannot participate in semantic retrieval;
    -- this preserves the admin-only DELETE permission on article_chunks.
    INSERT INTO support.article_chunks (
        article_id,
        chunk_index,
        content,
        embedding
    )
    SELECT
        p_article_id,
        (item->>'chunk_index')::integer,
        item->>'content',
        (item->>'embedding')::extensions.vector(1024)
    FROM jsonb_array_elements(p_chunks) AS items(item)
    WHERE length(trim(item->>'content')) > 0
      AND item ? 'embedding'
    ON CONFLICT (article_id, chunk_index)
    DO UPDATE SET
        content = EXCLUDED.content,
        embedding = EXCLUDED.embedding;

    UPDATE support.article_chunks
    SET content = '[superseded chunk]',
        embedding = NULL
    WHERE article_id = p_article_id
      AND chunk_index >= jsonb_array_length(p_chunks);

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

ALTER FUNCTION support.replace_published_article_chunks(uuid, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.replace_published_article_chunks(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION support.replace_published_article_chunks(uuid, jsonb)
    TO authenticated, postgres;

-- Vector search never returns Draft or Archived content. The function is
-- restricted to active Support users and runs with a fixed search_path.
CREATE OR REPLACE FUNCTION support.search_knowledge_chunks(
    p_query_embedding extensions.vector(1024),
    p_match_count integer DEFAULT 5,
    p_match_threshold double precision DEFAULT 0.2
)
RETURNS TABLE (
    chunk_id uuid,
    article_id uuid,
    title text,
    category text,
    content text,
    similarity double precision
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1
        FROM support.profiles p
        WHERE p.id = auth.uid()
          AND p.is_active = true
          AND p.role IN (
              'admin'::support.support_role,
              'agent'::support.support_role
          )
    ) THEN
        RAISE EXCEPTION 'Active Support access required.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_match_count < 1 OR p_match_count > 20
       OR p_match_threshold < 0 OR p_match_threshold > 1 THEN
        RAISE EXCEPTION 'Invalid vector search parameters.'
            USING ERRCODE = 'P0001';
    END IF;

    RETURN QUERY
    SELECT
        c.id,
        a.id,
        a.title,
        a.category,
        c.content,
        (1 - (c.embedding OPERATOR(extensions.<=>) p_query_embedding))::double precision
    FROM support.article_chunks c
    JOIN support.knowledge_articles a ON a.id = c.article_id
    WHERE a.status = 'published'::support.article_status
      AND c.embedding IS NOT NULL
      AND (1 - (c.embedding OPERATOR(extensions.<=>) p_query_embedding)) >= p_match_threshold
    ORDER BY c.embedding OPERATOR(extensions.<=>) p_query_embedding
    LIMIT p_match_count;
END;
$$;

ALTER FUNCTION support.search_knowledge_chunks(extensions.vector, integer, double precision)
    OWNER TO postgres;
REVOKE ALL ON FUNCTION support.search_knowledge_chunks(extensions.vector, integer, double precision)
    FROM PUBLIC;
GRANT EXECUTE ON FUNCTION support.search_knowledge_chunks(extensions.vector, integer, double precision)
    TO authenticated, postgres;

-- Inserts are performed through the guarded RPC, not direct table writes.
REVOKE INSERT ON TABLE support.ai_suggestions FROM authenticated;
REVOKE INSERT (ticket_id, message_id, suggestion, status)
    ON TABLE support.ai_suggestions FROM authenticated;

CREATE OR REPLACE FUNCTION support.create_ai_suggestion(
    p_ticket_id uuid,
    p_suggestion text
)
RETURNS support.ai_suggestions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row support.ai_suggestions;
    v_message_id uuid;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1
        FROM support.profiles p
        WHERE p.id = auth.uid()
          AND p.is_active = true
          AND p.role IN (
              'admin'::support.support_role,
              'agent'::support.support_role
          )
    ) THEN
        RAISE EXCEPTION 'Active Support access required.'
            USING ERRCODE = 'P0001';
    END IF;

    IF NOT support.can_access_ticket(p_ticket_id) THEN
        RAISE EXCEPTION 'Ticket not found.'
            USING ERRCODE = 'P0001';
    END IF;

    IF length(trim(coalesce(p_suggestion, ''))) = 0
       OR length(p_suggestion) > 5000 THEN
        RAISE EXCEPTION 'Invalid AI suggestion text.'
            USING ERRCODE = 'P0001';
    END IF;

    SELECT m.id INTO v_message_id
    FROM support.messages m
    JOIN support.conversations c ON c.id = m.conversation_id
    WHERE c.ticket_id = p_ticket_id
      AND m.sender_type = 'customer'::support.message_sender_type
      AND m.is_internal = false
    ORDER BY m.created_at DESC
    LIMIT 1;

    INSERT INTO support.ai_suggestions (
        ticket_id,
        message_id,
        suggestion,
        status
    )
    VALUES (
        p_ticket_id,
        v_message_id,
        trim(p_suggestion),
        'pending'
    )
    RETURNING * INTO v_row;

    RETURN v_row;
END;
$$;

ALTER FUNCTION support.create_ai_suggestion(uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.create_ai_suggestion(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION support.create_ai_suggestion(uuid, text)
    TO authenticated, postgres;

-- Agents can edit or decide only their accessible, still-pending suggestions.
-- Accepting/rejecting changes status only; it never creates or sends a message.
CREATE OR REPLACE FUNCTION support.update_ai_suggestion(
    p_suggestion_id uuid,
    p_suggestion text DEFAULT NULL,
    p_status text DEFAULT NULL
)
RETURNS support.ai_suggestions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_row support.ai_suggestions;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1
        FROM support.profiles p
        WHERE p.id = auth.uid()
          AND p.is_active = true
          AND p.role IN (
              'admin'::support.support_role,
              'agent'::support.support_role
          )
    ) THEN
        RAISE EXCEPTION 'Active Support access required.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_status IS NOT NULL AND p_status NOT IN ('accepted', 'rejected') THEN
        RAISE EXCEPTION 'Invalid AI suggestion status.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_suggestion IS NOT NULL
       AND length(trim(p_suggestion)) = 0 THEN
        RAISE EXCEPTION 'Suggestion text cannot be empty.'
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE support.ai_suggestions s
    SET suggestion = coalesce(trim(p_suggestion), s.suggestion),
        status = coalesce(p_status, s.status)
    WHERE s.id = p_suggestion_id
      AND s.status = 'pending'
      AND support.can_access_ticket(s.ticket_id)
    RETURNING s.* INTO v_row;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pending AI suggestion not found.'
            USING ERRCODE = 'P0001';
    END IF;

    RETURN v_row;
END;
$$;

ALTER FUNCTION support.update_ai_suggestion(uuid, text, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.update_ai_suggestion(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION support.update_ai_suggestion(uuid, text, text)
    TO authenticated, postgres;
