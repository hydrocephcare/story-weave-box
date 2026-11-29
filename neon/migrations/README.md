# Neon database migrations

All SQL files in this directory target the Neon database. They are not Supabase migrations and must never be applied with the Supabase CLI or to the Supabase technical project.

Article content, article drafts, article versions, SEO metadata and review history belong in Neon. Supabase remains a stateless technical/AI service for this workflow.

Apply these migrations only to the intended Neon branch after reviewing the SQL and confirming the target branch. Validate on a dedicated staging branch before production.