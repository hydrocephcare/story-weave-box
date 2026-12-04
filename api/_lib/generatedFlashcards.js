import { neon } from "@neondatabase/serverless";

const db = () => {
  const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!url) throw new Error("The Neon database connection is not configured.");
  return neon(url);
};

const slugify = (value) => String(value || "").toLowerCase()
  .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "medical-flashcards";

const normaliseCards = (cards) => {
  const seen = new Set();
  return (Array.isArray(cards) ? cards : []).map((card) => ({
    question: String(card?.q ?? card?.question ?? "").trim().slice(0, 220),
    answer: String(card?.a ?? card?.answer ?? "").trim().slice(0, 900),
  })).filter((card) => {
    if (/(?:<\s*\/?\s*[a-z!]|javascript:|data:text|https?:\/\/|onerror\s*=|onload\s*=)/i.test(`${card.question} ${card.answer}`)) return false;
    const key = card.question.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 90);
    if (card.question.length < 9 || card.answer.length < 5 || !key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 16);
};

export async function findExistingGeneratedDeck(sourceReference) {
  if (!sourceReference) return null;
  const sql = db();
  const rows = await sql.query(
    `SELECT id, title, slug, cards, unit_id
       FROM public.flashcard_sets
      WHERE source_reference = $1
        AND source_type = 'ai_generated'
        AND published = true
        AND deleted_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1`,
    [sourceReference],
  );
  return rows[0] || null;
}

export async function publishGeneratedFlashcardDeck({
  title,
  category,
  sourceReference,
  sourcePath,
  cards,
  reviewerModel,
}) {
  const cleanCards = normaliseCards(cards);
  if (cleanCards.length < 3) throw new Error("At least three reviewed flashcards are required.");
  if (!sourceReference || String(sourceReference).length > 180) throw new Error("A valid study-page source is required.");

  const sql = db();
  const sourceRows = /^[0-9a-f-]{36}$/i.test(String(sourceReference))
    ? await sql.query("SELECT unit_id FROM public.articles WHERE id=$1::uuid AND published=true AND deleted_at IS NULL LIMIT 1", [sourceReference])
    : [];
  const unitId = sourceRows[0]?.unit_id || null;
  const existing = await findExistingGeneratedDeck(sourceReference);
  if (existing) {
    if (unitId && !existing.unit_id) {
      await sql.query("UPDATE public.flashcard_sets SET unit_id=$2::uuid, updated_at=now() WHERE id=$1::uuid AND unit_id IS NULL", [existing.id, unitId]);
    }
    return { ...existing, unit_id: existing.unit_id || unitId, existing: true, card_count: Array.isArray(existing.cards) ? existing.cards.length : 0 };
  }

  const safeTitle = String(title || "Medical revision").replace(/[<>]/g, "").trim().slice(0, 120) || "Medical revision";
  const deckTitle = safeTitle.replace(/\s*[:—–-]?\s*Flashcards?$/i, "") + ": Flashcards";
  const suffix = slugify(sourceReference).slice(-10) || "generated";
  const base = slugify(deckTitle);
  let slug = `${base}-${suffix}`.slice(0, 80);
  for (let attempt = 2; attempt < 12; attempt++) {
    const hit = await sql.query("SELECT id FROM public.flashcard_sets WHERE slug = $1 LIMIT 1", [slug]);
    if (!hit.length) break;
    slug = `${base}-${suffix}-${attempt}`.slice(0, 80);
  }

  const now = new Date().toISOString();
  const metadata = {
    type: "ai_generated_flashcards",
    version: 1,
    source_path: String(sourcePath || "").slice(0, 200),
    source_reference: sourceReference,
    review_status: "passed",
    reviewer_model: String(reviewerModel || "Gemini").slice(0, 80),
    generated_at: now,
  };
  const description = `${cleanCards.length} AI-generated flashcards for ${safeTitle}, independently checked before publication.`;
  const inserted = await sql.query(
    `INSERT INTO public.flashcard_sets
      (title, slug, category, cards, published, source_reference, source_type, meta_description, original_notes, is_raw, unit_id)
     VALUES ($1, $2, $3, $4::jsonb, true, $5, 'ai_generated', $6, $7, false, $8::uuid)
     ON CONFLICT DO NOTHING
     RETURNING id, title, slug, cards`,
    [
      deckTitle,
      slug,
      String(category || "Uncategorised").replace(/[<>]/g, "").trim().slice(0, 100) || "Uncategorised",
      JSON.stringify(cleanCards),
      sourceReference,
      description,
      JSON.stringify(metadata),
      unitId,
    ],
  );
  if (inserted[0]) return { ...inserted[0], existing: false, card_count: cleanCards.length };

  // A concurrent request may have won the unique source index. Reuse that deck
  // rather than creating a second copy or charging the student twice.
  const winner = await findExistingGeneratedDeck(sourceReference);
  if (winner) return { ...winner, existing: true, card_count: Array.isArray(winner.cards) ? winner.cards.length : 0 };
  throw new Error("The reviewed flashcard deck could not be published.");
}
