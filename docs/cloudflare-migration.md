# Cloudflare Pages migration status

The production migration is complete. OmpathStudy no longer uses Vercel for hosting or deployment.

| Responsibility | Current production service |
|---|---|
| Website and static assets | Cloudflare Pages project `ompathstudy-main` |
| API routes and middleware | Cloudflare Pages Functions |
| Production deployment | GitHub `main` branch connected to Cloudflare Pages |
| Structured content and entitlements | Neon |
| AI provider gateway | Supabase Edge Function `ompath-ai` |
| Images and media | Cloudinary and Cloudflare R2 |

GitHub Actions validate changes and run scheduled content workflows. Generated repository assets are committed to `main`, which triggers Cloudflare Pages deployment. Neon-backed content is published directly through the API and appears in the dynamic sitemaps.

Legacy Vercel configuration and deployment scripts should not be reintroduced.
