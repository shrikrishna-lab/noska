import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Copy, Upload, Pencil, Check, RotateCcw, ArrowDownToLine,
  Replace, Sparkles, ChevronDown, ThumbsUp,
  ThumbsDown, Star, GitBranch, Code2
} from 'lucide-react';
import { renderAIMarkdown } from '../../utils/aiMarkdownRenderer';
import { splitThinking } from '../../utils/thinking';
import { buildSandboxedArtifactSrcDoc } from '../../ai/artifacts';
import GeneratedImageShowcase, { type GeneratedImageItem } from './GeneratedImageShowcase';

function LiveArtifactPreview({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const match = useMemo(() => {
    const m = /```(html|htm|svg|javascript|js)\s*\n([\s\S]*?)```/i.exec(text);
    if (!m) return null;
    return { lang: m[1].toLowerCase(), code: m[2].trim() };
  }, [text]);

  if (!match || !match.code) return null;

  return (
    <div className="mt-2.5 border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--surface-2)]">
      <div className="flex items-center justify-between px-3 py-1.5 text-[11px] font-medium text-[var(--muted)] border-b border-[var(--border)]">
        <span>Runnable {match.lang.toUpperCase()} Artifact</span>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="px-2 py-0.5 rounded bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 transition cursor-pointer"
        >
          {open ? "Hide Preview" : "Run Live Preview"}
        </button>
      </div>
      {open && (
        <iframe
          title="Noska AI Artifact Preview"
          sandbox="allow-scripts"
          srcDoc={buildSandboxedArtifactSrcDoc(match.lang, match.code)}
          className="w-full h-64 bg-white border-0"
        />
      )}
    </div>
  );
}

function UserActions({
  text,
  onCopy,
  onInsert,
  onStartEdit,
  onRetry,
}: {
  text: string;
  onCopy?: (t: string) => void;
  onInsert?: (t: string) => void;
  onStartEdit?: () => void;
  onRetry?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [inserted, setInserted] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      onCopy?.(text);
    } catch {
      onCopy?.(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleInsert = (e: React.MouseEvent) => {
    e.stopPropagation();
    onInsert?.(text);
    setInserted(true);
    setTimeout(() => setInserted(false), 1500);
  };

  return (
    <div className="flex items-center gap-1 mt-1 justify-end opacity-65 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150">
      {/* 1. Copy Icon */}
      <button
        type="button"
        onClick={handleCopy}
        className="p-1.5 rounded-lg text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
        title="Copy prompt"
        aria-label="Copy prompt"
      >
        {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
      </button>

      {/* 2. Upload / Insert into document */}
      <button
        type="button"
        onClick={handleInsert}
        className="p-1.5 rounded-lg text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
        title="Insert into page"
        aria-label="Insert into page"
      >
        {inserted ? <Check size={13} className="text-emerald-500" /> : <Upload size={13} />}
      </button>

      {/* 3. Edit prompt (in-place editor) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onStartEdit?.();
        }}
        className="p-1.5 rounded-lg text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
        title="Edit prompt"
        aria-label="Edit prompt"
      >
        <Pencil size={13} />
      </button>

      {/* 4. Retry / Re-run prompt */}
      {onRetry && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRetry();
          }}
          className="p-1.5 rounded-lg text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
          title="Retry prompt"
          aria-label="Retry prompt"
        >
          <RotateCcw size={13} />
        </button>
      )}
    </div>
  );
}

function AiMessageActions({
  text,
  reactions = [],
  onCopy,
  onInsertBelow,
  onReplace,
  onBranch,
  onRetry,
  onReaction,
}: {
  text: string;
  reactions?: string[];
  onCopy?: (t: string) => void;
  onInsertBelow?: (t: string) => void;
  onReplace?: (t: string) => void;
  onBranch?: () => void;
  onRetry?: () => void;
  onReaction?: (reaction: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text);
      }
      onCopy?.(text);
    } catch {
      onCopy?.(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const isLiked = reactions.includes('up') || reactions.includes('👍');
  const isDisliked = reactions.includes('down') || reactions.includes('👎');
  const isStarred = reactions.includes('star') || reactions.includes('⭐');

  return (
    <div className="flex items-center gap-0.5 mt-2.5 pt-1.5 border-t border-black/5 dark:border-white/5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 text-[#706c64] dark:text-[#a09c94]">
      {/* 1. Copy */}
      <button
        type="button"
        onClick={handleCopy}
        className="p-1.5 rounded-lg hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
        title="Copy response"
      >
        {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
      </button>

      {/* 2. Insert below into page */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onInsertBelow?.(text);
        }}
        className="p-1.5 rounded-lg hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
        title="Insert into document"
      >
        <ArrowDownToLine size={13} />
      </button>

      {/* 3. Replace page */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onReplace?.(text);
        }}
        className="p-1.5 rounded-lg hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
        title="Replace document with AI draft"
      >
        <Replace size={13} />
      </button>

      {/* 4. Branch chat */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onBranch?.();
        }}
        className="p-1.5 rounded-lg hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
        title="Branch into new conversation"
      >
        <GitBranch size={13} />
      </button>

      {/* 5. Regenerate */}
      {onRetry && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRetry();
          }}
          className="p-1.5 rounded-lg hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
          title="Regenerate response"
        >
          <RotateCcw size={13} />
        </button>
      )}

      {/* Subtle Divider */}
      <div className="w-[1px] h-3 bg-black/10 dark:bg-white/10 mx-1 shrink-0" />

      {/* 6. Thumbs Up */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onReaction?.('👍');
        }}
        className={`p-1.5 rounded-lg transition cursor-pointer ${
          isLiked
            ? 'text-purple-600 dark:text-purple-400 bg-purple-500/10'
            : 'hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
        }`}
        title="Good response"
      >
        <ThumbsUp size={13} className={isLiked ? 'fill-current' : ''} />
      </button>

      {/* 7. Thumbs Down */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onReaction?.('👎');
        }}
        className={`p-1.5 rounded-lg transition cursor-pointer ${
          isDisliked
            ? 'text-red-500 bg-red-500/10'
            : 'hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
        }`}
        title="Bad response"
      >
        <ThumbsDown size={13} className={isDisliked ? 'fill-current' : ''} />
      </button>

      {/* 8. Star */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onReaction?.('⭐');
        }}
        className={`p-1.5 rounded-lg transition cursor-pointer ${
          isStarred
            ? 'text-amber-500 bg-amber-500/10'
            : 'hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
        }`}
        title="Star response"
      >
        <Star size={13} className={isStarred ? 'fill-current' : ''} />
      </button>
    </div>
  );
}

/**
 * Split a raw assistant message into its reasoning and its visible prose.
 * Exported for tests — the multi-block <think> handling is subtle and regressed
 * silently once already.
 *
 * The implementation lives in utils/thinking so every renderer strips the same
 * blocks; this used to be a local copy, which let AIRightPanel show raw
 * reasoning to the user.
 */
export function parseThinking(text: string) {
  if (!text) return { thought: null, cleanText: text };

  // Strip tool execution tags so raw syntax is never shown in message text
  const sanitized = text
    .replace(/<<TOOL:[\s\S]*?>>[\s\S]*?<<\/TOOL>>/gi, '')
    .replace(/<<TOOL:[\s\S]*?>>/gi, '')
    .replace(/<<\/TOOL>>/gi, '')
    .trim();

  return splitThinking(sanitized);
}

interface ChatMessageProps {
  message: {
    id?: string;
    role: string;
    text?: string;
    content?: string | Array<{ type?: string; text?: string } | string>;
    rawContent?: string;
    html?: string;
    reactions?: string[];
    model?: string;
    provider?: string;
    latencyMs?: number;
    status?: 'streaming' | 'completed' | 'cancelled' | 'error';
  };
  index: number;
  total: number;
  isLastAi: boolean;
  isStreaming?: boolean;
  onInsertBelow?: (text: string) => void;
  onReplace?: (text: string) => void;
  onCopy?: (text: string) => void;
  onBranch?: (index: number) => void;
  onReaction?: (index: number, reaction: string) => void;
  onRetry?: () => void;
  onEditAndResend?: (index: number, newText: string) => void;
}

/**
 * Individual chat message component.
 *
 * - In-place prompt editor when editing
 * - CSS-driven entry animation
 * - Action buttons: Copy, Insert, Replace, Branch, Retry, Edit, Reactions
 */
function extractMessageText(message: ChatMessageProps['message']): string {
  if (typeof message.text === 'string' && message.text.length > 0) return message.text;
  if (typeof message.content === 'string' && message.content.length > 0) return message.content;
  if (typeof message.rawContent === 'string' && message.rawContent.length > 0) return message.rawContent;
  if (Array.isArray(message.content)) {
    const joined = message.content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('');
    if (joined) return joined;
  }
  return message.text || '';
}

const ChatMessage = React.memo(function ChatMessage({
  message, index, total, isLastAi, isStreaming,
  onInsertBelow, onReplace, onCopy, onBranch, onReaction, onRetry, onEditAndResend,
}: ChatMessageProps) {
  const rawMessageText = extractMessageText(message);
  const isUser = message.role === 'user';
  const isPlaceholder = rawMessageText === '...';
  const isError = message.status === 'error';
  const isCancelled = message.status === 'cancelled';

  const { thought, cleanText } = React.useMemo(() => {
    if (isUser || isPlaceholder) return { thought: null, cleanText: rawMessageText };
    return parseThinking(rawMessageText);
  }, [isUser, isPlaceholder, rawMessageText]);

  const [isEditing, setIsEditing] = useState(false);
  const stripAttachmentBadges = (s: string) => (s || '').replace(/^(?:📎 [^\n]+\n)+/, '').trim();
  const [editText, setEditText] = useState(() => stripAttachmentBadges(cleanText || rawMessageText));
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setEditText(stripAttachmentBadges(cleanText || rawMessageText));
  }, [cleanText, rawMessageText]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [isEditing]);

  const extractedImages = useMemo<GeneratedImageItem[]>(() => {
    if (isUser || isPlaceholder || message.html) return [];
    const rawBody = cleanText || rawMessageText;
    const found: GeneratedImageItem[] = [];
    const imgRegex = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
    let m: RegExpExecArray | null;
    while ((m = imgRegex.exec(rawBody)) !== null) {
      const url = m[2]?.trim();
      if (url && (/^https?:\/\//i.test(url) || /^data:image\//i.test(url))) {
        found.push({ alt: (m[1] || 'Generated image').trim(), url });
      }
    }
    return found;
  }, [isUser, isPlaceholder, message.html, cleanText, rawMessageText]);

  const renderedHtml = useMemo(() => {
    if (isUser || isPlaceholder) return '';
    if (message.html) return message.html;
    let rawBody = cleanText || rawMessageText;
    if (extractedImages.length > 0) {
      rawBody = rawBody.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '').trim();
    }
    // Normalize cryptic section symbols (§6 -> Section 6) outside fenced/inline code
    const normalizedBody = rawBody
      .split(/(```[\s\S]*?```|`[^`\n]+`)/g)
      .map((part, idx) => (idx % 2 === 1 ? part : part.replace(/§\s*(\d+(?:\.\d+)?)/g, 'Section $1')))
      .join('');
    return renderAIMarkdown(normalizedBody);
  }, [isUser, isPlaceholder, message.html, cleanText, rawMessageText, extractedImages.length]);

  // Test the *rendered* html, not the raw text: markdown like a bare image or
  // rule produces tags but no visible characters, and reasoning that has been
  // stripped leaves nothing at all.
  const hasVisibleBody = useMemo(
    () =>
      extractedImages.length > 0 ||
      /<img\b|<hr\b|<table\b|<svg\b/i.test(renderedHtml) ||
      renderedHtml.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length > 0,
    [renderedHtml, extractedImages.length]
  );

  const estimatedTokens = useMemo(() => {
    if (isUser || !rawMessageText || isPlaceholder) return 0;
    const words = rawMessageText.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words * 1.33));
  }, [isUser, rawMessageText, isPlaceholder]);

  // Don't render the "..." placeholder — the ThinkingIndicator handles that
  if (isPlaceholder) return null;

  const showActions = !isUser && !isPlaceholder && rawMessageText !== '...' && !isStreaming;
  const isNew = index >= total - 2;

  const handleSendEdit = () => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    setIsEditing(false);
    onEditAndResend?.(index, trimmed);
  };

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} w-full group`}>
      {/* In-Place Prompt Editor Mode */}
      {isUser && isEditing ? (
        <div className="w-full max-w-[92%] rounded-2xl bg-[#e8dfcf] dark:bg-[#322e28] text-[#1c1b18] dark:text-[#f4f0eb] p-3 border border-[#ded4c2] dark:border-[#423d35] shadow-md transition-all">
          <textarea
            ref={textareaRef}
            value={editText}
            onChange={(e) => {
              setEditText(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 220)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendEdit();
              } else if (e.key === 'Escape') {
                setIsEditing(false);
                setEditText(stripAttachmentBadges(cleanText || message.text));
              }
            }}
            rows={Math.min(6, Math.max(2, editText.split('\n').length))}
            className="w-full bg-white/65 dark:bg-black/25 rounded-xl px-3 py-2 text-[13.5px] text-[#1c1b18] dark:text-[#f4f0eb] outline-none resize-none placeholder-[#1c1b18]/40 dark:placeholder-white/40 leading-relaxed font-sans border border-black/10 dark:border-white/10 focus:border-[#1c1b18]/30 dark:focus:border-white/30"
            placeholder="Edit your prompt..."
          />
          <div className="flex items-center justify-between gap-2 mt-2.5">
            <span className="text-[10.5px] text-[#706c64] dark:text-[#a09c94] pl-1">
              Enter to send · Esc to cancel
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setEditText(stripAttachmentBadges(cleanText || message.text));
                }}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendEdit}
                disabled={!editText.trim()}
                className="px-4 py-1.5 rounded-full bg-[#1c1b18] dark:bg-white text-white dark:text-[#18181a] text-xs font-bold hover:opacity-90 disabled:opacity-40 transition cursor-pointer shadow-xs"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Normal Message Card View */
        <div
          className={`relative max-w-[88%] rounded-2xl px-4 py-3.5 text-[13.5px] leading-relaxed contain-content ${
            isNew ? 'noska-message-enter' : ''
          } ${
            isUser
              ? 'bg-[#e8dfcf] dark:bg-[#322e28] text-[#181714] dark:text-[#f6f3ee] font-normal shadow-2xs border border-[#dad0be] dark:border-[#474139]'
              : 'bg-white/95 dark:bg-[#1b1b20]/95 text-[#181715] dark:text-[#f2f1ed] border border-black/[0.08] dark:border-white/[0.09] shadow-[0_2px_14px_rgba(0,0,0,0.035)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.3)]'
          } ${
            isError ? 'border-red-300 dark:border-red-800/60 bg-red-50/50 dark:bg-red-950/20' : ''
          } ${
            isCancelled ? 'opacity-80' : ''
          }`}
        >
          {/* Clean editorial <> AI glyph */}
          {!isUser && index > 0 && (
            <div className="absolute -left-7 top-3 text-[var(--muted)] opacity-75">
              <Code2 size={14} strokeWidth={2} />
            </div>
          )}

          {/* Output Token & Latency Metadata Header */}
          {!isUser && !isStreaming && hasVisibleBody && (message.model || message.latencyMs || estimatedTokens > 0) && (
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-black/[0.06] dark:border-white/[0.07] text-[10.5px] text-[#5c5851] dark:text-[#a8a49c]">
              <span className="font-mono font-medium truncate max-w-[200px]">
                {message.model || 'Noska AI'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                {estimatedTokens > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-black/[0.045] dark:bg-white/[0.07] font-medium">
                    ~{estimatedTokens} tokens
                  </span>
                )}
                {typeof message.latencyMs === 'number' && message.latencyMs > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-black/[0.045] dark:bg-white/[0.07] font-medium">
                    {(message.latencyMs / 1000).toFixed(1)}s
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Collapsible Chain-of-Thought */}
          {!isUser && thought && (
            <ThinkingBlock thought={thought} />
          )}

          {/* Content */}
          {isUser ? (
            <span className="whitespace-pre-wrap">{cleanText || rawMessageText}</span>
          ) : hasVisibleBody ? (
            <div className={`ai-md-container ${isStreaming ? 'noska-response-reveal' : ''}`}>
              {renderedHtml && <div dangerouslySetInnerHTML={{ __html: renderedHtml }} />}
              {extractedImages.length > 0 && (
                <GeneratedImageShowcase
                  images={extractedImages}
                  modelLabel={message.model}
                  onInsertToPage={onInsertBelow}
                />
              )}
              {/* Streaming cursor */}
              {isStreaming && (
                <span className="inline-block w-[2px] h-[14px] bg-[var(--accent)] ml-0.5 align-middle animate-pulse" />
              )}
              {!isStreaming && <LiveArtifactPreview text={cleanText || rawMessageText} />}
            </div>
          ) : (
            /* Reasoning-only or tool-only turn after stripping internal tags */
            !isStreaming && (
              <div className="ai-md-container text-[var(--muted)] italic text-[11.5px]">
                {thought
                  ? "Reasoning complete — expand Thought Process above."
                  : /<<TOOL:/i.test(rawMessageText)
                    ? "Executed workspace action."
                    : "No response content — click Retry to regenerate."}
              </div>
            )
          )}

          {/* Cancelled indicator */}
          {isCancelled && (
            <div className="mt-2 pt-1.5 border-t border-[var(--border)] flex items-center gap-1.5 text-[10px] text-[var(--muted)]">
              <span>⏹</span> Generation stopped
            </div>
          )}

          {/* Error state */}
          {isError && onRetry && (
            <div className="mt-2 pt-1.5 border-t border-red-200 dark:border-red-800/40 flex items-center gap-2">
              <span className="text-[10px] text-red-500 dark:text-red-400">Unable to generate response</span>
              <button
                onClick={onRetry}
                className="flex items-center gap-1 text-[10px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                <RotateCcw size={9} /> Retry
              </button>
            </div>
          )}

          {/* Sleek AI Action & Reaction Toolbar */}
          {showActions && (
            <AiMessageActions
              text={cleanText || rawMessageText}
              reactions={message.reactions}
              onCopy={onCopy}
              onInsertBelow={onInsertBelow}
              onReplace={onReplace}
              onBranch={() => onBranch?.(index)}
              onRetry={onRetry}
              onReaction={(reaction) => onReaction?.(index, reaction)}
            />
          )}
        </div>
      )}

      {/* User Message Action Buttons (Copy, Upload/Insert, Edit/Pencil, Retry) */}
      {isUser && !isEditing && (
        <UserActions
          text={cleanText || rawMessageText}
          onCopy={onCopy}
          onInsert={onInsertBelow}
          onStartEdit={() => setIsEditing(true)}
          onRetry={onRetry}
        />
      )}
    </div>
  );
}, (prev, next) => {
  return (
    prev.message.text === next.message.text &&
    prev.message.content === next.message.content &&
    prev.message.rawContent === next.message.rawContent &&
    prev.message.html === next.message.html &&
    prev.message.status === next.message.status &&
    prev.isLastAi === next.isLastAi &&
    prev.isStreaming === next.isStreaming &&
    prev.total === next.total &&
    prev.index === next.index &&
    prev.onRetry === next.onRetry &&
    prev.onEditAndResend === next.onEditAndResend &&
    prev.onInsertBelow === next.onInsertBelow &&
    prev.onCopy === next.onCopy
  );
});

/** Collapsible thinking/reasoning block */
function ThinkingBlock({ thought }: { thought: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-2.5 rounded-xl bg-[#ede8df]/50 dark:bg-white/5 border border-[#e8e4db] dark:border-white/10 overflow-hidden text-xs">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full px-3 py-1.5 flex items-center justify-between cursor-pointer font-mono text-[10.5px] text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white select-none transition-colors"
      >
        <span className="flex items-center gap-1.5 font-semibold">
          <Sparkles size={11} className="text-purple-500" />
          <span>Thought Process</span>
        </span>
        <ChevronDown size={11} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-3 pb-2.5 pt-1 text-[11px] text-[#706c64] dark:text-[#a09c94] border-t border-[#e8e4db]/60 dark:border-white/5 whitespace-pre-wrap font-sans leading-relaxed">
          {thought}
        </div>
      )}
    </div>
  );
}

export default ChatMessage;
