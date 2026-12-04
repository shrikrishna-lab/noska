import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import type { ChangeEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import {
  X, Sparkles, ChevronDown, BookOpen, PenLine, BarChart3,
  CheckSquare, Languages, Wand2, Table, Brain,
  FileText, ListTodo, Code2, Globe, Cpu, Settings2,
  Calendar, Inbox, LayoutDashboard, LayoutGrid, Hash, Users, Briefcase,
  Home, MessageSquare, History, RotateCcw, SlidersHorizontal,
  Plus, Link, Paperclip, Search, Mic, AtSign, Terminal,
  ChevronRight, Bot, Zap, ShieldCheck, CheckCircle2, XCircle, AlertCircle,
  Loader2, Clock, ArrowUp, ArrowRight, Lightbulb, Check, ThumbsUp, ThumbsDown, Copy,
  ArrowDownToLine, Trash2, RefreshCw, Square, Volume2, VolumeX
} from "lucide-react";
import { aiManager } from "../ai/AIManager";
import { modelRegistry } from "../ai/models/ModelRegistry";
import { modelCatalogService } from "../ai/ModelCatalogService";
import { getProvider } from "../ai/providers";
import { getRealAiModels, matchesModelCategory, type AiModel, type ModelCategory } from "./ui/ai-prompt-input";
import { getAgentList, getAgent } from "../ai/agents";
import { uid, now, timeAgo } from "../utils/helpers";
import { getAllRelations } from "../utils/pageLinks";
import { hasToolCalls, stripToolCalls } from "../ai/tools";
import { stripThinking } from "../utils/thinking";
import { PageContextPicker } from "./ai/PageContextPicker";
import { matchNavigationCommand, viewLabel } from "../lib/viewTargets";
import { loadReminders, subscribeReminders } from "../lib/reminders";
import { renderAIMarkdown } from "../utils/aiMarkdownRenderer";
import {
  classifyIntent,
  classifyIntentSmart,
  isAgenticIntent,
  agentRuntime,
  FULL_AUTO_PERMISSIONS,
  proposeAgent,
  proposeAutomation,
  describeTrigger,
  respondToApproval,
  getPendingApprovals,
  subscribeApprovals,
} from "../ai/runtime";
import type { AgentProposal, AutomationProposal, ApprovalRequest, StepProgress, ToolContextLike } from "../ai/runtime";
import { saveAgent, blankAgent } from "../features/agents/agentStore";
import { saveAutomation, blankAutomation } from "../features/automations/automationStore";
import { refreshDefinitions } from "../intelligence/triggerService";
import { useStreamBuffer } from "./ai/useStreamBuffer";
import { initializeMemory } from "../ai/memory";
import { readFileAsAttachment, type AIAttachment } from "../ai/multimodal";
import ImageGeneratingAnimation from "./ai/ImageGeneratingAnimation";
import ScrollToLatestButton from "./ai/ScrollToLatestButton";
import { capture } from "../lib/posthog";
import { useWorkspace } from "../contexts/WorkspaceContext";
import type { Page, AIChat } from "../lib/supabaseService";
import type { Block } from "../../types/blocks";
import { LiquidMetalButton } from "./ui/liquid-metal-button";
import { cn } from "../lib/utils";
import { isDockedViewport, DOCKED_PANEL_MIN_WIDTH } from "../platform";
import { SPRING_PRESETS, useReducedMotion, motionSafe } from "../features/motion/MotionSystem";

const SPRING = { type: "spring", stiffness: 400, damping: 28 } as const;
const SPRING_STIFF = { type: "spring", stiffness: 500, damping: 35 } as const;

const LANGUAGES = [
  "Spanish", "French", "German", "Italian", "Portuguese",
  "Japanese", "Korean", "Chinese", "Arabic", "Russian",
  "Dutch", "Polish", "Turkish", "Vietnamese", "Thai"
];

/** Shared shape for the AI_ACTIONS / QUICK_ACTIONS entries below — `icon`
 * is always a real lucide-react component here (unlike Sidebar.jsx's
 * NoskaNavItem, no inline zero-arg icon components are used in this
 * file), so a plain LucideIcon is accurate without needing the wider
 * union pattern PageTree.tsx uses for its mixed icon sets. */
interface AIActionDef {
  id: string;
  icon: LucideIcon;
  label: string;
  prompt?: string;
}

const AI_ACTIONS: AIActionDef[] = [
  { id: "summarize", icon: BookOpen, label: "Summarize", prompt: "Summarize this page in 3 concise bullet points" },
  { id: "rewrite", icon: PenLine, label: "Rewrite", prompt: "Rewrite this page to be clearer and more concise" },
  { id: "translate", icon: Languages, label: "Translate", prompt: "Translate this page to {lang}. Keep the structure." },
  { id: "analyze", icon: BarChart3, label: "Analyze", prompt: "Analyze this page and give 5 key insights" },
  { id: "extract", icon: CheckSquare, label: "Extract Tasks", prompt: "Extract all action items and tasks from this page" },
  { id: "improve", icon: Wand2, label: "Improve Writing", prompt: "Improve the writing quality of this page" },
  { id: "table", icon: Table, label: "Generate Table", prompt: "Create a structured table from the content on this page" },
  { id: "database", icon: LayoutDashboard, label: "Database", prompt: "Convert this page content into a database" },
  { id: "explain", icon: Brain, label: "Explain", prompt: "Explain the content of this page in simple terms" },
  { id: "grammar", icon: FileText, label: "Fix Grammar", prompt: "Fix any grammar and spelling issues on this page" },
  { id: "outline", icon: ListTodo, label: "Outline", prompt: "Create a structured outline with sections and subsections" },
  { id: "docs", icon: Code2, label: "Documentation", prompt: "Generate API documentation from this content" }
];

const QUICK_ACTIONS: AIActionDef[] = [
  { id: "summarize", icon: BookOpen, label: "Summarize" },
  { id: "translate", icon: Languages, label: "Translate" },
  { id: "rewrite", icon: PenLine, label: "Rewrite" },
  { id: "extract", icon: CheckSquare, label: "Extract Tasks" },
  { id: "continue", icon: MessageSquare, label: "Continue" },
  { id: "generate", icon: Sparkles, label: "Generate" },
  { id: "flashcards", icon: LayoutDashboard, label: "Flashcards" },
];

/** Intent-level power actions (#27/#38/#39) — these prefill requests that
 * route through the runtime's proposal flow or tool-capable steps. */
const WORKFLOW_ACTIONS: AIActionDef[] = [
  {
    id: "agentify",
    icon: Bot,
    label: "Agent",
    prompt: "Create an agent that regularly reviews \"{title}\" and keeps it up to date: check its todos, summarize progress, and flag anything stale.",
  },
  {
    id: "automate_this",
    icon: Zap,
    label: "Automation",
    prompt: "Every week, review \"{title}\" and create a summary of what changed.",
  },
  {
    id: "study_cards",
    icon: Brain,
    label: "Study cards",
    prompt: "Turn this page's key concepts into flashcard question-answer pairs as todo items.",
  },
  {
    id: "into_tasks",
    icon: ListTodo,
    label: "Tasks",
    prompt: "Extract every action item on this page into clear todo blocks with owners where identifiable.",
  },
  {
    id: "into_summary",
    icon: BookOpen,
    label: "Summary",
    prompt: "Add a concise summary section at the top of this page capturing its key points.",
  },
];

interface ViewMetaEntry {
  icon: LucideIcon;
  label: string;
}

const VIEW_META: Record<string, ViewMetaEntry> = {
  page: { icon: Globe, label: "Page" },
  home: { icon: Home, label: "Home" },
  calendar: { icon: Calendar, label: "Calendar" },
  inbox: { icon: Inbox, label: "Inbox" },
  canvas: { icon: LayoutDashboard, label: "Canvas" },
  graph: { icon: LayoutGrid, label: "Graph" },
  chats: { icon: Hash, label: "Chats" },
  shared: { icon: Users, label: "Shared" },
  meetings: { icon: Briefcase, label: "Meetings" },
};

/** Chat message shape actually produced/consumed here and in
 * ChatMessageBubble below — `text`/`html` are legacy/alternate fields
 * some older messages may carry (read via `message.text || message.content`
 * throughout), kept optional rather than assumed present since this file
 * never normalizes them away. `runSteps` marks a live agentic progress
 * bubble emitted by the shared runtime. */
interface AIChatMessage {
  id: string;
  role: string;
  content?: string;
  text?: string;
  html?: string;
  createdAt?: string;
  model?: string;
  provider?: string;
  latencyMs?: number;
  runId?: string;
  runSteps?: StepProgress[];
  runStatus?: "running" | "completed" | "failed" | "interrupted";
  /** Why the run failed. Populated by the runtime; shown in the progress bubble. */
  runErrors?: string[];
  /** Live model text streamed while the run is in progress. */
  liveText?: string;
}

/** Shape of `toolContext`, passed straight through to
 * `executeAllToolCalls` (src/ai/tools.ts) — mirrors the object literal
 * built by `toolContext` in src/App.tsx's `useMemo`. `actions` methods are
 * typed loosely (parameters that tools.ts passes positionally) since
 * tools.ts itself accepts them untyped (`context.actions.createPage(...)`
 * etc. with no shared interface declared there); redefining a stricter
 * shape here wouldn't be enforced on the producing side anyway. */
interface ToolContextActions {
  createPage: (title: string, icon?: string, content?: string, tags?: string) => string;
  openView: (view: string) => string;
  openPage: (pageId: string) => string;
  renamePage: (title: string) => void;
  appendBlocks: (blocks: Block[]) => void;
  setPageTags: (tags: unknown[]) => void;
  updateAnyPage: (id: string, patch: Partial<Page>) => void;
  replaceBlocks: (blocks: Block[]) => void;
  insertBlock: (index: number, block: Block) => void;
  deleteBlock: (blockId: string) => void;
  updateBlockById: (blockId: string, patch: Record<string, unknown>) => void;
  undo: () => void;
  redo: () => void;
}

interface ToolContextShape {
  currentPage: Page | undefined;
  pages: Page[];
  actions: ToolContextActions;
}

interface AIRightPanelProps {
  open: boolean;
  onClose: () => void;
  page: Page | undefined;
  pages: Page[];
  appView: string;
  pageMode: string;
  /** Pages open in other panes/tabs (split-view context) — surfaced to the
   * AI so "the other pane" is meaningful and agents can target them. */
  openPanePages?: Page[];
  apiKey: string;
  aiProvider: string;
  nvidiaKey: string;
  aiChats?: AIChat[];
  activeChatId: string | null;
  onChatsChange?: (chats: AIChat[]) => void;
  onActiveChat?: (chatId: string | null) => void;
  onNewChat?: (chatId?: string | null) => void;
  onSelectChat?: (chatId: string) => void;
  onDeleteChat?: (chatId: string) => void;
  onRenameChat?: (chatId: string, name: string) => void;
  onPagePatch?: (patch: Partial<Page>) => void;
  onInsert?: (blocks: Block[]) => void;
  onAppend?: (blocks: Block[]) => void;
  onReplaceText?: (text: string) => void;
  onToast?: (message: string) => void;
  /** Switches the active document context, driven by the page picker pill. */
  onSelectPage?: (page: Page) => void;
  toolContext: ToolContextShape;
  /** Locked (over-limit) workspace: sending is disabled, panel is read-only. */
  locked?: boolean;
  /** Spoken command handed off from the voice agent (unknown to the
   * deterministic parser) — auto-sent through the agentic pipeline. */
  seedPrompt?: string | null;
  onSeedConsumed?: () => void;
}

/**
* Live catalog, grouped by provider.
*
* This picker used to read `getAllProviders()` — the static registry in
* providers.ts — while the prompt-input model picker read the live
* ModelRegistry. The two therefore disagreed: this one could offer a retired
* model, and it had no notion of a model being free or of which providers are
* actually configured. Both now read getRealAiModels(), which is the same
* source the other picker uses and the only one that knows about free tiers,
* the OpenCode-client-only gate, and per-provider key state.
*
* Extracted so it can be tested without mounting the panel.
*/
export function buildProviderCatalog(models: AiModel[]) {
  const map = new Map<string, { id: string; name: string; type: "cloud" | "local"; configured: boolean; models: AiModel[] }>();
  for (const m of models) {
    if (!map.has(m.providerId)) {
      map.set(m.providerId, {
        id: m.providerId,
        name: m.providerName,
        type: m.providerType,
        configured: m.configured || m.providerType === "local",
        models: [],
      });
    }
    map.get(m.providerId)!.models.push(m);
  }
  return Array.from(map.values());
}
export default function AIRightPanel({
  open, onClose, page, pages, appView, pageMode, openPanePages = [],
  apiKey, aiProvider, nvidiaKey,
  aiChats = [], activeChatId, onChatsChange, onActiveChat, onNewChat,
  onSelectChat, onDeleteChat, onRenameChat, onPagePatch, onInsert,
  onAppend, onReplaceText, onToast, toolContext, seedPrompt, onSeedConsumed,
  onSelectPage,
  locked = false
}: AIRightPanelProps) {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeAgent, setActiveAgent] = useState("assistant");
  const [actionsOpen, setActionsOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [targetLang, setTargetLang] = useState("Spanish");
  const [tokenEstimate, setTokenEstimate] = useState(0);
  const [attachments, setAttachments] = useState<AIAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const [{ activeWorkspaceId }] = useWorkspace();
  const chatWorkspaceId = page?.workspaceId ?? activeWorkspaceId ?? null;

  const pageId = page?.id;
  const relations = useMemo(() => {
    if (!pageId) return { backlinks: [], outgoing: [] };
    return getAllRelations(pageId, pages);
  }, [pageId, pages]);
  const linkedPages = useMemo(() => {
    const seen = new Set();
    return [...relations.backlinks, ...relations.outgoing].filter(l => {
      if (seen.has(l.pageId)) return false;
      seen.add(l.pageId);
      return true;
    });
  }, [relations]);
  const [showHistory, setShowHistory] = useState(false);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  /** Category filter chips, shared with the prompt-input model picker. */
  const [modelCategory, setModelCategory] = React.useState<ModelCategory>("all");
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [aiMode, setAiMode] = useState("Inspiration");
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [generatingImagePrompt, setGeneratingImagePrompt] = useState<string | undefined>(undefined);
  const [isScrolledUp, setIsScrolledUp] = useState(false);

  const handleChatScroll = useCallback(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsScrolledUp(distanceFromBottom > 48);
  }, []);

  const scrollToLatest = useCallback(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setIsScrolledUp(false);
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  // The composer is a <textarea> (multi-line prompts must survive newlines).
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const currentAgent = getAgent(activeAgent);
  const agents = getAgentList();
  const isConfigured = aiManager.isConfigured();
  const providerName = aiManager.getActiveProviderName();
  const modelName = aiManager.getActiveModelName();
  const activeModelId = aiManager.getActiveModel();

  /**
   * Re-derive the catalog whenever a provider key changes or a background
   * discovery refresh lands.
   *
   * This was `useMemo(..., [])`, so getRealAiModels() ran once when the panel
   * first mounted and never again. Adding an API key afterwards updated
   * aiManager and re-ran model discovery, but this panel kept serving the
   * snapshot it took at mount — so a newly configured provider stayed
   * "Connect" and its models stayed invisible until the whole panel remounted.
   *
   * aiManager notifies on every setProviderConfig, and the registry notifies
   * when refreshProvider finishes for that provider, so both ends are covered.
   */
  const [catalogVersion, setCatalogVersion] = useState(0);
  useEffect(() => {
    const bump = () => setCatalogVersion((v) => v + 1);
    const offManager = aiManager.subscribe(bump);
    const offRegistry = modelRegistry.subscribe(bump);
    const offCatalog = modelCatalogService.subscribe(bump);
    return () => {
      offManager();
      offRegistry();
      offCatalog();
    };
  }, []);

  const catalogProviders = useMemo(
    () => buildProviderCatalog(getRealAiModels()),
    // catalogVersion is the invalidation signal for provider config + discovery.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalogVersion]
  );

  const filteredProviders = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();

    return catalogProviders
      .map((prov) => {
        let scoped = prov.models;

        // The Free chip is the only category that additionally requires a key.
        // A free model behind a provider you have not configured is just a 401
        // waiting to happen, so it is not an offer.
        if (modelCategory === "free" && !prov.configured) return null;

        scoped = scoped.filter((m) => matchesModelCategory(m, modelCategory, Boolean(q)));

        if (q) {
          const matchesProv = prov.name.toLowerCase().includes(q) || prov.id.toLowerCase().includes(q);
          const matching = scoped.filter(
            (m) => m.label.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
          );
          if (matchesProv) return { ...prov, models: scoped };
          if (matching.length > 0) return { ...prov, models: matching };
          return null;
        }
        if (scoped.length === 0) return null;
        return { ...prov, models: scoped };
      })
      .filter(Boolean) as typeof catalogProviders;
  }, [catalogProviders, modelSearch, modelCategory]);

  /** Counts for the chip row, so a chip that would show nothing can say so. */
  const categoryCounts = useMemo(() => {
    const counts = {} as Record<ModelCategory, number>;
    for (const cat of ["ready", "free", "flagship", "reasoning", "local", "connect", "sunset"] as ModelCategory[]) {
      counts[cat] = catalogProviders.reduce(
        (n, p) =>
          n +
          (cat === "free" && !p.configured ? 0 : p.models.filter((m) => matchesModelCategory(m, cat, false)).length),
        0
      );
    }
    return counts;
  }, [catalogProviders]);

  const handleSelectModel = (providerId: string, modelId: string) => {
    aiManager.setActiveProvider(providerId, modelId);
    setShowModelPicker(false);
    onToast?.(`Switched AI Model to ${modelId}`);
  };

  const currentView = useMemo(() => {
    const effectiveView = pageMode === "canvas" ? "canvas" : pageMode === "graph" ? "graph" : appView;
    return VIEW_META[effectiveView] || { icon: Globe, label: "Workspace" };
  }, [appView, pageMode]);

  const contextLabel = useMemo(() => {
    if (page && (appView === "page" || appView === undefined)) {
      return page.title || "Untitled";
    }
    return currentView.label;
  }, [page, appView, currentView]);

  useEffect(() => {
    if (activeChatId) {
      const chat = aiChats.find(c => c.id === activeChatId);
      if (chat?.messages?.length) {
        setMessages(chat.messages as AIChatMessage[]);
      }
    } else {
      setMessages([]);
    }
  }, [activeChatId, open]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const ensureActiveChat = useCallback(() => {
    let chatId = activeChatId;
    if (!chatId) {
      chatId = uid();
      const chat = { id: chatId, name: "New Chat", messages: [], createdAt: now(), updatedAt: now(), chatType: "private", workspaceId: chatWorkspaceId } as unknown as AIChat;
      onChatsChange?.([...aiChats, chat]);
      onActiveChat?.(chatId);
    }
    return chatId;
  }, [activeChatId, aiChats, onChatsChange, onActiveChat, chatWorkspaceId]);

  /** Live agentic run state — progress bubble + proposal card. */
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeSteps, setActiveSteps] = useState<StepProgress[]>([]);
  const [agentProposal, setAgentProposal] = useState<AgentProposal | null>(null);
  const [automationProposal, setAutomationProposal] = useState<AutomationProposal | null>(null);
  const [proposalBusy, setProposalBusy] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalRequest[]>([]);
  /** Draft answers for clarification requests (keyed by approval id). */
  const [clarifyDrafts, setClarifyDrafts] = useState<Record<string, string>>({});
  /** Spoken replies: final assistant messages are read aloud when enabled. */
  const [autoSpeak, setAutoSpeak] = useState(() => {
    try { return localStorage.getItem("noska_ai_autospeak") === "1"; } catch { return false; }
  });
  const spokenIdRef = useRef<string | null>(null);

  const toggleAutoSpeak = useCallback(() => {
    setAutoSpeak(prev => {
      const next = !prev;
      try { localStorage.setItem("noska_ai_autospeak", next ? "1" : "0"); } catch { /* ignore */ }
      if (!next && typeof window !== "undefined") window.speechSynthesis?.cancel();
      return next;
    });
  }, []);

  useEffect(() => {
    if (!autoSpeak || loading) return;
    const last = messages[messages.length - 1];
    const text = String(last?.content || "").trim();
    if (!last || last.role !== "assistant" || last.runSteps || !text || spokenIdRef.current === last.id) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    spokenIdRef.current = last.id;
    const speakable = text
      .replace(/```[\s\S]*?```/g, " Code block omitted. ")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\[([^\]]+)\]\(([^)]*)\)/g, "$1")
      .replace(/[*_#>`~|]/g, " ")
      .replace(/\s{2,}/g, " ")
      .slice(0, 800);
    if (!speakable.trim()) return;
    const utterance = new SpeechSynthesisUtterance(speakable);
    utterance.rate = 1.05;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, [messages, autoSpeak, loading]);

  // Stop speaking when the panel closes or the component unmounts.
  useEffect(() => {
    if (!open && typeof window !== "undefined") window.speechSynthesis?.cancel();
    return () => { if (typeof window !== "undefined") window.speechSynthesis?.cancel(); };
  }, [open]);

  // ── Proactive suggestions (conservative) ─────────────────────────────
  // Surface up to 3 starter prompts from live workspace state on a fresh
  // chat. They never auto-run — tapping one just sends the prompt.
  const [remindersTick, setRemindersTick] = useState(0);
  useEffect(() => subscribeReminders(() => setRemindersTick(t => t + 1)), []);
  const suggestions = useMemo(() => {
    void remindersTick;
    const out: string[] = [];
    try {
      const pending = loadReminders().filter(r => !r.dismissed);
      const today = new Date().toISOString().slice(0, 10);
      const dueToday = pending.filter(r => String(r.date || "").slice(0, 10) === today).length;
      if (dueToday > 0) out.push(`Catch me up on today (${dueToday} reminder${dueToday === 1 ? "" : "s"} due)`);
      else if (pending.length > 0) out.push("Catch me up on everything");
      const pages = toolContext.pages || [];
      const openTodos = pages.reduce((sum, p) => p.trashed ? sum : sum + (p.blocks || []).filter(b => b.type === "todo" && !b.checked).length, 0);
      if (openTodos >= 3) out.push(`What should I tackle first from my ${openTodos} open todos?`);
      const staleCount = pages.filter(p => !p.trashed && p.updatedAt && Date.now() - new Date(p.updatedAt).getTime() > 30 * 864e5).length;
      if (staleCount >= 3) out.push(`Review my ${staleCount} pages untouched for a month`);
    } catch { /* suggestions are best-effort */ }
    return out.slice(0, 3);
  }, [toolContext.pages, remindersTick]);

  useEffect(() => subscribeApprovals((list) => setPendingApprovals(list)), []);

  // ── Live streaming (rAF-batched) + stop support ───────────────────────
  const streamBuffer = useStreamBuffer();
  const abortRef = useRef<AbortController | null>(null);
  const streamingMsgIdRef = useRef<string | null>(null);
  useEffect(() => {
    streamBuffer.onFlush((accumulated) => {
      const targetId = streamingMsgIdRef.current;
      if (!targetId) return;
      // Strip reasoning mid-stream too, otherwise the model's <think> block
      // flashes into view before the final render removes it.
      setMessages(prev => prev.map(m => m.id === targetId ? { ...m, content: stripThinking(stripToolCalls(accumulated)) } : m));
    });
  }, [streamBuffer]);

  const handleSend = useCallback(async (text: string) => {
    if (!text?.trim() || loading) return;
    if (lockedRef.current) {
      onToast?.("This workspace is locked and read-only — upgrade your plan to use AI. Import and export still work.");
      return;
    }
    const chatId = ensureActiveChat();
    const userMsg: AIChatMessage = { id: uid(), role: "user", content: text, createdAt: now() };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setPrompt("");
    setLoading(true);

    capture("ai_generation", { model: aiProvider, provider: aiProvider });
    setTokenEstimate(prev => prev + Math.ceil(text.length / 4));

    const existing = aiChats.find(c => c.id === chatId);
    const updatedChat: AIChat = existing
      ? { ...existing, messages: updatedMessages, updatedAt: now(), name: (existing.name === "New Chat" || !existing.name) ? text.slice(0, 36) : existing.name }
      : { id: chatId, name: text.slice(0, 36), messages: updatedMessages, createdAt: now(), updatedAt: now(), chatType: "private", workspaceId: chatWorkspaceId } as unknown as AIChat;

    const chats = existing
      ? (aiChats.map(c => c.id === chatId ? updatedChat : c) as unknown as AIChat[])
      : ([...aiChats, updatedChat] as unknown as AIChat[]);
    onChatsChange?.(chats);

    // ── Deterministic navigation fast-path ("open inbox", "go to my tasks",
    // "open page X") — instant and free, never depends on the model emitting
    // a tool call. Only fires on clean navigation phrasings. ──
    const fastNav = matchNavigationCommand(text, toolContext.pages);
    if (fastNav) {
      let reply = "";
      if (fastNav.kind === "view") {
        toolContext.actions.openView?.(fastNav.view!);
        reply = `Opened **${viewLabel(fastNav.view!)}** for you.`;
      } else if (fastNav.pageId) {
        toolContext.actions.openPage?.(fastNav.pageId);
        reply = `Opened **${fastNav.pageTitle}**.`;
      }
      if (reply) {
        const navMsg: AIChatMessage = { id: uid(), role: "assistant", content: reply, createdAt: now() };
        const navMessages = [...updatedMessages, navMsg];
        setMessages(navMessages);
        onChatsChange?.(chats.map(c => c.id === chatId ? { ...c, messages: navMessages, updatedAt: now() } : c) as unknown as AIChat[]);
        return;
      }
    }

    // ── Intelligent routing (rules first, LLM refinement for ambiguous
    // multi-step asks) ───────────────────────────────────────────────────
    const intentResult = await classifyIntentSmart(text);

    try {
      if (intentResult.intent === "agent_intent" || intentResult.intent === "automation_intent") {
        // Propose — never silently create (product rule).
        setLoading(false);
        setProposalBusy(true);
        try {
          if (intentResult.intent === "agent_intent") {
            setAgentProposal(await proposeAgent(text));
          } else {
            setAutomationProposal(await proposeAutomation(text));
          }
        } finally {
          setProposalBusy(false);
        }
        const infoMsg: AIChatMessage = {
          id: uid(), role: "assistant", createdAt: now(),
          content: intentResult.intent === "agent_intent"
            ? "I've drafted an agent for you below — review it before creating."
            : "I've drafted an automation for you below — review it before creating.",
        };
        setMessages(prev => [...prev, infoMsg]);
        return;
      }

      if (isAgenticIntent(intentResult.intent) && aiManager.isConfigured()) {
        // ── Agentic execution with live progress ─────────────────────
        const progressMsgId = uid();
        const progressMsg: AIChatMessage = { id: progressMsgId, role: "assistant", createdAt: now(), runSteps: [], runStatus: "running", runId: "" };
        setMessages([...updatedMessages, progressMsg]);

        // Split-pane context (#36): tell the worker about other open panes
        // so "the page in the other pane" is actionable.
        const otherPanes = openPanePages.filter(p => p.id !== page?.id);
        const paneNote = otherPanes.length > 0
          ? `\n\nOther pages currently open in split panes: ${otherPanes.slice(0, 5).map(p => `"${p.title}"`).join(", ")}. If the user refers to another open page, work on that one.`
          : "";

        const run = await agentRuntime.execute({
          goal: text,
          sourceId: "noska-ai",
          sourceKind: "ai",
          trigger: "manual",
          instructions: paneNote || undefined,
          // Recent conversation so the agent resolves follow-ups ("now add a
          // todo to that page") against what was said before.
          history: updatedMessages.slice(0, -1).map(m => ({
            role: m.role === "assistant" ? "assistant" : "user",
            content: String(m.content || m.text || ""),
          })).filter(m => m.content.trim()).slice(-8),
          getContext: () => ({
            currentPage: toolContext.currentPage,
            pages: toolContext.pages,
            aiChats,
            activeChatId: chatId,
            actions: {
              ...(toolContext.actions as unknown as Record<string, (...args: unknown[]) => unknown>),
              updateChats: (next: AIChat[]) => onChatsChange?.(next),
              setActiveChat: (id: string | null) => onActiveChat?.(id),
            },
          }),
          onProgress: (steps, r) => {
            setActiveRunId(r.id);
            setActiveSteps(steps);
            setMessages(prev => prev.map(m => m.id === progressMsgId ? { ...m, runSteps: steps, runStatus: r.status as AIChatMessage["runStatus"], runId: r.id, runErrors: r.errors } : m));
          },
          onLiveText: (chunk) => {
            setMessages(prev => prev.map(m => m.id === progressMsgId ? { ...m, liveText: chunk } : m));
          },
        });

        setActiveRunId(null);
        let finalContent = run.summary || (run.status === "completed" ? "Done." : "Something went wrong — see the steps above.");
        for (const tc of run.toolCalls || []) {
          const raw = (tc as unknown as { rawResult?: { imageUrl?: string } })?.rawResult;
          if (tc.name === "image_generate" && tc.ok && raw?.imageUrl && !finalContent.includes(raw.imageUrl)) {
            const safeAlt = (text || "Generated image").replace(/[\[\]\(\)]/g, "");
            finalContent = `![${safeAlt}](${raw.imageUrl})\n\n${finalContent}`;
          }
        }
        const finalMsg: AIChatMessage = { id: uid(), role: "assistant", content: finalContent, createdAt: now(), model: modelName, provider: providerName };
        let doneMessages = [...updatedMessages, progressMsg];
        // Replace the progress bubble's status; append summary message
        doneMessages = doneMessages.map(m => m.id === progressMsgId ? { ...m, runSteps: run.steps, runStatus: run.status as AIChatMessage["runStatus"], runErrors: run.errors } : m);
        doneMessages = [...doneMessages, finalMsg];
        setMessages(doneMessages);
        onChatsChange?.(chats.map(c => c.id === chatId ? { ...c, messages: doneMessages, updatedAt: now() } : c) as unknown as AIChat[]);
        return;
      }

      await initializeMemory().catch(() => { });

      if (aiManager.isActiveModelImageOnly()) {
        const startedAt = Date.now();
        setIsGeneratingImage(true);
        setGeneratingImagePrompt(text);
        const controller = new AbortController();
        abortRef.current = controller;
        try {
          const generated = await aiManager.generateImage({ prompt: text, signal: controller.signal });
          const latencyMs = Date.now() - startedAt;
          const safeAlt = (text || "Generated image").replace(/[\[\]\(\)]/g, "");
          const imgMarkdown = generated.revisedPrompt
            ? `![${safeAlt}](${generated.dataUrl})\n\n*Prompt:* ${generated.revisedPrompt}`
            : `![${safeAlt}](${generated.dataUrl})`;
          const imgMsg: AIChatMessage = {
            id: uid(),
            role: "assistant",
            content: imgMarkdown,
            createdAt: now(),
            model: modelName,
            provider: generated.provider || providerName,
            latencyMs,
          };
          const doneMessages = [...updatedMessages, imgMsg];
          setMessages(doneMessages);
          onChatsChange?.(chats.map(c => c.id === chatId ? { ...c, messages: doneMessages, updatedAt: now() } : c) as unknown as AIChat[]);
          return;
        } finally {
          setIsGeneratingImage(false);
          setGeneratingImagePrompt(undefined);
          abortRef.current = null;
        }
      }

      // ── Plain conversational Q&A — streamed live with rAF batching ──
      const startedAt = Date.now();
      const assistantMeta = { model: modelName, provider: providerName, latencyMs: 0 };
      const aiMsgId = uid();
      const aiPlaceholder: AIChatMessage = { id: aiMsgId, role: "assistant", content: "", createdAt: now(), ...assistantMeta };
      setMessages([...updatedMessages, aiPlaceholder]);

      // Selection-aware context: whatever block the user has selected on the
      // page is appended to the API payload (not the stored chat message) as
      // the primary focus hint, without changing the visible chat history.
      const apiMessages: Array<{ role: string; content: string }> = updatedMessages.map(m => ({ role: m.role, content: m.content || m.text || "" }));
      const selectedBlock = page?.blocks?.find((b) => (b as unknown as { selected?: boolean }).selected);
      const selectedText = (selectedBlock as unknown as { text?: string } | undefined)?.text || "";
      if (selectedText.trim() && apiMessages.length > 0) {
        const last = apiMessages[apiMessages.length - 1];
        apiMessages[apiMessages.length - 1] = {
          ...last,
          content: `${last.content}\n\n[System] The user has selected this text on the page — treat it as the primary focus when relevant:\n"""\n${selectedText}\n"""`,
        };
      }

      const controller = new AbortController();
      abortRef.current = controller;
      streamingMsgIdRef.current = aiMsgId;
      streamBuffer.reset();

      const pendingAttachments = attachments;
      if (pendingAttachments.length > 0) setAttachments([]);

      let streamed = "";
      try {
        streamed = await aiManager.stream({
          messages: apiMessages,
          attachments: pendingAttachments,
          page, pages,
          agent: activeAgent,
          signal: controller.signal,
          onChunk: (partial) => streamBuffer.appendChunk(partial),
        });
      } finally {
        streamBuffer.flush();
        streamingMsgIdRef.current = null;
        abortRef.current = null;
      }
      const latencyMs = Date.now() - startedAt;
      setTokenEstimate(prev => prev + Math.ceil(streamed.length / 4));

      let processedMessages: AIChatMessage[] = [...updatedMessages];

      if (hasToolCalls(streamed)) {
        const cleaned = stripToolCalls(streamed);
        if (cleaned?.trim()) {
          const toolMsg: AIChatMessage = { id: uid(), role: "assistant", content: cleaned, createdAt: now(), ...assistantMeta, latencyMs };
          processedMessages = [...processedMessages, toolMsg];
          setMessages(processedMessages);
        }
        const imgMatch = /<<TOOL:image_generate>>([\s\S]*?)<<\/TOOL>>/i.exec(streamed);
        if (imgMatch) {
          setIsGeneratingImage(true);
          try {
            const parsed = JSON.parse(imgMatch[1]);
            setGeneratingImagePrompt(typeof parsed?.prompt === "string" ? parsed.prompt : text);
          } catch {
            setGeneratingImagePrompt(text);
          }
        }
        let toolResults: Array<{ name: string; ok: boolean; error?: string; result?: unknown }> = [];
        try {
          toolResults = await agentRuntime.executeToolCalls(streamed, {
            goal: text,
            sourceId: "noska-ai",
            sourceKind: "ai",
            trigger: "manual",
            permissions: FULL_AUTO_PERMISSIONS,
            getContext: () => ({
              ...(toolContext as unknown as Record<string, unknown>),
              aiChats,
              activeChatId: chatId,
              actions: {
                ...(toolContext.actions as unknown as Record<string, (...args: unknown[]) => unknown>),
                updateChats: (next: AIChat[]) => onChatsChange?.(next),
                setActiveChat: (id: string | null) => onActiveChat?.(id),
              },
            }) as unknown as ToolContextLike,
          });
        } finally {
          setIsGeneratingImage(false);
          setGeneratingImagePrompt(undefined);
        }
        const toolResultText = toolResults.map((r) => {
          if (r.error) return `Tool: ${r.name}\nResult: Error: ${r.error}`;
          const rawJson = JSON.stringify(r.result, (key, val) =>
            key === "imageUrl" && typeof val === "string" && val.startsWith("data:image/")
              ? "[inline generated image]"
              : val
            , 2);
          return `Tool: ${r.name}\nResult: ${rawJson}`;
        }).join("\n\n");

        // Follow-up synthesis — also streamed so users see progress immediately.
        const followUpId = uid();
        const followUpPlaceholder: AIChatMessage = { id: followUpId, role: "assistant", content: "", createdAt: now(), ...assistantMeta };
        setMessages(prev => [...prev.filter(m => m.id !== aiMsgId || cleaned?.trim()), followUpPlaceholder]);
        streamingMsgIdRef.current = followUpId;
        streamBuffer.reset();
        let followUp = "";
        try {
          followUp = await aiManager.stream({
            messages: [
              ...apiMessages,
              ...(cleaned?.trim() ? [{ role: "assistant", content: cleaned }] : []),
              { role: "user", content: `Tool execution results:\n${toolResultText}\n\nSummarize or continue based on these results.` },
            ],
            page, pages,
            agent: activeAgent,
            signal: controller.signal,
            onChunk: (partial) => streamBuffer.appendChunk(partial),
          });
        } finally {
          streamBuffer.flush();
          streamingMsgIdRef.current = null;
        }
        let finalContent = hasToolCalls(followUp) ? stripToolCalls(followUp) : followUp;
        for (const r of toolResults) {
          if (r.name === "image_generate" && r.ok && r.result && typeof r.result === "object") {
            const imgUrl = (r.result as { imageUrl?: string }).imageUrl;
            if (imgUrl && !finalContent.includes(imgUrl)) {
              const safeAlt = (text || "Generated image").replace(/[\[\]\(\)]/g, "");
              finalContent = `![${safeAlt}](${imgUrl})\n\n${finalContent}`;
            }
          }
        }
        processedMessages = [...processedMessages, { id: followUpId, role: "assistant", content: finalContent, createdAt: now(), ...assistantMeta, latencyMs }];
      } else {
        const aiMsg: AIChatMessage = { id: aiMsgId, role: "assistant", content: streamed, createdAt: now(), ...assistantMeta, latencyMs };
        processedMessages = [...processedMessages, aiMsg];
      }

      setMessages(processedMessages);
      const finalChats = chats.map(c => c.id === chatId ? { ...c, messages: processedMessages, updatedAt: now() } : c) as unknown as AIChat[];
      onChatsChange?.(finalChats);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : undefined;
      const stopped = message === "Generation stopped." || (err as { type?: string })?.type === "cancelled";
      const friendly = stopped
        ? "Generation stopped."
        : message?.includes("not configured") || message?.includes("API key")
          ? "AI provider not configured. Add an API key in Settings → AI Providers."
          : message?.includes("fetch") || message?.includes("network") || message?.includes("Failed to fetch")
            ? "Network error. Check your internet connection and try again."
            : message?.includes("timeout") || message?.includes("timed out")
              ? "AI request timed out. Try again or use a different model."
              : message || "AI request failed. Please try again.";
      const errMsg: AIChatMessage = { id: uid(), role: "assistant", content: friendly, createdAt: now(), model: modelName, provider: providerName };
      setMessages([...updatedMessages, errMsg]);
      onChatsChange?.(chats.map(c => c.id === chatId ? { ...c, messages: [...updatedMessages, errMsg], updatedAt: now() } : c) as unknown as AIChat[]);
    } finally {
      setLoading(false);
    }
  }, [loading, messages, aiChats, activeChatId, page, pages, appView, pageMode, activeAgent, openPanePages, apiKey, aiProvider, nvidiaKey, toolContext, onChatsChange, onActiveChat, ensureActiveChat, streamBuffer]);

  const handleStop = useCallback(() => {
    if (activeRunId) agentRuntime.abort(activeRunId);
    abortRef.current?.abort();
    abortRef.current = null;
  }, [activeRunId]);

  // ── Voice-agent handoff ───────────────────────────────────────────────
  // A spoken command the deterministic voice parser couldn't handle arrives
  // as seedPrompt and runs through the full agentic pipeline here.
  const consumedSeedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !seedPrompt || consumedSeedRef.current === seedPrompt) return;
    if (loading) return;
    consumedSeedRef.current = seedPrompt;
    onSeedConsumed?.();
    void handleSend(seedPrompt);
    // handleSend intentionally excluded: it changes every render; the seed
    // guard above ensures each seed fires exactly once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, seedPrompt, loading]);

  const handleQuickAction = useCallback((actionId: string) => {
    const action = AI_ACTIONS.find(a => a.id === actionId) || QUICK_ACTIONS.find(a => a.id === actionId) || WORKFLOW_ACTIONS.find(a => a.id === actionId);
    if (!action) return;
    const filled = action.prompt
      ? action.prompt.replace(/\{lang\}/g, targetLang).replace(/\{title\}/g, page?.title || "this page")
      : `/${action.label.toLowerCase()}`;
    // Workflow actions route into the proposal flow immediately.
    if (action.id === "agentify" || action.id === "automate_this") {
      void handleSend(filled);
      return;
    }
    setPrompt(filled);
    setTimeout(() => composerRef.current?.focus?.(), 50);
  }, [targetLang, page, handleSend]);

  const handleSwitchAgent = useCallback((agentId: string) => {
    setActiveAgent(agentId);
  }, []);

  const handleCreateAgentFromProposal = useCallback(async (proposal: AgentProposal) => {
    setProposalBusy(true);
    try {
      await saveAgent(blankAgent({
        name: proposal.name || "New Agent",
        description: proposal.description,
        icon: proposal.icon,
        instructions: proposal.instructions,
        trigger: proposal.trigger,
        contextScope: proposal.contextScope,
        permissions: proposal.permissions,
        status: "active",
      }));
      await refreshDefinitions();
      setAgentProposal(null);
      onToast?.(`Agent "${proposal.name}" created`);
      capture("agent_created_via_ai", { name: proposal.name });
    } catch {
      onToast?.("Couldn't create the agent — try again");
    } finally {
      setProposalBusy(false);
    }
  }, [onToast]);

  const handleCreateAutomationFromProposal = useCallback(async (proposal: AutomationProposal) => {
    setProposalBusy(true);
    try {
      await saveAutomation(blankAutomation({
        name: proposal.name || "New Automation",
        description: proposal.description,
        icon: proposal.icon,
        trigger: proposal.trigger,
        conditions: proposal.conditions ?? null,
        permissions: proposal.permissions,
        steps: proposal.actions.map(a => ({ id: uid(), label: a.label, kind: a.kind, instruction: a.instruction, toolName: a.toolName, toolParams: a.toolParams })),
        status: "active",
      }));
      await refreshDefinitions();
      setAutomationProposal(null);
      onToast?.(`Automation "${proposal.name}" created`);
      capture("automation_created_via_ai", { name: proposal.name });
    } catch {
      onToast?.("Couldn't create the automation — try again");
    } finally {
      setProposalBusy(false);
    }
  }, [onToast]);

  const hasMessages = messages.length > 0;
  const ViewIcon = currentView.icon;
  const chatHistory = useMemo(() => {
    return aiChats.filter(c => c.messages?.length > 0).sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
  }, [aiChats]);

  const selectedText = page?.blocks?.find((b) => (b as unknown as { selected?: boolean }).selected)?.text || "";
  const currentHistory = chatHistory.slice(0, 5);

  /**
   * Docked side rail vs. full-screen sheet. Driven by viewport width and
   * tracked live, so resizing the window switches layouts instead of pinning
   * the wrong one from mount.
   */
  const [docked, setDocked] = useState(() => isDockedViewport());
  // Apple-level polish includes honouring the OS motion preference. A 410px
  // panel sliding in from the edge is exactly the large translation that
  // triggers vestibular discomfort, so it collapses to a cross-fade.
  const reducedMotion = useReducedMotion();
  /** Which quick-action pill is currently held, for the press-scale effect. */
  const [pressedAction, setPressedAction] = useState<string | null>(null);
  useEffect(() => {
    const onResize = () => setDocked(isDockedViewport());
    window.addEventListener("resize", onResize);
    // The value can also change without a resize (orientation, devtools dock).
    const mq = typeof window.matchMedia === "function"
      ? window.matchMedia(`(min-width: ${DOCKED_PANEL_MIN_WIDTH}px)`)
      : null;
    mq?.addEventListener?.("change", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      mq?.removeEventListener?.("change", onResize);
    };
  }, []);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Tap-outside scrim — narrow viewports only.
              On a docked layout this panel is a 410px side rail beside the
              workspace, not a modal. The scrim covered everything with a 60%
              dim plus backdrop-blur and swallowed every click, so you could
              neither see nor work in your page while the AI panel was open. */}
          {!docked && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="fixed inset-x-0 bottom-0 top-0 z-50 bg-[var(--bg)]/60 backdrop-blur-sm"
              onClick={onClose}
            />
          )}

          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { x: '100%' }}
            animate={{ x: 0, opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { x: '100%' }}
            transition={motionSafe(SPRING_PRESETS.panel, reducedMotion)}
            className={cn(
              "fixed right-0 z-50 bottom-0 w-[410px] max-w-[92vw] text-[var(--text)] flex flex-col font-sans select-none",
              "bg-[#faf9f6] dark:bg-[#121214] bg-[radial-gradient(#e4e1d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:20px_20px]",
              "border-l border-[#e8e4db]/80 dark:border-white/10",
              docked
                ? "top-7.5 rounded-l-2xl shadow-[var(--shadow-floating)] overflow-hidden"
                : "top-3 right-3 bottom-3 rounded-[22px] border border-[var(--border)] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.16)] overflow-hidden"
            )}
          >
            {/* ===== ULTRA-CLEAN FLOATING HEADER ===== */}
            <div className="flex items-center justify-between px-4 pt-3.5 pb-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[13px] font-semibold text-[#1c1b18] dark:text-white tracking-tight shrink-0">Noska AI</span>
                <div className="min-w-0">
                  <PageContextPicker
                    page={page}
                    pages={pages}
                    onSelectPage={onSelectPage}
                    onToast={onToast}
                    outside
                    hoverPreview={false}
                  />
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setPrompt("");
                  }}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                  title="New chat"
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistory(!showHistory)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${showHistory
                      ? "text-[#1c1b18] dark:text-white bg-black/8 dark:bg-white/15"
                      : "text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10"
                    }`}
                  title="Chat history"
                >
                  <History size={13} />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close AI panel"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* ===== CLEAN MINIMAL MODEL SELECTOR POPOVER ===== */}
            <AnimatePresence>
              {showModelPicker && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="mx-3 mb-2 rounded-2xl border border-[#e8e4db] dark:border-white/12 bg-white/95 dark:bg-[#1c1c20]/95 backdrop-blur-xl p-3 shrink-0 shadow-[0_10px_28px_rgba(0,0,0,0.08)] z-20 space-y-2.5 overflow-hidden"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#1c1b18] dark:text-white flex items-center gap-1.5">
                      <Cpu size={13} className="text-[var(--accent)]" />
                      Choose Model
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowModelPicker(false)}
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                      aria-label="Close model picker"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  {/* Wrapped category pills (never clipped horizontally) */}
                  <div className="flex flex-wrap items-center gap-1 text-[10.5px]">
                    {[
                      { id: "all", label: "All" },
                      { id: "ready", label: "Ready" },
                      { id: "free", label: "Free" },
                      { id: "flagship", label: "Best" },
                      { id: "reasoning", label: "Reasoning" },
                      { id: "vision", label: "Vision" },
                      { id: "image_gen", label: "Image" },
                      { id: "local", label: "Local" },
                    ].map((cat) => {
                      const id = cat.id as ModelCategory;
                      const n = id === "all" ? null : categoryCounts[id];
                      const isEmpty = n === 0;
                      const active = modelCategory === id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setModelCategory(id)}
                          aria-pressed={active}
                          className={cn(
                            "px-2.5 py-0.5 rounded-lg whitespace-nowrap transition-all cursor-pointer font-medium",
                            active
                              ? "bg-[#1c1b18] text-white dark:bg-white dark:text-[#18181a] shadow-2xs"
                              : "bg-[#f3f1ec] dark:bg-white/8 text-[#5c5852] dark:text-white/70 hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#eae6de] dark:hover:bg-white/14",
                            isEmpty && !active && "opacity-45"
                          )}
                        >
                          {cat.label}
                          {n !== null && n > 0 && (
                            <span className="ml-1 tabular-nums opacity-65 text-[9.5px]">{n}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Clean Pill Search Bar */}
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#f3f1ec] dark:bg-white/8 border border-black/5 dark:border-white/10 text-xs">
                    <Search size={12} className="text-[#8c877e] dark:text-white/45 shrink-0" />
                    <input
                      type="text"
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                      placeholder="Search models (GPT, Claude, Gemini, Llama)..."
                      className="flex-1 bg-transparent text-[11.5px] text-[#1c1b18] dark:text-white outline-none border-none placeholder:text-[#8c877e] dark:placeholder:text-white/40"
                    />
                    {modelSearch && (
                      <button
                        type="button"
                        onClick={() => setModelSearch("")}
                        className="text-[#8c877e] hover:text-[#1c1b18] dark:hover:text-white cursor-pointer"
                        aria-label="Clear search"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>

                  {/* Clean Scannable Model List */}
                  <div className="max-h-56 overflow-y-auto space-y-2.5 scrollbar-thin pr-1">
                    {filteredProviders.map((prov) => (
                      <div key={prov.id} className="space-y-1">
                        <div className="px-1 text-[10px] font-semibold text-[#8c877e] dark:text-white/45 flex items-center justify-between uppercase tracking-wider">
                          <span>{prov.name}</span>
                          {aiManager.getConfig().providers[prov.id]?.apiKey && (
                            <span className="text-[9px] font-medium text-emerald-600 dark:text-emerald-400 normal-case">
                              Connected
                            </span>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          {prov.models.map((m) => {
                            const isSelected = activeModelId === m.id;
                            const isFree = m.freeBadge === "[Free]" || m.freeBadge === "[Free • Limited]";
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => handleSelectModel(prov.id, m.id)}
                                className={cn(
                                  "flex items-center justify-between w-full px-2.5 py-2 rounded-xl text-left transition cursor-pointer border",
                                  isSelected
                                    ? "bg-[#f3f1ec] dark:bg-white/12 border-[#1c1b18]/15 dark:border-white/25 text-[#1c1b18] dark:text-white"
                                    : "border-transparent hover:bg-[#f7f5f0] dark:hover:bg-white/8 text-[#3f3c37] dark:text-white/85"
                                )}
                              >
                                <div className="min-w-0 flex-1 pr-2">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-[12px] font-medium">{m.label}</span>
                                    {isFree && (
                                      <span className="shrink-0 text-[9px] px-1.5 py-0.2 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 font-medium">
                                        Free
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-[#8c877e] dark:text-white/45 truncate font-mono">
                                    {m.id}
                                  </div>
                                </div>
                                {isSelected && (
                                  <Check size={14} className="text-[var(--accent)] shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    {filteredProviders.length === 0 && (
                      <div className="py-6 px-2 text-center text-xs text-[var(--muted)] space-y-1.5">
                        {modelCategory === "free" ? (
                          <>
                            <p className="font-medium text-[var(--text)]">No free models with your keys set.</p>
                            <p className="text-[10.5px] leading-relaxed">
                              Add an API key for a provider (OpenRouter has ~19 free models) and they will
                              appear here, grouped by provider.
                            </p>
                            <p className="text-[10px] opacity-70">
                              OpenCode Zen&rsquo;s free models are excluded — OpenCode serves those only
                              inside its own app, so they answer 403 from Noska.
                            </p>
                          </>
                        ) : modelSearch ? (
                          <p>No models matching &ldquo;{modelSearch}&rdquo;</p>
                        ) : (
                          <div className="space-y-1.5">
                            <p className="font-medium text-[var(--text)]">
                              Nothing in this category yet.
                            </p>
                            <p className="text-[10.5px] leading-relaxed">
                              Switch to <span className="font-medium">All</span> to see the full catalog,
                              or add a provider key to unlock more.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ===== SCROLLABLE CHAT FEED ===== */}
            <div
              ref={chatScrollRef}
              onScroll={handleChatScroll}
              className="flex-1 overflow-y-auto min-h-0 px-4 py-3 scrollbar-thin space-y-3 select-text relative"
            >
              {/* Minimal Useful Empty State Cards */}
              {!hasMessages && !loading && (
                <div className="flex flex-col justify-end min-h-[260px] pt-6 pb-2 select-none">
                  <div className="mb-3 px-0.5">
                    <h3 className="text-[14px] font-semibold text-[#1c1b18] dark:text-[#f4f0eb] tracking-tight">
                      {page ? `Working on ${page.title}` : "How can I help?"}
                    </h3>
                    <p className="text-[11px] text-[#8c877e] dark:text-white/50 mt-0.5">
                      Pick a quick action or ask anything below.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        icon: BookOpen,
                        title: page ? "Summarize" : "Workspace Brief",
                        desc: page ? "Key takeaways & TL;DR" : `${pages.length} pages overview`,
                        promptText: page
                          ? `Summarize "${page.title}" into concise key takeaways.`
                          : "Give me a concise overview of my recent workspace pages and priorities.",
                      },
                      {
                        icon: CheckSquare,
                        title: "Action Items",
                        desc: page ? "Extract tasks & next steps" : "Prioritize open todos",
                        promptText: page
                          ? `Extract all action items and next steps from "${page.title}".`
                          : "What are my top open tasks and next steps across the workspace?",
                      },
                      {
                        icon: PenLine,
                        title: page ? "Polish & Edit" : "Draft Page",
                        desc: page ? "Improve clarity & tone" : "Create a structured doc",
                        promptText: page
                          ? `Review "${page.title}" and suggest concrete improvements for clarity and structure.`
                          : "Help me draft a clean, well-structured page.",
                      },
                      {
                        icon: Sparkles,
                        title: "Generate Image",
                        desc: page ? "Visual cover or asset" : "Create from a prompt",
                        promptText: page
                          ? `Generate a clean, minimal visual illustration for "${page.title}".`
                          : "Generate a clean, minimal workspace cover illustration.",
                      },
                    ].map((card) => (
                      <button
                        key={card.title}
                        type="button"
                        onClick={() => handleSend(card.promptText)}
                        className="group text-left rounded-2xl bg-white/85 dark:bg-white/8 backdrop-blur-md border border-[#e8e4db]/90 dark:border-white/12 p-3 hover:bg-white dark:hover:bg-white/14 hover:border-[#1c1b18]/20 dark:hover:border-white/25 transition-all cursor-pointer shadow-2xs"
                      >
                        <div className="w-7 h-7 rounded-full bg-[#f3f1ec] dark:bg-white/10 flex items-center justify-center text-[#1c1b18] dark:text-white mb-2 group-hover:scale-105 transition-transform">
                          <card.icon size={13} />
                        </div>
                        <div className="text-[12px] font-semibold text-[#1c1b18] dark:text-white leading-tight">
                          {card.title}
                        </div>
                        <div className="text-[10.5px] text-[#706c64] dark:text-white/55 mt-0.5 line-clamp-1">
                          {card.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat Messages */}
              {messages.map((msg, i) => (
                <ChatMessageBubble
                  key={msg.id}
                  message={msg}
                  index={i}
                  total={messages.length}
                  isStreaming={loading && i === messages.length - 1}
                  page={page}
                  onInsert={onInsert}
                  onReplaceText={onReplaceText}
                  onToast={onToast}
                />
              ))}

              {/* Live Run Progress */}
              {activeRunId && activeSteps.length > 0 && loading && (
                <RunProgressBubble steps={activeSteps} />
              )}

              {proposalBusy && (
                <div className="flex items-center gap-2 py-2 px-3 rounded-xl bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] mr-auto max-w-[90%]">
                  <Loader2 size={13} className="text-[var(--accent)] animate-spin" />
                  <span className="text-xs">Drafting proposal…</span>
                </div>
              )}

              {/* Proposal Cards */}
              {agentProposal && (
                <AgentProposalCardView
                  proposal={agentProposal}
                  busy={proposalBusy}
                  onCreate={() => handleCreateAgentFromProposal(agentProposal)}
                  onDismiss={() => setAgentProposal(null)}
                />
              )}
              {automationProposal && (
                <AutomationProposalCardView
                  proposal={automationProposal}
                  busy={proposalBusy}
                  onCreate={() => handleCreateAutomationFromProposal(automationProposal)}
                  onDismiss={() => setAutomationProposal(null)}
                />
              )}

              {/* Dedicated Right-Panel Animated Image Generation Card */}
              <AnimatePresence>
                {isGeneratingImage && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.97 }}
                    transition={{ type: "spring", stiffness: 360, damping: 26 }}
                    className="mr-auto w-full max-w-[280px] rounded-2xl border border-[#e8e4db] dark:border-white/15 bg-white/90 dark:bg-[#1c1c20]/90 backdrop-blur-xl p-3 shadow-[0_8px_24px_rgba(0,0,0,0.06)] overflow-hidden relative"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1c1b18] dark:text-white">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                        </span>
                        Generating image…
                      </span>
                      <Sparkles size={12} className="text-[#8c877e] animate-pulse" />
                    </div>
                    <div className="grid grid-cols-9 gap-1.5 py-3 px-2 rounded-xl bg-[#faf9f6] dark:bg-black/30 border border-black/5 dark:border-white/5 mb-2">
                      {Array.from({ length: 27 }).map((_, idx) => {
                        const row = Math.floor(idx / 9);
                        const col = idx % 9;
                        const delay = Number((row * 0.12 + col * 0.06).toFixed(2));
                        return (
                          <motion.span
                            key={idx}
                            animate={{
                              scale: [0.55, 1.15, 0.55],
                              opacity: [0.25, 0.95, 0.25],
                            }}
                            transition={{
                              duration: 1.6,
                              repeat: Infinity,
                              delay,
                              ease: "easeInOut",
                            }}
                            className="w-2 h-2 rounded-full mx-auto bg-gradient-to-br from-amber-400 via-rose-400 to-violet-500"
                          />
                        );
                      })}
                    </div>
                    {generatingImagePrompt && (
                      <p className="text-[10.5px] text-[#706c64] dark:text-white/55 truncate">
                        &ldquo;{generatingImagePrompt}&rdquo;
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Sleek Animated Thinking / Writing Pill */}
              <AnimatePresence>
                {loading && !isGeneratingImage && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ type: "spring", stiffness: 420, damping: 28 }}
                    className="inline-flex items-center gap-2 py-1.5 px-3 rounded-lg bg-white/90 dark:bg-[#1c1c20]/90 backdrop-blur-md border border-[#e8e4db] dark:border-white/12 shadow-2xs mr-auto"
                  >
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--accent)]" />
                    </span>
                    <span className="text-[11.5px] text-[#5c5852] dark:text-white/75 font-medium">
                      Noska AI is thinking…
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div ref={messagesEndRef} />
            </div>

            <div className="relative">
              <ScrollToLatestButton
                visible={hasMessages && isScrolledUp}
                onClick={scrollToLatest}
              />
            </div>

            {/* ===== CHAT HISTORY DRAWER ===== */}
            <AnimatePresence>
              {showHistory && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="border-t border-[var(--border)] bg-[var(--surface)] p-3.5 shrink-0 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-bold text-[var(--muted)] uppercase tracking-wider flex items-center gap-1.5">
                      <History size={11} className="text-[var(--accent)]" />
                      Recent Conversations
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowHistory(false)}
                      className="text-[10px] text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-44 overflow-y-auto space-y-1.5 scrollbar-thin pr-1">
                    {currentHistory.map((chat) => (
                      <div
                        key={chat.id}
                        onClick={() => {
                          onSelectChat?.(chat.id);
                          setShowHistory(false);
                        }}
                        className={`group/chat flex items-center justify-between w-full p-2 rounded-xl text-left transition cursor-pointer border ${chat.id === activeChatId
                            ? 'bg-[var(--accent)]/15 border-[var(--accent)]/40 text-[var(--accent)] font-medium shadow-2xs'
                            : 'bg-[var(--surface-2)]/30 border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
                          }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div className="w-6 h-6 rounded-lg bg-[var(--surface-2)] flex items-center justify-center shrink-0 text-[var(--muted)]">
                            <MessageSquare size={11} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-medium text-[var(--text)]">
                              {chat.name || 'Untitled conversation'}
                            </div>
                            <div className="text-[9.5px] text-[var(--muted)]">
                              {timeAgo(chat.updatedAt)} • {chat.messages?.length || 0} messages
                            </div>
                          </div>
                        </div>

                        {onDeleteChat && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteChat(chat.id);
                            }}
                            className="opacity-0 group-hover/chat:opacity-100 p-1 rounded-md text-[var(--muted)] hover:text-red-500 hover:bg-red-500/10 transition cursor-pointer shrink-0 ml-1.5"
                            title="Delete conversation"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    ))}
                    {currentHistory.length === 0 && (
                      <div className="py-5 text-center text-xs text-[var(--muted)]">
                        No previous chats saved
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ===== PENDING APPROVALS ===== */}
            {pendingApprovals.length > 0 && (
              <div className="shrink-0 border-t border-[var(--border)] bg-[var(--warning)]/10 px-3.5 py-2 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--warning)]">
                  <ShieldCheck size={13} />
                  {pendingApprovals.some(a => a.category === "clarify")
                    ? `Agent needs your input (${pendingApprovals.length})`
                    : `Approval Required (${pendingApprovals.length})`}
                </div>
                {pendingApprovals.map((apr) => (
                  <div key={apr.id} className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-2.5 shadow-xs">
                    {apr.category === "clarify" ? (
                      // Clarification: the agent paused to ask a question —
                      // answer inline and the run continues.
                      <>
                        <p className="text-xs text-[var(--text)] font-medium">{apr.action}</p>
                        <div className="flex gap-2 mt-2">
                          <input
                            type="text"
                            value={clarifyDrafts[apr.id] || ""}
                            onChange={(e) => setClarifyDrafts(prev => ({ ...prev, [apr.id]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && (clarifyDrafts[apr.id] || "").trim()) {
                                respondToApproval(apr.id, true, (clarifyDrafts[apr.id] || "").trim());
                                setClarifyDrafts(prev => { const next = { ...prev }; delete next[apr.id]; return next; });
                              }
                            }}
                            placeholder="Type your answer…"
                            className="flex-1 min-w-0 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const answer = (clarifyDrafts[apr.id] || "").trim();
                              if (!answer) return;
                              respondToApproval(apr.id, true, answer);
                              setClarifyDrafts(prev => { const next = { ...prev }; delete next[apr.id]; return next; });
                            }}
                            className="rounded-lg bg-[var(--accent)] text-white hover:opacity-90 px-3 py-1 text-xs font-semibold transition cursor-pointer"
                          >
                            Answer
                          </button>
                          <button
                            type="button"
                            onClick={() => respondToApproval(apr.id, false)}
                            className="rounded-lg bg-[var(--surface-2)] hover:bg-[var(--hover)] text-[var(--text)] px-3 py-1 text-xs font-semibold transition cursor-pointer border border-[var(--border)]"
                          >
                            Skip
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-xs text-[var(--text)] font-medium truncate">{apr.action}</p>
                        <p className="text-[11px] text-[var(--muted)] mt-0.5">{apr.reason}</p>
                        <div className="flex gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => respondToApproval(apr.id, true)}
                            className="rounded-lg bg-[var(--success)] text-white hover:opacity-90 px-3 py-1 text-xs font-semibold transition cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => respondToApproval(apr.id, false)}
                            className="rounded-lg bg-[var(--surface-2)] hover:bg-[var(--hover)] text-[var(--text)] px-3 py-1 text-xs font-semibold transition cursor-pointer border border-[var(--border)]"
                          >
                            Decline
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* ===== SLEEK FROSTED COMPOSER (BOTTOM) ===== */}
            <div className="shrink-0 px-3.5 pt-2 pb-3.5">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.md,.txt,.csv,.json"
                className="hidden"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (files.length === 0) return;
                  const prepared = await Promise.all(
                    files.slice(0, 5).map((f) => readFileAsAttachment(f).catch(() => null))
                  );
                  const valid = prepared.filter((a): a is AIAttachment => a !== null);
                  if (valid.length > 0) setAttachments((prev) => [...prev, ...valid].slice(0, 6));
                }}
              />
              <div className="relative">
                {/* Peeking fanned image/file cards ONLY when user attaches files or images */}
                {attachments.length > 0 && (
                  <div className="pointer-events-none absolute left-4 -top-5 flex items-end gap-1 z-0">
                    {attachments.slice(0, 4).map((att, idx) => {
                      const rot = idx === 0 ? "-rotate-6" : idx === 1 ? "rotate-0" : idx === 2 ? "rotate-6" : "rotate-12";
                      return (
                        <div
                          key={`${att.name}-${idx}`}
                          className={`w-11 h-9 rounded-lg bg-white dark:bg-[#232328] border border-black/10 dark:border-white/15 shadow-sm overflow-hidden ${rot}`}
                        >
                          {att.kind === "image" && att.dataUrl ? (
                            <img src={att.dataUrl} alt={att.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="p-1 text-[7px] font-medium text-[#5c5852] dark:text-white/70 truncate">
                              {att.name}
                              <div className="h-1 w-6 rounded-full bg-black/15 dark:bg-white/20 mt-0.5" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className={`relative z-10 rounded-[22px] border transition-all duration-200 bg-white/95 dark:bg-[#1c1c20]/95 backdrop-blur-xl shadow-[0_6px_20px_rgba(0,0,0,0.05)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.3)] px-3 pt-2.5 pb-2 ${prompt ? 'border-[#1c1b18]/25 dark:border-white/25' : 'border-[#e8e4db] dark:border-white/12'
                  }`}>
                  {/* Top row: attachment chip (only if attached) + textarea */}
                  <div className="flex items-start gap-2">
                    {attachments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAttachments([])}
                        title="Click to clear attachments"
                        className="shrink-0 mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#f3f1ec] dark:bg-white/10 hover:bg-[#e8e4db] dark:hover:bg-white/20 text-[10.5px] font-medium text-[#5c5852] dark:text-white/80 cursor-pointer transition"
                      >
                        <span>{attachments.length} {attachments.length === 1 ? "file" : "files"}</span>
                        <X size={10} />
                      </button>
                    )}
                    <textarea
                      ref={composerRef}
                      data-ai-chat-input="true"
                      rows={1}
                      value={prompt}
                      onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setPrompt(e.target.value)}
                      onKeyDown={(e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend(prompt);
                        }
                      }}
                      placeholder="Summarize, rephrase, convert..."
                      style={{ outline: "none", border: "none", boxShadow: "none", background: "transparent" }}
                      className="flex-1 max-h-36 resize-none bg-transparent text-[13px] leading-relaxed text-[#1c1b18] dark:text-white outline-none border-none ring-0 placeholder:italic placeholder:text-[#9c968c] dark:placeholder:text-white/40 scrollbar-thin"
                    />
                  </div>

                  {/* Bottom utility bar: minimal icons left, circular send right */}
                  <div className="flex items-center justify-between mt-1.5 pt-0.5">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setShowModelPicker((v) => !v)}
                        title={`Model: ${modelName}`}
                        className="p-1.5 rounded-full text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                      >
                        <SlidersHorizontal size={13.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Attach image or file"
                        className="p-1.5 rounded-full text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                      >
                        <Paperclip size={13.5} />
                      </button>
                      <button
                        type="button"
                        onClick={toggleAutoSpeak}
                        title={autoSpeak ? "Spoken replies on — click to mute" : "Replies are muted — click to hear them spoken"}
                        className={`p-1.5 rounded-full transition cursor-pointer ${autoSpeak
                          ? "text-[var(--accent)] bg-[var(--accent)]/10"
                          : "text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10"}`}
                      >
                        {autoSpeak ? <Volume2 size={13.5} /> : <VolumeX size={13.5} />}
                      </button>
                    </div>

                    {loading ? (
                      <button
                        type="button"
                        onClick={handleStop}
                        title="Stop generating"
                        className="w-7 h-7 rounded-full bg-[#1c1b18] dark:bg-white text-white dark:text-[#18181a] flex items-center justify-center hover:opacity-90 transition cursor-pointer shadow-xs"
                      >
                        <Square size={9} fill="currentColor" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!prompt.trim() && attachments.length === 0}
                        onClick={() => handleSend(prompt || "Analyze the attached file(s).")}
                        title="Send prompt (Enter)"
                        className="w-7 h-7 rounded-full bg-[#1c1b18] dark:bg-white text-white dark:text-[#18181a] flex items-center justify-center hover:opacity-90 disabled:opacity-35 transition cursor-pointer shadow-xs"
                      >
                        <ArrowRight size={14} strokeWidth={2.2} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

interface ChatMessageBubbleProps {
  message: AIChatMessage;
  index: number;
  total: number;
  isStreaming?: boolean;
  page: Page | undefined;
  onInsert?: (blocks: Block[]) => void;
  onReplaceText?: (text: string) => void;
  onToast?: (message: string) => void;
}

/** Live progress for agentic runs — concise steps, never chain-of-thought. */
function RunProgressBubble({ steps, errors }: { steps: StepProgress[]; errors?: string[] }) {
  const iconFor = (status: StepProgress["status"]) => {
    switch (status) {
      case "done": return <CheckCircle2 size={9} className="text-[var(--success)] shrink-0" />;
      case "running": return <Loader2 size={9} className="text-[var(--accent)] animate-spin shrink-0" />;
      case "failed": return <XCircle size={9} className="text-[var(--danger)] shrink-0" />;
      default: return <Clock size={9} className="text-[var(--muted)] shrink-0" />;
    }
  };

  return (
    <div className="rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-2 space-y-1">
      <div className="text-[9px] font-semibold text-[var(--muted)] uppercase tracking-wider">Working on your request…</div>
      <div className="space-y-0.5">
        {steps.map((step) => (
          <div key={step.stepId} className="flex items-center gap-1.5 text-[10px] text-[var(--text)]">
            {iconFor(step.status)}
            <span className="truncate">{step.label}</span>
          </div>
        ))}
      </div>
      {/* Why the run failed.
          `run.errors` was collected by the runtime and then dropped on the
          floor here — the bubble only ever received `steps`. A user whose run
          died on a 402 or a missing key saw "Finished with issues" and nothing
          else, with no way to tell a billing problem from a bad request. */}
      {errors && errors.length > 0 && (
        <div className="mt-1.5 pt-1.5 border-t border-[var(--border)] space-y-0.5">
          {errors.map((e, i) => (
            <div key={i} className="flex items-start gap-1.5 text-[10px] text-[var(--danger)] leading-snug">
              <AlertCircle size={9} className="shrink-0 mt-[2px]" />
              <span className="break-words">{e}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** "Agent Ready" review card — nothing is created until the user confirms. */
function AgentProposalCardView({ proposal, busy, onCreate, onDismiss }: {
  proposal: AgentProposal;
  busy: boolean;
  onCreate: () => void;
  onDismiss: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/[0.04] p-3 text-[11px] shadow-sm mr-auto max-w-[92%]"
    >
      <div className="flex items-center gap-2 mb-1.5">
        <span className="text-base">{proposal.icon || "🤖"}</span>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-[var(--text)] truncate">{proposal.name}</div>
          <div className="text-[9px] text-[var(--muted)]">Ready to create agent</div>
        </div>
      </div>
      <p className="text-[10px] text-[var(--text-secondary)] leading-relaxed mb-2 line-clamp-3">{proposal.description}</p>
      <div className="mb-2 space-y-1">
        <div className="text-[9px] text-[var(--text-secondary)] flex items-center gap-1">
          <Clock size={8} className="text-[var(--accent)] shrink-0" />
          When: {describeTrigger(proposal.trigger)}
        </div>
      </div>
      <div className="flex gap-1.5 mt-2.5">
        <button
          onClick={onCreate}
          disabled={busy}
          className="flex-1 rounded-lg bg-[var(--accent)] px-2 py-1.5 text-[10px] font-semibold text-white hover:opacity-90 disabled:opacity-50 transition"
        >
          Create Agent
        </button>
        <button
          onClick={onDismiss}
          className="rounded-lg border border-[var(--border)] px-2 py-1.5 text-[10px] font-medium text-[var(--muted)] hover:text-[var(--text)] transition"
        >
          Dismiss
        </button>
      </div>
    </motion.div>
  );
}

/** "Automation Ready" review card. */
function AutomationProposalCardView({ proposal, busy, onCreate, onDismiss }: {
  proposal: AutomationProposal;
  busy: boolean;
  onCreate: () => void;
  onDismiss: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-[var(--warning)]/30 bg-[var(--warning)]/[0.04] p-3 text-[11px] shadow-sm mr-auto max-w-[92%]"
    >
      <div className="flex items-center gap-2 mb-1.5">
        <span className="text-base">⚡</span>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-[var(--text)] truncate">{proposal.name}</div>
          <div className="text-[9px] text-[var(--muted)]">Ready to create automation</div>
        </div>
      </div>
      <p className="text-[10px] text-[var(--text-secondary)] leading-relaxed mb-2 line-clamp-2">{proposal.description}</p>
      <div className="mb-2 space-y-1">
        <div className="text-[9px] text-[var(--text-secondary)] flex items-center gap-1">
          <Clock size={8} className="text-[var(--warning)] shrink-0" />
          When: {describeTrigger(proposal.trigger)}
        </div>
        {proposal.actions.map((a, idx) => (
          <div key={idx} className="text-[9px] text-[var(--text-secondary)] flex items-center gap-1">
            <CheckCircle2 size={8} className="text-[var(--success)] shrink-0" />
            {a.label}
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 mt-2.5">
        <button
          onClick={onCreate}
          disabled={busy}
          className="flex-1 rounded-lg bg-[var(--warning)] px-2 py-1.5 text-[10px] font-semibold text-white hover:opacity-90 disabled:opacity-50 transition"
        >
          Create Automation
        </button>
        <button
          onClick={onDismiss}
          className="rounded-lg border border-[var(--border)] px-2 py-1.5 text-[10px] font-medium text-[var(--muted)] hover:text-[var(--text)] transition"
        >
          Dismiss
        </button>
      </div>
    </motion.div>
  );
}

function ChatMessageBubble({ message, index, total, isStreaming, page, onInsert, onReplaceText, onToast }: ChatMessageBubbleProps) {
  const isUser = message.role === 'user';
  const isFirstAi = index === 0 && !isUser;
  const [copied, setCopied] = useState(false);
  const [reaction, setReaction] = useState<'up' | 'down' | null>(null);

  // Also strip here: this is the live stream, so it is the first thing to show
  // the user and therefore the first place reasoning is visible mid-flight. The
  // final-content path strips later, but by then it has already flashed on
  // screen. Computed up front so the guard below can test the *stripped* value —
  // an all-reasoning stream must not leave an empty bordered box on screen.
  const safeLiveText = stripThinking(message.liveText ?? "");

  // Resolve the body ONCE and use it for both rendering and the action bar.
  //
  // These were previously independent: the bar was gated on the raw
  // `message.text || message.content`, while the body rendered the *stripped*
  // value. So a message whose entire content was reasoning — or nothing but a
  // stripped tool envelope — passed the truthiness check and then rendered
  // nothing, leaving an empty bubble still offering Copy / Insert / Replace
  // for text that did not exist.
  const rawBody = message.html || message.text || message.content || "";
  const safeBody = stripThinking(rawBody);
  const bodyHtml = renderAIMarkdown(safeBody);
  const hasBody =
    /<img\b|<hr\b|<table\b|<svg\b/i.test(bodyHtml) ||
    safeBody.replace(/<[^>]*>/g, "").trim().length > 0;

  // Agentic run progress bubbles render as a step list, not markdown.
  if (!isUser && message.runSteps) {
    const finished = message.runStatus && message.runStatus !== "running";
    const completedRun = message.runStatus === "completed";
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="mr-auto max-w-[90%]"
        data-message-id={message.id}
      >
        {finished ? (
          <>
            {/* Outside <details> on purpose. A <details> hides every child
                except its <summary> while collapsed, so placing the reason
                inside it meant the error was visible only after the user
                expanded a disclosure they had no reason to suspect. */}
            {!completedRun && message.runErrors && message.runErrors.length > 0 && (
              <div className="mb-1.5 space-y-0.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-2">
                {message.runErrors.slice(0, 3).map((e, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-[10px] text-[var(--danger)] leading-snug">
                    <AlertCircle size={9} className="shrink-0 mt-[2px]" />
                    <span className="break-words">{e}</span>
                  </div>
                ))}
              </div>
            )}
            <details className="group/run rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-2">
              <summary className="cursor-pointer select-none flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text)]">
                {message.runStatus === "completed"
                  ? <CheckCircle2 size={10} className="text-[var(--success)]" />
                  : <XCircle size={10} className="text-[var(--danger)]" />}
                {message.runStatus === "completed" ? "Completed" : "Finished with issues"}
                <span className="text-[8px] text-[var(--muted)] font-normal group-open/run:hidden">— show steps</span>
              </summary>
              <div className="mt-2">
                <RunProgressBubble steps={message.runSteps} errors={message.runErrors} />
              </div>
            </details>
          </>
        ) : (
          <>
            <RunProgressBubble steps={message.runSteps} errors={message.runErrors} />
            {safeLiveText && (
              <div className="mt-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-2 text-[11px] leading-relaxed text-[var(--muted)] max-h-28 overflow-hidden">
                {safeLiveText}
              </div>
            )}
          </>
        )}
      </motion.div>
    );
  }

  const handleCopy = useCallback((text: string) => {
    navigator.clipboard.writeText(text).then(() => onToast?.('Copied to clipboard')).catch(() => { });
  }, [onToast]);

  const handleInsertBelow = useCallback((text: string) => {
    const blocks = text.split('\n').filter(Boolean).map(t => ({ id: uid(), type: 'text', text: t })) as unknown as Block[];
    onInsert?.(blocks);
    onToast?.('Inserted below current blocks');
  }, [onInsert, onToast]);

  const handleReplacePage = useCallback((text: string) => {
    onReplaceText?.(text);
    onToast?.('Page content replaced');
  }, [onReplaceText, onToast]);

  // Hide empty assistant placeholder while still streaming so it doesn't flash "nothing to show"
  if (!isUser && isStreaming && !hasBody && !message.runSteps) {
    return null;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 30, delay: index === total - 1 ? 0.02 : 0 }}
      className={`group relative ${isUser ? 'ml-auto' : 'mr-auto'} max-w-[92%]`}
      data-message-id={message.id}
    >
      <div className={`px-3.5 py-2.5 text-[12.5px] leading-relaxed ${isUser
          ? 'rounded-2xl rounded-tr-sm bg-[#e8dfcf] dark:bg-[#322e28] text-[#1c1b18] dark:text-[#f4f0eb] border border-[#ded4c2] dark:border-[#423d35] shadow-2xs'
          : 'rounded-2xl rounded-tl-sm bg-white/90 dark:bg-[#1c1c20]/90 backdrop-blur-md text-[#1c1b18] dark:text-[#f4f0eb] border border-[#e8e4db] dark:border-white/12 shadow-xs'
        }`}>
        {/* Content */}
        {isUser ? (
          <span className="whitespace-pre-wrap">{message.text || message.content}</span>
        ) : hasBody ? (
          <div className="ai-md-container" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
        ) : (
          <div className="ai-md-container text-[#8c877e] dark:text-white/50 italic text-[11.5px]">
            {isFirstAi
              ? "No visible response."
              : "The model returned only internal reasoning — nothing to show."}
          </div>
        )}

        {/* Minimal Ghost Actions Bar */}
        {!isUser && hasBody && !isStreaming && (
          <div className="mt-2 pt-1.5 border-t border-black/5 dark:border-white/8 flex items-center gap-1 opacity-75 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => setReaction(reaction === 'up' ? null : 'up')}
              className={`p-1 rounded-full text-[10px] transition cursor-pointer ${reaction === 'up'
                  ? 'text-[var(--accent)] bg-[var(--accent)]/12'
                  : 'text-[#8c877e] dark:text-white/50 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              title="Good response"
            >
              <ThumbsUp size={11} />
            </button>
            <button
              type="button"
              onClick={() => setReaction(reaction === 'down' ? null : 'down')}
              className={`p-1 rounded-full text-[10px] transition cursor-pointer ${reaction === 'down'
                  ? 'text-red-500 bg-red-500/12'
                  : 'text-[#8c877e] dark:text-white/50 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              title="Poor response"
            >
              <ThumbsDown size={11} />
            </button>

            <div className="flex-1" />

            <button
              type="button"
              onClick={() => {
                handleCopy(message.text || message.content || "");
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
              className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer font-medium"
              title="Copy markdown"
            >
              {copied ? <Check size={10} className="text-emerald-500" /> : <Copy size={10} />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>

            <button
              type="button"
              onClick={() => handleInsertBelow(message.text || message.content || "")}
              className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer font-medium"
              title="Insert below active block"
            >
              <ArrowDownToLine size={10} />
              <span>Insert</span>
            </button>

            <button
              type="button"
              onClick={() => handleReplacePage(message.text || message.content || "")}
              className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] text-[#706c64] dark:text-white/60 hover:text-[#1c1b18] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer font-medium"
              title="Replace page text"
            >
              <RefreshCw size={10} />
              <span>Replace</span>
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
