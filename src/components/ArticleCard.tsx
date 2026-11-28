import { ArrowRight, Bookmark } from 'lucide-react';
import { formatRelativeDatePt } from '../lib/api';
import type { ArticleSummary } from '../types/editorial';
import { EditorialImage } from './EditorialImage';

interface ArticleCardProps {
  article: ArticleSummary;
  isBookmarked: boolean;
  onOpen: (article: ArticleSummary) => void;
  onToggleBookmark: (article: ArticleSummary) => void;
  onSelectCategory?: (categoryId: number) => void;
}

export function LeadStoryCard({
  article,
  isBookmarked,
  onOpen,
  onToggleBookmark,
  onSelectCategory,
}: ArticleCardProps) {
  const primaryCategory = article.categories[0];

  return (
    <article className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch pb-8 lg:pb-12 border-b border-[var(--border-hairline)]">
      {/* Dominant editorial photo */}
      <div className="lg:col-span-7 overflow-hidden rounded-lg bg-[var(--surface-subtle)]">
        <button
          type="button"
          onClick={() => onOpen(article)}
          className="block w-full h-full text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
          aria-label={`Ler matéria de capa: ${article.title}`}
        >
          <div className="aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[380px] overflow-hidden">
            <EditorialImage
              src={article.featuredImage}
              alt={article.featuredImageAlt}
              priority
              className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
            />
          </div>
        </button>
      </div>

      {/* Lead editorial typography */}
      <div className="lg:col-span-5 flex flex-col justify-between py-1">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[var(--ink-muted)] mb-3">
            {primaryCategory ? (
              <button
                type="button"
                onClick={() => onSelectCategory?.(primaryCategory.id)}
                className="text-[var(--accent-brand)] font-semibold hover:underline cursor-pointer"
              >
                {primaryCategory.name}
              </button>
            ) : (
              <span className="text-[var(--accent-brand)] font-semibold">Destaque</span>
            )}
            <span aria-hidden="true">·</span>
            <time dateTime={article.date}>{formatRelativeDatePt(article.date)}</time>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{article.readingTimeMinutes} min de leitura</span>
          </div>

          <h1 className="editorial-headline text-[clamp(1.75rem,3vw,2.75rem)] leading-[1.15] font-semibold text-[var(--ink-primary)] tracking-tight">
            <button
              type="button"
              onClick={() => onOpen(article)}
              className="text-left hover:text-[var(--accent-brand)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-brand)]"
            >
              {article.title}
            </button>
          </h1>

          {article.excerpt && (
            <p className="mt-4 text-base sm:text-[17px] leading-relaxed text-[var(--ink-secondary)] line-clamp-4">
              {article.excerpt}
            </p>
          )}
        </div>

        <div className="mt-6 pt-5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-4">
          <div className="text-sm text-[var(--ink-muted)] truncate">
            Por <span className="font-medium text-[var(--ink-primary)]">{article.authorName}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleBookmark(article)}
              aria-label={isBookmarked ? 'Remover dos salvos' : 'Salvar para ler depois'}
              aria-pressed={isBookmarked}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)] ${
                isBookmarked
                  ? 'border-[var(--accent-brand)] text-[var(--accent-brand)] bg-[var(--accent-brand)]/10'
                  : 'border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Bookmark className="w-[18px] h-[18px]" fill={isBookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onOpen(article)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
            >
              <span>Ler artigo</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export function FeatureArticleCard({
  article,
  isBookmarked,
  onOpen,
  onToggleBookmark,
  onSelectCategory,
}: ArticleCardProps) {
  const primaryCategory = article.categories[0];

  return (
    <article className="flex flex-col h-full group">
      <button
        type="button"
        onClick={() => onOpen(article)}
        className="block w-full aspect-[16/10] overflow-hidden rounded-lg bg-[var(--surface-subtle)] mb-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
        aria-label={`Abrir artigo: ${article.title}`}
      >
        <EditorialImage
          src={article.featuredImage}
          alt={article.featuredImageAlt}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </button>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)] mb-2">
        {primaryCategory && (
          <>
            <button
              type="button"
              onClick={() => onSelectCategory?.(primaryCategory.id)}
              className="font-semibold text-[var(--accent-brand)] hover:underline cursor-pointer"
            >
              {primaryCategory.name}
            </button>
            <span aria-hidden="true">·</span>
          </>
        )}
        <time dateTime={article.date}>{formatRelativeDatePt(article.date)}</time>
      </div>

      <h2 className="editorial-headline text-xl leading-snug font-semibold text-[var(--ink-primary)]">
        <button
          type="button"
          onClick={() => onOpen(article)}
          className="text-left hover:text-[var(--accent-brand)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
        >
          {article.title}
        </button>
      </h2>

      {article.excerpt && (
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)] line-clamp-3">
          {article.excerpt}
        </p>
      )}

      <div className="mt-auto pt-4 flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
        <div className="truncate">
          <span>{article.authorName}</span>
          <span aria-hidden="true" className="mx-1.5">·</span>
          <span className="tabular-nums">{article.readingTimeMinutes} min</span>
        </div>

        <button
          type="button"
          onClick={() => onToggleBookmark(article)}
          aria-label={isBookmarked ? 'Remover dos salvos' : 'Salvar artigo'}
          aria-pressed={isBookmarked}
          className={`min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)] ${
            isBookmarked
              ? 'text-[var(--accent-brand)]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

export function CompactArticleRow({
  article,
  isBookmarked,
  onOpen,
  onToggleBookmark,
  onSelectCategory,
}: ArticleCardProps) {
  const primaryCategory = article.categories[0];

  return (
    <article className="py-5 border-b border-[var(--border-hairline)] last:border-b-0 flex flex-col sm:flex-row gap-4 sm:gap-6 items-start group">
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)] mb-1.5">
          {primaryCategory && (
            <>
              <button
                type="button"
                onClick={() => onSelectCategory?.(primaryCategory.id)}
                className="font-semibold text-[var(--accent-brand)] hover:underline cursor-pointer"
              >
                {primaryCategory.name}
              </button>
              <span aria-hidden="true">·</span>
            </>
          )}
          <time dateTime={article.date}>{formatRelativeDatePt(article.date)}</time>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{article.readingTimeMinutes} min de leitura</span>
        </div>

        <h3 className="editorial-headline text-lg sm:text-xl leading-snug font-semibold text-[var(--ink-primary)]">
          <button
            type="button"
            onClick={() => onOpen(article)}
            className="text-left hover:text-[var(--accent-brand)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
          >
            {article.title}
          </button>
        </h3>

        {article.excerpt && (
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)] line-clamp-2">
            {article.excerpt}
          </p>
        )}

        <div className="mt-3 flex items-center justify-between sm:justify-start gap-4 text-xs text-[var(--ink-muted)]">
          <span>Por {article.authorName}</span>
          <button
            type="button"
            onClick={() => onToggleBookmark(article)}
            aria-label={isBookmarked ? 'Remover dos salvos' : 'Salvar para ler depois'}
            aria-pressed={isBookmarked}
            className={`min-h-[36px] px-2 -ml-2 inline-flex items-center gap-1.5 rounded-md transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)] ${
              isBookmarked
                ? 'text-[var(--accent-brand)] font-medium'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={isBookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
            <span>{isBookmarked ? 'Salvo' : 'Salvar'}</span>
          </button>
        </div>
      </div>

      {article.featuredImage && (
        <button
          type="button"
          onClick={() => onOpen(article)}
          aria-label={`Abrir artigo: ${article.title}`}
          className="w-full sm:w-44 md:w-48 aspect-[16/10] shrink-0 overflow-hidden rounded-lg bg-[var(--surface-subtle)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
        >
          <EditorialImage
            src={article.featuredImage}
            alt={article.featuredImageAlt}
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        </button>
      )}
    </article>
  );
}
