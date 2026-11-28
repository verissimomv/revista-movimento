import { X } from 'lucide-react';
import { useEffect } from 'react';
import type { CategoryItem } from '../types/editorial';

interface SectionsDrawerProps {
  open: boolean;
  categories: CategoryItem[];
  activeCategoryId: number | null;
  onSelectCategory: (categoryId: number | null) => void;
  onClose: () => void;
}

export function SectionsDrawer({
  open,
  categories,
  activeCategoryId,
  onSelectCategory,
  onClose,
}: SectionsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Todas as seções da Revista Movimento"
      className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full md:w-96 max-h-[84vh] md:max-h-full bg-[var(--surface-canvas)] text-[var(--ink-primary)] rounded-t-3xl md:rounded-none border-t md:border-t-0 md:border-l border-[var(--border-hairline)] flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="md:hidden pt-3 pb-1 flex justify-center" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-[var(--border-hairline)]" />
        </div>

        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
          <h2 className="editorial-headline text-xl font-semibold">Seções e editorias</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar lista de seções"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 pb-safe">
          <button
            type="button"
            onClick={() => {
              onSelectCategory(null);
              onClose();
            }}
            className={`w-full min-h-[48px] px-3 rounded-lg flex items-center justify-between text-left transition-colors cursor-pointer ${
              activeCategoryId === null
                ? 'bg-[var(--accent-brand)]/10 text-[var(--accent-brand)] font-semibold'
                : 'text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            <span className="text-sm">Todas as publicações (Capa)</span>
          </button>

          <div className="mt-2 divide-y divide-[var(--border-hairline)]/60">
            {categories.map((cat) => {
              const isSelected = activeCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    onSelectCategory(cat.id);
                    onClose();
                  }}
                  className={`w-full min-h-[48px] px-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'text-[var(--accent-brand)] font-semibold bg-[var(--accent-brand)]/5'
                      : 'text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <span className="text-sm truncate">{cat.name}</span>
                  <span className="text-xs tabular-nums text-[var(--ink-muted)] shrink-0">
                    {cat.count.toLocaleString('pt-BR')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
