# Production deployment

OmpathStudy production is hosted on **Cloudflare Pages**.

- Git repository: `hydrocephcare/story-weave-box`
- Production branch: `main`
- Cloudflare Pages project: `ompathstudy-main`
- Production site: `https://www.ompathstudy.com`

## Release flow

1. Changes are developed on a feature branch.
2. GitHub Actions run tests, syntax checks and a production build.
3. Cloudflare Pages builds a preview for the pull request.
4. After approval and merge to `main`, Cloudflare Pages builds and deploys the production commit.
5. The publishing workflows run through GitHub Actions and write generated content to Neon or the repository as appropriate.

## Runtime

- Frontend and API routes: Cloudflare Pages and Pages Functions.
- Relational content and access grants: Neon.
- AI provider gateway: Supabase Edge Function `ompath-ai`.
- Images and media: Cloudinary and Cloudflare R2.

Do not configure or invoke a Vercel deployment. Production releases are made through the Cloudflare Pages Git integration.
