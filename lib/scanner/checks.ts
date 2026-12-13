import { load, type CheerioAPI } from 'cheerio';
import { safeFetch, type FetchResult } from './fetcher';
import { isPublicPage, isSameSite } from './urlSafety';

export type FindingId = 'homepage-status' | 'redirect-chain' | 'missing-title' | 'missing-description'
  | 'missing-canonical' | 'external-canonical' | 'noindex' | 'missing-viewport' | 'thin-html'
  | 'preview-reference' | 'robots-unreachable' | 'robots-disallow' | 'sitemap-unreachable' | 'broken-links';
export type CheckCoverage = 'complete' | 'partial' | 'skipped';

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
  if (!canonical || !/^https?:$/.test(canonical.protocol) || canonical.username || canonical.password) issues.push({ id: 'missing-canonical', severity: 'low', title: 'Missing canonical URL',
    evidenceDetails: `No usable canonical link on ${page.finalUrl}` });
  else if (!isSameSite(canonical, page.finalUrl)) issues.push({ id: 'external-canonical', severity: 'medium',
    title: 'Canonical points to another host', evidenceDetails: `${page.finalUrl} declares a canonical on ${canonical.origin}` });
  return issues;
}

export function checkIndexing(page: FetchResult, $?: CheerioAPI): Observation[] {
  // Only copy recognized directives into evidence, not arbitrary header or tag text.
  const evidence = new Set<string>();
  function inspect(source: string, value: string) {
    const directive = value.match(/(?:^|[,:\s])(noindex|none)(?=$|[,;\s])/i);
    if (directive) evidence.add(`${source}: ${directive[1].toLowerCase()}`);
  }
  if ($) {
    $('meta[name="robots" i]').each((_, el) => inspect('meta robots', $(el).attr('content') ?? ''));
  }
  inspect('X-Robots-Tag', String(page.headers['x-robots-tag'] ?? ''));
  return evidence.size ? [{ id: 'noindex', severity: 'high', title: 'Indexing may be disabled',
    evidenceDetails: [...evidence].join('; ') }] : [];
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
    // Keep the literal hostname snippet, not adjacent tokens, passwords or scripts.
    if (match[0].length <= 253 && match[0].toLowerCase() !== host) return [{ id: 'preview-reference', severity: 'medium',
      title: 'Possible local or preview reference', evidenceDetails: `Matched hostname: ${match[0]}` }];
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

type CrawlerFile = 'robots.txt' | 'sitemap.xml';
interface FileResult {
  issues: Observation[];
  reachability: CheckCoverage;
  rules: CheckCoverage;
}

export async function inspectFile(finalUrl: string, file: CrawlerFile, signal?: AbortSignal): Promise<FileResult> {
  const url = new URL('/' + file, finalUrl);
  const robots = file === 'robots.txt';
  const result = await safeFetch(url, robots ? 'robots' : 'status', signal).catch(() => null);
  signal?.throwIfAborted();
  const type = result?.headers['content-type']?.split(';')[0].trim().toLowerCase() ?? '';
  // An HTML fallback, empty response or arbitrary binary file is not a sitemap.
  const expected = robots ? type === 'text/plain' : ['application/xml', 'text/xml'].includes(type);
  if (!result || result.status !== 200 || !expected || result.headers['content-length'] === '0') {
    const reason = !result ? 'request failed' : `HTTP ${result.status}${type === 'text/html' ? ' (HTML)' : ''}`;
    return {
      reachability: result ? 'complete' : 'partial', rules: 'skipped',
      issues: [{ id: robots ? 'robots-unreachable' : 'sitemap-unreachable', severity: robots ? 'info' : 'low',
        title: `Could not confirm ${file}`, evidenceDetails: `${url.href}: ${reason}` }],
    };
  }
  return {
    reachability: 'complete', rules: !robots ? 'skipped' : result.truncated ? 'partial' : 'complete',
    issues: robots && blocksAll(result.body) ? [{ id: 'robots-disallow', severity: 'low',
      title: 'Wildcard crawl restriction', evidenceDetails: `${url.href}: User-agent: * with Disallow: /` }] : [],
  };
}

export async function checkFile(finalUrl: string, file: CrawlerFile, signal?: AbortSignal): Promise<Observation[]> {
  return (await inspectFile(finalUrl, file, signal)).issues;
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

export async function inspectLinks(links: string[], signal?: AbortSignal) {
  let responses = 0;
  const queue = links.slice(0, 15);
  const failures: string[] = [];
  async function worker() {
    while (queue.length) {
      signal?.throwIfAborted();
      const link = queue.shift()!;
      const result = await safeFetch(link, 'status', signal).catch(() => null);
      signal?.throwIfAborted();
      if (result) responses++;
      if (!result || result.status >= 400) failures.push(`${link}: ${result ? `HTTP ${result.status}` : 'request failed'}`);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  const issues: Observation[] = failures.length ? [{ id: 'broken-links', severity: 'medium', title: 'Possibly broken same-site links',
    evidenceDetails: failures.sort().join('\n') }] : [];
  return { issues, responses };
}

export async function checkLinks(links: string[], signal?: AbortSignal): Promise<Observation[]> {
  return (await inspectLinks(links, signal)).issues;
}

export function parseHomepage(page: FetchResult) {
  const html = /^(?:text\/html|application\/xhtml\+xml)\s*(?:;|$)/i.test(page.headers['content-type'] ?? '');
  // An error template is not the homepage. Never enqueue its navigation or
  // recommend changing the site's metadata based on that template.
  const successful = page.status >= 200 && page.status < 300;
  const $ = successful && html && page.status !== 204 && page.status !== 205 ? load(page.body) : undefined;
  const incomplete = page.truncated || page.status === 206;
  const htmlCoverage: CheckCoverage = !$ ? 'skipped' : incomplete ? 'partial' : 'complete';
  // A prefix cannot prove the absence of metadata or readable page content.
  const metadata = $ ? checkMetadata($, page).filter(issue => !incomplete || issue.id === 'external-canonical') : [];
  return {
    htmlCoverage, successful, links: $ ? collectLinks($, page.finalUrl) : [],
    issues: [...checkStatus(page), ...(successful ? checkIndexing(page, $) : []),
      ...($ ? [...metadata, ...(incomplete ? [] : checkThinHtml($)), ...checkPreview(page.body, page.finalUrl)] : [])],
  };
}
