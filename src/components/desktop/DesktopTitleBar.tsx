import { useEffect, useState, useCallback } from "react";
import { Minus, Square, Copy, X, PanelLeft } from "lucide-react";
import { isDesktop, isMobile, getPlatform } from "@/platform";

export function DesktopTitleBar() {
  const [isMaximized, setIsMaximized] = useState(false);
  const platform = getPlatform();

  useEffect(() => {
    if (!isDesktop() || isMobile()) return;

    let unlistenResize: (() => void) | undefined;

    const setupWindow = async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const appWindow = getCurrentWindow();
        const max = await appWindow.isMaximized();
        setIsMaximized(max);

        unlistenResize = await appWindow.onResized(async () => {
          try {
            const isMax = await appWindow.isMaximized();
            setIsMaximized(isMax);
          } catch {
            // ignore in mock environments
          }
        });
      } catch {
        // quiet fail if window API is not available
      }
    };

    setupWindow();

    return () => {
      if (unlistenResize) unlistenResize();
    };
  }, []);

  const handleMinimize = useCallback(async () => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().minimize();
    } catch (err) {
      console.error("Failed to minimize window:", err);
    }
  }, []);

  const handleToggleMaximize = useCallback(async () => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const appWindow = getCurrentWindow();
      await appWindow.toggleMaximize();
      setIsMaximized(await appWindow.isMaximized());
    } catch (err) {
      console.error("Failed to toggle maximize window:", err);
    }
  }, []);

  const handleClose = useCallback(async () => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().close();
    } catch (err) {
      console.error("Failed to close window:", err);
    }
  }, []);

  const handleToggleSidebar = useCallback(() => {
    window.dispatchEvent(new CustomEvent("noska:toggle-sidebar"));
  }, []);

  if (!isDesktop() || isMobile()) return null;

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={handleToggleMaximize}
      className="sticky top-0 z-[99999] flex h-9 w-full select-none items-center justify-between bg-[var(--bg)] px-3 text-[var(--text)] transition-colors"
    >
      {/* Left: Noska logo + name + sidebar toggle */}
      <div className="flex items-center gap-2">
        <div
          data-tauri-drag-region
          className="flex items-center gap-2 pr-1"
        >
          <img
            src="/logo-256.webp"
            alt="Noska"
            className="size-4 object-contain pointer-events-none"
            onError={(e) => {
              (e.target as HTMLElement).style.display = "none";
            }}
          />
          <span className="text-[13px] font-semibold tracking-tight text-[var(--text)] pointer-events-none">
            Noska
          </span>
        </div>

        <button
          type="button"
          onClick={handleToggleSidebar}
          aria-label="Toggle sidebar"
          title="Toggle sidebar (Ctrl+\)"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)] transition-colors cursor-pointer"
        >
          <PanelLeft className="size-4 stroke-[1.75]" />
        </button>
      </div>

      {/* Middle: Expanded Draggable Region */}
      <div
        data-tauri-drag-region
        className="flex-1 h-full cursor-default"
      />

      {/* Right: Window Controls only (Minimize, Maximize/Full screen, Close) */}
      {platform !== "macos" && (
        <div className="flex items-center gap-0.5 -mr-1">
          <button
            type="button"
            aria-label="Minimize"
            title="Minimize"
            onClick={handleMinimize}
            className="flex h-7 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <Minus className="size-3.5 stroke-[1.75]" />
          </button>

          <button
            type="button"
            aria-label={isMaximized ? "Restore" : "Maximize"}
            title={isMaximized ? "Restore" : "Full screen"}
            onClick={handleToggleMaximize}
            className="flex h-7 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            {isMaximized ? (
              <Copy className="size-3 stroke-[1.75]" />
            ) : (
              <Square className="size-3 stroke-[1.75]" />
            )}
          </button>

          <button
            type="button"
            aria-label="Close"
            title="Close"
            onClick={handleClose}
            className="flex h-7 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-white hover:bg-[#E5484D] transition-colors cursor-pointer"
          >
            <X className="size-3.5 stroke-[1.75]" />
          </button>
        </div>
      )}
    </header>
  );
}

export default DesktopTitleBar;
