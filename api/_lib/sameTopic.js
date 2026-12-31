import { sameSubject } from "../../src/lib/subjects.js";

/** The published topic about the same subject under another spelling, so that it is never written twice. */
export async function writtenAlready(db, slug, name) {
  const pages = await db`SELECT slug, name FROM public.topic_pages WHERE status = 'published' AND slug <> ${slug}`;
  return sameSubject(slug, name, pages);
}
