# Articles ready to publish

This branch is the workspace for new OmpathStudy articles. Each article is one
Markdown file in this folder, named `<slug>.md`. Nothing here is wired into the
site build or any workflow: a file goes live when its text is pasted into the
admin editor.

## File layout

A short front-matter block at the top holds the fields the site stores next to
the article body. Everything after the closing `---` is the article itself.

| Field | Required | Admin editor field |
| --- | --- | --- |
| `title` | yes | Title |
| `slug` | yes | Slug (lowercase, hyphenated; becomes `/blog/<slug>`) |
| `category` | yes | Category, for example `Year 4: Surgery` |
| `meta_title` | no | Meta Title (60 characters or fewer) |
| `meta_description` | no | Meta Desc (160 characters or fewer) |
| `og_image_url` | no | Thumbnail / OG Image URL |
| `unit` | no | Publishing settings: Unit |
| `tags` | no | Publishing settings: Tags |
| `published` | no | Published checkbox (`false` means draft) |

## Article format

Follow the OmpathStudy lesson format, defined in
`cloudflare/workers/publish-mcp/src/lib/style.ts`. In this order:

1. `# Clean Title`
2. `**Year N · Department · Topic area**`
3. `> **In one line:** ...` (one to three sentences)
4. `## What you must know` (four to eight high-yield bullets)
5. Content sections as `## Name`, never numbered
6. Tables for classifications, comparisons, drug lists, staging, criteria and
   differentials, each with a header row and a `| --- | --- |` separator row
7. Two to five `> **Exam tip:**` or `> **Remember:**` callouts
8. `## Key points to revise` (five to eight one-line bullets)
9. A closing italic line: `*Source: ...*`

Rules:

- Markdown only, no HTML. British English. No emojis, no "Slide N" markers.
- Typically 1,200 to 3,000 words.
- Never invent statistics, doses or guideline numbers. When unsure, say so in a
  `> **Check:**` callout.
- Images must be hosted on `https://cdn.ompathstudy.com`, each with alt text and
  a caption on the next line:

  ```md
  ![alt text](https://cdn.ompathstudy.com/...)
  *Figure: caption*
  ```

## Publishing through the admin

1. Open `/admin/editor`, leave the mode on **Articles**, and click
   **Add Article**.
2. Copy the front-matter values into Title, Category, Meta Title, Meta Desc,
   Slug and Thumbnail.
3. Click **Use exact mode** and paste the Markdown body. Exact mode saves the
   text exactly as typed. Rich text mode sends it to the AI formatter, which can
   rewrite the title, body, meta fields and tags.
4. Check the Publishing settings panel. A new article starts with Mount Kenya
   University in the tags, university and school fields.
5. Leave **Published** unticked to review the draft first. Tick it and save to
   publish; the page then lives at `https://www.ompathstudy.com/blog/<slug>`.
