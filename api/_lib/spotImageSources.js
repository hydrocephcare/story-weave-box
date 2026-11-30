const MAX_ALT = 240;

function safeImageUrl(value) {
  try {
    const raw = String(value || "").trim();
    if (raw.startsWith("/") && !raw.startsWith("//")) {
      const relative = new URL(raw, "https://ompathstudy.com");
      if (!/^\/(?:papers-img|content-images|uploads|images)\//i.test(relative.pathname)) return "";
      return relative.href;
    }
    const url = new URL(raw);
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return "";
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local") || /^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)) return "";
    return url.href;
  } catch {
    return "";
  }
}

function cleanText(value, limit = 900) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_>#|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

/** Extracts only existing HTTPS images and their nearby source text; it never invents or downloads media. */
export function extractArticleImageSources(article) {
  const content = String(article?.content || "");
  const sources = [];
  const byUrl = new Map();
  const add = (rawUrl, rawAlt, position = -1, matchLength = 0) => {
    const imageUrl = safeImageUrl(rawUrl);
    if (!imageUrl) return;
    const alt = cleanText(rawAlt || article?.title || "Medical spot image", MAX_ALT);
    // Keep each image paired with its own source question and answer. A fixed
    // window can bleed the next question's answer into this image and generate
    // a perfectly plausible MCQ about the wrong picture.
    let sectionContext = "";
    if (position >= 0) {
      const headings = [...content.matchAll(/^#{1,6}\\s+.+$/gm)].map((item) => item.index ?? -1).filter((index) => index >= 0);
      const previousHeading = headings.filter((index) => index <= position).pop();
      const nextHeading = headings.find((index) => index > position);
      const start = previousHeading === undefined ? Math.max(0, position - 500) : previousHeading;
      const end = nextHeading === undefined ? Math.min(content.length, position + 1800) : nextHeading;
      sectionContext = content.slice(start, Math.max(position + matchLength, end));
    }
    const context = cleanText(sectionContext || article?.excerpt || article?.title || "", 1500);
    const existing = byUrl.get(imageUrl);
    if (existing) {
      if (existing.image_alt.length < 8 && alt.length > existing.image_alt.length) existing.image_alt = alt;
      if (existing.context.length < 80 && context.length > existing.context.length) existing.context = context;
      return;
    }
    const source = {
      image_url: imageUrl,
      image_alt: alt,
      context,
      article_id: String(article?.id || ""),
      article_title: String(article?.title || "").slice(0, 240),
      category: String(article?.category || ""),
      unit_id: article?.unit_id ? String(article.unit_id) : null,
    };
    byUrl.set(imageUrl, source);
    sources.push(source);
  };

  const markdownImage = /!\[([^\]]{0,500})\]\((https:\/\/[^)\s]+|\/(?:papers-img|content-images|uploads|images)\/[^)\s]+)(?:\s+["'][^"']*["'])?\)/gi;
  let match;
  while ((match = markdownImage.exec(content))) add(match[2], match[1], match.index, match[0].length);

  const htmlImage = /<img\b[^>]*>/gi;
  while ((match = htmlImage.exec(content))) {
    const src = /\bsrc\s*=\s*["'](https:\/\/[^"']+|\/(?:papers-img|content-images|uploads|images)\/[^"']+)["']/i.exec(match[0])?.[1];
    if (!src) continue;
    const alt = /\balt\s*=\s*["']([^"']*)["']/i.exec(match[0])?.[1] || "";
    add(src, alt, match.index, match[0].length);
  }

  add(article?.featured_image, article?.title || "Article image");
  return sources;
}

/** Maps model-generated image_index values back to the exact existing source image. */
export function parseSpotMcqs(raw, sources) {
  const start = String(raw || "").indexOf("[");
  const end = String(raw || "").lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  try {
    const parsed = JSON.parse(String(raw).slice(start, end + 1));
    if (!Array.isArray(parsed)) return [];
    const used = new Set();
    return parsed.flatMap((item) => {
      const imageIndex = Number(item?.image_index);
      const source = Number.isInteger(imageIndex) ? sources[imageIndex] : null;
      const options = Array.isArray(item?.options) ? item.options.slice(0, 5).map((x) => String(x || "").trim()) : [];
      const question = String(item?.question || "").trim();
      // A–E are option markers, not answer choices. Image-spot banks must
      // contain actual anatomical/clinical alternatives, never empty labels.
      const labelOnlyOptions = options.length === 5 && options.every((value) => /^[A-E][.)]?$/.test(value));
      const caption = cleanText(source?.image_alt || "", MAX_ALT).toLowerCase();
      const copiedCaption = caption.length >= 24
        && caption !== String(source?.article_title || "").toLowerCase()
        && question.toLowerCase().includes(caption);
      const correct = Number(item?.correct_answer);
      if (!source || used.has(imageIndex) || !question || copiedCaption || labelOnlyOptions
        || options.length !== 5 || options.some((x) => !x)
        || !Number.isInteger(correct) || correct < 0 || correct > 4) return [];
      used.add(imageIndex);
      const section = String(source.category || "").replace(/^Year\s+\d+\s*:\s*/i, "").trim();
      const discipline = /histolog/i.test(section) ? "Histology"
        : /embryolog/i.test(section) ? "Embryology"
          : /anatom/i.test(section) ? "Gross Anatomy" : section || "Clinical Medicine";
      return [{
        question,
        options,
        correct_answer: correct,
        explanation: String(item.explanation || "").trim(),
        image_url: source.image_url,
        image_alt: "Medical spot examination image",
        source_caption: source.image_alt,
        source_context: source.context,
        discipline,
        section,
        source_title: source.article_title,
        source_article_id: source.article_id,
      }];
    });
  } catch {
    return [];
  }
}
