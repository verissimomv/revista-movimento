import { Bookmark, Compass, Newspaper, Search } from 'lucide-react';

interface MobileBottomNavProps {
  activeTab: 'feed' | 'sections' | 'search' | 'saved';
  savedCount: number;
  onSelectHome: () => void;
  onOpenSections: () => void;
  onOpenSearch: () => void;
  onSelectSaved: () => void;
}

export function MobileBottomNav({
  activeTab,
  savedCount,
  onSelectHome,
  onOpenSections,
  onOpenSearch,
  onSelectSaved,
}: MobileBottomNavProps) {
  const items = [
    {
      key: 'feed' as const,
      label: 'Capa',
      icon: Newspaper,
      onClick: onSelectHome,
    },
    {
      key: 'sections' as const,
      label: 'Seções',
      icon: Compass,
      onClick: onOpenSections,
    },
    {
      key: 'search' as const,
      label: 'Buscar',
      icon: Search,
      onClick: onOpenSearch,
    },
    {
      key: 'saved' as const,
      label: savedCount > 0 ? `Salvos (${savedCount})` : 'Salvos',
      icon: Bookmark,
      onClick: onSelectSaved,
    },
  ];

  return (
    <nav
      aria-label="Navegação móvel"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--surface-canvas)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] pb-safe"
    >
      <div className="grid grid-cols-4 h-[56px]">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent-brand)] ${
                isActive
                  ? 'text-[var(--accent-brand)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
              <span className="text-[11px] font-medium leading-none whitespace-nowrap truncate max-w-[84px]">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
