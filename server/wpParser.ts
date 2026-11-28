import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import type { ArticleDetail, ArticleSummary, ContentBlock, InlineNode } from '../src/types/editorial.ts';

export const MOVIMENTO_ORIGIN = 'https://movimentorevista.com.br';
const ALLOWED_IMAGE_HOSTNAMES = new Set([
  'movimentorevista.com.br',
  'www.movimentorevista.com.br',
]);

export function isAllowedMovimentoImageUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '443' && parsed.port !== '80') return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_IMAGE_HOSTNAMES.has(host)) return null;
    parsed.protocol = 'https:';
    return parsed.toString();
  } catch {
    return null;
  }
}

export function toProxiedImageUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const safe = isAllowedMovimentoImageUrl(rawUrl);
  if (!safe) return null;
  return `/api/image?url=${encodeURIComponent(safe)}`;
}

export function sanitizeHref(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = trimmed.startsWith('/')
      ? new URL(trimmed, MOVIMENTO_ORIGIN)
      : new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function htmlToPlainText(html: string | undefined | null): string {
  if (!html) return '';
  const $ = cheerio.load(`<div>${html}</div>`);
  return $('div').text().replace(/\s+/g, ' ').trim();
}

export function estimateReadingTimeMinutes(plainText: string): number {
  const words = plainText.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 210));
}

function slugifyHeading(text: string, index: number): string {
  const base = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base ? `${base}-${index}` : `secao-${index}`;
}

function parseInlineNodes($: cheerio.CheerioAPI, nodes: AnyNode[]): InlineNode[] {
  const result: InlineNode[] = [];

  for (const node of nodes) {
    if (node.type === 'text') {
      const text = (node as { data?: string }).data ?? '';
      if (text) {
        result.push({ type: 'text', text: text.replace(/\s+/g, ' ') });
      }
      continue;
    }

    if (node.type !== 'tag') continue;
    const el = node as Element;
    const tag = el.name.toLowerCase();

    if (tag === 'br') {
      result.push({ type: 'break' });
      continue;
    }

    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'iframe') {
      continue;
    }

    const children = parseInlineNodes($, el.children ?? []);

    if (tag === 'strong' || tag === 'b') {
      if (children.length > 0) result.push({ type: 'strong', children });
    } else if (tag === 'em' || tag === 'i') {
      if (children.length > 0) result.push({ type: 'em', children });
    } else if (tag === 'a') {
      const href = sanitizeHref($(el).attr('href'));
      if (href && children.length > 0) {
        result.push({ type: 'link', href, children });
      } else {
        result.push(...children);
      }
    } else {
      result.push(...children);
    }
  }

  return result;
}

function hasVisibleInlineText(nodes: InlineNode[]): boolean {
  return nodes.some((n) => {
    if (n.type === 'text') return n.text.trim().length > 0;
    if (n.type === 'break') return false;
    return hasVisibleInlineText(n.children);
  });
}

function extractImageFromElement($: cheerio.CheerioAPI, $el: cheerio.Cheerio<Element>): ContentBlock | null {
  const $img = $el.is('img') ? $el : $el.find('img').first();
  if (!$img.length) return null;
  const rawSrc = $img.attr('src') || $img.attr('data-src') || $img.attr('data-lazy-src');
  const proxied = toProxiedImageUrl(rawSrc);
  if (!proxied) return null;
  const alt = ($img.attr('alt') || '').trim();
  const caption = $el.find('figcaption').first().text().replace(/\s+/g, ' ').trim() || undefined;
  return {
    type: 'image',
    src: proxied,
    alt: alt || caption || 'Fotografia editorial da Revista Movimento',
    caption,
  };
}

export function parseArticleHtmlToBlocks(html: string): { blocks: ContentBlock[]; plainText: string } {
  const $ = cheerio.load(`<article id="wp-root">${html || ''}</article>`);
  const root = $('#wp-root');

  // Remove unwanted WP scripts/styles/share widgets
  root.find('script, style, noscript, .sharedaddy, .jp-relatedposts, .wp-block-buttons').remove();

  const blocks: ContentBlock[] = [];
  let headingCounter = 0;

  const visitBlockElement = ($el: cheerio.Cheerio<Element>) => {
    const tag = $el.prop('tagName')?.toLowerCase() ?? '';

    if (!tag) return;

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const text = $el.text().replace(/\s+/g, ' ').trim();
      if (text) {
        headingCounter += 1;
        const level: 2 | 3 | 4 = tag === 'h2' || tag === 'h1' ? 2 : tag === 'h3' ? 3 : 4;
        blocks.push({ type: 'heading', level, text, id: slugifyHeading(text, headingCounter) });
      }
      return;
    }

    if (tag === 'p') {
      // Check if paragraph only wraps an image
      if ($el.find('img').length > 0 && $el.text().trim().length === 0) {
        const imgBlock = extractImageFromElement($, $el);
        if (imgBlock) blocks.push(imgBlock);
        return;
      }

      const inline = parseInlineNodes($, $el.contents().toArray());
      if (hasVisibleInlineText(inline)) {
        const cls = ($el.attr('class') || '').toLowerCase();
        const isSmall = cls.includes('has-small-font-size');
        blocks.push({ type: 'paragraph', children: inline, isSmall });
      }
      return;
    }

    if (tag === 'figure') {
      // Check for iframe/video embed inside figure
      const $iframe = $el.find('iframe').first();
      if ($iframe.length) {
        const safeSrc = sanitizeHref($iframe.attr('src'));
        if (safeSrc) {
          const title = ($iframe.attr('title') || $el.find('figcaption').text() || 'Abrir mídia incorporada').trim();
          blocks.push({ type: 'embed', url: safeSrc, label: title });
        }
        return;
      }

      const imgBlock = extractImageFromElement($, $el);
      if (imgBlock) {
        blocks.push(imgBlock);
        return;
      }

      // Some figures wrap blockquotes
      const $bq = $el.find('blockquote').first();
      if ($bq.length) {
        visitBlockElement($bq);
      }
      return;
    }

    if (tag === 'img') {
      const imgBlock = extractImageFromElement($, $el);
      if (imgBlock) blocks.push(imgBlock);
      return;
    }

    if (tag === 'blockquote') {
      const paragraphs: InlineNode[][] = [];
      const $ps = $el.find('p');
      if ($ps.length > 0) {
        $ps.each((_, pEl) => {
          const inline = parseInlineNodes($, $(pEl).contents().toArray());
          if (hasVisibleInlineText(inline)) paragraphs.push(inline);
        });
      } else {
        const inline = parseInlineNodes($, $el.contents().toArray());
        if (hasVisibleInlineText(inline)) paragraphs.push(inline);
      }
      if (paragraphs.length > 0) {
        blocks.push({ type: 'blockquote', paragraphs });
      }
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items: InlineNode[][] = [];
      $el.children('li').each((_, liEl) => {
        const inline = parseInlineNodes($, $(liEl).contents().toArray());
        if (hasVisibleInlineText(inline)) items.push(inline);
      });
      if (items.length > 0) {
        blocks.push({ type: 'list', ordered: tag === 'ol', items });
      }
      return;
    }

    if (tag === 'hr') {
      blocks.push({ type: 'divider' });
      return;
    }

    if (tag === 'iframe') {
      const safeSrc = sanitizeHref($el.attr('src'));
      if (safeSrc) {
        blocks.push({
          type: 'embed',
          url: safeSrc,
          label: ($el.attr('title') || 'Ver conteúdo externo incorporado').trim(),
        });
      }
      return;
    }

    // Container elements (div, section, article, wp-block-group, etc.)
    const children = $el.children();
    if (children.length > 0) {
      children.each((_, child) => {
        visitBlockElement($(child as Element));
      });
    } else {
      const inline = parseInlineNodes($, $el.contents().toArray());
      if (hasVisibleInlineText(inline)) {
        blocks.push({ type: 'paragraph', children: inline });
      }
    }
  };

  root.children().each((_, child) => {
    visitBlockElement($(child as Element));
  });

  const plainText = root.text().replace(/\s+/g, ' ').trim();
  return { blocks, plainText };
}

export interface WpRawPost {
  id: number;
  slug: string;
  date: string;
  modified: string;
  link: string;
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  content?: { rendered?: string };
  _embedded?: {
    author?: Array<{ name?: string }>;
    'wp:featuredmedia'?: Array<{
      source_url?: string;
      alt_text?: string;
      media_details?: {
        sizes?: {
          large?: { source_url?: string };
          medium_large?: { source_url?: string };
          full?: { source_url?: string };
        };
      };
    }>;
    'wp:term'?: Array<Array<{ id: number; name: string; slug: string; taxonomy?: string }>>;
  };
}

export function normalizeWpSummary(raw: WpRawPost): ArticleSummary {
  const title = htmlToPlainText(raw.title?.rendered) || 'Sem título';
  const rawExcerpt = htmlToPlainText(raw.excerpt?.rendered);
  const contentText = htmlToPlainText(raw.content?.rendered);
  const excerpt = rawExcerpt
    ? rawExcerpt.replace(/\[\u2026\]|\[\.\.\.\]/g, '…').trim()
    : contentText.slice(0, 200).trim();

  const media = raw._embedded?.['wp:featuredmedia']?.[0];
  const preferredImgUrl =
    media?.media_details?.sizes?.large?.source_url ||
    media?.media_details?.sizes?.medium_large?.source_url ||
    media?.source_url ||
    null;

  const terms = raw._embedded?.['wp:term'] ?? [];
  const categories = (terms[0] ?? [])
    .filter((t) => t && typeof t.id === 'number' && typeof t.name === 'string')
    .map((t) => ({ id: t.id, name: htmlToPlainText(t.name), slug: t.slug }));

  const authorName = htmlToPlainText(raw._embedded?.author?.[0]?.name) || 'Redação Movimento';
  const safeLink = sanitizeHref(raw.link) || `${MOVIMENTO_ORIGIN}/?p=${raw.id}`;

  return {
    id: raw.id,
    slug: raw.slug || String(raw.id),
    title,
    excerpt,
    date: raw.date,
    modified: raw.modified || raw.date,
    link: safeLink,
    authorName,
    featuredImage: toProxiedImageUrl(preferredImgUrl),
    featuredImageAlt: htmlToPlainText(media?.alt_text) || title,
    categories,
    readingTimeMinutes: estimateReadingTimeMinutes(contentText || excerpt),
  };
}

export function normalizeWpDetail(raw: WpRawPost, related: ArticleSummary[] = []): ArticleDetail {
  const summary = normalizeWpSummary(raw);
  const { blocks, plainText } = parseArticleHtmlToBlocks(raw.content?.rendered || '');
  const terms = raw._embedded?.['wp:term'] ?? [];
  const tags = (terms[1] ?? [])
    .filter((t) => t && typeof t.id === 'number' && typeof t.name === 'string')
    .map((t) => ({ id: t.id, name: htmlToPlainText(t.name), slug: t.slug }));

  return {
    ...summary,
    readingTimeMinutes: estimateReadingTimeMinutes(plainText || summary.excerpt),
    blocks,
    plainText,
    tags,
    related,
  };
}
