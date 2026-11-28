import {
  ArrowLeft,
  Bookmark,
  Check,
  ExternalLink,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Share2,
  Square,
  Type,
  Volume2,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { formatFullDatePt, formatRelativeDatePt } from '../lib/api';
import type {
  ArticleDetail,
  ArticleSummary,
  ContentBlock,
  InlineNode,
  ReaderSettings,
  ReadingTheme,
} from '../types/editorial';
import { EditorialImage } from './EditorialImage';

interface ArticleReaderProps {
  articleSummary: ArticleSummary;
  articleDetail: ArticleDetail | null;
  loading: boolean;
  error: string | null;
  isBookmarked: boolean;
  readerSettings: ReaderSettings;
  onUpdateSettings: (next: ReaderSettings) => void;
  onToggleBookmark: (article: ArticleSummary) => void;
  onClose: () => void;
  onSelectArticle: (article: ArticleSummary) => void;
  onSelectCategory: (categoryId: number) => void;
  onRetry: () => void;
}

const FONT_SIZE_CLASSES = [
  'text-[16px] leading-[1.75]',
  'text-[18px] leading-[1.8]',
  'text-[20px] leading-[1.82]',
  'text-[22px] leading-[1.85]',
];

function renderInlineNodes(nodes: InlineNode[], keyPrefix: string) {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === 'text') {
      return <Fragment key={key}>{node.text}</Fragment>;
    }
    if (node.type === 'break') {
      return <br key={key} />;
    }
    if (node.type === 'strong') {
      return (
        <strong key={key} className="font-semibold text-[var(--ink-primary)]">
          {renderInlineNodes(node.children, key)}
        </strong>
      );
    }
    if (node.type === 'em') {
      return (
        <em key={key} className="italic">
          {renderInlineNodes(node.children, key)}
        </em>
      );
    }
    if (node.type === 'link') {
      return (
        <a
          key={key}
          href={node.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--accent-brand)] underline decoration-[var(--accent-brand)]/40 underline-offset-4 hover:decoration-[var(--accent-brand)] transition-colors"
        >
          {renderInlineNodes(node.children, key)}
        </a>
      );
    }
    return null;
  });
}

export function ArticleReader({
  articleSummary,
  articleDetail,
  loading,
  error,
  isBookmarked,
  readerSettings,
  onUpdateSettings,
  onToggleBookmark,
  onClose,
  onSelectArticle,
  onSelectCategory,
  onRetry,
}: ArticleReaderProps) {
  const [readProgress, setReadProgress] = useState(0);
  const [showTypeMenu, setShowTypeMenu] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const articleRef = useRef<HTMLElement | null>(null);
  const typeMenuRef = useRef<HTMLDivElement | null>(null);

  const activeArticle = articleDetail ?? articleSummary;

  useEffect(() => {
    setSpeechSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
  }, []);

  // Stop speech synthesis on unmount or article switch
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
    };
  }, [articleSummary.id]);

  // Close typography popover on outside click or Escape, and handle Focus Mode shortcuts
  useEffect(() => {
    const handlePointer = (e: MouseEvent) => {
      if (showTypeMenu && typeMenuRef.current && !typeMenuRef.current.contains(e.target as Node)) {
        setShowTypeMenu(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showTypeMenu) {
          setShowTypeMenu(false);
        } else if (isFocusMode) {
          setIsFocusMode(false);
        }
        return;
      }
      if (
        (e.key === 'f' || e.key === 'F') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        setIsFocusMode((prev) => !prev);
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showTypeMenu, isFocusMode]);

  // Reading scroll progress
  useEffect(() => {
    const updateProgress = () => {
      const el = articleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const totalScrollable = el.offsetHeight - window.innerHeight * 0.7;
      if (totalScrollable <= 0) {
        setReadProgress(100);
        return;
      }
      const scrolled = Math.max(0, -rect.top);
      const pct = Math.min(100, Math.round((scrolled / totalScrollable) * 100));
      setReadProgress(pct);
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    return () => window.removeEventListener('scroll', updateProgress);
  }, [articleDetail?.id]);

  const headings = useMemo(() => {
    if (!articleDetail) return [];
    return articleDetail.blocks.filter(
      (b): b is Extract<ContentBlock, { type: 'heading' }> => b.type === 'heading'
    );
  }, [articleDetail]);

  // Identify first substantial paragraph for editorial drop cap
  const firstProseBlockIndex = useMemo(() => {
    if (!articleDetail) return -1;
    return articleDetail.blocks.findIndex(
      (b) => b.type === 'paragraph' && !b.isSmall && b.children.length > 0
    );
  }, [articleDetail]);

  const handleToggleSpeech = () => {
    if (!speechSupported || !articleDetail) return;
    const synth = window.speechSynthesis;
    if (isSpeaking) {
      synth.cancel();
      setIsSpeaking(false);
      return;
    }

    synth.cancel();
    const textToRead = `${articleDetail.title}. Por ${articleDetail.authorName}. ${articleDetail.plainText}`;
    const utterance = new SpeechSynthesisUtterance(textToRead.slice(0, 12000));
    utterance.lang = 'pt-BR';
    utterance.rate = 1.0;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    synth.speak(utterance);
  };

  const handleShare = async () => {
    const shareUrl = activeArticle.link;
    if (navigator.share) {
      try {
        await navigator.share({
          title: activeArticle.title,
          text: activeArticle.excerpt,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      // Ignore clipboard failures
    }
  };

  const setTheme = (theme: ReadingTheme) => {
    onUpdateSettings({ ...readerSettings, theme });
  };

  const adjustFontSize = (delta: number) => {
    const next = Math.max(0, Math.min(3, readerSettings.fontSizeStep + delta));
    onUpdateSettings({ ...readerSettings, fontSizeStep: next });
  };

  const bodySizeClass = FONT_SIZE_CLASSES[readerSettings.fontSizeStep] ?? FONT_SIZE_CLASSES[1];
  const bodyFontClass = readerSettings.serifBody ? 'font-serif' : 'font-sans';

  const typographyPopover = showTypeMenu ? (
    <div
      role="dialog"
      aria-label="Preferências de leitura"
      className="absolute right-0 mt-2 w-72 rounded-xl bg-[var(--surface-card)] border border-[var(--border-hairline)] shadow-lg p-4 space-y-4 z-50"
    >
      <div>
        <div className="text-xs font-medium text-[var(--ink-muted)] mb-2">
          Tamanho do texto
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => adjustFontSize(-1)}
            disabled={readerSettings.fontSizeStep === 0}
            className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] flex items-center justify-center gap-1.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 cursor-pointer"
            aria-label="Diminuir tamanho da fonte"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
            <span>A-</span>
          </button>
          <button
            type="button"
            onClick={() => adjustFontSize(1)}
            disabled={readerSettings.fontSizeStep === 3}
            className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] flex items-center justify-center gap-1.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 cursor-pointer"
            aria-label="Aumentar tamanho da fonte"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>A+</span>
          </button>
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-[var(--ink-muted)] mb-2">
          Papel e contraste
        </div>
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[var(--surface-subtle)]">
          {(
            [
              { id: 'light', label: 'Claro' },
              { id: 'sepia', label: 'Sépia' },
              { id: 'dark', label: 'Escuro' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              className={`min-h-[38px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                readerSettings.theme === opt.id
                  ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-[var(--ink-muted)] mb-2">
          Tipografia do corpo
        </div>
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[var(--surface-subtle)]">
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...readerSettings, serifBody: false })}
            className={`min-h-[38px] rounded-md text-xs font-medium font-sans transition-colors cursor-pointer ${
              !readerSettings.serifBody
                ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-sm'
                : 'text-[var(--ink-secondary)]'
            }`}
          >
            Sem serifa
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...readerSettings, serifBody: true })}
            className={`min-h-[38px] rounded-md text-xs font-medium font-serif transition-colors cursor-pointer ${
              readerSettings.serifBody
                ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-sm'
                : 'text-[var(--ink-secondary)]'
            }`}
          >
            Com serifa
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div
      className={`min-h-screen bg-[var(--surface-canvas)] text-[var(--ink-primary)] transition-colors duration-200 ${
        isFocusMode ? 'pb-24' : 'pb-20 md:pb-16'
      }`}
    >
      {isFocusMode ? (
        <>
          {/* Ultra-minimal fixed progress hairline in Focused Reading Mode */}
          <div
            aria-hidden="true"
            className="fixed top-0 left-0 right-0 z-40 h-[2px] bg-[var(--border-hairline)]/40"
          >
            <div
              className="h-full bg-[var(--accent-brand)] transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${readProgress / 100})` }}
            />
          </div>

          {/* Discreet floating exit & typography control */}
          <div
            className="fixed top-3 right-3 sm:top-5 sm:right-6 z-40 flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-canvas)]/90 backdrop-blur-md border border-[var(--border-hairline)] shadow-sm opacity-80 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200"
            role="toolbar"
            aria-label="Controles de leitura focada"
          >
            <div className="relative" ref={typeMenuRef}>
              <button
                type="button"
                onClick={() => setShowTypeMenu((prev) => !prev)}
                aria-label="Ajustar fonte e aparência de leitura"
                aria-expanded={showTypeMenu}
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)] ${
                  showTypeMenu
                    ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <Type className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
              {typographyPopover}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowTypeMenu(false);
                setIsFocusMode(false);
              }}
              aria-label="Sair do modo de leitura focada"
              className="min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium text-[var(--ink-primary)] hover:text-[var(--accent-brand)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
            >
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
              <span>Sair do foco</span>
            </button>
          </div>
        </>
      ) : (
        /* Compact sticky reader toolbar + progress hairline */
        <div className="sticky top-0 z-30 bg-[var(--surface-canvas)]/95 backdrop-blur-md border-b border-[var(--border-hairline)]">
          <div
            aria-hidden="true"
            className="h-[2px] bg-[var(--accent-brand)] transition-transform duration-150 origin-left"
            style={{ transform: `scaleX(${readProgress / 100})` }}
          />

          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-[52px] md:h-14 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-2 -ml-2 inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-primary)] hover:text-[var(--accent-brand)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              <span>Voltar</span>
            </button>

            <div className="hidden md:block text-xs text-[var(--ink-muted)] truncate max-w-md px-4">
              {activeArticle.title}
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {speechSupported && articleDetail && (
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  aria-label={isSpeaking ? 'Parar leitura em voz alta' : 'Ouvir artigo em voz alta'}
                  aria-pressed={isSpeaking}
                  className={`min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)] ${
                    isSpeaking
                      ? 'bg-[var(--accent-brand)] text-white'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <Square className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Parar</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-[18px] h-[18px]" aria-hidden="true" />
                      <span className="hidden sm:inline">Ouvir</span>
                    </>
                  )}
                </button>
              )}

              {/* Focused Reading Mode toggle */}
              <button
                type="button"
                onClick={() => {
                  setShowTypeMenu(false);
                  setIsFocusMode(true);
                }}
                aria-label="Ativar modo de leitura focada"
                aria-pressed={isFocusMode}
                title="Leitura Focada (atalho: F)"
                className="min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
              >
                <Maximize2 className="w-[17px] h-[17px]" aria-hidden="true" />
                <span className="hidden sm:inline">Foco</span>
              </button>

              {/* Typography & Theme Controls */}
              <div className="relative" ref={typeMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowTypeMenu((prev) => !prev)}
                  aria-label="Ajustar fonte e aparência de leitura"
                  aria-expanded={showTypeMenu}
                  className={`min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)] ${
                    showTypeMenu
                      ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <Type className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span className="hidden sm:inline">Leitura</span>
                </button>

                {typographyPopover}
              </div>

              <button
                type="button"
                onClick={() => onToggleBookmark(activeArticle)}
                aria-label={isBookmarked ? 'Remover dos salvos' : 'Salvar artigo'}
                aria-pressed={isBookmarked}
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)] ${
                  isBookmarked
                    ? 'text-[var(--accent-brand)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <Bookmark className="w-[18px] h-[18px]" fill={isBookmarked ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label={copiedLink ? 'Link copiado' : 'Compartilhar artigo'}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
              >
                {copiedLink ? (
                  <Check className="w-[18px] h-[18px] text-[var(--accent-brand)]" aria-hidden="true" />
                ) : (
                  <Share2 className="w-[18px] h-[18px]" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main editorial article body */}
      <article
        ref={articleRef}
        className={
          isFocusMode
            ? 'max-w-[66ch] mx-auto px-5 sm:px-8 pt-20 sm:pt-24'
            : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 lg:pt-12'
        }
      >
        <div className={isFocusMode ? '' : 'grid grid-cols-1 xl:grid-cols-12 gap-10 lg:gap-12'}>
          <div
            className={
              isFocusMode
                ? 'w-full'
                : 'xl:col-span-8 xl:col-start-2 max-w-[70ch] w-full mx-auto xl:mx-0'
            }
          >
            {/* Editorial metadata kicker (unboxed) */}
            <div
              className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[var(--ink-muted)] mb-4 ${
                isFocusMode ? 'justify-center text-center' : ''
              }`}
            >
              {activeArticle.categories.map((cat, idx) => (
                <Fragment key={cat.id}>
                  {idx > 0 && <span aria-hidden="true">/</span>}
                  {isFocusMode ? (
                    <span className="font-semibold text-[var(--accent-brand)]">{cat.name}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCategory(cat.id);
                        onClose();
                      }}
                      className="font-semibold text-[var(--accent-brand)] hover:underline cursor-pointer"
                    >
                      {cat.name}
                    </button>
                  )}
                </Fragment>
              ))}
              {activeArticle.categories.length > 0 && <span aria-hidden="true">·</span>}
              <time dateTime={activeArticle.date}>{formatFullDatePt(activeArticle.date)}</time>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{activeArticle.readingTimeMinutes} min de leitura</span>
            </div>

            <h1
              className={`editorial-headline text-[clamp(1.85rem,4vw,3.15rem)] leading-[1.14] font-semibold text-[var(--ink-primary)] tracking-tight ${
                isFocusMode ? 'text-center' : ''
              }`}
            >
              {activeArticle.title}
            </h1>

            {activeArticle.excerpt && (
              <p
                className={`mt-5 text-lg sm:text-xl leading-relaxed text-[var(--ink-secondary)] ${
                  isFocusMode ? 'text-center max-w-[56ch] mx-auto' : ''
                }`}
              >
                {activeArticle.excerpt}
              </p>
            )}

            {isFocusMode ? (
              <div className="mt-7 mb-10 flex flex-col items-center gap-4 text-sm text-[var(--ink-secondary)]">
                <div>
                  Por <span className="font-semibold text-[var(--ink-primary)]">{activeArticle.authorName}</span>
                </div>
                <span aria-hidden="true" className="w-14 h-px bg-[var(--border-hairline)]" />
              </div>
            ) : (
              <div className="mt-6 py-4 border-y border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="text-[var(--ink-secondary)]">
                  Por <span className="font-semibold text-[var(--ink-primary)]">{activeArticle.authorName}</span>
                </div>
                <a
                  href={activeArticle.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--accent-brand)] transition-colors"
                >
                  <span>Ver no site original</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            )}

            {/* Featured image */}
            {activeArticle.featuredImage && (
              <figure className={isFocusMode ? 'mt-4 mb-10' : 'mt-8 mb-9'}>
                <div className="overflow-hidden rounded-lg bg-[var(--surface-subtle)]">
                  <EditorialImage
                    src={activeArticle.featuredImage}
                    alt={activeArticle.featuredImageAlt}
                    priority
                    className="w-full h-auto max-h-[540px] object-cover"
                  />
                </div>
                {activeArticle.featuredImageAlt &&
                  activeArticle.featuredImageAlt !== activeArticle.title && (
                    <figcaption
                      className={`mt-2.5 text-xs font-serif italic text-[var(--ink-muted)] ${
                        isFocusMode ? 'text-center' : ''
                      }`}
                    >
                      {activeArticle.featuredImageAlt}
                    </figcaption>
                  )}
              </figure>
            )}

            {/* Loading skeleton for body */}
            {loading && !articleDetail && (
              <div className="space-y-5 py-6 animate-pulse" aria-busy="true" aria-label="Carregando texto completo">
                <div className="h-4 bg-[var(--surface-subtle)] rounded w-full" />
                <div className="h-4 bg-[var(--surface-subtle)] rounded w-11/12" />
                <div className="h-4 bg-[var(--surface-subtle)] rounded w-full" />
                <div className="h-4 bg-[var(--surface-subtle)] rounded w-4/5" />
                <div className="h-4 bg-[var(--surface-subtle)] rounded w-full mt-6" />
                <div className="h-4 bg-[var(--surface-subtle)] rounded w-10/12" />
              </div>
            )}

            {/* Error state */}
            {error && !articleDetail && (
              <div className="my-8 p-6 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
                <p className="text-sm text-[var(--ink-primary)] font-medium">{error}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onRetry}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[var(--accent-brand)] text-white text-sm font-medium hover:bg-[var(--accent-brand-hover)] transition-colors cursor-pointer"
                  >
                    Tentar novamente
                  </button>
                  <a
                    href={activeArticle.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-sm font-medium text-[var(--ink-primary)] inline-flex items-center gap-2 hover:bg-[var(--surface-subtle)] transition-colors"
                  >
                    <span>Ler no portal oficial</span>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
            )}

            {/* Safe structured editorial blocks (zero dangerouslySetInnerHTML) */}
            {articleDetail && (
              <div
                className={`${
                  isFocusMode ? 'space-y-7' : 'space-y-6'
                } text-[var(--ink-primary)] ${bodyFontClass} ${bodySizeClass}`}
              >
                {articleDetail.blocks.map((block, index) => {
                  if (block.type === 'paragraph') {
                    const isFirstProse = index === firstProseBlockIndex;
                    return (
                      <p
                        key={`blk-${index}`}
                        className={
                          block.isSmall
                            ? 'text-xs sm:text-sm font-sans text-[var(--ink-muted)] leading-relaxed'
                            : isFirstProse
                              ? 'editorial-dropcap'
                              : undefined
                        }
                      >
                        {renderInlineNodes(block.children, `p-${index}`)}
                      </p>
                    );
                  }

                  if (block.type === 'heading') {
                    const Tag = block.level === 2 ? 'h2' : block.level === 3 ? 'h3' : 'h4';
                    const sizeClass =
                      block.level === 2
                        ? 'text-2xl sm:text-[1.75rem] mt-10 mb-3'
                        : block.level === 3
                          ? 'text-xl sm:text-2xl mt-8 mb-2'
                          : 'text-lg sm:text-xl mt-6 mb-2';
                    return (
                      <Tag
                        key={`blk-${index}`}
                        id={block.id}
                        className={`editorial-headline font-semibold text-[var(--ink-primary)] scroll-mt-20 ${sizeClass}`}
                      >
                        {block.text}
                      </Tag>
                    );
                  }

                  if (block.type === 'blockquote') {
                    return (
                      <blockquote
                        key={`blk-${index}`}
                        className="my-8 py-6 border-y border-[var(--border-hairline)] font-serif italic text-xl sm:text-2xl leading-relaxed text-[var(--ink-primary)] space-y-3"
                      >
                        {block.paragraphs.map((para, pIdx) => (
                          <p key={`bq-${index}-${pIdx}`}>
                            {renderInlineNodes(para, `bq-${index}-${pIdx}`)}
                          </p>
                        ))}
                      </blockquote>
                    );
                  }

                  if (block.type === 'list') {
                    const ListTag = block.ordered ? 'ol' : 'ul';
                    return (
                      <ListTag
                        key={`blk-${index}`}
                        className={`pl-6 space-y-2.5 ${
                          block.ordered ? 'list-decimal' : 'list-disc'
                        } marker:text-[var(--accent-brand)]`}
                      >
                        {block.items.map((item, iIdx) => (
                          <li key={`li-${index}-${iIdx}`}>
                            {renderInlineNodes(item, `li-${index}-${iIdx}`)}
                          </li>
                        ))}
                      </ListTag>
                    );
                  }

                  if (block.type === 'image') {
                    return (
                      <figure key={`blk-${index}`} className="my-8">
                        <div className="overflow-hidden rounded-lg bg-[var(--surface-subtle)]">
                          <EditorialImage
                            src={block.src}
                            alt={block.alt}
                            className="w-full h-auto object-cover"
                          />
                        </div>
                        {block.caption && (
                          <figcaption className="mt-2.5 text-xs font-serif italic text-[var(--ink-muted)]">
                            {block.caption}
                          </figcaption>
                        )}
                      </figure>
                    );
                  }

                  if (block.type === 'embed') {
                    return (
                      <div
                        key={`blk-${index}`}
                        className="my-6 p-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="text-xs text-[var(--ink-muted)] font-sans">Mídia incorporada</div>
                          <div className="text-sm font-medium text-[var(--ink-primary)] font-sans truncate">
                            {block.label}
                          </div>
                        </div>
                        <a
                          href={block.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs font-sans font-medium text-[var(--ink-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <span>Abrir mídia</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    );
                  }

                  if (block.type === 'divider') {
                    return <hr key={`blk-${index}`} className="my-8 border-[var(--border-hairline)]" />;
                  }

                  return null;
                })}
              </div>
            )}

            {/* Editorial Tags footer (hidden in Focused Reading Mode) */}
            {!isFocusMode && articleDetail && articleDetail.tags.length > 0 && (
              <div className="mt-10 pt-6 border-t border-[var(--border-hairline)] text-xs text-[var(--ink-muted)] flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium text-[var(--ink-primary)]">Assuntos:</span>
                {articleDetail.tags.map((tag, idx) => (
                  <Fragment key={tag.id}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>{tag.name}</span>
                  </Fragment>
                ))}
              </div>
            )}

            {/* Quiet book-style end mark & exit actions in Focused Reading Mode */}
            {isFocusMode && articleDetail && (
              <div className="mt-16 pt-10 border-t border-[var(--border-hairline)] text-center space-y-5">
                <div className="font-serif italic text-sm text-[var(--ink-muted)]">
                  Fim da leitura · Revista Movimento
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsFocusMode(false)}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-sm font-medium text-[var(--ink-primary)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Minimize2 className="w-4 h-4" aria-hidden="true" />
                    <span>Sair da leitura focada</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Voltar à capa</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Desktop right margin rail: chapter index + editorial notes (hidden in Focused Reading Mode) */}
          {!isFocusMode && (
            <aside className="hidden xl:block xl:col-span-3">
              <div className="sticky top-24 space-y-8">
                {headings.length > 0 && (
                  <div>
                    <h2 className="text-xs font-semibold text-[var(--ink-muted)] pb-2 border-b border-[var(--border-hairline)]">
                      Nesta matéria
                    </h2>
                    <ol className="mt-3 space-y-2.5 text-sm">
                      {headings.map((h, i) => (
                        <li key={h.id}>
                          <a
                            href={`#${h.id}`}
                            className="block text-[var(--ink-secondary)] hover:text-[var(--accent-brand)] transition-colors leading-snug"
                          >
                            <span className="tabular-nums text-xs text-[var(--ink-muted)] mr-2">
                              {String(i + 1).padStart(2, '0')}.
                            </span>
                            {h.text}
                          </a>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3 text-xs text-[var(--ink-muted)]">
                  <div className="font-semibold text-[var(--ink-primary)]">Fonte editorial</div>
                  <p className="leading-relaxed">
                    Conteúdo sincronizado diretamente do acervo público de movimentorevista.com.br.
                  </p>
                  <a
                    href={activeArticle.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-brand)] hover:underline"
                  >
                    <span>Abrir publicação original</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* Related articles (hidden in Focused Reading Mode) */}
        {!isFocusMode && articleDetail && articleDetail.related.length > 0 && (
          <section
            aria-label="Artigos relacionados"
            className="mt-14 pt-10 border-t border-[var(--border-hairline)] max-w-5xl mx-auto"
          >
            <h2 className="editorial-headline text-2xl font-semibold text-[var(--ink-primary)] mb-6">
              Continue lendo
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {articleDetail.related.map((rel) => (
                <article key={rel.id} className="group flex flex-col">
                  <button
                    type="button"
                    onClick={() => onSelectArticle(rel)}
                    className="block w-full aspect-[16/10] overflow-hidden rounded-lg bg-[var(--surface-subtle)] mb-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
                  >
                    <EditorialImage
                      src={rel.featuredImage}
                      alt={rel.featuredImageAlt}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </button>
                  <div className="text-xs text-[var(--ink-muted)] mb-1">
                    {rel.categories[0]?.name && (
                      <span className="text-[var(--accent-brand)] font-semibold">
                        {rel.categories[0].name}
                      </span>
                    )}
                    {rel.categories[0]?.name && <span className="mx-1.5">·</span>}
                    <time dateTime={rel.date}>{formatRelativeDatePt(rel.date)}</time>
                  </div>
                  <h3 className="editorial-headline text-base font-semibold leading-snug text-[var(--ink-primary)]">
                    <button
                      type="button"
                      onClick={() => onSelectArticle(rel)}
                      className="text-left hover:text-[var(--accent-brand)] transition-colors cursor-pointer"
                    >
                      {rel.title}
                    </button>
                  </h3>
                </article>
              ))}
            </div>
          </section>
        )}
      </article>
    </div>
  );
}
