import React from 'react';
import { ArrowDown } from 'lucide-react';

interface ScrollToLatestButtonProps {
  visible: boolean;
  onClick: () => void;
}

/**
 * Minimal, compact down-arrow button anchored above the prompt composer
 * when the user scrolls away from the latest message.
 */
const ScrollToLatestButton = React.memo(function ScrollToLatestButton({
  visible,
  onClick,
}: ScrollToLatestButtonProps) {
  if (!visible) return null;

  return (
    <div className="absolute -top-10 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
      <button
        type="button"
        onClick={onClick}
        className="noska-scroll-btn pointer-events-auto w-8 h-8 rounded-full flex items-center justify-center
          bg-white/95 dark:bg-[#1c1c20]/95 backdrop-blur-md
          border border-[#e8e4db] dark:border-white/15
          shadow-[0_4px_14px_rgba(0,0,0,0.08)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.3)]
          text-[var(--text-secondary)] hover:text-[var(--text)] hover:border-[var(--accent)]/40
          transition-all cursor-pointer select-none"
        aria-label="Scroll to latest message"
        title="Scroll to bottom"
      >
        <ArrowDown size={15} />
      </button>
    </div>
  );
});

export default ScrollToLatestButton;
