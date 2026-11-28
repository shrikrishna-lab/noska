import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/**
 * Unlocks `document.body.style.pointerEvents` when a floating modal opens
 * (e.g. when triggered from a Radix DropdownMenu/ContextMenu whose dismiss
 * cycle temporarily sets `pointer-events: none` on `body`) and registers
 * an Escape key listener to close the modal.
 */
export function useFloatingModalGuard(open: boolean, onClose?: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || typeof document === "undefined") return;

    const clearBodyLock = () => {
      if (document.body.style.pointerEvents === "none") {
        document.body.style.pointerEvents = "";
      }
    };

    clearBodyLock();
    const raf = window.requestAnimationFrame(clearBodyLock);
    const timer = window.setTimeout(clearBodyLock, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onCloseRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      clearBodyLock();
    };
  }, [open]);
}

interface FloatingPortalProps {
  children: React.ReactNode;
  open?: boolean;
  onClose?: () => void;
}

export function FloatingPortal({ children, open = true, onClose }: FloatingPortalProps) {
  useFloatingModalGuard(open, onClose);
  if (!open || typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
