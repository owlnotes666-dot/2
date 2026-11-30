-- Add the article category used by the Knowledge Base filters.
ALTER TABLE support.knowledge_articles
    ADD COLUMN IF NOT EXISTS category text;

CREATE INDEX IF NOT EXISTS knowledge_articles_status_category_updated_idx
    ON support.knowledge_articles (status, category, updated_at DESC);

-- Customers can read published articles only. Admins and active support
-- agents can review all statuses.
DROP POLICY IF EXISTS articles_select ON support.knowledge_articles;
CREATE POLICY articles_select
ON support.knowledge_articles
FOR SELECT
TO authenticated
USING (
    status = 'published'::support.article_status
    OR support.is_support_agent()
    OR support.is_admin()
);

-- New articles are authored by the authenticated support user.
DROP POLICY IF EXISTS articles_agent_insert ON support.knowledge_articles;
CREATE POLICY articles_agent_insert
ON support.knowledge_articles
FOR INSERT
TO authenticated
WITH CHECK (
    (support.is_support_agent() OR support.is_admin())
    AND author_id = (SELECT auth.uid())
    AND status = 'draft'::support.article_status
);

-- Agents may edit content only while the article remains a draft.
DROP POLICY IF EXISTS articles_agent_update ON support.knowledge_articles;
CREATE POLICY articles_agent_update
ON support.knowledge_articles
FOR UPDATE
TO authenticated
USING (
    support.is_support_agent()
    AND status = 'draft'::support.article_status
)
WITH CHECK (
    support.is_support_agent()
    AND status = 'draft'::support.article_status
);

-- Admins may edit any article. Status transitions themselves are performed
-- through the SECURITY DEFINER RPC below.
DROP POLICY IF EXISTS articles_admin_update ON support.knowledge_articles;
CREATE POLICY articles_admin_update
ON support.knowledge_articles
FOR UPDATE
TO authenticated
USING (support.is_admin())
WITH CHECK (support.is_admin());

-- Do not allow direct status changes through PostgREST table updates.
REVOKE UPDATE ON TABLE support.knowledge_articles FROM authenticated;
GRANT UPDATE (title, slug, content, category)
    ON TABLE support.knowledge_articles TO authenticated;

-- Archive is the supported removal workflow; no API delete permission.
REVOKE DELETE ON TABLE support.knowledge_articles FROM authenticated;

-- Maintain updated_at for edits and status transitions.
CREATE OR REPLACE FUNCTION support.set_knowledge_article_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

ALTER FUNCTION support.set_knowledge_article_updated_at() OWNER TO postgres;
REVOKE ALL ON FUNCTION support.set_knowledge_article_updated_at() FROM PUBLIC;

DROP TRIGGER IF EXISTS knowledge_articles_set_updated_at
    ON support.knowledge_articles;
CREATE TRIGGER knowledge_articles_set_updated_at
BEFORE UPDATE ON support.knowledge_articles
FOR EACH ROW
EXECUTE FUNCTION support.set_knowledge_article_updated_at();

CREATE OR REPLACE FUNCTION support.set_knowledge_article_status(
    p_article_id uuid,
    p_status support.article_status
)
RETURNS support.knowledge_articles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_article support.knowledge_articles;
BEGIN
    IF auth.uid() IS NULL OR NOT EXISTS (
        SELECT 1
        FROM support.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'admin'::support.support_role
          AND p.is_active = true
    ) THEN
        RAISE EXCEPTION 'Support admin access required.'
            USING ERRCODE = 'P0001';
    END IF;

    IF p_status NOT IN (
        'draft'::support.article_status,
        'published'::support.article_status,
        'archived'::support.article_status
    ) THEN
        RAISE EXCEPTION 'Invalid knowledge article status.'
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE support.knowledge_articles
    SET status = p_status
    WHERE id = p_article_id
    RETURNING * INTO v_article;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Knowledge article not found.'
            USING ERRCODE = 'P0001';
    END IF;

    RETURN v_article;
END;
$$;

ALTER FUNCTION support.set_knowledge_article_status(uuid, support.article_status)
    OWNER TO postgres;
REVOKE ALL ON FUNCTION support.set_knowledge_article_status(uuid, support.article_status)
    FROM PUBLIC;
GRANT EXECUTE ON FUNCTION support.set_knowledge_article_status(uuid, support.article_status)
    TO authenticated, postgres;
