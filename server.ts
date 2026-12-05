import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MAX_TTS_TEXT_LENGTH, synthesizeJovialPtBrSpeech, TtsServiceError } from './server/tts.ts';
import {
  htmlToPlainText,
  isAllowedMovimentoImageUrl,
  MOVIMENTO_ORIGIN,
  normalizeWpDetail,
  normalizeWpSummary,
  type WpRawPost,
} from './server/wpParser.ts';
import type { ArticleSummary, CategoryItem } from './src/types/editorial.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const WP_API_BASE = `${MOVIMENTO_ORIGIN}/wp-json/wp/v2`;
const USER_AGENT = 'RevistaMovimentoReader/1.0 (+https://movimentorevista.com.br)';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 200;

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T, ttlMs: number): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

async function fetchWpJson<T>(
  endpointPath: string,
  params?: Record<string, string | number | undefined>,
  timeoutMs = 12000
): Promise<{ data: T; headers: Headers }> {
  const url = new URL(`${WP_API_BASE}${endpointPath}`);
  if (params) {
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== '') {
        url.searchParams.set(key, String(val));
      }
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`WP API returned ${response.status}`);
    }

    const data = (await response.json()) as T;
    return { data, headers: response.headers };
  } finally {
    clearTimeout(timer);
  }
}

function parsePositiveInt(val: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(String(val ?? ''), 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return Math.min(parsed, max);
}

function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(val)) return false;
  return !Number.isNaN(Date.parse(val));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, source: MOVIMENTO_ORIGIN });
  });

  // Explicit Web App Manifest routes (supports both .webmanifest and .json with proper MIME type)
  app.get(['/manifest.webmanifest', '/manifest.json'], (_req, res) => {
    const candidates = [
      path.resolve(__dirname, 'dist', 'manifest.webmanifest'),
      path.resolve(__dirname, 'public', 'manifest.webmanifest'),
    ];
    const manifestPath = candidates.find((p) => fs.existsSync(p));
    if (!manifestPath) {
      return res.status(404).json({ error: 'Manifesto não encontrado.' });
    }
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.sendFile(manifestPath);
  });

  // Categories list
  app.get('/api/categories', async (_req, res) => {
    const cacheKey = 'categories:top';
    const cached = getCached<CategoryItem[]>(cacheKey);
    if (cached) {
      return res.json({ categories: cached });
    }

    try {
      const { data } = await fetchWpJson<Array<{ id: number; name: string; slug: string; count: number; description?: string }>>(
        '/categories',
        {
          per_page: 40,
          orderby: 'count',
          order: 'desc',
          hide_empty: 1,
          _fields: 'id,name,slug,count,description',
        }
      );

      const categories: CategoryItem[] = data
        .filter((c) => c.count > 0 && c.slug !== 'sem-categoria')
        .map((c) => ({
          id: c.id,
          name: htmlToPlainText(c.name),
          slug: c.slug,
          count: c.count,
          description: htmlToPlainText(c.description),
        }));

      setCached(cacheKey, categories, 5 * 60 * 1000);
      return res.json({ categories });
    } catch (err) {
      console.error('Error fetching categories:', err);
      return res.status(502).json({ error: 'Não foi possível carregar as seções da Revista Movimento.' });
    }
  });

  // Posts feed with pagination, category filter, search, and cache bypass on refresh
  app.get('/api/posts', async (req, res) => {
    const page = parsePositiveInt(req.query.page, 1, 1, 200);
    const perPage = parsePositiveInt(req.query.per_page, 12, 1, 24);
    const categoryId = req.query.category ? parsePositiveInt(req.query.category, 0, 1, 1000000) : 0;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
    const fresh = req.query.fresh === '1';

    const cacheKey = `posts:${page}:${perPage}:${categoryId}:${search.toLowerCase()}`;
    if (!fresh) {
      const cached = getCached<unknown>(cacheKey);
      if (cached) {
        return res.json(cached);
      }
    }

    try {
      const { data, headers } = await fetchWpJson<WpRawPost[]>('/posts', {
        page,
        per_page: perPage,
        categories: categoryId || undefined,
        search: search || undefined,
        _embed: 1,
      });

      const total = parsePositiveInt(headers.get('x-wp-total'), data.length, 0, 1000000);
      const totalPages = parsePositiveInt(headers.get('x-wp-totalpages'), 1, 1, 10000);

      const payload = {
        posts: data.map(normalizeWpSummary),
        page,
        perPage,
        total,
        totalPages,
        fetchedAt: new Date().toISOString(),
      };

      setCached(cacheKey, payload, 60 * 1000);
      return res.json(payload);
    } catch (err) {
      console.error('Error fetching posts:', err);
      return res.status(502).json({ error: 'Não foi possível carregar as publicações da Revista Movimento.' });
    }
  });

  // Check for new posts published after a given ISO timestamp
  app.get('/api/check-updates', async (req, res) => {
    const afterParam = req.query.after;
    const categoryId = req.query.category ? parsePositiveInt(req.query.category, 0, 1, 1000000) : 0;

    if (!isValidIsoDate(afterParam)) {
      return res.status(400).json({ error: 'Parâmetro de data inválido.' });
    }

    try {
      // Fetch newest 6 posts and compare strictly newer than `afterParam`
      const { data } = await fetchWpJson<WpRawPost[]>('/posts', {
        per_page: 6,
        categories: categoryId || undefined,
        _embed: 1,
      });

      const afterTime = Date.parse(afterParam);
      const newerPosts = data
        .filter((p) => {
          const postTime = Date.parse(p.date);
          return !Number.isNaN(postTime) && postTime > afterTime;
        })
        .map(normalizeWpSummary);

      return res.json({
        newCount: newerPosts.length,
        latestDate: data[0]?.date ?? null,
        latestPosts: newerPosts,
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Error checking updates:', err);
      return res.status(502).json({ error: 'Falha ao verificar novas postagens.' });
    }
  });

  // Single article detail + structured safe AST blocks + related posts
  app.get('/api/posts/:id', async (req, res) => {
    const postId = parsePositiveInt(req.params.id, 0, 1, 100000000);
    if (!postId) {
      return res.status(400).json({ error: 'Identificador de artigo inválido.' });
    }

    const cacheKey = `post:${postId}`;
    const cached = getCached<unknown>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    try {
      const { data: rawPost } = await fetchWpJson<WpRawPost>(`/posts/${postId}`, { _embed: 1 });

      const primaryCategoryId = rawPost._embedded?.['wp:term']?.[0]?.[0]?.id;
      let related: ArticleSummary[] = [];
      if (primaryCategoryId) {
        try {
          const { data: relatedRaw } = await fetchWpJson<WpRawPost[]>('/posts', {
            categories: primaryCategoryId,
            exclude: postId,
            per_page: 4,
            _embed: 1,
          });
          related = relatedRaw.map(normalizeWpSummary);
        } catch {
          related = [];
        }
      }

      const detail = normalizeWpDetail(rawPost, related);
      setCached(cacheKey, detail, 5 * 60 * 1000);
      return res.json(detail);
    } catch (err) {
      console.error(`Error fetching post ${postId}:`, err);
      return res.status(502).json({ error: 'Não foi possível carregar este artigo no momento.' });
    }
  });

  // Server-side jovial Brazilian Portuguese text-to-speech endpoint (Gemini TTS)
  app.post('/api/tts', async (req, res) => {
    const rawText = req.body?.text;
    if (typeof rawText !== 'string') {
      return res.status(400).json({ error: 'Informe o texto para leitura em voz alta.' });
    }

    const cleaned = rawText.replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      return res.status(400).json({ error: 'Texto vazio para leitura em voz alta.' });
    }

    if (cleaned.length > MAX_TTS_TEXT_LENGTH) {
      return res.status(400).json({
        error: `O trecho solicitado ultrapassa o limite de ${MAX_TTS_TEXT_LENGTH} caracteres.`,
      });
    }

    try {
      const { buffer, mimeType } = await synthesizeJovialPtBrSpeech(cleaned);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', String(buffer.byteLength));
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(buffer);
    } catch (err) {
      if (err instanceof TtsServiceError) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error('Unexpected /api/tts error:', err);
      return res.status(500).json({ error: 'Erro interno ao gerar áudio da matéria.' });
    }
  });

  // Strict SSRF-hardened image proxy strictly allowlisting movimentorevista.com.br
  app.get('/api/image', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    let currentUrl = isAllowedMovimentoImageUrl(rawUrl);
    if (!currentUrl) {
      return res.status(400).json({ error: 'URL de imagem não autorizada.' });
    }

    try {
      let response: Response | null = null;
      for (let hops = 0; hops < 3; hops += 1) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
          response = await fetch(currentUrl, {
            signal: controller.signal,
            redirect: 'manual',
            headers: {
              'User-Agent': USER_AGENT,
              Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            },
          });
        } finally {
          clearTimeout(timer);
        }

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          if (!location) break;
          const resolved = new URL(location, currentUrl).toString();
          const nextSafe = isAllowedMovimentoImageUrl(resolved);
          if (!nextSafe) {
            return res.status(403).json({ error: 'Redirecionamento não permitido.' });
          }
          currentUrl = nextSafe;
          continue;
        }
        break;
      }

      if (!response || !response.ok) {
        return res.status(404).end();
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.toLowerCase().startsWith('image/')) {
        return res.status(415).end();
      }

      const contentLength = Number(response.headers.get('content-length') || '0');
      if (contentLength > 10 * 1024 * 1024) {
        return res.status(413).end();
      }

      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength > 10 * 1024 * 1024) {
        return res.status(413).end();
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(Buffer.from(arrayBuffer));
    } catch {
      return res.status(502).end();
    }
  });

  // Mount Vite in dev or serve built static files in prod
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Revista Movimento server running on http://0.0.0.0:${port}`);
  });
}

startServer();
