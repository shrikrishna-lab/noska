import React from "react";
import { createRoot } from "react-dom/client";
import "./widget-tokens.css";
import WidgetShell from "./WidgetShell";

// Apply saved theme immediately so widget windows never flash the wrong theme
try {
  const saved = localStorage.getItem("theme");
  const isDark = saved === "dark" || (saved === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.classList.toggle("light", !isDark);
} catch {
  // ignore
}

interface WidgetBoundaryState {
  error: Error | null;
}

class WidgetShellErrorBoundary extends React.Component<
  { children: React.ReactNode },
  WidgetBoundaryState
> {
  state: WidgetBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): WidgetBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-center text-xs text-[var(--text)]">
          <p className="font-semibold">Widget could not render</p>
          <p className="max-w-[240px] text-[11px] text-[var(--text-secondary)]">
            {this.state.error.message || "Unexpected rendering error."}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-1 rounded-lg border border-[var(--border)] px-3 py-1 text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById("widget-root")!).render(
  <React.StrictMode>
    <WidgetShellErrorBoundary>
      <WidgetShell />
    </WidgetShellErrorBoundary>
  </React.StrictMode>,
);
