import { useEffect, useState } from 'react';

const FALLBACK_EDITORIAL_COVER = '/src/assets/images/editorial_press_cover_1795876506194.jpg';

interface EditorialImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  priority?: boolean;
}

export function EditorialImage({ src, alt, className = '', priority = false }: EditorialImageProps) {
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const activeSrc = !src || failed ? FALLBACK_EDITORIAL_COVER : src;

  if (fallbackFailed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-[var(--surface-subtle)] text-[var(--ink-muted)] ${className}`}
      >
        <span className="font-serif text-lg tracking-tight px-6 text-center">
          Revista Movimento
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      onError={() => {
        if (!failed && src) {
          setFailed(true);
        } else {
          setFallbackFailed(true);
        }
      }}
      className={`block bg-[var(--surface-subtle)] ${className}`}
    />
  );
}
