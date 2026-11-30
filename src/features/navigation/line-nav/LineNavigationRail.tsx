import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { Text } from "@astryxdesign/core/Text";
import { Icon } from "@astryxdesign/core/Icon";
import type { NavigationTreeItem, LineNavigationRailProps, PagePreviewModel } from "./types";
import { buildNavigationTree, generatePagePreview } from "./previewExtractor";
import { PagePreviewCard } from "./PagePreviewCard";
import {
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Code2,
  Lightbulb,
  CheckSquare,
  Database,
  Sparkles,
  Crown,
  AlignLeft,
} from "lucide-react";

function renderItemMicroBadge(item: NavigationTreeItem) {
  if (item.type === "heading") {
    const levelLabel = item.depth === 1 ? "H1" : item.depth === 2 ? "H2" : "H3";
    return (
      <Text type="code" size="2xs" color="secondary" hasTabularNumbers>
        {levelLabel}
      </Text>
    );
  }
  if (item.type === "code") return <Icon icon={Code2} size="xsm" color="secondary" />;
  if (item.type === "callout") return <Icon icon={Lightbulb} size="xsm" color="warning" />;
  if (item.type === "task") return <Icon icon={CheckSquare} size="xsm" color="secondary" />;
  if (item.type === "database") return <Icon icon={Database} size="xsm" color="secondary" />;
  if (item.type === "ai") return <Icon icon={Sparkles} size="xsm" color="accent" />;
  if (item.isContentSection) return <Icon icon={AlignLeft} size="xsm" color="secondary" />;
  return null;
}

export function LineNavigationRail({
  pages,
  activeId,
  appView = "page",
  onSelectPage,
  className = "",
  position = "left",
  sidebarOpen,
  offsetX,
}: LineNavigationRailProps) {
  const shouldReduceMotion = useReducedMotion();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeViewportBlockId, setActiveViewportBlockId] = useState<string | null>(null);
  const [anchorPos, setAnchorPos] = useState<{ top: number; left: number; right: number; height: number } | null>(null);
  const [activePreview, setActivePreview] = useState<PagePreviewModel | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const [scrollState, setScrollState] = useState<{ canScrollUp: boolean; canScrollDown: boolean }>({
    canScrollUp: false,
    canScrollDown: false,
  });

  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const railRef = useRef<HTMLElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const activePage = useMemo(() => {
    return pages.find((p) => p.id === activeId) || null;
  }, [pages, activeId]);

  const navigationTree = useMemo(() => {
    return buildNavigationTree(pages, activeId);
  }, [pages, activeId]);

  const flattenedItems = useMemo(() => {
    const list: NavigationTreeItem[] = [];
    const traverse = (item: NavigationTreeItem) => {
      list.push(item);
      if (item.children?.length) {
        item.children.forEach(traverse);
      }
    };
    navigationTree.forEach(traverse);
    return list;
  }, [navigationTree]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    };
  }, []);

  // Live viewport section locator via IntersectionObserver
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || typeof document === "undefined") return;
    const blockIds = flattenedItems.map((i) => i.blockId).filter(Boolean) as string[];
    if (blockIds.length === 0) return;

    const visibleRatios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.getAttribute("data-block-id") || entry.target.id;
          if (!id) continue;
          if (entry.isIntersecting) {
            visibleRatios.set(id, entry.intersectionRatio);
          } else {
            visibleRatios.delete(id);
          }
        }
        // Pick first visible block matching document order
        const firstVisible = blockIds.find((id) => visibleRatios.has(id));
        if (firstVisible) {
          setActiveViewportBlockId(firstVisible);
        }
      },
      { rootMargin: "-15% 0px -65% 0px", threshold: [0, 0.25, 0.5] },
    );

    const observedNodes: Element[] = [];
    for (const id of blockIds) {
      const el = document.querySelector(`[data-block-id="${id}"]`) || document.getElementById(id);
      if (el) {
        observer.observe(el);
        observedNodes.push(el);
      }
    }

    return () => {
      observedNodes.forEach((n) => observer.unobserve(n));
      observer.disconnect();
    };
  }, [flattenedItems]);

  // Keep active viewport tick visible inside the compact scrollable rail when user scrolls the document
  useEffect(() => {
    if (!activeViewportBlockId || hoveredId) return;
    const idx = flattenedItems.findIndex((i) => i.blockId === activeViewportBlockId);
    if (idx === -1) return;
    const rowEl = rowRefs.current.get(idx);
    if (rowEl) {
      rowEl.scrollIntoView({ block: "nearest", behavior: shouldReduceMotion ? "auto" : "smooth" });
    }
  }, [activeViewportBlockId, flattenedItems, hoveredId, shouldReduceMotion]);

  const updateScrollState = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const canScrollUp = el.scrollTop > 4;
    const canScrollDown = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
    setScrollState((prev) =>
      prev.canScrollUp === canScrollUp && prev.canScrollDown === canScrollDown
        ? prev
        : { canScrollUp, canScrollDown },
    );
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(updateScrollState);
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return () => cancelAnimationFrame(raf);
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [flattenedItems, updateScrollState]);

  const scrollRailBy = useCallback(
    (delta: number) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      el.scrollBy({ top: delta, behavior: shouldReduceMotion ? "auto" : "smooth" });
    },
    [shouldReduceMotion],
  );

  const computeAnchorFromElement = useCallback((element: HTMLElement) => {
    const lineEl = element.querySelector<HTMLElement>('[data-line-indicator="true"]') || element;
    const lineRect = lineEl.getBoundingClientRect();
    const railRect = railRef.current?.getBoundingClientRect();
    return {
      top: lineRect.top,
      left: railRect ? railRect.left : lineRect.left,
      right: railRect ? railRect.right : lineRect.right + 10,
      height: lineRect.height,
    };
  }, []);

  const openPreviewForItem = useCallback(
    (item: NavigationTreeItem, element: HTMLElement) => {
      setAnchorPos(computeAnchorFromElement(element));
      if (item.isContentSection && item.rawBlock && item.rawPage) {
        setActivePreview(generatePagePreview(item.rawPage, pages, item.rawBlock));
      } else if (item.rawPage) {
        setActivePreview(generatePagePreview(item.rawPage, pages));
      }
    },
    [computeAnchorFromElement, pages],
  );

  const handleItemHover = useCallback(
    (item: NavigationTreeItem, element: HTMLElement) => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);

      setHoveredId(item.id);
      setAnchorPos(computeAnchorFromElement(element));

      hoverTimeoutRef.current = setTimeout(() => {
        openPreviewForItem(item, element);
      }, 90);
    },
    [computeAnchorFromElement, openPreviewForItem],
  );

  const handleItemLeave = useCallback(() => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);

    closeTimeoutRef.current = setTimeout(() => {
      setHoveredId(null);
      setActivePreview(null);
      setAnchorPos(null);
    }, 180);
  }, []);

  const handleCardMouseEnter = useCallback(() => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
  }, []);

  const handleCardMouseLeave = useCallback(() => {
    handleItemLeave();
  }, [handleItemLeave]);

  const handleItemClick = useCallback(
    (item: NavigationTreeItem) => {
      if (item.isContentSection && item.blockId) {
        setActiveViewportBlockId(item.blockId);
        const el =
          document.querySelector(`[data-block-id="${item.blockId}"]`) || document.getElementById(item.blockId);
        if (el) {
          el.scrollIntoView({ behavior: shouldReduceMotion ? "auto" : "smooth", block: "center" });
        }
      } else {
        onSelectPage(item.id);
      }
      setHoveredId(null);
      setActivePreview(null);
    },
    [onSelectPage, shouldReduceMotion],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (flattenedItems.length === 0) return;

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const delta = e.key === "ArrowDown" ? 1 : -1;
        setFocusedIndex((prev) => {
          const next = (prev + delta + flattenedItems.length) % flattenedItems.length;
          const item = flattenedItems[next];
          const el = rowRefs.current.get(next);
          if (item && el) {
            setHoveredId(item.id);
            openPreviewForItem(item, el);
          }
          return next;
        });
      } else if (e.key === "Enter" && focusedIndex >= 0) {
        e.preventDefault();
        const item = flattenedItems[focusedIndex];
        if (item) handleItemClick(item);
      } else if (e.key === "Escape") {
        setHoveredId(null);
        setActivePreview(null);
        setFocusedIndex(-1);
        setAnchorPos(null);
      }
    },
    [flattenedItems, focusedIndex, handleItemClick, openPreviewForItem],
  );

  const isEligibleView = appView === "page";
  if (!isEligibleView || navigationTree.length === 0) return null;

  const posX =
    offsetX !== undefined
      ? offsetX
      : sidebarOpen !== undefined
        ? sidebarOpen
          ? 276
          : 72
        : position === "left"
          ? 16
          : undefined;

  const pageBg = activePage?.pageBg;
  const isDarkCanvas = Boolean(
    (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) ||
      (pageBg &&
        (pageBg.includes("#0") ||
          pageBg.includes("#1") ||
          pageBg.includes("#2") ||
          pageBg.includes("rgb(0") ||
          pageBg.includes("rgb(1") ||
          pageBg.includes("rgb(2") ||
          pageBg.includes("black"))),
  );

  const activeTickIndex = useMemo(() => {
    if (hoveredId) {
      const idx = flattenedItems.findIndex((i) => i.id === hoveredId);
      if (idx !== -1) return idx;
    }
    if (focusedIndex !== -1) return focusedIndex;
    return -1;
  }, [flattenedItems, hoveredId, focusedIndex]);

  const scrollMaskClass =
    scrollState.canScrollUp && scrollState.canScrollDown
      ? "[mask-image:linear-gradient(to_bottom,transparent,black_20px,black_calc(100%-20px),transparent)]"
      : scrollState.canScrollDown
        ? "[mask-image:linear-gradient(to_bottom,black_0%,black_calc(100%-22px),transparent)]"
        : scrollState.canScrollUp
          ? "[mask-image:linear-gradient(to_bottom,transparent,black_22px,black_100%)]"
          : "";

  return (
    <motion.nav
      ref={railRef}
      role="navigation"
      aria-label="Document Outline & Section Navigation"
      onKeyDown={handleKeyDown}
      tabIndex={0}
      animate={{
        left: posX,
        right: position === "right" ? 16 : undefined,
      }}
      transition={shouldReduceMotion ? { duration: 0.01 } : { type: "spring", stiffness: 480, damping: 34 }}
      className={`fixed top-1/2 -translate-y-1/2 w-[44px] z-40 select-none flex flex-col items-center py-1 bg-transparent border-0 shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-events-auto ${className}`}
    >
      <Theme theme={neutralTheme} mode={isDarkCanvas ? "dark" : "light"}>
        {/* Top Scroll Indicator */}
        <AnimatePresence>
          {scrollState.canScrollUp && (
            <motion.button
              type="button"
              aria-label="Scroll outline up"
              onClick={() => scrollRailBy(-96)}
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 0.75, height: 18 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              whileHover={{ opacity: 1 }}
              transition={{ duration: 0.14 }}
              className="flex w-full items-center justify-center cursor-pointer text-muted-foreground hover:text-foreground focus-visible:outline-none"
            >
              <Icon icon={ChevronUp} size="xsm" color="secondary" />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Compact Scrollable Architectural Glass Minimap */}
        <div
          ref={scrollContainerRef}
          onScroll={updateScrollState}
          className={`flex flex-col items-start w-full max-h-[196px] overflow-y-auto overscroll-contain scrollbar-none px-2.5 py-1.5 ${scrollMaskClass}`}
        >
          {flattenedItems.map((item, idx) => {
            const isDirectActive = activeId === item.id;
            const isActivePage = isDirectActive && !item.isContentSection;
            const isViewportSection = Boolean(item.isContentSection && item.blockId && item.blockId === activeViewportBlockId);
            const isHovered = hoveredId === item.id;
            const isFocused = focusedIndex === idx;
            const isChild = item.depth > 0;
            const isContent = item.isContentSection;
            const isHighlighted = isHovered || isFocused || isViewportSection || isActivePage;

            // Magnetic proximity wave around hovered/focused tick
            const proximityDist = activeTickIndex !== -1 ? Math.abs(idx - activeTickIndex) : -1;
            const proximityBoost = proximityDist === 1 ? 4 : proximityDist === 2 ? 2 : 0;

            // Clear structural hierarchy between root, headings, and body blocks
            let tickWidth = 8;
            let tickHeightClass = "h-[2px]";
            let tickToneClass = "bg-muted-foreground/35";

            if (!isContent) {
              tickWidth = isHovered || isFocused ? 22 : 18;
              tickHeightClass = "h-[2.5px]";
              tickToneClass = item.isParentPage
                ? "bg-amber-500 dark:bg-amber-400"
                : isActivePage || isHovered || isFocused
                  ? "bg-foreground"
                  : "bg-muted-foreground/60";
            } else if (item.type === "heading") {
              tickWidth = (isHovered || isFocused || isViewportSection ? 18 : item.depth === 1 ? 14 : item.depth === 2 ? 12 : 10) + proximityBoost;
              tickHeightClass = item.depth === 1 ? "h-[2.5px]" : "h-[2px]";
              tickToneClass = isHovered || isFocused || isViewportSection
                ? "bg-sky-500 dark:bg-sky-400"
                : "bg-muted-foreground/65";
            } else {
              tickWidth = (isHovered || isFocused || isViewportSection ? 14 : 7) + proximityBoost;
              tickToneClass = isHovered || isFocused || isViewportSection
                ? "bg-sky-500 dark:bg-sky-400"
                : "bg-muted-foreground/35";
            }

            const tickOpacity = isHighlighted || item.isParentPage
              ? 1
              : proximityDist === 1
                ? 0.85
                : proximityDist === 2
                  ? 0.68
                  : item.type === "heading"
                    ? 0.76
                    : 0.42;

            // Compact row height: tighter for body blocks, slightly taller for headings/pages
            const rowHeightClass = !isContent || item.type === "heading" ? "h-[12px]" : "h-[9px]";
            const showActiveDot = (isHovered || isFocused || (isViewportSection && activeTickIndex === -1)) && isContent;

            // Keep capsule width steady; floating PagePreviewCard handles rich titles/details cleanly beside the rail
            const showInlineLabel = false;

            return (
              <button
                key={item.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(idx, el);
                  else rowRefs.current.delete(idx);
                }}
                type="button"
                onClick={() => handleItemClick(item)}
                onMouseEnter={(e) => handleItemHover(item, e.currentTarget)}
                onMouseLeave={handleItemLeave}
                aria-current={isActivePage ? "page" : isViewportSection ? "location" : undefined}
                className={`group relative flex items-center ${rowHeightClass} cursor-pointer gap-1.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isChild ? (item.depth === 1 ? "ml-1" : "ml-2") : ""
                }`}
              >
                {/* Structural Tick Indicator */}
                <motion.span
                  layout={!shouldReduceMotion}
                  data-line-indicator="true"
                  animate={{
                    width: tickWidth,
                    opacity: tickOpacity,
                  }}
                  transition={shouldReduceMotion ? { duration: 0.01 } : { type: "spring", stiffness: 600, damping: 34, mass: 0.45 }}
                  className={`block shrink-0 rounded-full ${tickHeightClass} ${tickToneClass}`}
                />

                {/* Shared-element Active Section Dot */}
                {showActiveDot && (
                  <motion.span
                    layoutId={shouldReduceMotion ? undefined : "line-nav-active-dot"}
                    transition={{ type: "spring", stiffness: 620, damping: 34 }}
                    className="block size-1 rounded-full bg-sky-500 dark:bg-sky-400 shrink-0"
                  />
                )}

                {/* Compact Label */}
                <AnimatePresence>
                  {showInlineLabel && (
                    <motion.span
                      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: -4 }}
                      transition={{ duration: 0.11, ease: [0.16, 1, 0.3, 1] }}
                      className="inline-flex items-center gap-1 whitespace-nowrap pointer-events-none max-w-[165px]"
                    >
                      {renderItemMicroBadge(item)}
                      <Text
                        type="supporting"
                        size="xsm"
                        color={isActivePage || item.isParentPage || isHighlighted ? "primary" : "secondary"}
                        weight={isActivePage || item.isParentPage ? "semibold" : isHighlighted ? "medium" : "normal"}
                        maxLines={1}
                        hasTruncateTooltip={false}
                        textWrap="nowrap"
                      >
                        {item.title}
                      </Text>
                      {item.isParentPage && !isContent && (
                        <Icon icon={Crown} size="xsm" color="warning" />
                      )}
                      {item.children.length > 0 && !isChild && (
                        <Icon icon={ChevronRight} size="xsm" color="secondary" />
                      )}
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            );
          })}
        </div>

        {/* Bottom Scroll Indicator */}
        <AnimatePresence>
          {scrollState.canScrollDown && (
            <motion.button
              type="button"
              aria-label="Scroll outline down"
              onClick={() => scrollRailBy(96)}
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 0.75, height: 18 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              whileHover={{ opacity: 1 }}
              transition={{ duration: 0.14 }}
              className="flex w-full items-center justify-center cursor-pointer text-muted-foreground hover:text-foreground focus-visible:outline-none"
            >
              <Icon icon={ChevronDown} size="xsm" color="secondary" />
            </motion.button>
          )}
        </AnimatePresence>
      </Theme>

      {/* Hover / Keyboard Preview Card */}
      <AnimatePresence>
        {activePreview && anchorPos && (
          <PagePreviewCard
            preview={activePreview}
            anchorPosition={anchorPos}
            side={position}
            pageTexture={activePage?.pageTexture}
            pageBg={activePage?.pageBg}
            onSelectPage={(pageId) => {
              onSelectPage(pageId);
              setHoveredId(null);
              setActivePreview(null);
            }}
            onJumpToBlock={(blockId) => {
              setActiveViewportBlockId(blockId);
              const el =
                document.querySelector(`[data-block-id="${blockId}"]`) || document.getElementById(blockId);
              if (el) el.scrollIntoView({ behavior: shouldReduceMotion ? "auto" : "smooth", block: "center" });
              setHoveredId(null);
              setActivePreview(null);
            }}
            onMouseEnter={handleCardMouseEnter}
            onMouseLeave={handleCardMouseLeave}
          />
        )}
      </AnimatePresence>
    </motion.nav>
  );
}

export default LineNavigationRail;
