import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Download, FilePlus2, Image as ImageIcon, Maximize2, X } from 'lucide-react';

export interface GeneratedImageItem {
  url: string;
  alt: string;
}

interface GeneratedImageShowcaseProps {
  images: GeneratedImageItem[];
  modelLabel?: string;
  onInsertToPage?: (markdownText: string) => void;
}

function triggerImageDownload(url: string, alt: string) {
  try {
    const a = document.createElement('a');
    a.href = url;
    const safeName = (alt || 'noska-image')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'noska-image';
    a.download = `${safeName}.png`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export const GeneratedImageShowcase = React.memo(function GeneratedImageShowcase({
  images,
  modelLabel,
  onInsertToPage,
}: GeneratedImageShowcaseProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const safeIndex = Math.min(activeIndex, Math.max(0, images.length - 1));
  const current = images[safeIndex];

  useEffect(() => {
    if (!isLightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLightboxOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isLightboxOpen]);

  if (!current) return null;

  return (
    <>
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={shouldReduceMotion ? { duration: 0.1 } : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="mt-2.5 w-full max-w-[460px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--border)]/60 bg-black/[0.02] dark:bg-white/[0.025]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 shrink-0">
              <ImageIcon size={12} />
            </span>
            <span className="text-[11.5px] font-medium text-[var(--text)] truncate">
              {modelLabel || 'Generated Image'}
            </span>
            {images.length > 1 && (
              <span className="text-[10.5px] font-mono tabular-nums text-[var(--muted)] px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.07]">
                {safeIndex + 1}/{images.length}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsLightboxOpen(true)}
            title="Expand preview"
            aria-label="Expand generated image"
            className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--text)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <Maximize2 size={13} />
          </button>
        </div>

        {/* Main Image Stage */}
        <div className="relative group/img bg-black/[0.02] dark:bg-black/30">
          <img
            src={current.url}
            alt={current.alt || 'Generated image'}
            loading="lazy"
            onClick={() => setIsLightboxOpen(true)}
            className="w-full max-h-[360px] object-contain block cursor-zoom-in"
          />

          {/* Bottom Floating Action Bar */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-[var(--border)]/60 bg-[var(--surface)]/95">
            <span className="text-[11px] text-[var(--muted)] truncate">
              {current.alt && current.alt !== 'Generated image' ? current.alt : 'Click image to inspect'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {onInsertToPage && (
                <button
                  type="button"
                  onClick={() => onInsertToPage(`![${current.alt || 'Generated image'}](${current.url})`)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <FilePlus2 size={11} />
                  <span>Insert</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => triggerImageDownload(current.url, current.alt)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--text)] text-[var(--bg)] hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <Download size={11} />
                <span>Download</span>
              </button>
            </div>
          </div>
        </div>

        {/* Multi-image thumbnail switcher */}
        {images.length > 1 && (
          <div className="flex items-center gap-2 px-3 py-2 border-t border-[var(--border)]/60 overflow-x-auto">
            {images.map((img, i) => {
              const active = i === safeIndex;
              return (
                <button
                  key={`${img.url}-${i}`}
                  type="button"
                  onClick={() => setActiveIndex(i)}
                  className={`relative w-12 h-12 rounded-lg overflow-hidden border transition-all cursor-pointer shrink-0 ${
                    active
                      ? 'border-[var(--text)] ring-2 ring-[var(--text)]/20'
                      : 'border-[var(--border)] opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img.url} alt={img.alt || `Option ${i + 1}`} className="w-full h-full object-cover" />
                </button>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* Lightbox Portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isLightboxOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setIsLightboxOpen(false)}
                className="fixed inset-0 z-[9999] bg-black/80 flex items-center justify-center p-6"
              >
                <motion.div
                  initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative max-w-[90vw] max-h-[88vh] rounded-2xl overflow-hidden bg-[#141414] border border-white/10 shadow-2xl flex flex-col"
                >
                  <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-white/10 text-white/90">
                    <span className="text-xs font-medium truncate">
                      {current.alt || modelLabel || 'Generated Image'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => triggerImageDownload(current.url, current.alt)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-black text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        <Download size={12} />
                        <span>Download</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsLightboxOpen(false)}
                        aria-label="Close preview"
                        className="p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                  <img
                    src={current.url}
                    alt={current.alt || 'Generated image'}
                    className="max-w-[90vw] max-h-[80vh] object-contain"
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
});

export default GeneratedImageShowcase;
