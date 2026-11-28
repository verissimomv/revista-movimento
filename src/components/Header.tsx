import { Search } from 'lucide-react';

export interface TopNavItem {
  id: number | null;
  label: string;
  slug: string;
}

export const PRIMARY_NAV_ITEMS: TopNavItem[] = [
  { id: null, label: 'Capa', slug: 'capa' },
  { id: 7, label: 'Brasil', slug: 'brasil' },
  { id: 21, label: 'Internacional', slug: 'internacional' },
  { id: 34, label: 'PSOL', slug: 'psol' },
  { id: 43, label: 'Teoria', slug: 'teoria' },
];

interface HeaderProps {
  activeCategoryId: number | null;
  viewMode: 'feed' | 'saved';
  onSelectCategory: (categoryId: number | null) => void;
  onOpenSearch: () => void;
  onGoHome: () => void;
}

export function Header({
  activeCategoryId,
  viewMode,
  onSelectCategory,
  onOpenSearch,
  onGoHome,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-[var(--surface-canvas)]/95 backdrop-blur-md border-b border-[var(--border-hairline)]">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={onGoHome}
          className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink-primary)] whitespace-nowrap shrink-0 min-h-[44px] flex items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-brand)] cursor-pointer"
          aria-label="Revista Movimento — Voltar à capa"
        >
          <span className="text-[var(--accent-brand)] mr-1.5" aria-hidden="true">M</span>
          <span>Revista Movimento</span>
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Seções principais"
          className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-medium"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive = viewMode === 'feed' && activeCategoryId === item.id;
            return (
              <button
                key={item.slug}
                type="button"
                onClick={() => onSelectCategory(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 min-h-[44px] flex items-center whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-brand)] ${
                  isActive
                    ? 'text-[var(--accent-brand)] font-semibold'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--accent-brand)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="min-h-[44px] min-w-[44px] md:px-4 md:py-2 flex items-center justify-center gap-2 text-sm font-medium text-[var(--ink-primary)] hover:text-[var(--accent-brand)] md:border md:border-[var(--border-hairline)] md:hover:border-[var(--accent-brand)] md:rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]"
            aria-label="Buscar no acervo"
          >
            <Search className="w-[18px] h-[18px]" aria-hidden="true" />
            <span className="hidden md:inline">Buscar</span>
          </button>
        </div>
      </div>
    </header>
  );
}
