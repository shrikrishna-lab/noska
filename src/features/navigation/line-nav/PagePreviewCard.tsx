import React, { useLayoutEffect, useRef } from "react";
import PageIcon from "@/components/PageIcon";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { Card } from "@astryxdesign/core/Card";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Badge } from "@astryxdesign/core/Badge";
import { Divider } from "@astryxdesign/core/Divider";
import { Kbd } from "@astryxdesign/core/Kbd";
import { Icon } from "@astryxdesign/core/Icon";
import { markdownToRichText } from "../../../utils/richText";
import type { PagePreviewModel } from "./types";
import {
  FileText,
  FolderKanban,
  CheckSquare,
  Square,
  Database,
  Folder,
  Sparkles,
  Clock,
  ArrowRight,
  Code2,
  Lightbulb,
  Hash,
  AlignLeft,
} from "lucide-react";

interface PagePreviewCardProps {
  preview: PagePreviewModel;
  anchorPosition: { top: number; left: number; right: number; height: number };
  side?: "left" | "right";
  pageTexture?: string | null;
  pageBg?: string | null;
  onSelectPage?: (pageId: string) => void;
  onJumpToBlock?: (blockId: string) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

type BadgeVariant =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "error"
  | "blue"
  | "cyan"
  | "green"
  | "orange"
  | "pink"
  | "purple"
  | "red"
  | "teal"
  | "yellow";

function getBadgeMeta(
  type: PagePreviewModel["type"],
  commandTag?: string,
  lang?: string,
): { label: string; variant: BadgeVariant; icon: React.ReactNode } {
  switch (type) {
    case "heading": {
      const normalizedTag = (commandTag || "/h2").replace("/", "").toUpperCase();
      return {
        label: normalizedTag,
        variant: "blue",
        icon: <Icon icon={Hash} size="xsm" color="inherit" />,
      };
    }
    case "code":
      return {
        label: lang ? `Code (${lang})` : "Code",
        variant: "teal",
        icon: <Icon icon={Code2} size="xsm" color="inherit" />,
      };
    case "callout":
      return {
        label: "Note",
        variant: "yellow",
        icon: <Icon icon={Lightbulb} size="xsm" color="inherit" />,
      };
    case "task":
      return {
        label: "Task",
        variant: "orange",
        icon: <Icon icon={CheckSquare} size="xsm" color="inherit" />,
      };
    case "database":
      return {
        label: "Database",
        variant: "cyan",
        icon: <Icon icon={Database} size="xsm" color="inherit" />,
      };
    case "ai":
      return {
        label: "AI Block",
        variant: "purple",
        icon: <Icon icon={Sparkles} size="xsm" color="inherit" />,
      };
    case "project":
      return {
        label: "Project",
        variant: "info",
        icon: <Icon icon={FolderKanban} size="xsm" color="inherit" />,
      };
    case "folder":
      return {
        label: "Collection",
        variant: "blue",
        icon: <Icon icon={Folder} size="xsm" color="inherit" />,
      };
    case "section":
      return {
        label: "Block",
        variant: "neutral",
        icon: <Icon icon={AlignLeft} size="xsm" color="inherit" />,
      };
    default:
      return {
        label: "Document",
        variant: "neutral",
        icon: <Icon icon={FileText} size="xsm" color="inherit" />,
      };
  }
}

function renderInlinePreviewMarkdown(text: string): React.ReactNode {
  if (!text) return null;
  const lines = text.split("\n");
  return lines.map((line, lineIdx) => {
    const spans = markdownToRichText(line);
    const renderedLine =
      spans.length === 0
        ? line
        : spans.map((span, idx) => {
            let node: React.ReactNode = span.code ? span.text : span.text.replace(/§\s*(\d+(?:\.\d+)?)/g, "Section $1");
            if (span.code) {
              node = (
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
                  {node}
                </code>
              );
            }
            if (span.bold) {
              node = <strong className="font-semibold text-foreground">{node}</strong>;
            }
            if (span.italic) {
              node = <em className="italic">{node}</em>;
            }
            if (span.strikethrough) {
              node = <span className="line-through opacity-75">{node}</span>;
            }
            return <React.Fragment key={idx}>{node}</React.Fragment>;
          });
    return (
      <React.Fragment key={lineIdx}>
        {lineIdx > 0 && <br />}
        {renderedLine}
      </React.Fragment>
    );
  });
}

export const PagePreviewCard = React.memo(function PagePreviewCard({
  preview,
  anchorPosition,
  side = "left",
  pageBg,
  onSelectPage,
  onJumpToBlock,
  onMouseEnter,
  onMouseLeave,
}: PagePreviewCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const portalCardRef = useRef<HTMLDivElement>(null);

  const {
    title,
    type,
    previewType,
    description,
    snippet,
    commandTag,
    metadata,
    children,
    stats,
    isContentSection,
    blockId,
    parentPageTitle,
  } = preview;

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

  const badgeMeta = getBadgeMeta(type, commandTag, metadata?.lang);
  const rawBody = (description || snippet)?.trim();
  const isPlainParagraphSection = Boolean(isContentSection && type === "section");
  const isDupBody = rawBody?.toLowerCase() === title?.trim().toLowerCase();
  const normalizeTitleTokens = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const normTitle = normalizeTitleTokens(title || "");
  const normParent = normalizeTitleTokens(parentPageTitle || "");
  const isRedundantParentTitle = Boolean(
    normParent &&
      normTitle &&
      (normTitle.startsWith(normParent.slice(0, 12)) || normParent.startsWith(normTitle.slice(0, 12))),
  );
  const showParentTitle = Boolean(parentPageTitle && !isRedundantParentTitle);

  const scopeSummary = isContentSection
    ? "In-Page"
    : stats?.childCount
      ? `${stats.childCount} sub-pages`
      : stats?.blockCount
        ? `${stats.blockCount} blocks`
        : "Page";

  const isWordCountFooter = Boolean(isContentSection && typeof stats?.wordCount === "number" && stats.wordCount > 0);
  const footerMetaText = isWordCountFooter
    ? `${stats!.wordCount} ${stats!.wordCount === 1 ? "word" : "words"}`
    : metadata?.lastUpdated || "Updated";

  // Position synchronously via DOM metrics so no JSX inline style object is needed
  useLayoutEffect(() => {
    const el = portalCardRef.current;
    if (!el || typeof window === "undefined") return;
    const cardCenterY = anchorPosition.top + anchorPosition.height / 2;
    const clampedTop = Math.max(88, Math.min(window.innerHeight - 108, cardCenterY));
    el.style.top = `${Math.round(clampedTop)}px`;
    if (side === "right") {
      el.style.left = "";
      el.style.right = `${Math.round(window.innerWidth - anchorPosition.left + 12)}px`;
    } else {
      el.style.right = "";
      el.style.left = `${Math.round(anchorPosition.right + 12)}px`;
    }
  }, [anchorPosition, side]);

  const handleActivate = () => {
    if (isContentSection && blockId) {
      if (onJumpToBlock) {
        onJumpToBlock(blockId);
      } else {
        const el =
          document.querySelector(`[data-block-id="${blockId}"]`) || document.getElementById(blockId);
        if (el) el.scrollIntoView({ behavior: shouldReduceMotion ? "auto" : "smooth", block: "center" });
      }
      return;
    }
    if (onSelectPage && preview.pageId) {
      onSelectPage(preview.pageId);
    }
  };

  const cardTree = (
    <motion.div
      ref={portalCardRef}
      initial={
        shouldReduceMotion
          ? { opacity: 1 }
          : { opacity: 0, scale: 0.94, x: side === "right" ? 10 : -10, filter: "blur(2px)" }
      }
      animate={{ opacity: 1, scale: 1, x: 0, filter: "blur(0px)" }}
      exit={
        shouldReduceMotion
          ? { opacity: 0 }
          : { opacity: 0, scale: 0.96, x: side === "right" ? 6 : -6, filter: "blur(1px)" }
      }
      transition={shouldReduceMotion ? { duration: 0.08 } : { type: "spring", stiffness: 520, damping: 32, mass: 0.55 }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="fixed -translate-y-1/2 z-[9999] pointer-events-auto select-none"
    >
      <Theme theme={neutralTheme} mode={isDarkCanvas ? "dark" : "light"}>
        <Card
          width={288}
          padding={0}
          variant="default"
          elevation="high"
        >
          <VStack gap={0} className="rounded-2xl bg-background/95 backdrop-blur-xl overflow-hidden">
            {/* Tinted Header Bar */}
            <div className="px-3.5 py-2 bg-muted/40 border-b border-border/45">
              <HStack hAlign="between" vAlign="center" gap={2} wrap="nowrap">
                <HStack gap={2} vAlign="center" wrap="nowrap" className="min-w-0 flex-1 overflow-hidden">
                  <span className="shrink-0 inline-flex items-center">
                    <Badge label={badgeMeta.label} variant={badgeMeta.variant} icon={badgeMeta.icon} />
                  </span>
                  {showParentTitle && (
                    <Text type="supporting" color="secondary" maxLines={1} hasTruncateTooltip={false}>
                      {parentPageTitle}
                    </Text>
                  )}
                </HStack>
                <span className="shrink-0 rounded-full bg-background/80 border border-border/50 px-2 py-0.5">
                  <Text type="supporting" size="2xs" color="secondary" textWrap="nowrap">
                    {scopeSummary}
                  </Text>
                </span>
              </HStack>
            </div>

            {/* Body Content */}
            <button
              type="button"
              onClick={handleActivate}
              className="w-full text-left px-3.5 py-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors duration-150 hover:bg-muted/20 active:scale-[0.995]"
            >
              <VStack gap={1.5}>
                {!isPlainParagraphSection && (
                  <HStack hAlign="between" vAlign="start" gap={2} wrap="nowrap">
                    <Heading level={4} weight="semibold" maxLines={2}>
                      {renderInlinePreviewMarkdown(title)}
                    </Heading>
                    {metadata?.status && (
                      <Badge
                        label={metadata.status}
                        variant={
                          metadata.status === "Completed"
                            ? "success"
                            : metadata.status === "In Progress"
                              ? "warning"
                              : "info"
                        }
                      />
                    )}
                  </HStack>
                )}

                {isPlainParagraphSection && rawBody && (
                  <Text type="body" color="primary" maxLines={3} textWrap="pretty">
                    {renderInlinePreviewMarkdown(rawBody)}
                  </Text>
                )}

                {!isPlainParagraphSection &&
                  rawBody &&
                  !isDupBody &&
                  previewType !== "code" &&
                  previewType !== "callout" &&
                  previewType !== "task" && (
                    <Text type="body" color="secondary" maxLines={3} textWrap="pretty">
                      {renderInlinePreviewMarkdown(rawBody)}
                    </Text>
                  )}

                {previewType === "code" && (
                  <VStack padding={2} className="rounded-lg bg-secondary border border-border">
                    <Text type="code" color="primary" maxLines={4}>
                      {snippet || description || "// Code block"}
                    </Text>
                  </VStack>
                )}

                {previewType === "callout" && (
                  <HStack gap={2} vAlign="start" padding={2} className="rounded-lg bg-muted border border-border">
                    <Icon icon={Lightbulb} size="sm" color="warning" />
                    <Text type="body" color="primary" maxLines={3} textWrap="pretty">
                      {renderInlinePreviewMarkdown(snippet || description || "")}
                    </Text>
                  </HStack>
                )}

                {previewType === "task" && snippet && (
                  <HStack gap={2} vAlign="center" padding={2} className="rounded-lg bg-muted border border-border">
                    <Icon
                      icon={metadata?.status === "Completed" ? CheckSquare : Square}
                      size="sm"
                      color={metadata?.status === "Completed" ? "success" : "secondary"}
                    />
                    <Text
                      type="body"
                      color={metadata?.status === "Completed" ? "secondary" : "primary"}
                      hasStrikethrough={metadata?.status === "Completed"}
                      maxLines={2}
                    >
                      {renderInlinePreviewMarkdown(snippet)}
                    </Text>
                  </HStack>
                )}
              </VStack>
            </button>

            {children && children.length > 0 && (
              <VStack gap={1} className="px-3.5 pb-2.5">
                <Text type="supporting" color="secondary">
                  Sub-pages ({children.length})
                </Text>
                {children.slice(0, 3).map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => onSelectPage?.(child.id)}
                    className="w-full rounded-lg px-2 py-1 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                  >
                    <HStack hAlign="between" vAlign="center" gap={2} wrap="nowrap">
                      <HStack gap={1.5} vAlign="center" wrap="nowrap">
                        <PageIcon icon={child.icon} size={12} fallback="doc" />
                        <Text type="supporting" color="primary" maxLines={1}>
                          {child.title || "Untitled"}
                        </Text>
                      </HStack>
                      <Icon icon={ArrowRight} size="xsm" color="secondary" />
                    </HStack>
                  </button>
                ))}
              </VStack>
            )}

            {/* Tinted Footer Bar */}
            <button
              type="button"
              onClick={handleActivate}
              className="w-full text-left px-3.5 py-2 bg-muted/25 border-t border-border/45 cursor-pointer hover:bg-muted/45 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <HStack hAlign="between" vAlign="center" gap={2} wrap="nowrap">
                <HStack gap={1} vAlign="center" wrap="nowrap">
                  <Icon icon={isWordCountFooter ? AlignLeft : Clock} size="xsm" color="secondary" />
                  <Text type="supporting" color="secondary" maxLines={1} textWrap="nowrap" hasTabularNumbers>
                    {footerMetaText}
                  </Text>
                </HStack>
                <HStack gap={1.5} vAlign="center" wrap="nowrap">
                  <Text type="supporting" color="secondary" textWrap="nowrap">
                    {isContentSection ? "Jump" : "Open"}
                  </Text>
                  <Kbd keys="↵" />
                </HStack>
              </HStack>
            </button>
          </VStack>
        </Card>
      </Theme>
    </motion.div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(cardTree, document.body);
});
