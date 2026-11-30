-- Neon Managed Better Auth issues anonymous JWTs with sub="anonymous".
-- The Supabase-compatible auth.uid() helper must return NULL for non-UUID subjects,
-- rather than attempting an invalid cast. Public RLS policies call auth.uid()
-- when evaluating visitor access, so the anonymous role also needs schema USAGE
-- to invoke auth.uid() and auth.jwt(). This grants no access to auth.users itself.

GRANT USAGE ON SCHEMA auth TO anonymous;

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $function$
  SELECT CASE
    WHEN COALESCE(auth.jwt() ->> 'sub', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN (auth.jwt() ->> 'sub')::uuid
    ELSE NULL
  END
$function$;
