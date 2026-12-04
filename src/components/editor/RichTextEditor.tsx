import React, { useRef, useCallback, useLayoutEffect, useMemo, useState } from "react";
import { renderInlineMarkdown } from "../../utils/helpers";
import { richTextToHtml, htmlToRichText, richTextToPlainText, normalizeRichText, markdownToRichText, isEmptyRichText, type RichTextSpan } from "../../utils/richText";
import { EditorCommands } from "../../editor/EditorCommands";
import { customPrompt } from "../../lib/custom-dialogs";
import { ClipboardPipeline } from "../../editor/ClipboardPipeline";

function markdownToHtml(text: string | null | undefined) {
  if (!text) return "";
  return renderInlineMarkdown(text);
}

interface SavedCursor {
  offset: number;
}

function saveCursor(el: HTMLElement | null): SavedCursor | null {
  try {
    const sel = window.getSelection();
    if (!el || !sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
    const range = sel.getRangeAt(0);
    const pre = document.createRange();
    pre.selectNodeContents(el);
    pre.setEnd(range.startContainer, range.startOffset);
    return { offset: pre.toString().length };
  } catch { return null; }
}

function restoreCursor(el: HTMLElement | null, saved: SavedCursor | null) {
  if (!saved || !el) return;
  try {
    const sel = window.getSelection();
    if (!sel) return;
    const range = document.createRange();
    let charCount = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const len = (node.textContent || "").length;
      if (charCount + len >= saved.offset) {
        range.setStart(node, saved.offset - charCount);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      charCount += len;
    }
    range.selectNodeContents(el);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  } catch {}
}

interface RichTextModeProps {
  richText: RichTextSpan[] | null | undefined;
  onRichTextChange?: (richText: RichTextSpan[], plainText: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  className?: string;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  onFocus?: (e: React.FocusEvent) => void;
  onBlur?: (e: React.FocusEvent) => void;
  onPasteUrl?: (url: string) => void;
  as?: React.ElementType;
  /** See MarkdownModeProps.style — the element sets its own text colour. */
  style?: React.CSSProperties;
}

const RichTextMode = React.forwardRef<HTMLElement, RichTextModeProps>(function RichTextMode({
  richText,
  onRichTextChange,
  readOnly,
  placeholder,
  className,
  onKeyDown,
  onFocus,
  onBlur,
  onPasteUrl,
  as: WrapperComponent = "div",
  style
}: RichTextModeProps, forwardedRef) {
  const divRef = useRef<HTMLElement | null>(null);
  const isInternal = useRef(false);
  const pendingInternalOpsRef = useRef(0);
  const lastEmittedPlainRef = useRef<string | null>(null);
  const lastConfirmedPropRef = useRef<string>(richTextToPlainText(richText || []));
  const emittedHistoryRef = useRef<Set<string>>(new Set());
  const [isComposing, setIsComposing] = useState(false);
  const commands = useMemo(() => new EditorCommands(null), []);

  const setRef = useCallback((el: HTMLElement | null) => {
    divRef.current = el;
    if (typeof forwardedRef === 'function') {
      forwardedRef(el);
    } else if (forwardedRef) {
      (forwardedRef as React.MutableRefObject<HTMLElement | null>).current = el;
    }
  }, [forwardedRef]);

  const syncToRichText = useCallback((): RichTextSpan[] | null => {
    const el = divRef.current;
    if (!el || isComposing) return null;
    const html = el.innerHTML;
    if (html === "<br>" || !html.trim()) return [];
    // If content contains HTML tags (e.g. from Ctrl+B), parse as HTML;
    // otherwise parse as markdown so **bold** becomes <strong>bold</strong>
    const parsed = /<[a-z][\s\S]*>/i.test(html)
      ? htmlToRichText(html)
      : markdownToRichText(html);
    return parsed;
  }, [isComposing]);

  const syncFromRichText = useCallback(() => {
    const spans = richText || [];
    const isFocused = typeof document !== "undefined" && divRef.current && document.activeElement === divRef.current;
    if (isFocused) {
      return richTextToHtml(spans);
    }
    const expanded = spans.flatMap((span) => {
      if (span && !span.code && span.text) {
        const cleanedText = span.text.replace(/§\s*(\d+(?:\.\d+)?)/g, "Section $1");
        const normalizedSpan = cleanedText !== span.text ? { ...span, text: cleanedText } : span;
        if (
          !normalizedSpan.bold &&
          !normalizedSpan.italic &&
          !normalizedSpan.strikethrough &&
          !normalizedSpan.link &&
          /(\*\*|__|\*|_|`|~~|\[[^\]]+\]\([^)]+\))/.test(normalizedSpan.text)
        ) {
          const parsed = markdownToRichText(normalizedSpan.text);
          return parsed.length > 0 ? parsed : [normalizedSpan];
        }
        return [normalizedSpan];
      }
      return [span];
    });
    return richTextToHtml(expanded);
  }, [richText]);

  useLayoutEffect(() => {
    if (!divRef.current || isComposing) return;

    const isFocused = typeof document !== "undefined" && document.activeElement === divRef.current;
    const incomingPlain = richTextToPlainText(richText || []);
    const prevPropPlain = lastConfirmedPropRef.current;
    lastConfirmedPropRef.current = incomingPlain;

    if (pendingInternalOpsRef.current > 0) {
      pendingInternalOpsRef.current = Math.max(0, pendingInternalOpsRef.current - 1);
      if (isFocused) {
        isInternal.current = false;
        return;
      }
    }

    if (isFocused) {
      // Never overwrite focused DOM when prop hasn't changed or is an older/intermediate echo of our own typing
      if (
        incomingPlain === prevPropPlain ||
        emittedHistoryRef.current.has(incomingPlain) ||
        (lastEmittedPlainRef.current !== null && lastEmittedPlainRef.current === incomingPlain)
      ) {
        if (lastEmittedPlainRef.current === incomingPlain) {
          emittedHistoryRef.current.clear();
          lastEmittedPlainRef.current = null;
        }
        isInternal.current = false;
        return;
      }
    }

    emittedHistoryRef.current.clear();
    lastEmittedPlainRef.current = null;

    const targetHtml = syncFromRichText();
    const currentHtml = divRef.current.innerHTML;

    if (currentHtml !== targetHtml) {
      isInternal.current = true;
      const saved = saveCursor(divRef.current);
      divRef.current.innerHTML = targetHtml || "";
      if (saved && isFocused) {
        restoreCursor(divRef.current, saved);
      }
    }

    isInternal.current = false;
  }, [syncFromRichText, isComposing, richText]);

  const handleCompositionStart = useCallback((_e: React.CompositionEvent) => {
    setIsComposing(true);
  }, []);

  const handleCompositionUpdate = useCallback((_e: React.CompositionEvent) => {
  }, []);

  const handleCompositionEnd = useCallback((_e: React.CompositionEvent) => {
    setIsComposing(false);
    if (!divRef.current || readOnly) return;
    isInternal.current = true;
    const rt = syncToRichText();
    if (rt) {
      const pt = richTextToPlainText(rt);
      pendingInternalOpsRef.current += 1;
      lastEmittedPlainRef.current = pt;
      if (emittedHistoryRef.current.size > 60) emittedHistoryRef.current.clear();
      emittedHistoryRef.current.add(pt);
      onRichTextChange?.(rt, pt);
    }
  }, [readOnly, syncToRichText, onRichTextChange]);

  const handleInput = useCallback(() => {
    if (readOnly || isComposing) return;
    isInternal.current = true;
    const rt = syncToRichText();
    const pt = richTextToPlainText(rt);
    pendingInternalOpsRef.current += 1;
    lastEmittedPlainRef.current = pt;
    if (emittedHistoryRef.current.size > 60) emittedHistoryRef.current.clear();
    emittedHistoryRef.current.add(pt);
    onRichTextChange?.(rt || [], pt);
  }, [readOnly, isComposing, syncToRichText, onRichTextChange]);

  const handleKeyDown = useCallback(async (e: React.KeyboardEvent) => {
    if (readOnly) return;

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onKeyDown?.(e);
      return;
    }

    if (e.key === "Backspace") {
      const text = divRef.current?.textContent || "";
      let isAtStart = !text.trim();
      const sel = window.getSelection();
      if (!isAtStart && sel && sel.rangeCount > 0 && divRef.current) {
        const range = sel.getRangeAt(0);
        if (range.collapsed) {
          const preRange = range.cloneRange();
          preRange.selectNodeContents(divRef.current);
          preRange.setEnd(range.endContainer, range.endOffset);
          if (preRange.toString().length === 0) {
            isAtStart = true;
          }
        }
      }
      if (isAtStart) {
        onKeyDown?.(e);
        return;
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key === "b") {
      e.preventDefault();
      commands.el = divRef.current as HTMLElement;
      commands.toggleBold();
      handleInput();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "i") {
      e.preventDefault();
      commands.el = divRef.current as HTMLElement;
      commands.toggleItalic();
      handleInput();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "u") {
      e.preventDefault();
      commands.el = divRef.current as HTMLElement;
      commands.toggleUnderline();
      handleInput();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "k") {
      e.preventDefault();
      commands.el = divRef.current as HTMLElement;
      const sel = window.getSelection();
      if (sel && sel.toString()) {
        const url = await customPrompt("Enter URL:", "https://");
        if (url) {
          commands.insertLink(url, sel.toString());
          handleInput();
        }
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "S") {
      e.preventDefault();
      commands.el = divRef.current as HTMLElement;
      commands.toggleStrikethrough();
      handleInput();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === "Backquote") {
      e.preventDefault();
      commands.el = divRef.current as HTMLElement;
      commands.toggleCode();
      handleInput();
      return;
    }

    onKeyDown?.(e);
  }, [readOnly, commands, handleInput, onKeyDown]);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    if (readOnly) return;

    const clipboard = new ClipboardPipeline({
      onPasteUrl: (url: string) => {
        onPasteUrl?.(url);
      },
      onPlainPaste: (text: string, { insertText }: { insertText: (text: string) => void }) => {
        commands.el = divRef.current as HTMLElement;
        insertText(text);
      },
      onHtmlPaste: (html: string, { insertHtml }: { insertHtml: (html: string) => void }) => {
        commands.el = divRef.current as HTMLElement;
        insertHtml(html);
      }
    });

    const handled = clipboard.handlePaste(e.nativeEvent as ClipboardEvent, {
      insertHtml: (html: string) => {
        commands.el = divRef.current as HTMLElement;
        commands.exec('insertHTML', html);
      },
      insertText: (text: string) => {
        commands.el = divRef.current as HTMLElement;
        commands.exec('insertText', text);
      }
    });

    if (handled) {
      handleInput();
    }
  }, [readOnly, commands, handleInput, onPasteUrl]);

  const handleFocus = useCallback((e: React.FocusEvent) => {
    onFocus?.(e);
  }, [onFocus]);

  const handleBlur = useCallback((e: React.FocusEvent) => {
    pendingInternalOpsRef.current = 0;
    lastEmittedPlainRef.current = null;
    handleInput();
    onBlur?.(e);
  }, [handleInput, onBlur]);

  const handleClick = useCallback((e: React.MouseEvent) => {
    // Clicks on links inside contentEditable are treated as text gestures.
    // Walk up to find a .rich-link and open it; preventDefault stops the
    // editable default so the anchor click can proceed.
    let el = e.target as HTMLElement | null;
    while (el && el.tagName !== 'A') {
      el = el.parentElement;
    }
    if (el && el.classList.contains('rich-link')) {
      const a = el as HTMLAnchorElement;
      if (a.href) {
        e.preventDefault();
        window.open(a.href, '_blank', 'noopener,noreferrer');
      }
    }
  }, []);

  const isEmpty = isEmptyRichText(richText) && !divRef.current?.textContent?.trim();

  return (
    <WrapperComponent
      ref={setRef}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onClick={handleClick}
      onCompositionStart={handleCompositionStart}
      onCompositionUpdate={handleCompositionUpdate}
      onCompositionEnd={handleCompositionEnd}
      data-placeholder={isEmpty ? placeholder : undefined}
      className={`rich-text-editor outline-none whitespace-pre-wrap break-words [&:empty:before]:content-[attr(data-placeholder)] [&:empty:before]:text-[var(--muted)] [&:empty:before]:pointer-events-none ${className}`}
      style={{ minHeight: "1.5em", cursor: "text", ...style }}
    />
  );
});

interface MarkdownModeProps {
  value: string | null | undefined;
  onChange: (markdown: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  className?: string;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  onFocus?: (e: React.FocusEvent) => void;
  onBlur?: (e: React.FocusEvent) => void;
  onPasteUrl?: (url: string) => void;
  /**
   * Inline style for the editing surface.
   *
   * Needed because the editor sets its own `text-[var(--text)]/90` utility on
   * this element. Block colour is applied by inheritance from a wrapper, and a
   * class on the element itself beats an inherited value — so the colour
   * silently did nothing until it was passed through here.
   */
  style?: React.CSSProperties;
}

const MarkdownMode = React.forwardRef<HTMLDivElement, MarkdownModeProps>(function MarkdownMode({
  value,
  onChange,
  readOnly,
  placeholder,
  className,
  onKeyDown,
  onFocus,
  onBlur,
  onPasteUrl,
  style
}: MarkdownModeProps, forwardedRef) {
  const divRef = useRef<HTMLDivElement | null>(null);
  const isInternal = useRef(false);
  const pendingInternalOpsRef = useRef(0);
  const lastEmittedValueRef = useRef<string | null>(null);
  const lastConfirmedValueRef = useRef<string>(value || "");
  const emittedValueHistoryRef = useRef<Set<string>>(new Set());

  const setRef = useCallback((el: HTMLDivElement | null) => {
    divRef.current = el;
    if (typeof forwardedRef === 'function') {
      forwardedRef(el);
    } else if (forwardedRef) {
      (forwardedRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
    }
  }, [forwardedRef]);

  const syncToMarkdown = useCallback(() => {
    const el = divRef.current;
    if (!el) return "";
    const html = el.innerHTML;
    if (html === "<br>" || !html.trim()) return "";
    let text = html
      .replace(/<strong>(.*?)<\/strong>/g, "**$1**")
      .replace(/<em>(.*?)<\/em>/g, "*$1*")
      .replace(/<u>(.*?)<\/u>/g, "<u>$1</u>")
      .replace(/<s>(.*?)<\/s>/g, "~~$1~~")
      .replace(/<code>(.*?)<\/code>/g, "`$1`")
      .replace(/<span style="color:var\(--(\w+)\)">(.*?)<\/span>/g, "@@$1:$2@@")
      .replace(/<span class="highlight-(\w+)">(.*?)<\/span>/g, "@@bg-$1:$2@@")
      .replace(/&nbsp;/g, " ")
      .replace(/&/g, "&")
      .replace(/</g, "<")
      .replace(/>/g, ">")
      .replace(/"/g, '"')
      .replace(/'/g, "'")
      .replace(/<div><br><\/div>/g, "\n")
      .replace(/<div>(.*?)<\/div>/g, "$1\n")
      .replace(/<br\s*\/?>/g, "\n")
      .replace(/<[^>]*>/g, "");
    return text;
  }, []);

  const renderHtml = useCallback((text: string | null | undefined) => {
    if (!text) return "";
    return markdownToHtml(text);
  }, []);

  useLayoutEffect(() => {
    if (!divRef.current) return;
    const isFocused = typeof document !== "undefined" && document.activeElement === divRef.current;
    const incomingVal = value || "";
    const prevPropVal = lastConfirmedValueRef.current;
    lastConfirmedValueRef.current = incomingVal;

    if (pendingInternalOpsRef.current > 0) {
      pendingInternalOpsRef.current = Math.max(0, pendingInternalOpsRef.current - 1);
      if (isFocused) {
        isInternal.current = false;
        return;
      }
    }
    if (isFocused) {
      if (
        incomingVal === prevPropVal ||
        emittedValueHistoryRef.current.has(incomingVal) ||
        (lastEmittedValueRef.current !== null && lastEmittedValueRef.current === incomingVal)
      ) {
        if (lastEmittedValueRef.current === incomingVal) {
          emittedValueHistoryRef.current.clear();
          lastEmittedValueRef.current = null;
        }
        isInternal.current = false;
        return;
      }
    }
    emittedValueHistoryRef.current.clear();
    lastEmittedValueRef.current = null;
    if (isInternal.current) {
      isInternal.current = false;
      if (isFocused) return;
    }
    const saved = saveCursor(divRef.current);
    const html = renderHtml(value);
    if (divRef.current.innerHTML !== html) {
      divRef.current.innerHTML = html || "";
      if (saved && isFocused) restoreCursor(divRef.current, saved);
    }
  }, [value, renderHtml]);

  const handleInput = useCallback(() => {
    if (readOnly) return;
    isInternal.current = true;
    const md = syncToMarkdown();
    pendingInternalOpsRef.current += 1;
    lastEmittedValueRef.current = md;
    if (emittedValueHistoryRef.current.size > 60) emittedValueHistoryRef.current.clear();
    emittedValueHistoryRef.current.add(md);
    onChange(md);
  }, [onChange, syncToMarkdown, readOnly]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (readOnly) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onKeyDown?.(e);
      return;
    }
    if (e.key === "Backspace") {
      const text = divRef.current?.textContent || "";
      let isAtStart = !text.trim();
      const sel = window.getSelection();
      if (!isAtStart && sel && sel.rangeCount > 0 && divRef.current) {
        const range = sel.getRangeAt(0);
        if (range.collapsed) {
          const preRange = range.cloneRange();
          preRange.selectNodeContents(divRef.current);
          preRange.setEnd(range.endContainer, range.endOffset);
          if (preRange.toString().length === 0) {
            isAtStart = true;
          }
        }
      }
      if (isAtStart) {
        onKeyDown?.(e);
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "b") {
      e.preventDefault();
      document.execCommand("bold", false);
      handleInput();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "i") {
      e.preventDefault();
      document.execCommand("italic", false);
      handleInput();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "u") {
      e.preventDefault();
      document.execCommand("underline", false);
      handleInput();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "S") {
      e.preventDefault();
      document.execCommand("strikeThrough", false);
      handleInput();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === "Backquote") {
      e.preventDefault();
      const sel = window.getSelection();
      if (sel && sel.toString()) {
        document.execCommand("insertHTML", false, "`" + sel.toString() + "`");
        handleInput();
      }
      return;
    }
    onKeyDown?.(e);
  }, [onKeyDown, handleInput, readOnly, value]);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    if (readOnly) return;
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    const urlMatch = text.match(/^https?:\/\/[^\s]+$/);
    if (urlMatch && onPasteUrl) {
      onPasteUrl(urlMatch[0]);
      return;
    }
    const html = e.clipboardData.getData("text/html");
    if (html && text !== urlMatch?.[0]) {
      const cleaned = html.replace(/<meta[^>]*>/gi, "").replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");
      document.execCommand("insertHTML", false, cleaned);
    } else {
      document.execCommand("insertText", false, text);
    }
    handleInput();
  }, [handleInput, readOnly, onPasteUrl]);

  const handleFocus = useCallback((e: React.FocusEvent) => {
    onFocus?.(e);
  }, [onFocus]);

  const handleBlur = useCallback((e: React.FocusEvent) => {
    pendingInternalOpsRef.current = 0;
    lastEmittedValueRef.current = null;
    const md = syncToMarkdown();
    onChange(md);
    onBlur?.(e);
  }, [onBlur, onChange, syncToMarkdown]);

  const isEmpty = !divRef.current?.textContent?.trim() && !value;

  return (
    <div
      ref={setRef}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onFocus={handleFocus}
      onBlur={handleBlur}
      data-placeholder={isEmpty ? placeholder : undefined}
      className={`outline-none whitespace-pre-wrap break-words [&:empty:before]:content-[attr(data-placeholder)] [&:empty:before]:text-[var(--muted)] [&:empty:before]:pointer-events-none ${className}`}
      style={{ minHeight: "1.5em", cursor: "text", ...style }}
    />
  );
});

// RichTextEditor is a dual-mode component: callers pass EITHER a
// `richText`-based prop set (RichTextModeProps) OR a `value`/`onChange`
// markdown-based prop set (MarkdownModeProps) — never a mix of both. This
// is determined purely at runtime by `'richText' in props`, matching the
// exact original .jsx dispatch. The union (rather than a single shared
// interface) documents that these are genuinely two distinct calling
// conventions used by different call sites in renderBlockEditor.jsx —
// confirmed as load-bearing per this migration's explicit critical-file
// instruction, so the runtime branch below is preserved exactly as-is.
type RichTextEditorProps = RichTextModeProps | MarkdownModeProps;

const RichTextEditor = React.forwardRef<HTMLElement, RichTextEditorProps>(function RichTextEditor(props, ref) {
  const hasRichText = 'richText' in props && props.richText !== undefined;

  if (hasRichText) {
    return <RichTextMode ref={ref} {...(props as RichTextModeProps)} />;
  }

  return <MarkdownMode ref={ref as React.ForwardedRef<HTMLDivElement>} {...(props as MarkdownModeProps)} />;
});

export default RichTextEditor;

export { richTextToHtml, htmlToRichText, richTextToPlainText, normalizeRichText, isEmptyRichText };
