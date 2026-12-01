-- Allow RAG chunks to repeat their section heading while still validating
-- the chunk body against the currently published article content.
-- Whitespace is normalized for validation only; the stored chunk remains
-- unchanged. This preserves the content-integrity check without requiring
-- repeated headings to appear contiguously in the source article.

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
    v_article support.knowledge_articles%ROWTYPE;
    v_item jsonb;
    v_expected_text text;
    v_chunk_text text;
    v_chunk_body text;
    v_chunk_index integer;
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

    SELECT a.* INTO v_article
    FROM support.knowledge_articles a
    WHERE a.id = p_article_id
      AND a.status = 'published'::support.article_status;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Published knowledge article not found.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_chunks IS NULL OR jsonb_typeof(p_chunks) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Invalid article chunk payload.'
            USING ERRCODE = 'P0001';
    END IF;

    v_count := jsonb_array_length(p_chunks);
    IF v_count > 200 THEN
        RAISE EXCEPTION 'Article chunk limit exceeded.'
            USING ERRCODE = 'P0001';
    END IF;

    v_expected_text := regexp_replace(
        concat(
            v_article.title,
            ' Category: ',
            coalesce(v_article.category, 'General'),
            ' ',
            v_article.content
        ),
        '\s+',
        ' ',
        'g'
    );

    FOR v_item IN
        SELECT value FROM jsonb_array_elements(p_chunks)
    LOOP
        IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
           OR jsonb_typeof(v_item->'chunk_index') IS DISTINCT FROM 'number'
           OR (v_item->>'chunk_index') !~ '^[0-9]+$'
           OR jsonb_typeof(v_item->'content') IS DISTINCT FROM 'string'
           OR jsonb_typeof(v_item->'embedding') IS DISTINCT FROM 'string' THEN
            RAISE EXCEPTION 'Invalid article chunk item.'
                USING ERRCODE = 'P0001';
        END IF;

        v_chunk_index := (v_item->>'chunk_index')::integer;
        v_chunk_text := regexp_replace(v_item->>'content', '\s+', ' ', 'g');
        v_chunk_body := regexp_replace(
            split_part(v_item->>'content', E'\n\n', 2),
            '\s+',
            ' ',
            'g'
        );

        IF v_chunk_index < 0 OR v_chunk_index >= v_count
           OR length(trim(v_item->>'content')) = 0
           OR length(v_item->>'content') > 1200
           OR (
               position(v_chunk_text IN v_expected_text) = 0
               AND (
                   split_part(v_item->>'content', E'\n\n', 2) = v_item->>'content'
                   OR length(trim(v_chunk_body)) = 0
                   OR position(v_chunk_body IN v_expected_text) = 0
               )
           ) THEN
            RAISE EXCEPTION 'Article chunk does not match published content.'
                USING ERRCODE = 'P0001';
        END IF;

        PERFORM (v_item->>'embedding')::extensions.vector(1024);
    END LOOP;

    IF v_count > 0 AND (
        SELECT count(DISTINCT (value->>'chunk_index')::integer)
        FROM jsonb_array_elements(p_chunks)
    ) <> v_count THEN
        RAISE EXCEPTION 'Article chunk indexes must be unique.'
            USING ERRCODE = 'P0001';
    END IF;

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
    ON CONFLICT (article_id, chunk_index)
    DO UPDATE SET
        content = EXCLUDED.content,
        embedding = EXCLUDED.embedding;

    UPDATE support.article_chunks
    SET content = '[superseded chunk]',
        embedding = NULL
    WHERE article_id = p_article_id
      AND chunk_index >= v_count;

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

ALTER FUNCTION support.replace_published_article_chunks(uuid, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION support.replace_published_article_chunks(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION support.replace_published_article_chunks(uuid, jsonb)
    TO authenticated, postgres;
