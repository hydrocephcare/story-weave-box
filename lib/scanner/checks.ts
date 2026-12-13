import { load, type CheerioAPI } from 'cheerio';
import { safeFetch, type FetchResult } from './fetcher';
import { isPublicPage, isSameSite } from './urlSafety';

export type FindingId = 'homepage-status' | 'redirect-chain' | 'missing-title' | 'missing-description'
  | 'missing-canonical' | 'external-canonical' | 'noindex' | 'missing-viewport' | 'thin-html'
  | 'preview-reference' | 'robots-unreachable' | 'robots-disallow' | 'sitemap-unreachable' | 'broken-links';
export interface Observation {
  id: FindingId;
  severity: 'high' | 'medium' | 'low' | 'info';
  title: string;
  evidenceDetails: string;
}

export function checkStatus(page: FetchResult): Observation[] {
  const issues: Observation[] = [];
  if (page.status >= 400) issues.push({ id: 'homepage-status', severity: 'high', title: 'Homepage returned an error',
    evidenceDetails: `${page.finalUrl}: HTTP ${page.status}` });
  if (page.redirectChain.length >= 3) issues.push({ id: 'redirect-chain', severity: 'low', title: 'Long redirect chain',
    evidenceDetails: [...page.redirectChain, page.finalUrl].join(' → ') });
  return issues;
}

function resolveHref(href: string, base: string | URL) {
  if (href.length > 4096) return null;
  try { return new URL(href, base); }
  catch { return null; }
}

function documentBase($: CheerioAPI, finalUrl: string) {
  return resolveHref($('base[href]').first().attr('href') || '', finalUrl) ?? finalUrl;
}

export function checkMetadata($: CheerioAPI, page: FetchResult): Observation[] {
  const issues: Observation[] = [];
  const meta = (name: string) => $(`meta[name="${name}" i]`).toArray()
    .map(el => $(el).attr('content')?.trim()).filter(Boolean).join(', ');
  if (!$('title').first().text().trim()) issues.push({ id: 'missing-title', severity: 'medium',
    title: 'Missing page title', evidenceDetails: 'No non-empty title in the homepage HTML.' });
  if (!meta('description')) issues.push({ id: 'missing-description', severity: 'low',
    title: 'Missing meta description', evidenceDetails: 'No non-empty homepage meta description.' });
  if (!meta('viewport')) issues.push({ id: 'missing-viewport', severity: 'medium',
    title: 'Possible mobile layout problem', evidenceDetails: 'No viewport meta setting in the homepage HTML.' });
  const href = $('link[rel~="canonical" i]').first().attr('href')?.trim();
  const canonical = href && resolveHref(href, documentBase($, page.finalUrl));
  if (!canonical) issues.push({ id: 'missing-canonical', severity: 'low', title: 'Missing canonical URL',
    evidenceDetails: `No usable canonical link on ${page.finalUrl}` });
  else if (!isSameSite(canonical, page.finalUrl)) issues.push({ id: 'external-canonical', severity: 'medium',
    title: 'Canonical points to another host', evidenceDetails: `${page.finalUrl} declares ${canonical.href}` });
  return issues;
}

export function checkIndexing(page: FetchResult, $?: CheerioAPI): Observation[] {
  const tags = $ ? $('meta[name="robots" i]').toArray().map(el => `meta robots: ${$(el).attr('content')}`) : [];
  tags.push(`X-Robots-Tag: ${page.headers['x-robots-tag'] ?? ''}`);
  const evidence = tags.filter(tag => /\b(?:noindex|none)\b/i.test(tag));
  return evidence.length ? [{ id: 'noindex', severity: 'high', title: 'Indexing may be disabled',
    evidenceDetails: evidence.join('; ').slice(0, 500) }] : [];
}

export function checkThinHtml($: CheerioAPI): Observation[] {
  const shell = $('div#root, div#app').toArray().some(el => !$(el).html()?.trim());
  if (!shell || !$('script[src], script[type="module"]').length) return [];
  const body = $('body').clone();
  body.find('script, style, template, svg, [hidden], [aria-hidden="true"]').remove();
  const length = body.text().replace(/\s+/g, ' ').trim().length;
  return length < 200 ? [{ id: 'thin-html', severity: 'medium', title: 'Little text before JavaScript runs',
    evidenceDetails: `${length} readable characters, an empty app root and scripts. Crawlers that do not run JavaScript may see little content. Google often can render JavaScript.` }] : [];
}

export function checkPreview(html: string, finalUrl: string): Observation[] {
  const host = new URL(finalUrl).hostname.replace(/\.$/, '');
  const pattern = /(?<![\w.-])(?:localhost|127\.0\.0\.1|(?:[a-z0-9-]+\.)*(?:lovableproject\.com|stackblitz\.io|webcontainer\.io|vercel\.app))(?![\w.-])/gi;
  for (const match of html.matchAll(pattern)) {
    if (match[0].toLowerCase() !== host) return [{ id: 'preview-reference', severity: 'medium',
      title: 'Possible local or preview reference', evidenceDetails: html.slice(Math.max(0, match.index - 25), match.index + match[0].length + 35) }];
  }
  return [];
}

function blocksAll(text: string) {
  let wildcard = false;
  let rulesStarted = false;
  for (const line of text.split(/[\r\n]+/)) {
    const [key, value] = line.split('#')[0].trim().toLowerCase().split(/\s*:\s*/, 2);
    if (key === 'user-agent') {
      if (rulesStarted) wildcard = false;
      rulesStarted = false;
      wildcard ||= value === '*';
    } else if (key === 'allow' || key === 'disallow') {
      rulesStarted = true;
      if (wildcard && key === 'disallow' && value === '/') return true;
    }
  }
  return false;
}

export async function checkFile(finalUrl: string, file: 'robots.txt' | 'sitemap.xml', signal?: AbortSignal): Promise<Observation[]> {
  const url = new URL('/' + file, finalUrl);
  const robots = file === 'robots.txt';
  const result = await safeFetch(url, robots ? 'robots' : 'status', signal).catch(() => null);
  signal?.throwIfAborted();
  const type = result?.headers['content-type'] ?? '';
  if (!result || result.status < 200 || result.status >= 300 || /text\/html/i.test(type)
      || (robots && !/^text\/plain\b/i.test(type))) {
    return [{ id: robots ? 'robots-unreachable' : 'sitemap-unreachable', severity: robots ? 'info' : 'low',
      title: `Could not confirm ${file}`, evidenceDetails: `${url.href}: ${result ? `HTTP ${result.status} ${type}` : 'request failed'}` }];
  }
  return robots && blocksAll(result.body) ? [{ id: 'robots-disallow', severity: 'low',
    title: 'Wildcard crawl restriction', evidenceDetails: `${url.href}: User-agent: * with Disallow: /` }] : [];
}

export function collectLinks($: CheerioAPI, finalUrl: string): string[] {
  const links = new Set<string>();
  const base = documentBase($, finalUrl);
  for (const el of $('a[href]').toArray()) {
    const url = resolveHref($(el).attr('href')!, base);
    if (!url || !/^https?:$/.test(url.protocol) || !isSameSite(url, finalUrl) || url.username || url.password) continue;
    url.hash = '';
    // Avoid action URLs and account areas; only sample public-looking navigation.
    if (url.href === finalUrl || url.port || !isPublicPage(url)) continue;
    links.add(url.href);
    if (links.size === 15) break;
  }
  return [...links];
}

export async function checkLinks(links: string[], signal?: AbortSignal): Promise<Observation[]> {
  const queue = links.slice(0, 15);
  const failures: string[] = [];
  async function worker() {
    while (queue.length) {
      signal?.throwIfAborted();
      const link = queue.shift()!;
      const result = await safeFetch(link, 'status', signal).catch(() => null);
      signal?.throwIfAborted();
      if (!result || result.status >= 400) failures.push(`${link}: ${result ? `HTTP ${result.status}` : 'request failed'}`);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return failures.length ? [{ id: 'broken-links', severity: 'medium', title: 'Possibly broken same-site links',
    evidenceDetails: failures.sort().join('\n') }] : [];
}

export function parseHomepage(page: FetchResult) {
  const html = /^(?:text\/html|application\/xhtml\+xml)\s*(?:;|$)/i.test(page.headers['content-type'] ?? '');
  // An error template is not the homepage. Never enqueue its navigation or
  // recommend changing the site's metadata based on that template.
  const successful = page.status >= 200 && page.status < 300;
  const $ = successful && html ? load(page.body) : undefined;
  return {
    html, successful, links: $ ? collectLinks($, page.finalUrl) : [],
    issues: [...checkStatus(page), ...(successful ? checkIndexing(page, $) : []),
      ...($ ? [...checkMetadata($, page), ...checkThinHtml($), ...checkPreview(page.body, page.finalUrl)] : [])],
  };
}
