import { Loader2, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchPosts, formatRelativeDatePt } from '../lib/api';
import type { ArticleSummary } from '../types/editorial';
import { EditorialImage } from './EditorialImage';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectArticle: (article: ArticleSummary) => void;
}

export function SearchModal({ open, onClose, onSelectArticle }: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ArticleSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setTotal(0);
      setError(null);
      setHasSearched(false);
      return;
    }

    let cancelled = false;
    const debounce = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchPosts({ search: trimmed, perPage: 12, page: 1 });
        if (!cancelled) {
          setResults(res.posts);
          setTotal(res.total);
          setHasSearched(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao buscar artigos.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(debounce);
    };
  }, [query, open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buscar no acervo da Revista Movimento"
      className="fixed inset-0 z-50 flex items-start justify-center sm:pt-12 md:pt-16"
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full h-full sm:h-auto sm:max-h-[80vh] sm:max-w-2xl bg-[var(--surface-canvas)] text-[var(--ink-primary)] sm:rounded-2xl border-0 sm:border border-[var(--border-hairline)] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center gap-3">
          <Search className="w-5 h-5 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar artigos, autores ou temas..."
            aria-label="Termo de busca"
            className="flex-1 min-h-[44px] bg-transparent text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Limpar busca"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            Fechar
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {loading && (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-[var(--ink-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Pesquisando no acervo...</span>
            </div>
          )}

          {error && (
            <div className="py-8 text-center text-sm text-[var(--accent-brand)]">{error}</div>
          )}

          {!loading && !error && !hasSearched && (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-[var(--ink-secondary)]">
                Digite ao menos 2 letras para pesquisar em todo o arquivo da Revista Movimento.
              </p>
              <div className="pt-3 flex flex-wrap justify-center gap-2">
                {['PSOL', 'América Latina', 'Economia', 'Marxismo', 'Feminismo'].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setQuery(suggestion)}
                    className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!loading && !error && hasSearched && results.length === 0 && (
            <div className="py-12 text-center text-sm text-[var(--ink-muted)]">
              Nenhuma publicação encontrada para “{query.trim()}”.
            </div>
          )}

          {!loading && results.length > 0 && (
            <div>
              <div className="text-xs text-[var(--ink-muted)] mb-3 tabular-nums">
                {total.toLocaleString('pt-BR')} resultados encontrados
              </div>
              <div className="divide-y divide-[var(--border-hairline)]">
                {results.map((article) => (
                  <button
                    key={article.id}
                    type="button"
                    onClick={() => {
                      onSelectArticle(article);
                      onClose();
                    }}
                    className="w-full py-3.5 flex items-start gap-4 text-left hover:bg-[var(--surface-subtle)]/60 rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
                  >
                    {article.featuredImage && (
                      <div className="w-20 h-14 rounded overflow-hidden bg-[var(--surface-subtle)] shrink-0 mt-0.5">
                        <EditorialImage
                          src={article.featuredImage}
                          alt={article.featuredImageAlt}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-[var(--ink-muted)] mb-1">
                        {article.categories[0]?.name && (
                          <>
                            <span className="text-[var(--accent-brand)] font-semibold">
                              {article.categories[0].name}
                            </span>
                            <span className="mx-1.5">·</span>
                          </>
                        )}
                        <time dateTime={article.date}>{formatRelativeDatePt(article.date)}</time>
                      </div>
                      <div className="editorial-headline text-base font-semibold leading-snug text-[var(--ink-primary)] line-clamp-2">
                        {article.title}
                      </div>
                      <div className="mt-1 text-xs text-[var(--ink-muted)] truncate">
                        {article.authorName} · {article.readingTimeMinutes} min
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
