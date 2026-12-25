-- Migration: look up statute text for essay grading
-- =============================================================================
-- lawdata."LawArticle" holds the text of about 1,300 laws, but that schema is not
-- exposed to the API roles. This returns the requested articles only, and only to the
-- edge functions. p_laws and p_articles are paired, e.g. '民法' with '第 767 條'.

CREATE OR REPLACE FUNCTION public.get_law_articles(p_laws text[], p_articles text[])
RETURNS TABLE (law text, article text, content text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT DISTINCT ON (a."LawName", a."ArticleNo")
    a."LawName"::text, a."ArticleNo"::text, a."ArticleContent"
  FROM unnest(p_laws[1:50], p_articles[1:50]) AS wanted(law, article)
  JOIN lawdata."LawArticle" a ON a."LawName" = wanted.law AND a."ArticleNo" = wanted.article
$$;

REVOKE ALL ON FUNCTION public.get_law_articles(text[], text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_law_articles(text[], text[]) TO service_role;
