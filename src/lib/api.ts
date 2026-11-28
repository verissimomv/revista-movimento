import type {
  ArticleDetail,
  ArticleSummary,
  CategoryItem,
  PostsResponse,
  ReaderSettings,
  UpdatesResponse,
} from '../types/editorial';

export async function fetchPosts(params: {
  page?: number;
  perPage?: number;
  category?: number | null;
  search?: string;
  fresh?: boolean;
}): Promise<PostsResponse> {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.perPage) qs.set('per_page', String(params.perPage));
  if (params.category) qs.set('category', String(params.category));
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.fresh) qs.set('fresh', '1');

  const res = await fetch(`/api/posts?${qs.toString()}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Erro ao carregar artigos.');
  }
  return res.json();
}

export async function fetchArticleDetail(id: number): Promise<ArticleDetail> {
  const res = await fetch(`/api/posts/${id}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Erro ao abrir o artigo.');
  }
  return res.json();
}

export async function fetchCategories(): Promise<CategoryItem[]> {
  const res = await fetch('/api/categories');
  if (!res.ok) {
    throw new Error('Erro ao carregar seções.');
  }
  const data = (await res.json()) as { categories: CategoryItem[] };
  return data.categories;
}

export async function checkNewPosts(afterIso: string, category?: number | null): Promise<UpdatesResponse> {
  const qs = new URLSearchParams({ after: afterIso });
  if (category) qs.set('category', String(category));
  const res = await fetch(`/api/check-updates?${qs.toString()}`);
  if (!res.ok) {
    throw new Error('Erro ao verificar novas publicações.');
  }
  return res.json();
}

export function formatRelativeDatePt(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMin >= 0 && diffMin < 2) return 'Agora mesmo';
  if (diffMin >= 2 && diffMin < 60) return `Há ${diffMin} min`;
  if (diffHours >= 1 && diffHours < 24) {
    return diffHours === 1 ? 'Há 1 hora' : `Há ${diffHours} horas`;
  }
  if (diffDays === 1) {
    const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `Ontem, ${time}`;
  }
  if (diffDays > 1 && diffDays < 7) {
    return `Há ${diffDays} dias`;
  }

  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatFullDatePt(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const datePart = date.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

const BOOKMARKS_KEY = 'movimento_bookmarks_v1';
const SETTINGS_KEY = 'movimento_reader_settings_v1';

export function loadBookmarks(): ArticleSummary[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBookmarks(items: ArticleSummary[]): void {
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'light',
  fontSizeStep: 1,
  serifBody: false,
};

export function loadReaderSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_READER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
    return {
      theme: parsed.theme === 'dark' || parsed.theme === 'sepia' || parsed.theme === 'light' ? parsed.theme : 'light',
      fontSizeStep:
        typeof parsed.fontSizeStep === 'number' && parsed.fontSizeStep >= 0 && parsed.fontSizeStep <= 3
          ? parsed.fontSizeStep
          : 1,
      serifBody: Boolean(parsed.serifBody),
    };
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export function saveReaderSettings(settings: ReaderSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
