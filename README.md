# OmpathStudy

OmpathStudy is a medical learning platform for MBChB and related health-science students. It brings together curriculum-linked study notes, MCQ banks, CATs, past papers, written-question practice, flashcards and clinical learning resources.

Production site: https://www.ompathstudy.com

## Development

Requirements: Node.js and npm.

```bash
npm install --legacy-peer-deps
npm run dev
```

Useful checks:

```bash
npm test
npm run lint
npm run build
```

The production build also runs the repository's SEO, curriculum and content-preparation scripts.

## Production architecture

- **Hosting:** Cloudflare Pages, project `ompathstudy-main`.
- **Primary database:** Neon Postgres.
- **Application source:** this GitHub repository.
- **Production branch:** `main`.

Do not assume Vercel hosting or a Supabase production database. Verify the current Cloudflare Pages deployment and the Neon project before making infrastructure changes.

## Database changes

Database migrations are tracked under `neon/migrations/`. A Cloudflare Pages build does not, by itself, apply a Neon migration. Review each migration, confirm its target project and branch, test it safely, and verify the resulting schema or function before treating a database-dependent feature as live.

Never delete production data or database branches as part of routine application deployment.

## Secrets and credentials

- Store provider credentials only in the approved server-side secret store.
- Never commit API keys, paste them into source files, or expose them in browser code, documentation or chat.
- If a real credential is ever committed, revoke it and issue a replacement immediately.
- Do not place secrets in client-side environment variables or public build output.

## Release verification

A successful GitHub build is not proof of a production release. For each authorised release:

1. Confirm the exact commit merged to `main`.
2. Monitor the matching Cloudflare Pages deployment through queue, initialise, clone, build and deploy.
3. Confirm every deployment stage succeeds for that commit.
4. Check the live site returns HTTP 200 and verify the changed routes and key user flows.
5. Review browser-console and Cloudflare Function errors before declaring the release complete.
