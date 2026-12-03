/**
 * WidgetPicker — "Add widget" dialog: the registry filtered by server
 * availability, grouped by category tabs, with search, URL smart detection, and 1-click additions.
 */
import React, { useMemo, useState } from "react";
import { Check, LayoutGrid, Plus, Search, Sparkles, Link as LinkIcon, Compass } from "lucide-react";
import { Modal, ModalHeader } from "../../../components/ui";
import { useWidgetEngine } from "../engine";
import { getAllWidgetDefinitions, WIDGET_CATEGORIES } from "../registry";
import { SmartPreviewResolver } from "../providers/smartPreview";
import type { WidgetCategory, WidgetDefinition } from "../types";

const CATEGORY_LABELS: Record<string, string> = {
  all: "All Widgets",
  productivity: "Productivity",
  gamified: "Gamified",
  ai: "AI & Neural",
  analytics: "Analytics & KPI",
  project: "Projects",
  integrations: "Connected",
  workspace: "Workspace",
  automation: "Automation",
  notifications: "Notifications",
  system: "System & Ambient",
  embed: "Web Embed",
};

export function WidgetPicker({
  open,
  onClose,
  onOpenAIDashboard,
  onOpenCustomBuilder,
}: {
  open: boolean;
  onClose: () => void;
  onOpenAIDashboard?: () => void;
  onOpenCustomBuilder?: () => void;
}) {
  const { layout, addWidget, isAvailable, isBeta } = useWidgetEngine();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [smartPreview, setSmartPreview] = useState<ReturnType<typeof SmartPreviewResolver.resolve> | null>(null);

  const present = useMemo(() => new Set(layout.widgets.map((w) => w.widgetId)), [layout.widgets]);

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setUrlInput(val);
    if (val.trim().startsWith("http://") || val.trim().startsWith("https://")) {
      const resolved = SmartPreviewResolver.resolve(val.trim());
      setSmartPreview(resolved);
    } else {
      setSmartPreview(null);
    }
  };

  const handleAddSmartUrl = () => {
    if (!smartPreview) return;
    if (smartPreview.suggestedWidgetId) {
      addWidget(smartPreview.suggestedWidgetId);
    } else {
      addWidget("external-embed");
    }
    onClose();
  };

  const filteredDefs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = getAllWidgetDefinitions();

    return all.filter((def) => {
      if (selectedCategory !== "all" && def.category !== selectedCategory) return false;
      if (!isAvailable(def.id)) return false;
      if (q && !`${def.name} ${def.description} ${def.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [selectedCategory, query, isAvailable]);

  if (!open) return null;

  return (
    <Modal onClose={onClose} wide>
      <div className="w-full max-w-[700px] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--panel)] shadow-2xl font-sans">
        <ModalHeader icon={LayoutGrid} title="Add a Widget to Dashboard" onClose={onClose} />

        {/* Quick Actions & Search */}
        <div className="px-5 pt-3 pb-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {onOpenCustomBuilder && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCustomBuilder();
                }}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="grid size-7 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--panel)] text-[var(--text)]">
                    <Plus size={14} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text)]">Create Custom Widget</p>
                    <p className="truncate text-[10.5px] text-[var(--muted)]">Live data source &amp; filters</p>
                  </div>
                </div>
                <span className="ml-2 shrink-0 text-[11px] font-semibold text-[var(--muted)]">Build</span>
              </button>
            )}

            {onOpenAIDashboard && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAIDashboard();
                }}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--text)] text-[var(--bg)] shadow-2xs">
                    <Sparkles size={13} />
                  </div>
                  <div className="min-w-0">
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                      <span className="truncate">Generate AI Dashboard</span>
                    </h4>
                    <p className="truncate text-[10.5px] text-[var(--muted)]">
                      Describe your project to arrange widgets
                    </p>
                  </div>
                </div>
                <span className="ml-2 shrink-0 text-[11px] font-semibold text-[var(--text)] group-hover:translate-x-0.5 transition-transform">
                  Generate
                </span>
              </button>
            )}
          </div>

          {/* Search Bar & Smart URL Input */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 min-w-0">
              <Search size={14} className="text-[var(--muted)] shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search widgets…"
                className="w-full min-w-0 bg-transparent text-xs text-[var(--text)] outline-none placeholder:text-[var(--muted)]"
              />
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 min-w-0">
              <LinkIcon size={14} className="text-[var(--muted)] shrink-0" />
              <input
                value={urlInput}
                onChange={handleUrlChange}
                placeholder="Paste URL (GitHub, Figma, Drive)…"
                className="w-full min-w-0 bg-transparent text-xs text-[var(--text)] outline-none placeholder:text-[var(--muted)]"
              />
              {smartPreview && (
                <button
                  type="button"
                  onClick={handleAddSmartUrl}
                  className="px-2 py-0.5 rounded-md bg-[var(--text)] text-[var(--bg)] text-[10.5px] font-semibold shrink-0 transition cursor-pointer"
                >
                  Add {smartPreview.suggestedRepresentation === "native_widget" ? "Widget" : "Embed"}
                </button>
              )}
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {["all", ...WIDGET_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === cat
                    ? "bg-[var(--text)] text-[var(--bg)] shadow-2xs"
                    : "bg-black/[0.03] dark:bg-white/[0.04] text-[var(--muted)] hover:text-[var(--text)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                }`}
              >
                {CATEGORY_LABELS[cat] ?? cat}
              </button>
            ))}
          </div>
        </div>

        {/* Widgets Grid */}
        <div className="max-h-[380px] overflow-y-auto px-5 pb-5 pt-1 scrollbar-thin">
          {filteredDefs.length === 0 ? (
            <p className="py-12 text-center text-xs text-[var(--muted)]">
              {query ? `No widgets found matching "${query}".` : "No widgets available in this category."}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredDefs.map((def) => {
                const added = present.has(def.id);
                return (
                  <button
                    key={def.id}
                    type="button"
                    disabled={added}
                    onClick={() => {
                      addWidget(def.id);
                      onClose();
                    }}
                    className={`group relative rounded-xl border p-3.5 text-left transition-all ${
                      added
                        ? "cursor-default border-[var(--border)] bg-[var(--surface)] opacity-60"
                        : "cursor-pointer border-[var(--border)] bg-[var(--panel)] hover:border-[var(--text)]/40 hover:shadow-md active:scale-[0.99]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[var(--text)]">{def.name}</span>
                      {added ? (
                        <span className="flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          <Check size={11} /> Added
                        </span>
                      ) : (
                        <Plus size={13} className="text-[var(--muted)] shrink-0 transition-colors group-hover:text-[var(--text)]" />
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[var(--muted)]">{def.description}</p>
                    <div className="mt-2.5 flex items-center gap-1.5">
                      <span className="rounded-md bg-black/[0.04] dark:bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)]">
                        {CATEGORY_LABELS[def.category] ?? def.category}
                      </span>
                      {def.widgetClass && def.widgetClass !== "native" && (
                        <span className="rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300 px-2 py-0.5 text-[10px] font-medium">
                          {def.widgetClass.replace("_", " ")}
                        </span>
                      )}
                      {isBeta(def.id) && (
                        <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          Beta
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

