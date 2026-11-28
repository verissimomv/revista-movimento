import { Check, Copy, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const manifestUrl = appOrigin ? `${appOrigin}/manifest.webmanifest` : '/manifest.webmanifest';

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appOrigin || window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2400);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        className={
          compact
            ? 'min-h-[40px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-brand)] hover:bg-[var(--accent-brand)]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]'
            : 'min-h-[38px] px-3 rounded-lg text-xs font-medium text-[var(--accent-brand)] hover:bg-[var(--accent-brand)]/10 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-brand)]'
        }
        aria-label={isInstallable ? 'Instalar aplicativo no dispositivo' : 'Instalar no Android ou gerar APK'}
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
        )}
        <span>{isInstallable ? 'Instalar app' : 'App Android'}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Instalar no Android ou gerar APK"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setShowGuide(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full sm:max-w-lg max-h-[88vh] bg-[var(--surface-canvas)] text-[var(--ink-primary)] rounded-t-3xl sm:rounded-2xl border-t sm:border border-[var(--border-hairline)] shadow-2xl flex flex-col overflow-hidden">
            <div className="sm:hidden pt-3 pb-1 flex justify-center" aria-hidden="true">
              <div className="w-10 h-1 rounded-full bg-[var(--border-hairline)]" />
            </div>

            <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
              <h2 className="editorial-headline text-xl font-semibold">
                Instalar no celular ou gerar APK
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar janela"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 pb-safe text-sm">
              {/* Option 1: Direct Android / iOS PWA Install */}
              <section className="space-y-2.5">
                <h3 className="font-semibold text-[var(--ink-primary)]">
                  01. Instalar direto no {isIOS ? 'iPhone / iPad' : 'Android'} (recomendado)
                </h3>
                {isInstallable ? (
                  <div className="space-y-3">
                    <p className="text-[var(--ink-secondary)] leading-relaxed">
                      O navegador já suporta instalação direta com ícone próprio, tela cheia e leitura em cache offline.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await install();
                        if (ok) setShowGuide(false);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-lg bg-[var(--accent-brand)] hover:bg-[var(--accent-brand-hover)] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>Instalar agora</span>
                    </button>
                  </div>
                ) : isIOS ? (
                  <ol className="list-decimal pl-5 space-y-1.5 text-[var(--ink-secondary)] leading-relaxed">
                    <li>Abra este endereço no navegador <strong>Safari</strong>.</li>
                    <li>Toque no botão <strong>Compartilhar</strong> na barra inferior.</li>
                    <li>Escolha <strong>Adicionar à Tela de Início</strong> para abrir em tela cheia.</li>
                  </ol>
                ) : (
                  <ol className="list-decimal pl-5 space-y-1.5 text-[var(--ink-secondary)] leading-relaxed">
                    <li>Abra este link no <strong>Google Chrome</strong> no seu celular ou tablet Android.</li>
                    <li>Toque no menu <strong>⋮</strong> no canto superior direito.</li>
                    <li>
                      Selecione <strong>Instalar aplicativo</strong> (ou <strong>Adicionar à tela inicial</strong>).
                      {isAndroid ? ' Ele aparecerá junto aos seus apps com o ícone da Revista Movimento.' : ''}
                    </li>
                  </ol>
                )}
              </section>

              <hr className="border-[var(--border-hairline)]" />

              {/* Option 2: Package real APK via PWABuilder / Bubblewrap */}
              <section className="space-y-3">
                <h3 className="font-semibold text-[var(--ink-primary)]">
                  02. Gerar arquivo .apk para Android
                </h3>
                <p className="text-[var(--ink-secondary)] leading-relaxed">
                  Este aplicativo já está configurado com Manifesto Web, ícones 192px/512px (normal e maskable) e Service Worker — tudo pronto para empacotar um <strong>.apk</strong> Android oficial (TWA):
                </p>
                <ol className="list-decimal pl-5 space-y-1.5 text-[var(--ink-secondary)] leading-relaxed">
                  <li>
                    Publique o aplicativo com acesso público (links privados de pré-visualização bloqueiam robôs externos como o PWABuilder).
                  </li>
                  <li>Copie o endereço público abaixo e acesse{' '}
                    <a
                      href="https://www.pwabuilder.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--accent-brand)] font-medium hover:underline inline-flex items-center gap-1"
                    >
                      <span>pwabuilder.com</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                    , cole a URL e clique em <strong>Start</strong>.
                  </li>
                  <li>
                    Em <strong>Android</strong>, clique em <strong>Package for stores</strong> para baixar o arquivo <strong>.apk</strong> pronto para instalar no celular.
                  </li>
                </ol>

                <div className="pt-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={appOrigin}
                      aria-label="Endereço do aplicativo"
                      className="flex-1 min-h-[44px] px-3 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--ink-primary)] truncate focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="min-h-[44px] px-3.5 rounded-lg border border-[var(--border-hairline)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--accent-brand)]" aria-hidden="true" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copiar link</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] truncate">
                    Manifesto ativo: {manifestUrl}
                  </p>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
