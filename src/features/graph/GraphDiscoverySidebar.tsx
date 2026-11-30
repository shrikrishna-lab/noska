import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Filter,
  Tag,
  Link2,
  ChevronRight,
  ChevronLeft,
  Eye,
  Hand,
  MousePointer,
  Sparkles,
  Layers,
  Compass
} from "lucide-react";

interface GraphDiscoverySidebarProps {
  pages: any[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
  linkFilters: { hierarchy: boolean; tag: boolean; mention: boolean };
  onLinkFilterChange: (filters: { hierarchy: boolean; tag: boolean; mention: boolean }) => void;
  onSelectNode: (pageId: string) => void;
  activeId?: string | null;
  totalLinksCount: number;
}

export default function GraphDiscoverySidebar({
  pages,
  searchQuery,
  onSearchChange,
  selectedTag,
  onSelectTag,
  linkFilters,
  onLinkFilterChange,
  onSelectNode,
  activeId,
  totalLinksCount
}: GraphDiscoverySidebarProps) {
  const [isOpen, setIsOpen] = useState(true);

  const visiblePages = (pages || []).filter((p) => !p.trashed);

  // Compute tag frequencies
  const tagCounts: Record<string, number> = {};
  visiblePages.forEach((p) => {
    (p.tags || []).forEach((t: string) => {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    });
  });

  const sortedTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]);

  const nodeCountText = visiblePages.length === 1 ? "1 node" : `${visiblePages.length} nodes`;
  const linkCountText = totalLinksCount === 1 ? "1 link" : `${totalLinksCount} links`;

  return (
    <div className="absolute top-15 right-4 z-40 pointer-events-none select-none flex items-start gap-2">
      {/* Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title={isOpen ? "Collapse discovery panel" : "Expand discovery panel"}
        aria-label={isOpen ? "Collapse discovery panel" : "Expand discovery panel"}
        className="pointer-events-auto mt-1 w-7.5 h-7.5 rounded-full bg-background/85 backdrop-blur-xl border border-border/60 shadow-[0_4px_14px_rgba(0,0,0,0.07)] flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <motion.div animate={{ rotate: isOpen ? 0 : 180 }} transition={{ duration: 0.15 }}>
          <ChevronRight size={13} strokeWidth={2.2} />
        </motion.div>
      </button>

      {/* Floating Panel — bounded so it never overlaps GraphMiniMap at bottom-right */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, x: 16, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="pointer-events-auto w-68 max-h-[calc(100vh-256px)] overflow-y-auto scrollbar-thin rounded-2xl bg-background/90 backdrop-blur-xl border border-border/60 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.14)] dark:shadow-[0_18px_46px_-10px_rgba(0,0,0,0.5)] p-3.5 flex flex-col gap-3 text-foreground"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border/50">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/25 flex items-center justify-center">
                  <Compass size={13} strokeWidth={2.2} />
                </div>
                <span className="text-xs font-semibold tracking-tight">Discovery</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[10px] tabular-nums px-1.5 py-0.5 rounded-md bg-muted/80 text-muted-foreground border border-border/50">
                  {nodeCountText}
                </span>
                <span className="text-[10px] tabular-nums px-1.5 py-0.5 rounded-md bg-muted/80 text-muted-foreground border border-border/50">
                  {linkCountText}
                </span>
              </div>
            </div>

            {/* Search */}
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search nodes..."
                className="w-full text-xs rounded-xl bg-muted/60 border border-border/50 pl-7 pr-6 py-1.5 outline-none text-foreground focus-visible:ring-2 focus-visible:ring-ring placeholder:text-muted-foreground"
              />
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground hover:text-foreground px-1 cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Category Filters */}
            <div>
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground pb-1.5">
                <span className="flex items-center gap-1">
                  <Filter size={10} /> Categories
                </span>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={() => onSelectTag(null)}
                    className="text-sky-600 dark:text-sky-400 hover:underline cursor-pointer lowercase font-medium"
                  >
                    clear
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto scrollbar-thin pr-0.5">
                <button
                  type="button"
                  onClick={() => onSelectTag(null)}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-medium tabular-nums transition-colors cursor-pointer ${
                    !selectedTag
                      ? "bg-foreground text-background shadow-2xs"
                      : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  All ({visiblePages.length})
                </button>
                {sortedTags.map(([tag, count]) => {
                  const isSel = selectedTag === tag;
                  return (
                    <button
                      type="button"
                      key={tag}
                      onClick={() => onSelectTag(isSel ? null : tag)}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${
                        isSel
                          ? "bg-sky-600 text-white shadow-2xs"
                          : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Tag size={9} className={isSel ? "text-white" : "text-muted-foreground"} />
                      <span>{tag}</span>
                      <span className="text-[9.5px] opacity-75 tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Relationship Filters */}
            <div className="pt-2 border-t border-border/50">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground pb-1.5 flex items-center gap-1">
                <Eye size={10} /> Connections
              </div>

              <div className="flex flex-col gap-1">
                {(
                  [
                    { key: "hierarchy", label: "Parent Hierarchy", dotClass: "bg-amber-500" },
                    { key: "mention", label: "Mentions & Links", dotClass: "bg-sky-500" },
                    { key: "tag", label: "Shared Tags", dotClass: "bg-emerald-500" },
                  ] as const
                ).map((item) => {
                  const enabled = linkFilters[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onLinkFilterChange({ ...linkFilters, [item.key]: !enabled })}
                      className={`flex items-center justify-between px-2 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                        enabled
                          ? "bg-muted/70 text-foreground"
                          : "bg-transparent text-muted-foreground hover:bg-muted/40"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${item.dotClass} ${enabled ? "opacity-100" : "opacity-35"}`} />
                        <span>{item.label}</span>
                      </span>
                      <span
                        className={`w-6 h-3.5 rounded-full p-0.5 transition-colors flex items-center ${
                          enabled ? "bg-foreground justify-end" : "bg-muted-foreground/30 justify-start"
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-background shadow-2xs" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
