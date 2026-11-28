import {
  Bookmark,
  Compass,
  ExternalLink,
  Loader2,
  Moon,
  RefreshCw,
  Sun,
  BookOpen,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CompactArticleRow, FeatureArticleCard, LeadStoryCard } from './components/ArticleCard';
import { ArticleReader } from './components/ArticleReader';
import { Header } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SearchModal } from './components/SearchModal';
import { SectionsDrawer } from './components/SectionsDrawer';
import {
  checkNewPosts,
  fetchArticleDetail,
  fetchCategories,
  fetchPosts,
  loadBookmarks,
  loadReaderSettings,
  saveBookmarks,
  saveReaderSettings,
} from './lib/api';
import type {
  ArticleDetail,
  ArticleSummary,
  CategoryItem,
  ReaderSettings,
  ReadingTheme,
} from './types/editorial';

const QUICK_SECTION_SLUGS = [
  'editorial',
  'brasil',
  'internacional',
  'politica',
  'america-latina',
  'psol',
  'economia',
  'teoria',
  'trabalho-e-sindicalismo',
];

const THEME_LABELS: Record<ReadingTheme, string> = {
  light: 'Claro',
  sepia: 'Sépia',
  dark: 'Escuro',
};

export default function App() {
  const [posts, setPosts] = useState<ArticleSummary[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingNewPosts, setPendingNewPosts] = useState<ArticleSummary[]>([]);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'feed' | 'saved'>('feed');

  const [bookmarks, setBookmarks] = useState<ArticleSummary[]>(() => loadBookmarks());
  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() => loadReaderSettings());

  // Article Reader state
  const [selectedSummary, setSelectedSummary] = useState<ArticleSummary | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<ArticleDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const scrollPositionBeforeReaderRef = useRef(0);

  // Overlays
  const [searchOpen, setSearchOpen] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState(false);

  // Sync theme classes to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'sepia-mode');
    if (readerSettings.theme === 'dark') {
      root.classList.add('dark');
    } else if (readerSettings.theme === 'sepia') {
      root.classList.add('sepia-mode');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        readerSettings.theme === 'dark'
          ? '#121110'
          : readerSettings.theme === 'sepia'
            ? '#F3ECE0'
            : '#FAF9F6'
      );
    }
    saveReaderSettings(readerSettings);
  }, [readerSettings]);

  // Persist bookmarks
  useEffect(() => {
    saveBookmarks(bookmarks);
  }, [bookmarks]);

  const bookmarkedIds = useMemo(() => new Set(bookmarks.map((b) => b.id)), [bookmarks]);

  const toggleBookmark = useCallback((article: ArticleSummary) => {
    setBookmarks((prev) => {
      const exists = prev.some((item) => item.id === article.id);
      if (exists) return prev.filter((item) => item.id !== article.id);
      return [article, ...prev];
    });
  }, []);

  // Load categories once
  useEffect(() => {
    let active = true;
    fetchCategories()
      .then((list) => {
        if (active) setCategories(list);
      })
      .catch(() => {
        // Non-blocking: feed still works without full category counts
      });
    return () => {
      active = false;
    };
  }, []);

  // Load feed whenever activeCategoryId changes
  const loadFeed = useCallback(
    async (categoryId: number | null, options?: { fresh?: boolean; silent?: boolean }) => {
      if (options?.fresh) {
        setRefreshing(true);
      } else if (!options?.silent) {
        setLoadingFeed(true);
      }
      setFeedError(null);

      try {
        const res = await fetchPosts({
          page: 1,
          perPage: 13,
          category: categoryId,
          fresh: options?.fresh,
        });
        setPosts(res.posts);
        setPage(1);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setLastSyncedAt(res.fetchedAt);
        setPendingNewPosts([]);
      } catch (err) {
        setFeedError(err instanceof Error ? err.message : 'Não foi possível carregar as postagens.');
      } finally {
        setLoadingFeed(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    loadFeed(activeCategoryId);
  }, [activeCategoryId, loadFeed]);

  // Automatic background polling for new posts every 90s
  const newestPostDate = posts[0]?.date ?? null;
  useEffect(() => {
    if (!newestPostDate || viewMode !== 'feed') return;
    const interval = setInterval(async () => {
      try {
        const updates = await checkNewPosts(newestPostDate, activeCategoryId);
        if (updates.newCount > 0) {
          setPendingNewPosts(updates.latestPosts);
        }
      } catch {
        // Silent background check failure
      }
    }, 90000);
    return () => clearInterval(interval);
  }, [newestPostDate, activeCategoryId, viewMode]);

  const handleLoadMore = async () => {
    if (loadingMore || page >= totalPages) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await fetchPosts({
        page: nextPage,
        perPage: 12,
        category: activeCategoryId,
      });
      setPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const uniqueNext = res.posts.filter((p) => !existingIds.has(p.id));
        return [...prev, ...uniqueNext];
      });
      setPage(nextPage);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Falha ao carregar mais artigos.');
    } finally {
      setLoadingMore(false);
    }
  };

  // Open an article in the reader
  const loadArticleById = useCallback(async (id: number) => {
    setLoadingDetail(true);
    setDetailError(null);
    setSelectedDetail(null);
    try {
      const detail = await fetchArticleDetail(id);
      setSelectedDetail(detail);
      setSelectedSummary(detail);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Erro ao carregar este artigo.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const openArticle = useCallback(
    (article: ArticleSummary) => {
      if (!selectedSummary) {
        scrollPositionBeforeReaderRef.current = window.scrollY;
      }
      setSelectedSummary(article);
      window.scrollTo({ top: 0, behavior: 'auto' });
      const targetHash = `#artigo/${article.id}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ articleId: article.id }, '', targetHash);
      }
      loadArticleById(article.id);
    },
    [selectedSummary, loadArticleById]
  );

  const closeArticle = useCallback(() => {
    setSelectedSummary(null);
    setSelectedDetail(null);
    setDetailError(null);
    if (window.location.hash.startsWith('#artigo/')) {
      window.history.pushState({}, '', window.location.pathname + window.location.search);
    }
    requestAnimationFrame(() => {
      window.scrollTo({ top: scrollPositionBeforeReaderRef.current, behavior: 'auto' });
    });
  }, []);

  // Support browser back/forward navigation & deep hash links
  useEffect(() => {
    const syncFromHash = () => {
      const match = window.location.hash.match(/^#artigo\/(\d+)$/);
      if (match) {
        const id = Number(match[1]);
        if (selectedSummary?.id !== id) {
          setSelectedSummary((prev) =>
            prev?.id === id
              ? prev
              : {
                  id,
                  slug: String(id),
                  title: 'Carregando artigo...',
                  excerpt: '',
                  date: new Date().toISOString(),
                  modified: new Date().toISOString(),
                  link: `https://movimentorevista.com.br/?p=${id}`,
                  authorName: 'Revista Movimento',
                  featuredImage: null,
                  featuredImageAlt: 'Revista Movimento',
                  categories: [],
                  readingTimeMinutes: 1,
                }
          );
          loadArticleById(id);
        }
      } else if (selectedSummary) {
        setSelectedSummary(null);
        setSelectedDetail(null);
        setDetailError(null);
      }
    };

    syncFromHash();
    window.addEventListener('popstate', syncFromHash);
    window.addEventListener('hashchange', syncFromHash);
    return () => {
      window.removeEventListener('popstate', syncFromHash);
      window.removeEventListener('hashchange', syncFromHash);
    };
  }, [selectedSummary, loadArticleById]);

  const handleSelectCategory = useCallback(
    (categoryId: number | null) => {
      setViewMode('feed');
      setActiveCategoryId(categoryId);
      if (selectedSummary) {
        setSelectedSummary(null);
        setSelectedDetail(null);
        if (window.location.hash.startsWith('#artigo/')) {
          window.history.pushState({}, '', window.location.pathname + window.location.search);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [selectedSummary]
  );

  const handleGoHome = useCallback(() => {
    handleSelectCategory(null);
  }, [handleSelectCategory]);

  const cycleTheme = () => {
    const order: ReadingTheme[] = ['light', 'sepia', 'dark'];
    const next = order[(order.indexOf(readerSettings.theme) + 1) % order.length];
    setReaderSettings((prev) => ({ ...prev, theme: next }));
  };

  const activeCategoryName = useMemo(() => {
    if (activeCategoryId === null) return null;
    return categories.find((c) => c.id === activeCategoryId)?.name ?? null;
  }, [activeCategoryId, categories]);

  const quickSections = useMemo(() => {
    if (categories.length === 0) return [];
    const bySlug = new Map(categories.map((c) => [c.slug, c]));
    const ordered: CategoryItem[] = [];
    for (const slug of QUICK_SECTION_SLUGS) {
      const found = bySlug.get(slug);
      if (found) ordered.push(found);
    }
    return ordered.length > 0 ? ordered : categories.slice(0, 8);
  }, [categories]);

  const formattedSyncTime = useMemo(() => {
    if (!lastSyncedAt) return null;
    const d = new Date(lastSyncedAt);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }, [lastSyncedAt]);

  const todayFormatted = useMemo(() => {
    return new Date().toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, []);

  // Reader View active
  if (selectedSummary) {
    return (
      <>
        <ArticleReader
          articleSummary={selectedSummary}
          articleDetail={selectedDetail}
          loading={loadingDetail}
          error={detailError}
          isBookmarked={bookmarkedIds.has(selectedSummary.id)}
          readerSettings={readerSettings}
          onUpdateSettings={setReaderSettings}
          onToggleBookmark={toggleBookmark}
          onClose={closeArticle}
          onSelectArticle={openArticle}
          onSelectCategory={handleSelectCategory}
          onRetry={() => loadArticleById(selectedSummary.id)}
        />
        <SearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          onSelectArticle={openArticle}
        />
        <OfflineIndicator />
      </>
    );
  }

  const leadPost = posts[0] ?? null;
  const secondaryPosts = posts.slice(1, 4);
  const archivePosts = posts.slice(4);

  const mobileActiveTab = sectionsOpen
    ? 'sections'
    : searchOpen
      ? 'search'
      : viewMode === 'saved'
        ? 'saved'
        : 'feed';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)] pb-20 md:pb-0">
      <Header
        activeCategoryId={activeCategoryId}
        viewMode={viewMode}
        onSelectCategory={handleSelectCategory}
        onOpenSearch={() => setSearchOpen(true)}
        onGoHome={handleGoHome}
      />

      {/* Editorial Utility Strip (below top bar — preserves 3-zone Top Bar Contract) */}
      <div className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-4">
          {/* Swipeable section tabs on mobile/tablet/desktop */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 min-w-0">
            <button
              type="button"
              onClick={() => handleSelectCategory(null)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'feed' && activeCategoryId === null
                  ? 'bg-[var(--ink-primary)] text-[var(--surface-canvas)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Últimas
            </button>
            {quickSections.map((cat) => {
              const active = viewMode === 'feed' && activeCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--ink-primary)] text-[var(--surface-canvas)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSectionsOpen(true)}
              className="min-h-[38px] px-3 rounded-lg text-xs font-medium text-[var(--accent-brand)] hover:bg-[var(--accent-brand)]/10 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Todas as seções</span>
            </button>
          </div>

          {/* Right workspace tools (Refresh, Saved, Theme) */}
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => loadFeed(activeCategoryId, { fresh: true })}
              disabled={refreshing}
              className="min-h-[38px] px-3 rounded-lg text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
              aria-label="Verificar novas publicações"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Atualizar</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'saved' ? 'feed' : 'saved'))}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'saved'
                  ? 'bg-[var(--accent-brand)] text-white'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">
                Salvos{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Alternar tema de leitura (atual: ${THEME_LABELS[readerSettings.theme]})`}
              className="min-h-[38px] px-3 rounded-lg text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {readerSettings.theme === 'dark' ? (
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              ) : readerSettings.theme === 'sepia' ? (
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{THEME_LABELS[readerSettings.theme]}</span>
            </button>

            <PWAInstallButton />
          </div>
        </div>
      </div>

      {/* Main Editorial Canvas */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 lg:pt-10 pb-12">
        {/* Edition masthead line (unboxed editorial metadata + mobile refresh/theme controls) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 sm:mb-8 border-b border-[var(--border-hairline)] text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-[var(--ink-primary)]">Crítica, teoria e ação</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{todayFormatted}</span>
            {formattedSyncTime && viewMode === 'feed' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Sincronizado às {formattedSyncTime}</span>
              </>
            )}
          </div>

          {/* Mobile quick refresh & reading theme buttons */}
          <div className="flex md:hidden items-center gap-1">
            <button
              type="button"
              onClick={() => loadFeed(activeCategoryId, { fresh: true })}
              disabled={refreshing}
              className="min-h-[40px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              aria-label="Atualizar postagens"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={cycleTheme}
              className="min-h-[40px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              aria-label={`Alternar tema (${THEME_LABELS[readerSettings.theme]})`}
            >
              {readerSettings.theme === 'dark' ? (
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              ) : readerSettings.theme === 'sepia' ? (
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{THEME_LABELS[readerSettings.theme]}</span>
            </button>
            <PWAInstallButton compact />
          </div>
        </div>

        {/* New Posts Available Notification Bar */}
        {pendingNewPosts.length > 0 && viewMode === 'feed' && (
          <div
            role="status"
            className="mb-8 p-4 rounded-xl border border-[var(--accent-brand)]/40 bg-[var(--accent-brand)]/5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="text-sm text-[var(--ink-primary)]">
              <strong className="font-semibold text-[var(--accent-brand)] tabular-nums">
                {pendingNewPosts.length === 1
                  ? '1 nova publicação disponível'
                  : `${pendingNewPosts.length} novas publicações disponíveis`}
              </strong>
              <span className="hidden sm:inline text-[var(--ink-secondary)]">
                {' '}— {pendingNewPosts[0]?.title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => loadFeed(activeCategoryId, { fresh: true })}
              className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Carregar agora
            </button>
          </div>
        )}

        {/* SAVED ARTICLES VIEW */}
        {viewMode === 'saved' ? (
          <section aria-label="Artigos salvos para leitura">
            <div className="flex flex-wrap items-baseline justify-between gap-4 mb-6">
              <div>
                <h1 className="editorial-headline text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)]">
                  Leitura salva
                </h1>
                <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                  Artigos guardados neste dispositivo para retomar quando quiser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('feed')}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-sm font-medium text-[var(--ink-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
              >
                Voltar à capa
              </button>
            </div>

            {bookmarks.length === 0 ? (
              <div className="py-16 text-center border-y border-[var(--border-hairline)]">
                <p className="editorial-headline text-xl text-[var(--ink-primary)]">
                  Nenhum artigo salvo ainda
                </p>
                <p className="mt-2 text-sm text-[var(--ink-muted)] max-w-md mx-auto">
                  Toque no ícone de marcador em qualquer matéria para construir sua lista pessoal de leitura.
                </p>
                <button
                  type="button"
                  onClick={() => setViewMode('feed')}
                  className="mt-6 min-h-[44px] px-5 py-2 rounded-lg bg-[var(--accent-brand)] text-white text-sm font-medium hover:bg-[var(--accent-brand-hover)] transition-colors cursor-pointer"
                >
                  Explorar publicações
                </button>
              </div>
            ) : (
              <div className="max-w-4xl">
                {bookmarks.map((article) => (
                  <CompactArticleRow
                    key={article.id}
                    article={article}
                    isBookmarked={true}
                    onOpen={openArticle}
                    onToggleBookmark={toggleBookmark}
                    onSelectCategory={handleSelectCategory}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          /* LIVE EDITORIAL FEED */
          <>
            {/* Active category heading if filtered */}
            {activeCategoryName && (
              <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-[var(--accent-brand)] mb-1">
                    Editoria
                  </div>
                  <h1 className="editorial-headline text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)]">
                    {activeCategoryName}
                  </h1>
                </div>
                <div className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {total > 0 ? `${total.toLocaleString('pt-BR')} publicações no acervo` : ''}
                </div>
              </div>
            )}

            {/* Loading skeleton */}
            {loadingFeed && (
              <div className="space-y-10 animate-pulse" aria-busy="true" aria-label="Carregando publicações">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-10 border-b border-[var(--border-hairline)]">
                  <div className="lg:col-span-7 aspect-[16/10] rounded-lg bg-[var(--surface-subtle)]" />
                  <div className="lg:col-span-5 space-y-4 py-2">
                    <div className="h-3 w-40 bg-[var(--surface-subtle)] rounded" />
                    <div className="h-9 w-full bg-[var(--surface-subtle)] rounded" />
                    <div className="h-9 w-4/5 bg-[var(--surface-subtle)] rounded" />
                    <div className="h-4 w-full bg-[var(--surface-subtle)] rounded mt-4" />
                    <div className="h-4 w-11/12 bg-[var(--surface-subtle)] rounded" />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="space-y-3">
                      <div className="aspect-[16/10] rounded-lg bg-[var(--surface-subtle)]" />
                      <div className="h-3 w-32 bg-[var(--surface-subtle)] rounded" />
                      <div className="h-6 w-full bg-[var(--surface-subtle)] rounded" />
                      <div className="h-4 w-5/6 bg-[var(--surface-subtle)] rounded" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Error state */}
            {!loadingFeed && feedError && posts.length === 0 && (
              <div className="py-14 px-6 text-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
                <h2 className="editorial-headline text-2xl font-semibold text-[var(--ink-primary)]">
                  Conexão temporariamente indisponível
                </h2>
                <p className="mt-2 text-sm text-[var(--ink-secondary)] max-w-md mx-auto">
                  {feedError}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => loadFeed(activeCategoryId, { fresh: true })}
                    className="min-h-[44px] px-5 py-2 rounded-lg bg-[var(--accent-brand)] text-white text-sm font-medium hover:bg-[var(--accent-brand-hover)] transition-colors cursor-pointer"
                  >
                    Tentar novamente
                  </button>
                  <a
                    href="https://movimentorevista.com.br/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-5 py-2 rounded-lg border border-[var(--border-hairline)] text-sm font-medium text-[var(--ink-primary)] inline-flex items-center gap-2 hover:bg-[var(--surface-subtle)] transition-colors"
                  >
                    <span>Abrir movimentorevista.com.br</span>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
            )}

            {/* 3-Tier Editorial Front Page */}
            {!loadingFeed && leadPost && (
              <div className="space-y-10 lg:space-y-12">
                {/* TIER 1: Lead Story */}
                <LeadStoryCard
                  article={leadPost}
                  isBookmarked={bookmarkedIds.has(leadPost.id)}
                  onOpen={openArticle}
                  onToggleBookmark={toggleBookmark}
                  onSelectCategory={handleSelectCategory}
                />

                {/* TIER 2: Secondary Features (3-col desktop, 2-col tablet, 1-col mobile) */}
                {secondaryPosts.length > 0 && (
                  <section aria-label="Destaques da edição" className="pb-10 lg:pb-12 border-b border-[var(--border-hairline)]">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 lg:gap-10">
                      {secondaryPosts.map((article) => (
                        <FeatureArticleCard
                          key={article.id}
                          article={article}
                          isBookmarked={bookmarkedIds.has(article.id)}
                          onOpen={openArticle}
                          onToggleBookmark={toggleBookmark}
                          onSelectCategory={handleSelectCategory}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {/* TIER 3: Asymmetric Archive Stream (8 cols) + Editorial Sidebar (4 cols) */}
                <section aria-label="Mais publicações" className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
                  <div className="lg:col-span-8">
                    <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-[var(--border-hairline)]">
                      <h2 className="editorial-headline text-2xl font-semibold text-[var(--ink-primary)]">
                        {activeCategoryName ? `Mais em ${activeCategoryName}` : 'Mais recentes'}
                      </h2>
                      <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                        Mostrando {posts.length} de {total.toLocaleString('pt-BR')}
                      </span>
                    </div>

                    <div>
                      {archivePosts.map((article) => (
                        <CompactArticleRow
                          key={article.id}
                          article={article}
                          isBookmarked={bookmarkedIds.has(article.id)}
                          onOpen={openArticle}
                          onToggleBookmark={toggleBookmark}
                          onSelectCategory={handleSelectCategory}
                        />
                      ))}
                    </div>

                    {page < totalPages && (
                      <div className="mt-8 pt-2">
                        <button
                          type="button"
                          onClick={handleLoadMore}
                          disabled={loadingMore}
                          className="w-full sm:w-auto min-h-[48px] px-6 py-2.5 rounded-lg border border-[var(--border-hairline)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] text-sm font-medium text-[var(--ink-primary)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {loadingMore ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              <span>Carregando mais artigos...</span>
                            </>
                          ) : (
                            <span>Carregar mais artigos</span>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right Sidebar: Editorial Directory & Saved Queue */}
                  <aside className="lg:col-span-4 space-y-10">
                    {categories.length > 0 && (
                      <div>
                        <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                          <h2 className="editorial-headline text-xl font-semibold text-[var(--ink-primary)]">
                            Editorias
                          </h2>
                          <button
                            type="button"
                            onClick={() => setSectionsOpen(true)}
                            className="text-xs font-medium text-[var(--accent-brand)] hover:underline cursor-pointer"
                          >
                            Ver todas
                          </button>
                        </div>
                        <div className="mt-2 divide-y divide-[var(--border-hairline)]/60">
                          {categories.slice(0, 10).map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => handleSelectCategory(cat.id)}
                              className={`w-full min-h-[44px] py-2 flex items-center justify-between gap-3 text-left text-sm transition-colors cursor-pointer ${
                                activeCategoryId === cat.id
                                  ? 'text-[var(--accent-brand)] font-semibold'
                                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                              }`}
                            >
                              <span className="truncate">{cat.name}</span>
                              <span className="text-xs tabular-nums text-[var(--ink-muted)] shrink-0">
                                {cat.count.toLocaleString('pt-BR')}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Saved quick preview */}
                    <div className="pt-2">
                      <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                        <h2 className="editorial-headline text-xl font-semibold text-[var(--ink-primary)]">
                          Leitura salva
                        </h2>
                        {bookmarks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setViewMode('saved')}
                            className="text-xs font-medium text-[var(--accent-brand)] hover:underline cursor-pointer"
                          >
                            Abrir lista ({bookmarks.length})
                          </button>
                        )}
                      </div>

                      {bookmarks.length === 0 ? (
                        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)]">
                          Salve artigos de teoria, conjuntura ou colunas para retomar a leitura no celular ou tablet.
                        </p>
                      ) : (
                        <ul className="mt-3 space-y-3">
                          {bookmarks.slice(0, 4).map((saved) => (
                            <li key={saved.id}>
                              <button
                                type="button"
                                onClick={() => openArticle(saved)}
                                className="text-left group cursor-pointer"
                              >
                                <div className="editorial-headline text-sm font-semibold leading-snug text-[var(--ink-primary)] group-hover:text-[var(--accent-brand)] transition-colors line-clamp-2">
                                  {saved.title}
                                </div>
                                <div className="mt-0.5 text-xs text-[var(--ink-muted)]">
                                  {saved.authorName} · {saved.readingTimeMinutes} min
                                </div>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Editorial colophon */}
                    <div className="pt-6 border-t border-[var(--border-hairline)] text-xs text-[var(--ink-muted)] space-y-2 leading-relaxed">
                      <div className="font-semibold text-[var(--ink-primary)]">
                        Sobre a Revista Movimento
                      </div>
                      <p>
                        Publicação brasileira de crítica, teoria e ação política. Este aplicativo sincroniza em tempo real as matérias publicadas em movimentorevista.com.br com leitura otimizada para telas móveis e tablets.
                      </p>
                      <a
                        href="https://movimentorevista.com.br/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-brand)] hover:underline pt-1"
                      >
                        <span>Visitar portal oficial</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </aside>
                </section>
              </div>
            )}
          </>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--ink-muted)]">
          <div>
            <span className="font-serif font-semibold text-sm text-[var(--ink-primary)]">
              Revista Movimento
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Crítica, teoria e ação</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => setSectionsOpen(true)}
              className="hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            >
              Todas as seções
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            >
              Buscar no acervo
            </button>
            <a
              href="https://movimentorevista.com.br/sobre/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--ink-primary)] transition-colors"
            >
              Sobre a revista
            </a>
          </div>
        </div>
      </footer>

      <MobileBottomNav
        activeTab={mobileActiveTab}
        savedCount={bookmarks.length}
        onSelectHome={handleGoHome}
        onOpenSections={() => setSectionsOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onSelectSaved={() => {
          setSectionsOpen(false);
          setSearchOpen(false);
          setViewMode('saved');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <SectionsDrawer
        open={sectionsOpen}
        categories={categories}
        activeCategoryId={activeCategoryId}
        onSelectCategory={handleSelectCategory}
        onClose={() => setSectionsOpen(false)}
      />

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectArticle={openArticle}
      />

      <OfflineIndicator />
    </div>
  );
}
