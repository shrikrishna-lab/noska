import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { Card } from "@astryxdesign/core/Card";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Badge } from "@astryxdesign/core/Badge";
import { Kbd } from "@astryxdesign/core/Kbd";
import { Icon } from "@astryxdesign/core/Icon";
import { ChevronUp, ChevronDown, MessageSquare, AlignLeft } from "lucide-react";

export interface ChatOutlineMessage {
  id?: string;
  role: string;
  text?: string;
  content?: string | Array<{ type?: string; text?: string } | string>;
  rawContent?: string;
}

interface ChatOutlineItem {
  id: string;
  messageIndex: number;
  turnNumber: number;
  title: string;
  excerpt: string;
  wordCount: number;
}

interface ChatOutlineRailProps {
  messages: ChatOutlineMessage[];
}

function getMsgText(m: ChatOutlineMessage): string {
  if (typeof m.text === "string" && m.text.length > 0) return m.text;
  if (typeof m.content === "string" && m.content.length > 0) return m.content;
  if (typeof m.rawContent === "string" && m.rawContent.length > 0) return m.rawContent;
  if (Array.isArray(m.content)) {
    return m.content.map((p) => (typeof p === "string" ? p : p?.text || "")).join("");
  }
  return "";
}

function buildUserPromptItems(messages: ChatOutlineMessage[]): ChatOutlineItem[] {
  const items: ChatOutlineItem[] = [];
  let turnNumber = 0;

  messages.forEach((msg, messageIndex) => {
    if (msg.role !== "user") return;
    const raw = getMsgText(msg).trim();
    if (!raw || raw === "...") return;

    turnNumber += 1;
    const cleanPrompt = raw.replace(/^(?:📎 [^\n]+\n)+/, "").trim() || raw;
    const firstLine = cleanPrompt.split("\n")[0].trim();
    const words = cleanPrompt.split(/\s+/).filter(Boolean).length;

    items.push({
      id: `chat-prompt-${messageIndex}`,
      messageIndex,
      turnNumber,
      title: firstLine.slice(0, 72) || `Prompt ${turnNumber}`,
      excerpt: cleanPrompt.length > firstLine.length ? cleanPrompt.slice(0, 200) : "",
      wordCount: words,
    });
  });

  return items;
}

export const ChatOutlineRail = React.memo(function ChatOutlineRail({
  messages,
}: ChatOutlineRailProps) {
  const shouldReduceMotion = useReducedMotion();
  const [hoveredItem, setHoveredItem] = useState<ChatOutlineItem | null>(null);
  const [activeMsgIndex, setActiveMsgIndex] = useState<number>(-1);
  const [anchorRect, setAnchorRect] = useState<{ top: number; left: number; height: number } | null>(null);
  const [scrollState, setScrollState] = useState({ canScrollUp: false, canScrollDown: false });

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const outlineItems = useMemo(() => buildUserPromptItems(messages), [messages]);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Track visible user prompt turns in the viewport
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || typeof document === "undefined") return;
    const nodes = outlineItems
      .map((item) => document.querySelector<HTMLElement>(`[data-chat-msg-index="${item.messageIndex}"]`))
      .filter(Boolean) as HTMLElement[];
    if (nodes.length === 0) return;

    const visible = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idxAttr = entry.target.getAttribute("data-chat-msg-index");
          if (idxAttr == null) continue;
          const idx = Number(idxAttr);
          if (entry.isIntersecting) visible.set(idx, entry.intersectionRatio);
          else visible.delete(idx);
        }
        const first = Array.from(visible.keys()).sort((a, b) => a - b)[0];
        if (first !== undefined) setActiveMsgIndex(first);
      },
      { rootMargin: "-15% 0px -60% 0px", threshold: [0, 0.25, 0.5] },
    );

    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [outlineItems]);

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
  }, [outlineItems.length, updateScrollState]);

  const scrollRailBy = (delta: number) => {
    scrollContainerRef.current?.scrollBy({
      top: delta,
      behavior: shouldReduceMotion ? "auto" : "smooth",
    });
  };

  const handleJump = (item: ChatOutlineItem) => {
    const msgEl = document.querySelector<HTMLElement>(`[data-chat-msg-index="${item.messageIndex}"]`);
    if (msgEl) {
      msgEl.scrollIntoView({ behavior: shouldReduceMotion ? "auto" : "smooth", block: "center" });
    }
    setHoveredItem(null);
  };

  const handleHover = (item: ChatOutlineItem, el: HTMLElement) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    const rect = el.getBoundingClientRect();
    hoverTimerRef.current = setTimeout(() => {
      setAnchorRect({ top: rect.top, left: rect.left, height: rect.height });
      setHoveredItem(item);
    }, 60);
  };

  const handleLeave = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setHoveredItem(null);
    }, 150);
  };

  if (outlineItems.length === 0) return null;

  const hoveredIndex = hoveredItem ? outlineItems.findIndex((i) => i.id === hoveredItem.id) : -1;
  const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");

  const scrollMaskClass =
    scrollState.canScrollUp && scrollState.canScrollDown
      ? "[mask-image:linear-gradient(to_bottom,transparent,black_16px,black_calc(100%-16px),transparent)]"
      : scrollState.canScrollDown
        ? "[mask-image:linear-gradient(to_bottom,black_0%,black_calc(100%-18px),transparent)]"
        : scrollState.canScrollUp
          ? "[mask-image:linear-gradient(to_bottom,transparent,black_18px,black_100%)]"
          : "";

  const previewCard = typeof document !== "undefined" && createPortal(
    <AnimatePresence>
      {hoveredItem && anchorRect && (
        <motion.div
          key={hoveredItem.id}
          initial={
            shouldReduceMotion
              ? { opacity: 1 }
              : { opacity: 0, scale: 0.96, x: 8 }
          }
          animate={{ opacity: 1, scale: 1, x: 0 }}
          exit={
            shouldReduceMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.97, x: 6 }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0.08 }
              : { type: "spring", stiffness: 440, damping: 32, mass: 0.5 }
          }
          onMouseEnter={() => {
            if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
          }}
          onMouseLeave={handleLeave}
          style={{
            top: Math.max(88, Math.min(window.innerHeight - 120, anchorRect.top + anchorRect.height / 2)),
            right: Math.round(window.innerWidth - anchorRect.left + 14),
          }}
          className="fixed -translate-y-1/2 z-[9999] pointer-events-auto select-none transform-gpu will-change-transform"
        >
          <Theme theme={neutralTheme} mode={isDark ? "dark" : "light"}>
            <Card width={272} padding={0} variant="default" elevation="high">
              <VStack gap={0} className="rounded-2xl bg-background overflow-hidden">
              <div className="px-3.5 py-2 bg-muted/40 border-b border-border/45">
                <HStack hAlign="between" vAlign="center" gap={2} wrap="nowrap">
                  <Badge
                    label="Your Prompt"
                    variant="orange"
                    icon={<Icon icon={MessageSquare} size="xsm" color="inherit" />}
                  />
                  <Text type="supporting" size="2xs" color="secondary" hasTabularNumbers>
                    Turn {hoveredItem.turnNumber}
                  </Text>
                </HStack>
              </div>

              <button
                type="button"
                onClick={() => handleJump(hoveredItem)}
                className="w-full text-left px-3.5 py-2.5 cursor-pointer hover:bg-muted/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <VStack gap={1}>
                  <Heading level={4} weight="semibold" maxLines={2}>
                    {hoveredItem.title}
                  </Heading>
                  {hoveredItem.excerpt && (
                    <Text type="supporting" color="secondary" maxLines={2} textWrap="pretty">
                      {hoveredItem.excerpt}
                    </Text>
                  )}
                </VStack>
              </button>

              <div className="px-3.5 py-1.5 bg-muted/25 border-t border-border/45">
                <HStack hAlign="between" vAlign="center" gap={2} wrap="nowrap">
                  <HStack gap={1} vAlign="center" wrap="nowrap">
                    <Icon icon={AlignLeft} size="xsm" color="secondary" />
                    <Text type="supporting" size="2xs" color="secondary" hasTabularNumbers>
                      {hoveredItem.wordCount} {hoveredItem.wordCount === 1 ? "word" : "words"}
                    </Text>
                  </HStack>
                  <HStack gap={1} vAlign="center" wrap="nowrap">
                    <Text type="supporting" size="2xs" color="secondary">
                      Jump
                    </Text>
                    <Kbd keys="↵" />
                  </HStack>
                </HStack>
              </div>
            </VStack>
          </Card>
        </Theme>
      </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );

  return (
    <>
      <nav
        aria-label="User Prompts Navigation"
        className="hidden md:flex fixed right-4 top-1/2 -translate-y-1/2 z-30 select-none flex-col items-end"
      >
        <Theme theme={neutralTheme} mode={isDark ? "dark" : "light"}>
          <AnimatePresence>
            {scrollState.canScrollUp && (
              <motion.button
                type="button"
                aria-label="Scroll prompts up"
                onClick={() => scrollRailBy(-84)}
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                animate={{ opacity: 0.7, height: 16 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                className="flex items-center justify-end pr-0.5 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <Icon icon={ChevronUp} size="xsm" color="secondary" />
              </motion.button>
            )}
          </AnimatePresence>

          <div
            ref={scrollContainerRef}
            onScroll={updateScrollState}
            className={`flex flex-col items-end max-h-[196px] overflow-y-auto overscroll-contain scrollbar-none py-1 ${scrollMaskClass}`}
          >
            {outlineItems.map((item, idx) => {
              const isHovered = hoveredItem?.id === item.id;
              const isActive = item.messageIndex === activeMsgIndex;
              const proximity = hoveredIndex !== -1 ? Math.abs(idx - hoveredIndex) : -1;
              const boost = proximity === 1 ? 5 : proximity === 2 ? 2 : 0;
              const barWidth = (isHovered ? 22 : isActive ? 16 : 10) + boost;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleJump(item)}
                  onMouseEnter={(e) => handleHover(item, e.currentTarget)}
                  onMouseLeave={handleLeave}
                  aria-label={item.title}
                  className="flex items-center justify-end h-[12px] px-1 cursor-pointer focus-visible:outline-none"
                >
                  <motion.span
                    animate={{
                      width: barWidth,
                      opacity: isHovered || isActive ? 1 : proximity === 1 ? 0.85 : proximity === 2 ? 0.65 : 0.45,
                    }}
                    transition={
                      shouldReduceMotion
                        ? { duration: 0.01 }
                        : { type: "spring", stiffness: 460, damping: 28, mass: 0.45 }
                    }
                    className={`block h-[2px] rounded-full transition-colors duration-150 ${
                      isHovered
                        ? "bg-foreground"
                        : isActive
                          ? "bg-sky-500 dark:bg-sky-400"
                          : "bg-foreground/50"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <AnimatePresence>
            {scrollState.canScrollDown && (
              <motion.button
                type="button"
                aria-label="Scroll prompts down"
                onClick={() => scrollRailBy(84)}
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                animate={{ opacity: 0.7, height: 16 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                className="flex items-center justify-end pr-0.5 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <Icon icon={ChevronDown} size="xsm" color="secondary" />
              </motion.button>
            )}
          </AnimatePresence>
        </Theme>
      </nav>
      {previewCard}
    </>
  );
});

export default ChatOutlineRail;
