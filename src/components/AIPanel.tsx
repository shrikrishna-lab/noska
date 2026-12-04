import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import PageIcon from "./PageIcon";
import { motion, AnimatePresence } from "framer-motion";
import { NoskaAITwinkleIcon } from "./ui/customActionIcons";
import {
  X, Loader2, PanelLeftClose, PanelLeft, PanelRightOpen, PanelRightClose,
  Key, Zap, MessageSquarePlus, Check, ExternalLink, Settings2,
  Sparkles, BookOpen, Compass, Sliders, Layers, FileText,
  ChevronDown, Search, Plus, Puzzle, Unplug, Trash2, Scale,
  Code2, Palette, Database, ShieldCheck, Bot
} from "lucide-react";
import { aiManager } from "../ai/AIManager";
import { ecosystemManager } from "../lib/connections/ecosystemManager";
import { BrandIcon } from "./BrandIcon";
import type { AIAttachment } from "../ai/multimodal";
import { AIError, isCancelled } from "../ai/core/AIError";
import { getAgentList, getAgent, buildAgentPrompt } from "../ai/agents";
import { buildContext } from "../ai/ContextBuilder";
import { getMemory, initializeMemory } from "../ai/memory";
import { textToBlocks, uid, now } from "../utils/helpers";
import { hasToolCalls, stripToolCalls } from "../ai/tools";
import { agentRuntime, FULL_AUTO_PERMISSIONS } from "../ai/runtime";
import { realtimeCollab } from "../lib/realtimeCollab";
import { auditEngine } from "../lib/auditEngine";
import { capture } from "../lib/posthog";
import { useWorkspace } from "../contexts/WorkspaceContext";
import { getAllProviders, testProviderConnection } from "../ai/providers";
import type { Page, AIChat } from "../lib/supabaseService";
import { recordUserAIUsage } from "../lib/supabaseService";
import { requireFeature } from "../lib/billing/guards";
import { useTheme } from "../contexts/ThemeContext";
import { detectThemeIntent, generateThemeFromModel, getScopedThemeStyle } from "../lib/aiTheme";
import { parseDesignCommand } from "../lib/designSkill";
import {
  buildProgressiveContext,
  getCachedSessionRoute,
  getStudioRegistryVersion,
  invalidateStudioRegistryCache,
  loadStudioRegistry,
  parseSlashSkillMentions,
  parseStudioCommand,
  resetCachedSessionRoute,
  routeRequest,
  subscribeStudioRegistry,
} from "../lib/noskaStudio";
import NoskaStudioDashboard from "./ai/NoskaStudioDashboard";
import KoiPondBackground from "./ai/KoiPondBackground";
import { loadMiniAgentsEnabled } from "./ai/ThemesModal";
import {
  getTimeBucket,
  loadHomeGreetingSetting,
  loadResumePageOptIn,
  loadSeasonalOptIn,
  recordVisitGreeting,
  resolveHomeGreeting,
  type ChipId,
  type GreetingResult,
} from "../lib/homeGreeting";
import { useReducedMotion } from "@/features/motion/MotionSystem";
import {
  loadOrchestratorSettings,
  orchestrateRequest,
  saveOrchestratorSettings,
  type FlowTrace,
  type PendingWriteBatch,
  type QualityMode,
} from "../lib/noskaOrchestrator";
import { isWorkspaceAiEnabled } from "../lib/modelChokepoint";
import { stripThinkAndToolTags } from "../lib/noskaHarness";
import { renderAIMarkdown } from "../utils/aiMarkdownRenderer";
import { recordHarnessFeedback } from "../lib/harnessFeedbackMemory";
import { getSkillPriorScores, recordWrongSkillFeedback, recordSkillOutcome } from "../lib/skillLifecycleV2";
import { commitStagedBatchWithCheckpoint } from "../lib/blockOps";
import { hydrateStudioStateFromDb } from "../lib/studioDbSync";
import {
  buildStudioThemeFromBrief,
  checkModeCompatibility,
  findThemeBySlug,
  generateStudioThemeWithAI,
  mapThemeToNkTokens,
  parseCustomThemeCommand,
  removeStoredTheme,
  resolveThemeList,
  saveStoredTheme,
} from "../lib/themeStudio";
import { AiThemeCanvas } from "./AiThemeCanvas";
import { ThemeStudioLayers } from "./ThemeStudioLayers";
import type { Block } from "../../types/blocks";

import ChatSidebar from "./ai/ChatSidebar";
import OnboardingSuggestions from "./ai/OnboardingSuggestions";
import PromptComposer from "./ai/PromptComposer";
import ContextPanel from "./ai/ContextPanel";
import CollabAura from "./ai/CollabAura";
import ChatMessage from "./ai/ChatMessage";
import NoskaThinkingIndicator from "./ai/NoskaThinkingIndicator";
import ChatOutlineRail from "./ai/ChatOutlineRail";
import InteractiveQuestionsCard from "./ai/InteractiveQuestionsCard";
import PreferenceCompareCard, { extractOptionAB } from "./ai/PreferenceCompareCard";
import ImageGeneratingAnimation from "./ai/ImageGeneratingAnimation";
import ScrollToLatestButton from "./ai/ScrollToLatestButton";
import { useActivityState } from "./ai/useActivityState";
import { useChatScroll } from "./ai/useChatScroll";
import { useStreamBuffer } from "./ai/useStreamBuffer";
import { ProviderIcon, type AiModelSelection } from "./ui/ai-prompt-input";
import { cn } from "../lib/utils";
import { isDesktop, isMobile } from "../platform";

const SPRING_APPLE = { type: "spring" as const, stiffness: 440, damping: 30, mass: 0.8 };

/**
 * Page icon for the AI panel's page list.
 *
 * This used to be a local copy of the URL/lucide/text decision with no
 * `lucide:` branch at all, so a page icon of "lucide:CassetteTape" printed that
 * identifier as visible text. `pages.icon` is written in five different shapes
 * (URL, `lucide:Name`, bare `Name`, emoji, legacy junk), and every consumer has
 * to understand all of them. PageIcon is that one implementation; this defers
 * to it so the two cannot drift.
 */
export { getSafePageIcon, getSafePageTitle };
import { getSafePageIcon, getSafePageTitle } from "../utils/pageLabels";
import { PageContextPicker } from "./ai/PageContextPicker";

interface ChatPanelMessage {
  id?: string;
  role: string;
  text: string;
  html?: string;
  reactions?: string[];
  model?: string;
  provider?: string;
  latencyMs?: number;
  status?: 'streaming' | 'completed' | 'cancelled' | 'error';
  flowTrace?: FlowTrace;
  pendingWriteBatch?: PendingWriteBatch;
}

type ToolCallResult = Awaited<ReturnType<typeof agentRuntime.executeToolCalls>>[number];

interface AIPanelProps {
  open: boolean;
  onClose: () => void;
  page: Page;
  pages: Page[];
  apiKey?: string;
  aiProvider?: string;
  nvidiaKey?: string;
  aiChats?: AIChat[];
  activeChatId?: string | null;
  onChatsChange?: (next: AIChat[] | ((prev: AIChat[]) => AIChat[])) => void;
  onActiveChat?: (id: string | null) => void;
  onNewChat?: () => void;
  onSelectChat?: (id: string) => void;
  onDeleteChat?: (id: string) => void;
  onRenameChat?: (id: string, name: string) => void;
  onPagePatch?: (patch: Record<string, unknown>) => void;
  onInsert?: (blocks: Block[]) => void;
  onAppend?: (blocks: Block[]) => void;
  onReplaceText?: (text: string) => void;
  onSelectPage?: (page: Page) => void;
  onNewPage?: () => void;
  onToast?: (message: string) => void;
  toolContext?: unknown;
  currentUsername?: string | null;
  currentUserEmail?: string | null;
  currentUserAvatar?: string | null;
  currentUserId?: string | null;
  /** Locked (over-limit) workspace: sending is disabled, panel is read-only. */
  locked?: boolean;
}

export default function AIPanel({
  open,
  onClose,
  page,
  pages = [],
  aiChats = [],
  activeChatId,
  onChatsChange,
  onActiveChat,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  onRenameChat,
  onAppend,
  onReplaceText,
  onSelectPage,
  onNewPage,
  onToast,
  toolContext,
  currentUsername,
  currentUserEmail,
  currentUserAvatar,
  currentUserId,
  locked = false
}: AIPanelProps) {
  const [prompt, setPrompt] = useState("");
  const [attachments, setAttachments] = useState<AIAttachment[]>([]);
  const [messages, setMessages] = useState<ChatPanelMessage[]>([]);
  const [executingTools, setExecutingTools] = useState(false);
  const [toolResults, setToolResults] = useState<ToolCallResult[]>([]);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [generatingImagePrompt, setGeneratingImagePrompt] = useState<string | undefined>(undefined);
  const [skillCorrectionIndex, setSkillCorrectionIndex] = useState<number | null>(null);
  const [skillCorrectionQuery, setSkillCorrectionQuery] = useState("");
  const [studioVersion, setStudioVersion] = useState(() => getStudioRegistryVersion());
  useEffect(() => subscribeStudioRegistry(() => setStudioVersion(getStudioRegistryVersion())), []);
  // AbortController for real cancellation of AI requests
  const abortControllerRef = useRef<AbortController | null>(null);
  const batchRevertRef = useRef<Map<number, () => void>>(new Map());
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const [{ activeWorkspaceId }] = useWorkspace();
  const [{ theme: appTheme, aiTheme, studioTheme }, { applyAiTheme, resetAiTheme, applyStudioTheme, resetStudioTheme }] = useTheme();
  // New interaction systems
  const activity = useActivityState();
  const chatScroll = useChatScroll();
  const streamBuffer = useStreamBuffer();
  const lastUserMsgRef = useRef<HTMLDivElement | null>(null);
  // True while a generation is in flight — prevents the chat-sync effect from
  // wiping the optimistic local messages (user msg + AI placeholder) when the
  // first send flips activeChatId from null to a new id (the "first message
  // shows nothing" bug).
  const generatingRef = useRef(false);
  // Backwards compat: derive `loading` from activity state
  const loading = activity.isActive;
  const [activeAgent, setActiveAgent] = useState("assistant");
  const [showSkillsModal, setShowSkillsModal] = useState(false);
  const [showStudioDashboard, setShowStudioDashboard] = useState(false);
  const [qualityMode, setQualityMode] = useState<QualityMode>(() => loadOrchestratorSettings().mode);
  const [activeEffort, setActiveEffort] = useState<"low" | "medium" | "high">("medium");
  useEffect(() => {
    void hydrateStudioStateFromDb().then((applied) => {
      if (applied) {
        invalidateStudioRegistryCache();
        setQualityMode(loadOrchestratorSettings().mode);
      }
    });
  }, []);
  const [showConnectorsModal, setShowConnectorsModal] = useState(false);
  const [skillSearch, setSkillSearch] = useState("");
  const [connectorSearch, setConnectorSearch] = useState("");
  const [connectorName, setConnectorName] = useState("");
  const [connectorUrl, setConnectorUrl] = useState("");
  const [connectorType, setConnectorType] = useState<"http_api" | "webhook" | "mcp_server">("http_api");
  const [customConnectors, setCustomConnectors] = useState<Array<{ id: string; name: string; type: string; endpoint: string }>>(() => {
    try {
      const raw = localStorage.getItem("noska_custom_connectors");
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  });
  const [showSidebar, setShowSidebar] = useState(false);
  const [pageMenuOpen, setPageMenuOpen] = useState(false);
  const [pageSearch, setPageSearch] = useState("");
  const [hoveredPage, setHoveredPage] = useState<Page | null>(null);

  const filteredPages = useMemo(() => {
    return (pages || []).filter(
      (p) => !p.trashed && (!pageSearch.trim() || (p.title || "").toLowerCase().includes(pageSearch.toLowerCase()))
    );
  }, [pages, pageSearch]);
  const [showContext, setShowContext] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [keyProvider, setKeyProvider] = useState("openrouter");
  const [testingKey, setTestingKey] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Array<{ userId: string; userName: string }>>([]);
  const [auditEvents, setAuditEvents] = useState<unknown[]>([]);
  const [agentMenuOpen, setAgentMenuOpen] = useState(false);
  const [presenceUsers, setPresenceUsers] = useState<unknown[]>([]);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [chatFilter, setChatFilter] = useState("all");

  const currentAgent = getAgent(activeAgent);
  const agents = getAgentList();
  const providerName = aiManager.getActiveProviderName();
  const modelName = aiManager.getActiveModelName();
  const isConfigured = aiManager.isConfigured();
  const providers = getAllProviders();
  const reduceMotion = useReducedMotion();

  const [miniAgentsEnabled, setMiniAgentsEnabled] = useState<boolean>(() => loadMiniAgentsEnabled());
  const [inputFocused, setInputFocused] = useState(false);
  const inputFocusedRef = useRef(false);
  inputFocusedRef.current = inputFocused;
  const promptRef = useRef(prompt);
  promptRef.current = prompt;

  const [greeting, setGreeting] = useState<GreetingResult | null>(null);

  useEffect(() => {
    const onMiniChange = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setMiniAgentsEnabled(typeof detail === "boolean" ? detail : loadMiniAgentsEnabled());
    };
    window.addEventListener("noska:mini-agents-change", onMiniChange);
    return () => window.removeEventListener("noska:mini-agents-change", onMiniChange);
  }, []);

  useEffect(() => {
    const compute = () => {
      const res = resolveHomeGreeting({
        rawName: currentUsername,
        setting: loadHomeGreetingSetting(),
        locale: typeof navigator !== "undefined" ? navigator.language : "en",
        resumePageTitle: page?.title,
        resumeOptIn: loadResumePageOptIn(),
        seasonalOptIn: loadSeasonalOptIn(),
      });
      setGreeting(res);
      recordVisitGreeting(res.id);
    };
    compute();

    const onSettingChange = () => compute();
    window.addEventListener("noska:home-greeting-setting", onSettingChange);

    const interval = window.setInterval(() => {
      if (promptRef.current.trim().length > 0 || inputFocusedRef.current) return;
      const nextBucket = getTimeBucket(new Date());
      setGreeting((prev) => {
        if (prev && prev.bucket === nextBucket) return prev;
        const res = resolveHomeGreeting({
          rawName: currentUsername,
          setting: loadHomeGreetingSetting(),
          locale: typeof navigator !== "undefined" ? navigator.language : "en",
          resumePageTitle: page?.title,
          resumeOptIn: loadResumePageOptIn(),
          seasonalOptIn: loadSeasonalOptIn(),
        });
        recordVisitGreeting(res.id);
        return res;
      });
    }, 60_000);

    return () => {
      window.removeEventListener("noska:home-greeting-setting", onSettingChange);
      window.clearInterval(interval);
    };
  }, [currentUsername, page?.title]);

  const normalizeChatMessages = useCallback((rawMsgs: unknown): ChatPanelMessage[] => {
    if (!Array.isArray(rawMsgs)) return [];
    const normalized = rawMsgs.map((item) => {
      const m = (item || {}) as Record<string, unknown>;
      const role = m.role === "assistant" ? "ai" : String(m.role || "ai");
      const rawText =
        typeof m.text === "string" && m.text.length > 0
          ? m.text
          : typeof m.content === "string" && m.content.length > 0
            ? m.content
            : typeof m.rawContent === "string" && m.rawContent.length > 0
              ? m.rawContent
              : Array.isArray(m.content)
                ? m.content.map((p: unknown) => (typeof p === "string" ? p : ((p as { text?: string })?.text || ""))).join("")
                : String(m.text || "");
      return { ...(m as unknown as ChatPanelMessage), role, text: rawText };
    });

    // Drop dead intermediate reasoning-only/tool-only AI messages when followed by another AI message
    return normalized.filter((msg, idx) => {
      if (msg.role !== "ai") return true;
      const next = normalized[idx + 1];
      if (!next || next.role !== "ai") return true;
      const stripped = msg.text
        .replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?>/gi, "")
        .replace(/<reasoning\b[^>]*>[\s\S]*?<\/reasoning>/gi, "")
        .replace(/<<TOOL:[\s\S]*?<\/TOOL>>/gi, "")
        .trim();
      return stripped.length > 0;
    });
  }, []);

  // Sync active chat messages (skip while a stream is in flight so the
  // first-send activeChatId flip cannot overwrite the optimistic state)
  useEffect(() => {
    if (generatingRef.current) return;
    if (activeChatId) {
      const chat = aiChats.find((c) => c.id === activeChatId);
      if (chat?.messages?.length) {
        setMessages(normalizeChatMessages(chat.messages));
      } else {
        setMessages([]);
      }
    } else {
      setMessages([]);
    }
  }, [activeChatId, open, normalizeChatMessages]);

  // Intelligent scroll: follow latest during streaming
  useEffect(() => {
    if (activity.isGenerating) {
      chatScroll.followLatest();
    }
  }, [messages, activity.isGenerating]);

  // Load audit events
  useEffect(() => {
    if (!open || !page?.id) return;
    auditEngine.getPageAudit(page.id, { limit: 20 }).then(setAuditEvents).catch(() => { });
  }, [open, page?.id]);

  // Typing indicator listener
  useEffect(() => {
    if (!open || !page?.id || !realtimeCollab.isJoined()) return;
    const unsub = realtimeCollab.on("typing", ({ pageId, userId, userName }) => {
      if (pageId !== page?.id) return;
      setTypingUsers((prev) => {
        if (prev.some((u) => u.userId === userId)) return prev;
        return [...prev, { userId, userName: userName as string }];
      });
      setTimeout(() => {
        setTypingUsers((prev) => prev.filter((u) => u.userId !== userId));
      }, 3000);
    });
    return unsub;
  }, [open, page?.id]);

  // Presence listener
  useEffect(() => {
    setPresenceUsers([]);
    if (!open || !page?.id || !realtimeCollab.isJoined()) return;
    const joinedPageId = page.id;
    const unsubs = [
      realtimeCollab.on("presence:sync", ({ pageId, users }) => {
        if (pageId === joinedPageId) setPresenceUsers(users);
      }),
      realtimeCollab.on("presence:join", ({ pageId, user }) => {
        if (pageId !== joinedPageId) return;
        setPresenceUsers((prev) =>
          prev.some((u) => (u as { id?: string }).id === user.id) ? prev : [...prev, user]
        );
      }),
      realtimeCollab.on("presence:leave", ({ pageId, userId }) => {
        if (pageId !== joinedPageId) return;
        setPresenceUsers((prev) =>
          prev.filter(
            (u) =>
              (u as { userId?: string; id?: string }).userId !== userId &&
              (u as { userId?: string; id?: string }).id !== userId
          )
        );
      })
    ];
    realtimeCollab.joinPage(joinedPageId);
    return () => {
      unsubs.forEach((fn) => fn());
      realtimeCollab.leavePage(joinedPageId);
    };
  }, [page?.id, open]);

  // Save API Key / Local Provider handler
  const handleSaveApiKey = async () => {
    const provider = providers.find((p) => p.id === keyProvider);
    const isLocal = provider?.type === "local";
    if (!isLocal && !keyInput.trim()) return;

    setTestingKey(true);
    try {
      const baseUrl = isLocal ? (keyInput.trim() || provider?.baseUrl) : provider?.baseUrl;
      const apiKey = isLocal ? undefined : keyInput.trim();

      const testResult = await testProviderConnection(keyProvider, {
        apiKey,
        baseUrl,
        model: provider?.defaultModel
      });

      aiManager.setProviderConfig(keyProvider, {
        apiKey,
        baseUrl: isLocal ? baseUrl : undefined,
        enabled: true
      });
      aiManager.setActiveProvider(keyProvider);

      if (testResult.ok) {
        onToast?.(`${provider?.name || keyProvider} connected successfully!`);
      } else {
        onToast?.(`${provider?.name || keyProvider} configuration saved`);
      }
      setShowKeyModal(false);
      setKeyInput("");
    } catch {
      onToast?.("Provider settings saved");
      setShowKeyModal(false);
    } finally {
      setTestingKey(false);
    }
  };

  const handleSend = useCallback(
    async (overrideText?: string, selection?: AiModelSelection, customBaseMessages?: ChatPanelMessage[]) => {
      const rawText = (overrideText || prompt).trim();
      const text = rawText || (attachments.length > 0 ? "Analyze the attached file(s)." : "");
      if (!text || loading) return;
      if (lockedRef.current) {
        onToast?.("This workspace is locked and read-only — upgrade your plan to use AI. Import and export still work.");
        return;
      }

      // ── Billing gate (server-authoritative; this pre-check is UX only) ──
      // ai_generation must be enabled. No consumption metering: Noska is
      // BYOK — model calls run on the user's own provider key, so there is
      // nothing to meter. Transport failures fail OPEN so direct-provider
      // calls keep working offline.
      const gate = await requireFeature("ai_generation");
      if (!gate.ok && !gate.transport) {
        onToast?.(gate.message ?? "AI is not available on your current plan.");
        window.dispatchEvent(new CustomEvent("noska:upgrade-required", { detail: { feature: "ai_generation" } }));
        return;
      }
      setPrompt("");
      generatingRef.current = true;

      const baseMsgs = customBaseMessages !== undefined ? customBaseMessages : messages;
      const attBadge = attachments.length > 0 ? `${attachments.map((a) => `📎 ${a.name}`).join("  ")}\n` : "";
      const userMsg: ChatPanelMessage = { role: "user", text: `${attBadge}${text}` };

      // Guard: if the user attached image(s) while a non-vision model is selected,
      // surface a clear message immediately instead of sending images to a text-only model.
      const hasImageAtt = attachments.some((a) => a.kind === "image");
      const targetModelId = selection?.id || modelName;
      if (hasImageAtt && !aiManager.supportsVision(targetModelId)) {
        const notice = `⚠️ **Model does not support image view**\n\nThe selected model (\`${targetModelId}\`) is text-only and cannot view or analyze images. Please switch to a vision-capable model (such as **Gemini**, **GPT-4o**, **Claude**, or **Llama Vision**) in the model selector below and try again.\n\n*(Tip: PDF, Markdown, CSV, JSON, and source code files work with all models.)*`;
        setMessages([...baseMsgs, userMsg, { role: "ai", text: notice }]);
        setAttachments([]);
        setPrompt("");
        generatingRef.current = false;
        onToast?.("Selected model does not support image view — switch to a vision model.");
        return;
      }
      const updatedMessages: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: "..." }];
      setMessages(updatedMessages);
      activity.setActivity('connecting');
      setExecutingTools(true);
      streamBuffer.reset();
      chatScroll.startFollowing();
      // Create AbortController for this generation
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setToolResults([]);

      // Scroll fully to latest on send
      requestAnimationFrame(() => {
        chatScroll.scrollToLatest();
      });

      // Update real active provider & model if user changed it in selector
      if (selection?.id) {
        let targetProviderId = (selection as any).providerId;
        if (!targetProviderId) {
          for (const p of getAllProviders()) {
            if (p.models?.some((m) => m.id === selection.id)) {
              targetProviderId = p.id;
              break;
            }
          }
        }
        if (targetProviderId) {
          aiManager.setActiveProvider(targetProviderId, selection.id);
        } else {
          aiManager.setActiveModel(selection.id);
        }
      }

      capture("ai_generation", { model: selection?.id || modelName });

      // Update chat list
      const chatId = activeChatId || uid();
      if (!activeChatId) onActiveChat?.(chatId);
      const title = text.slice(0, 48);
      const existing = aiChats.find((c) => c.id === chatId);
      const nextChats: AIChat[] = existing
        ? aiChats.map((c) => (c.id === chatId ? { ...c, updatedAt: now() } : c))
        : [
          {
            id: chatId,
            name: title,
            pinned: false,
            archived: false,
            chatType: "private",
            updatedAt: now(),
            messages: [{ role: "user", text }],
            pageId: page?.id ?? null,
            pageTitle: page?.title ?? null,
            collaborators: [],
            createdAt: now(),
            workspaceId: page?.workspaceId ?? activeWorkspaceId ?? null
          } as AIChat,
          ...aiChats
        ];
      onChatsChange?.(nextChats);

      if (!isWorkspaceAiEnabled()) {
        const blockedMsg = "AI is turned off for this workspace.";
        const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: blockedMsg }];
        setMessages(finalMsgs);
        onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
        activity.setActivity('idle');
        generatingRef.current = false;
        return;
      }

      const windowMode: "light" | "dark" = appTheme === "dark" ? "dark" : "light";
      const customCmd = parseCustomThemeCommand(text);
      if (customCmd) {
        let reply = "";
        if (customCmd.action === "list") {
          const items = resolveThemeList();
          const lines = items.map(
            (item) => `- **${item.theme.name}** (\`${item.theme.slug}\`, ${item.theme.mode}, ${item.source})`
          );
          reply = `Available themes:\n${lines.join("\n")}`;
        } else if (customCmd.action === "reset") {
          resetStudioTheme();
          await resetAiTheme();
          reply = "Restored the default Noska theme.";
        } else if (customCmd.action === "preview") {
          const found = findThemeBySlug(customCmd.slug);
          if (!found) {
            reply = `Theme \`${customCmd.slug}\` not found. Use \`/custom-theme list\` to see available themes.`;
          } else {
            const compat = checkModeCompatibility(found.theme, windowMode);
            if (!compat.matches) {
              reply = `**${found.theme.name}** cannot be previewed here. ${compat.message}`;
            } else {
              applyStudioTheme({ ...found.theme, scope: "ai_space" }, { preview: true });
              reply = `Previewing **${found.theme.name}** for 12s (press \`Esc\` to revert). ${found.theme.mode === "light" ? "Made for light windows." : "Made for dark windows."}`;
            }
          }
        } else if (customCmd.action === "remove") {
          const found = findThemeBySlug(customCmd.slug);
          if (!found) {
            reply = `Theme \`${customCmd.slug}\` was not found.`;
          } else if (found.source === "builtin") {
            reply = `Built-in theme \`${customCmd.slug}\` cannot be removed.`;
          } else if (!customCmd.confirmed) {
            reply = `Confirm removal by running \`/custom-theme remove ${customCmd.slug} --confirm\`.`;
          } else {
            removeStoredTheme(customCmd.slug, found.source);
            if (studioTheme?.slug === customCmd.slug) resetStudioTheme();
            reply = `Removed custom theme **${found.theme.name}** (\`${customCmd.slug}\`).`;
          }
        } else if (customCmd.action === "new") {
          const { theme: created } = await generateStudioThemeWithAI(
            customCmd.brief,
            windowMode,
            (sys, usr) => aiManager.sendRaw({ system: sys, messages: [{ role: "user", content: usr }], maxTokens: 4096 }),
          );
          saveStoredTheme(created, "project");
          applyStudioTheme({ ...created, scope: "ai_space" });
          reply = `${created.name} applied to AI Space. Made for ${created.mode} windows.`;
        } else if (customCmd.action === "apply") {
          const found = findThemeBySlug(customCmd.slug);
          if (found) {
            const compat = checkModeCompatibility(found.theme, windowMode);
            if (!compat.matches) {
              reply = `**${found.theme.name}** was not applied. ${compat.message}`;
            } else {
              applyStudioTheme({ ...found.theme, scope: "ai_space" });
              reply = `${found.theme.name} applied to this project. Other open sessions take it at their next turn. Made for ${found.theme.mode} windows.`;
            }
          } else {
            const created = buildStudioThemeFromBrief(customCmd.slug.replace(/-/g, " "), windowMode);
            saveStoredTheme(created, "project");
            applyStudioTheme({ ...created, scope: "ai_space" });
            reply = `${created.name} created and applied to AI Space. Made for ${created.mode} windows.`;
          }
        }

        const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: reply }];
        setMessages(finalMsgs);
        onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
        activity.setActivity('idle');
        generatingRef.current = false;
        return;
      }

      const studioCmd = parseStudioCommand(text);
      let forcedStudio: string | undefined;
      let forcedSkill: string | undefined;
      let forcedStudios: string[] | undefined;
      let forcedSkills: string[] | undefined;
      let effectiveRequestText = text;

      if (studioCmd) {
        if (studioCmd.action === "list_studios") {
          const reg = loadStudioRegistry();
          const lines = Array.from(reg.studios.values()).map(
            (st) => `- **${st.id}** — ${st.fullCount} full, ${st.stubCount} stub(s)`,
          );
          const reply = `**Noska Studios (${reg.studios.size} studios, ${reg.skills.size} skills):**\n${lines.join("\n")}`;
          const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: reply }];
          setMessages(finalMsgs);
          onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
          activity.setActivity('idle');
          generatingRef.current = false;
          return;
        }
        if (studioCmd.action === "reset_studio") {
          resetCachedSessionRoute();
          const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: "Cleared cached Noska Studio routing for this session." }];
          setMessages(finalMsgs);
          onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
          activity.setActivity('idle');
          generatingRef.current = false;
          return;
        }
        if (studioCmd.action === "dry_route") {
          const dry = await routeRequest(studioCmd.request, { bypassCache: true });
          const reply = `\`\`\`json\n${JSON.stringify(dry, null, 2)}\n\`\`\``;
          const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: reply }];
          setMessages(finalMsgs);
          onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
          activity.setActivity('idle');
          generatingRef.current = false;
          return;
        }
        if (studioCmd.action === "force_studio") {
          forcedStudio = studioCmd.studioId;
          effectiveRequestText = studioCmd.rest || text;
        }
        if (studioCmd.action === "force_skill") {
          forcedSkill = studioCmd.skillId;
          effectiveRequestText = studioCmd.rest || text;
        }
      }

      const designCmd = parseDesignCommand(text);
      const slashMentions = parseSlashSkillMentions(effectiveRequestText);
      if (!studioCmd && slashMentions.matchedTokens.length > 0 && !designCmd?.handoffTheme) {
        if (slashMentions.studios.length > 0) forcedStudios = slashMentions.studios;
        if (slashMentions.skills.length > 0) forcedSkills = slashMentions.skills;
        if (slashMentions.cleanedText) effectiveRequestText = slashMentions.cleanedText;
      }
      if (designCmd?.handoffTheme) {
        const created = buildStudioThemeFromBrief(designCmd.brief || "calm studio theme", windowMode);
        saveStoredTheme(created, "project");
        applyStudioTheme({ ...created, scope: "ai_space" });
        const reply = `Handed off to \`theme-studio\`: **${created.name}** applied to AI Space. Made for ${created.mode} windows.`;
        const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: reply }];
        setMessages(finalMsgs);
        onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
        activity.setActivity('idle');
        generatingRef.current = false;
        return;
      }

      const themeIntent = detectThemeIntent(text, Boolean(aiTheme || studioTheme));
      if (themeIntent?.action === "reset") {
        resetStudioTheme();
        await resetAiTheme();
        const reply = "Restored the default Noska theme.";
        const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: reply }];
        setMessages(finalMsgs);
        onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
        activity.setActivity('idle');
        generatingRef.current = false;
        return;
      }
      if (themeIntent?.action === "promote_workspace" && studioTheme) {
        const reply = `**${studioTheme.name}** applies to **AI Space only** (workspace remains unchanged).`;
        const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: reply }];
        setMessages(finalMsgs);
        onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
        activity.setActivity('idle');
        generatingRef.current = false;
        return;
      }
      if (themeIntent?.action === "promote_workspace" && aiTheme) {
        await applyAiTheme({ ...aiTheme, scope: "workspace" });
        const reply = `Applied **${aiTheme.name}** across your entire **Noska workspace**. Say **"reset theme"** anytime to undo.`;
        const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: reply }];
        setMessages(finalMsgs);
        onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
        activity.setActivity('idle');
        generatingRef.current = false;
        return;
      }
      if (themeIntent?.action === "create") {
        try {
          const { theme: created } = await generateStudioThemeWithAI(
            text,
            windowMode,
            (sys, usr) => aiManager.sendRaw({ system: sys, messages: [{ role: "user", content: usr }], maxTokens: 4096 }),
          );
          const scoped: typeof created = { ...created, scope: "ai_space" };
          saveStoredTheme(scoped, "project");
          applyStudioTheme(scoped);
          if (aiTheme) await resetAiTheme();
          const reply = `Created and applied **${scoped.name}** (\`${scoped.slug}\`, \`${scoped.mode}\`) to **AI Space**. Say **\`/custom-theme reset\`** anytime to undo.`;
          const finalMsgs: ChatPanelMessage[] = [...baseMsgs, userMsg, { role: "ai", text: reply }];
          setMessages(finalMsgs);
          onChatsChange?.(nextChats.map((c) => (c.id === chatId ? { ...c, messages: finalMsgs, updatedAt: now() } : c)));
          activity.setActivity('idle');
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Failed to generate theme";
          setMessages([...baseMsgs, userMsg, { role: "ai", text: `Could not apply theme: ${msg}` }]);
          activity.setActivity('error');
        } finally {
          generatingRef.current = false;
        }
        return;
      }

      try {
        await initializeMemory().catch(() => {});
        const contextString = buildContext({
          page: page || undefined,
          pages: (pages || []).slice(0, 15),
          options: { ...currentAgent.context, includeMemory: true, tokenBudget: 1500 },
          memory: getMemory()
        });
        const baseSystem = buildAgentPrompt(activeAgent, contextString, {
          tools: true,
          imageGeneration: aiManager.supportsImageGeneration(),
          userMessage: effectiveRequestText,
        });

        activity.setActivity('thinking');

        // Register stream buffer flush callback
        streamBuffer.onFlush((accumulated) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role === "ai") {
              next[next.length - 1] = {
                ...last,
                text: accumulated || last.text,
                status: 'streaming' as const,
              };
            } else {
              // Placeholder was wiped mid-stream — restore an AI slot so chunks stay visible.
              next.push({ role: "ai", text: accumulated, status: 'streaming' as const });
            }
            return next;
          });
        });

        const startedAt = Date.now();
        let firstChunkReceived = false;
        const priorHistory = baseMsgs
          .filter(m => m.text && m.text !== "..." && m.status !== "error" && m.status !== "cancelled")
          .map(m => ({
            role: m.role === "ai" ? "assistant" : m.role,
            content: m.text.replace(/<thought>[\s\S]*?<\/thought>/gi, "").trim(),
          }))
          .filter(m => m.content.length > 0)
          .slice(-30);

        const pendingAttachments = attachments;
        if (pendingAttachments.length > 0) setAttachments([]);

        if (aiManager.isActiveModelImageOnly()) {
          setIsGeneratingImage(true);
          setGeneratingImagePrompt(text);
          try {
            const generated = await aiManager.generateImage({
              prompt: text,
              signal: controller.signal,
            });
            const latencyMs = Date.now() - startedAt;
            const activeSelectedModel = selection?.id || modelName;
            const imageMarkdown = `![${text.replace(/[\[\]\(\)]/g, '') || 'Generated image'}](${generated.dataUrl})`;
            const finalText = generated.revisedPrompt
              ? `${imageMarkdown}\n\n*Prompt:* ${generated.revisedPrompt}`
              : imageMarkdown;
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last?.role === "ai") {
                next[next.length - 1] = {
                  ...last,
                  text: finalText,
                  model: activeSelectedModel,
                  provider: generated.provider || providerName,
                  latencyMs,
                };
              } else {
                next.push({
                  role: "ai",
                  text: finalText,
                  model: activeSelectedModel,
                  provider: generated.provider || providerName,
                  latencyMs,
                });
              }
              return next;
            });
            activity.setActivity('completed');
            const finalMessages: ChatPanelMessage[] = [
              ...baseMsgs,
              { role: "user", text },
              { role: "ai", text: finalText, model: activeSelectedModel, provider: generated.provider || providerName, latencyMs },
            ];
            if (activeChatId) {
              const updatedChats = nextChats.map(c => c.id === activeChatId ? { ...c, messages: finalMessages, updatedAt: now() } : c);
              onChatsChange?.(updatedChats);
            }
            return;
          } finally {
            setIsGeneratingImage(false);
            setGeneratingImagePrompt(undefined);
          }
        }

        const scopedPageList = [
          ...(page
            ? [{ id: page.id, title: page.title || "Untitled", content: (page.blocks || []).map((b: any) => b?.content || "").filter(Boolean).join("\n") }]
            : []),
          ...(pages || [])
            .filter((p) => p.id !== page?.id)
            .map((p) => ({
              id: p.id,
              title: p.title || "Untitled",
              content: (p.blocks || []).map((b: any) => b?.content || "").filter(Boolean).join("\n"),
            })),
        ];

        const wantsQuestionsPrompt = /\b(ask me|interview me|question(?:s)?\s+(?:for|to)\s+me|quiz me)\b/i.test(effectiveRequestText);
        const questionMemoryGuide = wantsQuestionsPrompt
          ? `\n\n[INTERVIEW & CHAT MEMORY RULE]: Review the full conversation history above carefully. NEVER re-ask anything the user has already told you or answered in this chat. For any new questions you ask, you may also include a <<QUESTIONS>>[{"question":"...","options":["..."],"placeholder":"..."}]<<\/QUESTIONS>> JSON block (only include "options" when discrete choices make sense; omit "options" for open-ended questions).`
          : "";
        const runConfigEffort = selection?.thinking
          ? ("deep" as const)
          : (selection?.effort || activeEffort);
        const orchestrated = await orchestrateRequest({
          input: effectiveRequestText,
          surface: page ? "page" : "workspace-chat",
          workspaceAiEnabled: isWorkspaceAiEnabled(),
          allowedPageId: page?.id,
          allowedBlockIds: (page?.blocks || []).map((b: any) => b?.id).filter(Boolean),
          pages: scopedPageList.length > 0 ? scopedPageList : undefined,
          history: priorHistory,
          baseSystemPrompt: `${baseSystem}${questionMemoryGuide}`,
          runConfig: {
            tier: qualityMode,
            reasoningEffort: runConfigEffort,
          },
          forcedStudio,
          forcedSkill,
          forcedStudios,
          forcedSkills,
          signal: controller.signal,
          onStatus: (line) => {
            if (!firstChunkReceived) {
              activity.setActivity('thinking');
            }
            console.debug("[Noska Studio]", line);
          },
          onChunk: (chunk) => {
            if (!firstChunkReceived) {
              firstChunkReceived = true;
              activity.setActivity('generating');
            }
            streamBuffer.appendChunk(chunk);
            chatScroll.followLatest();
          },
          runWorkerStream: async ({ system, messages: workerMsgs, maxTokens, reasoningEffort, onChunk, onUsage }) => {
            return await aiManager.stream({
              system,
              prompt: effectiveRequestText,
              attachments: pendingAttachments,
              messages: workerMsgs,
              maxTokens,
              page: page || undefined,
              pages: pages || undefined,
              agent: activeAgent,
              effort: reasoningEffort || runConfigEffort,
              thinking: selection?.thinking || reasoningEffort === "deep",
              signal: controller.signal,
              onUsage,
              onChunk,
            });
          },
        });
        // Flush any remaining buffered content
        streamBuffer.flush();
        const latencyMs = Date.now() - startedAt;
        if (orchestrated.guard.secretsMaskedCount > 0) {
          onToast?.(`Masked ${orchestrated.guard.secretsMaskedCount} secret(s) before sending.`);
        }
        const p0Note =
          orchestrated.p0Remaining.length > 0
            ? `\n\n> **Verification Warning (P0 unresolved after ${orchestrated.repairsUsed} repair(s)):** ${orchestrated.p0Remaining.join("; ")}`
            : "";
        const responseText = `${orchestrated.text || ""}${p0Note}`;
        const cleanedPreviewAfter = orchestrated.pendingWriteBatch
          ? {
              ...orchestrated.pendingWriteBatch,
              afterPreview: stripThinkAndToolTags(orchestrated.pendingWriteBatch.afterPreview) || orchestrated.pendingWriteBatch.afterPreview,
            }
          : undefined;

        const activeSelectedModel = selection?.id || modelName;
        if (!responseText && !hasToolCalls(responseText)) {
          throw new AIError({
            type: "unknown",
            provider: providerName,
            retryable: true,
            userMessage: `${providerName || "AI Provider"}: No response received. Please verify provider connectivity and try again.`,
          });
        }

        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === "ai") {
            next[next.length - 1] = {
              ...last,
              text: responseText || last.text,
              model: activeSelectedModel,
              provider: providerName,
              latencyMs,
              flowTrace: orchestrated.flowTrace,
              pendingWriteBatch: cleanedPreviewAfter,
            };
          } else {
            next.push({
              role: "ai",
              text: responseText,
              model: activeSelectedModel,
              provider: providerName,
              latencyMs,
              flowTrace: orchestrated.flowTrace,
              pendingWriteBatch: cleanedPreviewAfter,
            });
          }
          return next;
        });

        chatScroll.stopFollowing();

        if (orchestrated.pendingWriteBatch?.status === "pending") {
          agentRuntime.registerPendingWriteBatch(`batch_${Date.now()}`);
        }

        // Execute tool calls
        let cleanedFinalText = stripToolCalls(responseText).trim();

        if (hasToolCalls(responseText) && toolContext && !orchestrated.pendingWriteBatch) {
          const imgMatch = /<<TOOL:image_generate>>([\s\S]*?)<<\/TOOL>>/i.exec(responseText);
          if (imgMatch) {
            setIsGeneratingImage(true);
            try {
              const parsed = JSON.parse(imgMatch[1]);
              setGeneratingImagePrompt(typeof parsed?.prompt === "string" ? parsed.prompt : text);
            } catch {
              setGeneratingImagePrompt(text);
            }
          }
          activity.setActivity('thinking');
          const results: ToolCallResult[] = await agentRuntime.executeToolCalls(responseText, {
            goal: text,
            sourceId: "noska-ai",
            sourceKind: "ai",
            trigger: "manual",
            permissions: FULL_AUTO_PERMISSIONS,
            getContext: () => {
              const baseCtx = toolContext as {
                currentPage?: Page;
                pages: Page[];
                actions: Record<string, (...args: unknown[]) => unknown>;
              };
              return {
                ...baseCtx,
                aiChats,
                activeChatId,
                actions: {
                  ...(baseCtx.actions || {}),
                  updateChats: (next: AIChat[]) => onChatsChange?.(next),
                  setActiveChat: (id: string | null) => onActiveChat?.(id),
                },
              };
            },
          });
          setIsGeneratingImage(false);
          setGeneratingImagePrompt(undefined);
          setToolResults(results);

          const toolResultText = results.map((r: { name: string; error?: string; result?: unknown }) => {
            if (r.error) return `Tool: ${r.name}\nResult: Error: ${r.error}`;
            const rawJson = JSON.stringify(r.result, (key, val) =>
              key === "imageUrl" && typeof val === "string" && val.startsWith("data:image/")
                ? "[inline generated image]"
                : val
            , 2);
            return `Tool: ${r.name}\nResult: ${rawJson}`;
          }).join("\n\n");

          // If the model didn't provide a substantive answer alongside tool calls, generate full synthesis
          if (!cleanedFinalText || cleanedFinalText.length < 20) {
            activity.setActivity('generating');
            try {
              const followUp = await aiManager.sendConversation({
                messages: [
                  ...baseMsgs.filter((m) => m.text !== "...").map((m) => ({ role: m.role, content: m.text })),
                  { role: "user", content: text },
                  { role: "assistant", content: responseText },
                  { role: "user", content: `Tool execution completed with results:\n${toolResultText}\n\nBased on these workspace results, provide a comprehensive, beautifully formatted response answering the request: "${text}".` }
                ],
                page: page || undefined,
                pages: pages || undefined,
              });
              if (followUp) {
                const withoutThinking = followUp
                  .replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?>/gi, "")
                  .replace(/<reasoning\b[^>]*>[\s\S]*?<\/reasoning>/gi, "")
                  .trim();
                const stripped = stripToolCalls(withoutThinking).trim();
                if (stripped) {
                  cleanedFinalText = stripToolCalls(followUp).trim();
                }
              }
            } catch (followErr) {
              console.warn("AIPanel tool follow-up generation:", followErr);
            }
          }

          if (!cleanedFinalText) {
            cleanedFinalText = `✨ Analyzed workspace & executed ${results.length} action${results.length > 1 ? 's' : ''}.`;
          }

          // Ensure any generated images render inline in the chat bubble
          for (const r of results) {
            if (r.name === "image_generate" && r.ok && r.result && typeof r.result === "object") {
              const imgUrl = (r.result as { imageUrl?: string }).imageUrl;
              if (imgUrl && !cleanedFinalText.includes(imgUrl)) {
                const safeAlt = (text || "Generated image").replace(/[\[\]\(\)]/g, "");
                cleanedFinalText = `![${safeAlt}](${imgUrl})\n\n${cleanedFinalText}`;
              }
            }
          }

          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role === "ai") {
              next[next.length - 1] = { ...last, text: cleanedFinalText };
            } else {
              next.push({ role: "ai", text: cleanedFinalText });
            }
            return next;
          });

          const failed = results.filter((r) => !r.ok);
          if (failed.length > 0) {
            onToast?.(`${failed.length} action${failed.length > 1 ? "s" : ""} failed`);
          } else if (results.length > 0) {
            onToast?.(`${results.length} action${results.length > 1 ? "s" : ""} completed`);
          }

          for (const r of results) {
            if (r.ok) {
              auditEngine.log({
                pageId: page?.id,
                userId: realtimeCollab.getUser()?.userId || "ai",
                userName: currentAgent.name,
                action: "ai_edit",
                aiProvider: providerName,
                aiModel: activeSelectedModel,
                aiLatencyMs: latencyMs,
                detail: `${r.name}: ${r.result && typeof r.result === "object" && "count" in r.result && typeof r.result.count === "number" ? r.result.count : 0} blocks`
              });
            }
          }
        }

        setExecutingTools(false);
        activity.setActivity('completed');

        const finalMessages: ChatPanelMessage[] = [
          ...baseMsgs,
          userMsg,
          {
            role: "ai",
            text: cleanedFinalText || responseText,
            model: activeSelectedModel,
            provider: providerName,
            latencyMs
          }
        ];

        // Record real-time user AI usage in Supabase database
        const activeUserId = realtimeCollab.getUser()?.userId;
        if (activeUserId && !activeUserId.startsWith("anon-")) {
          recordUserAIUsage(activeUserId, {
            promptTokens: Math.max(1, Math.round(text.length / 3.8)),
            completionTokens: Math.max(1, Math.round((cleanedFinalText || responseText).length / 3.8)),
            model: activeSelectedModel,
          });
          // No billing metering here (BYOK — usage is billed by the user's
          // own provider). Token counts above feed collaboration analytics only.
        }
        onChatsChange?.((prev) =>
          prev.map((c) =>
            c.id === (activeChatId || chatId)
              ? {
                ...c,
                messages: finalMessages,
                pageId: c.pageId || page?.id,
                pageTitle: c.pageTitle || page?.title,
                updatedAt: now()
              }
              : c
          )
        );
      } catch (err: unknown) {
        // Handle cancellation silently (user pressed Stop)
        if (isCancelled(err)) {
          // Keep partial content, mark as cancelled
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role === "ai" && last.text !== "...") {
              next[next.length - 1] = { ...last, status: 'cancelled' as const };
            } else if (last?.role === "ai") {
              // Remove the placeholder if no content was generated
              next.pop();
            } else {
              next.push({ role: "ai", text: "Stopped.", status: 'cancelled' as const });
            }
            return next;
          });
          activity.setActivity('cancelled');
          setExecutingTools(false);
          chatScroll.stopFollowing();
          return;
        }

        // Use structured error messages directly from the LLM provider
        const friendly = err instanceof AIError
          ? err.userMessage
          : (err instanceof Error && (err.message?.includes("not configured") || err.message?.includes("API key")))
            ? "AI provider not configured. Click 'Setup Key' in the top bar to add your API key."
            : err instanceof Error ? err.message : "AI request failed. Please try again.";

        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === "ai") {
            next[next.length - 1] = { ...last, text: friendly, status: 'error' as const };
          } else {
            // Placeholder was wiped (first-send race) — still surface the error.
            next.push({ role: "ai", text: friendly, status: 'error' as const });
          }
          return next;
        });
        activity.setActivity('error');
        setExecutingTools(false);
        chatScroll.stopFollowing();
      } finally {
        generatingRef.current = false;
        abortControllerRef.current = null;
        setIsGeneratingImage(false);
        setGeneratingImagePrompt(undefined);
      }
    },
    [prompt, attachments, loading, messages, activeChatId, page, pages, toolContext, currentAgent, activeAgent, modelName, providerName, aiChats, onActiveChat, onChatsChange, onToast]
  );

  const handleNewChat = () => {
    setMessages([]);
    setToolResults([]);
    onActiveChat?.(null);
    onNewChat?.();
  };

  const handleSelectChat = (id: string) => {
    const chat = aiChats.find((c) => c.id === id);
    if (chat) {
      setMessages(normalizeChatMessages(chat.messages));
      onActiveChat?.(id);
      onSelectChat?.(id);
    }
  };

  const handleArchive = (id: string) => {
    onChatsChange?.((prev) =>
      prev.map((c) => (c.id === id ? { ...c, archived: !c.archived } : c))
    );
    onToast?.("Chat archived");
  };

  const handleDelete = (id: string) => {
    onChatsChange?.((prev) => prev.filter((c) => c.id !== id));
    if (activeChatId === id) {
      setMessages([]);
      onActiveChat?.(null);
    }
    onToast?.("Chat deleted");
  };

  const handleRename = (id: string, name: string) => {
    onChatsChange?.((prev) =>
      prev.map((c) => (c.id === id ? { ...c, name } : c))
    );
    onRenameChat?.(id, name);
  };

  const handleTogglePin = (id: string) => {
    onChatsChange?.((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c))
    );
    onToast?.("Updated pin");
  };

  const handleDuplicate = (id: string) => {
    const orig = aiChats.find((c) => c.id === id);
    if (!orig) return;
    const copy: AIChat = {
      ...JSON.parse(JSON.stringify(orig)),
      id: uid(),
      name: (orig.name || "Chat") + " copy",
      updatedAt: now()
    };
    onChatsChange?.((prev) => [copy, ...prev]);
    onToast?.("Chat duplicated");
  };

  const handleInsertBelow = (text: string) => {
    const blocks = textToBlocks(text);
    if (blocks.length === 0) return;
    if (page && onAppend) {
      onAppend(blocks);
      onToast?.(`Inserted into ${page.title || "page"}`);
    } else if (onNewPage) {
      onNewPage();
      navigator.clipboard?.writeText(text).catch(() => {});
      onToast?.("Created a new page and copied text to clipboard");
    } else {
      navigator.clipboard?.writeText(text).catch(() => {});
      onToast?.("No page open — copied text to clipboard");
    }
  };

  const handleReplace = (text: string) => {
    if (page && onReplaceText) {
      onReplaceText(text);
      onToast?.(`Replaced content in ${page.title || "page"}`);
    } else {
      onToast?.("Open a page first to replace its content");
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast?.("Copied to clipboard");
    } catch {
      onToast?.("Could not copy");
    }
  };

  const handleBranch = (index: number) => {
    const branchMessages = messages.slice(0, index + 1);
    const id = uid();
    const title = (messages.find((m) => m.role === "user")?.text || "Branch").slice(0, 48);
    onChatsChange?.((prev) => [
      {
        id,
        name: title,
        pinned: false,
        archived: false,
        chatType: "private",
        updatedAt: now(),
        messages: branchMessages,
        pageId: page?.id ?? null,
        pageTitle: page?.title ?? null,
        collaborators: [],
        createdAt: now()
      } as AIChat,
      ...prev
    ]);
    setMessages(branchMessages);
    onActiveChat?.(id);
    onToast?.("Branch created");
  };

  const handleReaction = (index: number, reaction: string) => {
    const targetMsg = messages[index];
    const wasActive = Boolean(targetMsg?.reactions?.includes(reaction));
    if (!wasActive && targetMsg?.flowTrace?.usedSkill) {
      const skillId = targetMsg.flowTrace.usedSkill.id;
      const intent = targetMsg.flowTrace.originalInput;
      if (reaction === "👍" || reaction === "⭐") {
        recordHarnessFeedback({ intent, skillId, outcome: "accepted" });
        recordSkillOutcome(skillId, { outcome: "accept" });
      } else if (reaction === "👎") {
        recordHarnessFeedback({ intent, skillId, outcome: "rejected" });
        recordSkillOutcome(skillId, { outcome: "fail" });
      }
    }

    setMessages((prev) => {
      const nextMessages = prev.map((m, i) => {
        if (i !== index) return m;
        const current = m.reactions || [];
        const nextReactions = current.includes(reaction)
          ? current.filter((r) => r !== reaction)
          : [...current.filter((r) => r !== (reaction === '👍' ? '👎' : reaction === '👎' ? '👍' : '')), reaction];
        return { ...m, reactions: nextReactions };
      });

      if (activeChatId) {
        onChatsChange?.((allChats) =>
          allChats.map((c) =>
            c.id === activeChatId ? { ...c, messages: nextMessages, updatedAt: now() } : c
          )
        );
      }
      return nextMessages;
    });
  };

  const hasMessages = messages.length > 0;

  if (!open) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className={cn(
        "fixed inset-x-0 bottom-0 z-50 flex bg-[var(--bg)] text-[var(--text)] font-sans antialiased select-none",
        isDesktop() && !isMobile() ? "top-7.5" : "top-0"
      )}
    >
      {/* Collapsible Left Sidebar for History */}
      <AnimatePresence>
        {showSidebar && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 280, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="border-r border-[var(--border)] bg-[var(--sidebar)] overflow-hidden shrink-0 flex flex-col"
          >
            <ChatSidebar
              chats={aiChats}
              activeChatId={activeChatId}
              pages={pages}
              activePageId={page?.id}
              currentAgentName={currentAgent?.name}
              onSelect={handleSelectChat}
              onNew={handleNewChat}
              onSelectPage={onSelectPage}
              onNewPage={onNewPage}
              onOpenKeyModal={() => setShowKeyModal(true)}
              onOpenAgentMenu={() => setAgentMenuOpen(true)}
              onOpenStudio={() => setShowStudioDashboard(true)}
              studioOpen={showStudioDashboard}
              onRename={handleRename}
              onArchive={handleArchive}
              onDelete={handleDelete}
              onDuplicate={handleDuplicate}
              onTogglePin={handleTogglePin}
              searchQuery={chatSearchQuery}
              onSearchChange={setChatSearchQuery}
              filter={chatFilter}
              onFilterChange={setChatFilter}
              workspaceName={page?.title || "Workspace"}
              userName={currentUsername ? `@${currentUsername}` : (realtimeCollab.getUser()?.userName || "Workspace User")}
              userAvatar={currentUserAvatar || realtimeCollab.getUser()?.userAvatar}
              userEmail={currentUserEmail || realtimeCollab.getUser()?.userId}
              userId={currentUserId || realtimeCollab.getUser()?.userId}
            />
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Clean Canvas */}
      <div className="flex-1 flex flex-col min-w-0 bg-[var(--bg)] relative overflow-hidden">
        {/* Minimal Transparent Top Bar */}
        <header className="flex items-center justify-between gap-3 px-3.5 sm:px-5 py-2.5 shrink-0 z-20 border-b border-black/[0.06] dark:border-white/[0.08] bg-white/70 dark:bg-[#121316]/70 backdrop-blur-2xl">
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              onClick={() => setShowSidebar(!showSidebar)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.94 }}
              className="p-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              title={showSidebar ? "Close history" : "Conversation history"}
            >
              {showSidebar ? <PanelLeftClose size={17} /> : <PanelLeft size={17} />}
            </motion.button>

            {/* Agent Switcher Button */}
            <div className="relative">
              <motion.button
                type="button"
                onClick={() => setAgentMenuOpen(!agentMenuOpen)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                className="inline-flex h-8 items-center gap-1.5 px-2.5 rounded-xl bg-[#faf8f4] hover:bg-[#f1ede4] dark:bg-white/[0.05] dark:hover:bg-white/[0.09] border border-[#e3dfd5] dark:border-white/[0.10] text-xs font-semibold text-foreground transition-colors cursor-pointer select-none"
              >
                <NoskaAITwinkleIcon size={13.5} className="shrink-0 opacity-85" />
                <span className="text-[11.5px] font-semibold tracking-tight">{currentAgent.name}</span>
                <ChevronDown size={11} className={`text-muted-foreground opacity-55 transition-transform duration-200 ${agentMenuOpen ? "rotate-180" : ""}`} />
              </motion.button>

              <AnimatePresence>
                {agentMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 4 }}
                    transition={SPRING_APPLE}
                    className="absolute left-0 top-full mt-1.5 w-56 max-h-72 overflow-y-auto scrollbar-thin origin-top-left rounded-2xl border border-[#e3dfd5] dark:border-white/[0.10] bg-[#faf8f4]/98 dark:bg-[#16171a]/98 p-1.5 shadow-[0_18px_40px_-12px_rgba(28,27,24,0.16)] backdrop-blur-xl z-50 space-y-0.5"
                  >
                    {agents.map((a) => {
                      const isSel = activeAgent === a.id;
                      const lower = a.name.toLowerCase();
                      const AgentGlyph = lower.includes("code") || lower.includes("front") || lower.includes("back") || lower.includes("dev")
                        ? Code2
                        : lower.includes("research") || lower.includes("review")
                        ? Compass
                        : lower.includes("design") || lower.includes("creative")
                        ? Palette
                        : lower.includes("data") || lower.includes("analyst")
                        ? Database
                        : lower.includes("sec") || lower.includes("red")
                        ? ShieldCheck
                        : lower.includes("writ") || lower.includes("edit")
                        ? FileText
                        : lower.includes("arch") || lower.includes("sys")
                        ? Layers
                        : Bot;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setActiveAgent(a.id);
                            setAgentMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-left rounded-xl transition-colors cursor-pointer ${
                            isSel
                              ? "bg-[#ede8df] dark:bg-white/[0.10] text-[#1c1b18] dark:text-white font-semibold"
                              : "text-[#5f5b53] dark:text-[#a09c94] hover:bg-[#ede8df]/60 dark:hover:bg-white/[0.06] hover:text-[#1c1b18] dark:hover:text-white"
                          }`}
                        >
                          <span className="w-5 h-5 rounded-lg bg-[#ede8df]/80 dark:bg-white/[0.07] text-[#4a4740] dark:text-[#c7c3ba] flex items-center justify-center shrink-0">
                            <AgentGlyph size={12} />
                          </span>
                          <div className="text-xs font-medium truncate">{a.name}</div>
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Interactive Document Page Switcher Pill */}
            {page && (
              <PageContextPicker
                page={page}
                pages={pages}
                onSelectPage={onSelectPage}
                onToast={onToast}
              />
            )}

          </div>

          <div className="flex items-center gap-1.5">
            {hasMessages && (
              <motion.button
                type="button"
                onClick={handleNewChat}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-black/[0.035] hover:bg-black/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-black/[0.07] dark:border-white/[0.08] text-xs font-medium text-foreground/80 hover:text-foreground transition-all shadow-2xs cursor-pointer select-none"
              >
                <MessageSquarePlus size={13} className="text-muted-foreground opacity-75" />
                <span className="text-[11.5px] font-medium tracking-tight">New chat</span>
              </motion.button>
            )}

            {/* API Key Setup Trigger Button */}
            <motion.button
              type="button"
              onClick={() => setShowKeyModal(true)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className={cn(
                "text-xs px-3 py-1 rounded-lg flex items-center gap-1.5 transition-all border shadow-2xs cursor-pointer select-none font-medium",
                isConfigured
                  ? "bg-black/[0.035] hover:bg-black/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-foreground/90 hover:text-foreground border-black/[0.07] dark:border-white/[0.08]"
                  : "bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-500/30 font-semibold"
              )}
            >
              {isConfigured ? (
                <>
                  <Sliders size={11.5} className="opacity-65 shrink-0" />
                  <span className="truncate max-w-[140px] sm:max-w-[200px] text-[11.5px] tracking-tight">{modelName || providerName}</span>
                  <ChevronDown size={11} className="opacity-50 shrink-0" />
                </>
              ) : (
                <>
                  <Key size={12} className="opacity-75 shrink-0" />
                  <span className="text-[11.5px] tracking-tight">Setup API Key</span>
                </>
              )}
            </motion.button>

            <CollabAura users={presenceUsers} />

            <motion.button
              type="button"
              onClick={() => setShowContext(!showContext)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.94 }}
              className={cn(
                "p-1.5 rounded-xl transition-colors cursor-pointer border",
                showContext
                  ? "bg-[#1c1b18] text-[#faf8f4] border-[#1c1b18] dark:bg-white dark:text-[#141414] dark:border-white"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              )}
              title="Page Context"
            >
              {showContext ? <PanelRightClose size={17} /> : <PanelRightOpen size={17} />}
            </motion.button>

            <motion.button
              type="button"
              onClick={onClose}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.94 }}
              className="p-1.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-all cursor-pointer"
              title="Close"
            >
              <X size={17} />
            </motion.button>
          </div>
        </header>

        {/* Clean Center Stage */}
        <div
          style={
            studioTheme && (studioTheme.scope ?? "ai_space") === "ai_space"
              ? (mapThemeToNkTokens(studioTheme) as React.CSSProperties)
              : aiTheme?.scope === "ai_space"
              ? getScopedThemeStyle(aiTheme)
              : undefined
          }
          className={`flex-1 flex flex-col relative overflow-hidden z-10 ${
            studioTheme || aiTheme
              ? (studioTheme?.scope ?? aiTheme?.scope) === "workspace"
                ? "bg-transparent"
                : ""
              : "bg-[#faf9f6] dark:bg-[#121214] bg-[radial-gradient(#e4e1d8_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:24px_24px]"
          }`}
        >
          {studioTheme && (studioTheme.scope ?? "ai_space") === "ai_space" && (
            <ThemeStudioLayers theme={studioTheme} contained />
          )}
          {!studioTheme && aiTheme?.scope === "ai_space" && <AiThemeCanvas theme={aiTheme} contained />}
          {miniAgentsEnabled && (
            <KoiPondBackground
              key="noska-nori-v6"
              makeRoom={prompt.trim().length > 0}
              isWorking={loading}
              hasAttachments={attachments.length > 0}
              effort={activeEffort}
              hasMessages={hasMessages}
              messageCount={messages.length}
              mascotMood={greeting?.mascotMood}
              mascotBubble={greeting?.mascotBubble}
            />
          )}
          <div
            ref={chatScroll.containerRef}
            onScroll={chatScroll.handleScroll}
            className="flex-1 flex flex-col justify-between overflow-y-auto relative z-10 scrollbar-thin select-text bg-transparent"
          >
          {/* Top Left Floating Quick Navigation Icon Dock */}
          {!hasMessages && (
            <div className="absolute top-4 left-4 hidden sm:block z-30">
              <div className="rounded-2xl bg-[#faf8f4]/95 dark:bg-[#141416]/95 backdrop-blur-md p-1.5 shadow-[0_8px_28px_-6px_rgba(28,27,24,0.10)] border border-[#e3dfd5] dark:border-white/10 flex flex-col items-center gap-1">
                {/* 1. Workspace Brief */}
                <div className="relative group">
                  <button
                    type="button"
                    onClick={() => {
                      const p = "Summarize workspace status, key priorities, and open action items in a clean brief.";
                      setPrompt(p);
                      handleSend(p);
                    }}
                    className="w-8 h-8 flex items-center justify-center rounded-xl text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-[#faf8f4] hover:bg-[#ede8df]/85 dark:hover:bg-white/10 hover:-translate-y-0.5 active:scale-95 transition-all duration-150 cursor-pointer"
                    title="Workspace Brief"
                  >
                    <BookOpen size={15} strokeWidth={1.75} />
                  </button>
                  <div className="absolute left-full ml-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-[#1c1b18] dark:bg-[#faf8f4] text-[#faf8f4] dark:text-[#1c1b18] text-[11px] font-medium whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 pointer-events-none transition-all duration-150 z-50 shadow-sm">
                    Workspace Brief
                  </div>
                </div>

                {/* 2. PRD & Specs */}
                <div className="relative group">
                  <button
                    type="button"
                    onClick={() => {
                      const p = "Draft a comprehensive technical spec / PRD for the current feature or page.";
                      setPrompt(p);
                      handleSend(p);
                    }}
                    className="w-8 h-8 flex items-center justify-center rounded-xl text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-[#faf8f4] hover:bg-[#ede8df]/85 dark:hover:bg-white/10 hover:-translate-y-0.5 active:scale-95 transition-all duration-150 cursor-pointer"
                    title="Technical Specs"
                  >
                    <FileText size={15} strokeWidth={1.75} />
                  </button>
                  <div className="absolute left-full ml-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-[#1c1b18] dark:bg-[#faf8f4] text-[#faf8f4] dark:text-[#1c1b18] text-[11px] font-medium whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 pointer-events-none transition-all duration-150 z-50 shadow-sm">
                    Technical Specs
                  </div>
                </div>

                {/* 3. Deep Research */}
                <div className="relative group">
                  <button
                    type="button"
                    onClick={() => {
                      const p = "Perform deep research across all notes and knowledge base in this workspace.";
                      setPrompt(p);
                      handleSend(p);
                    }}
                    className="w-8 h-8 flex items-center justify-center rounded-xl text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-[#faf8f4] hover:bg-[#ede8df]/85 dark:hover:bg-white/10 hover:-translate-y-0.5 active:scale-95 transition-all duration-150 cursor-pointer"
                    title="Deep Research"
                  >
                    <Compass size={15} strokeWidth={1.75} />
                  </button>
                  <div className="absolute left-full ml-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-[#1c1b18] dark:bg-[#faf8f4] text-[#faf8f4] dark:text-[#1c1b18] text-[11px] font-medium whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 pointer-events-none transition-all duration-150 z-50 shadow-sm">
                    Deep Research
                  </div>
                </div>

                {/* 4. Multi-agent Workflows */}
                <div className="relative group">
                  <button
                    type="button"
                    onClick={() => {
                      const p = "Analyze current workspace content and propose 3 automated agent workflows.";
                      setPrompt(p);
                      handleSend(p);
                    }}
                    className="w-8 h-8 flex items-center justify-center rounded-xl text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-[#faf8f4] hover:bg-[#ede8df]/85 dark:hover:bg-white/10 hover:-translate-y-0.5 active:scale-95 transition-all duration-150 cursor-pointer"
                    title="Agent Workflows"
                  >
                    <Layers size={15} strokeWidth={1.75} />
                  </button>
                  <div className="absolute left-full ml-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-[#1c1b18] dark:bg-[#faf8f4] text-[#faf8f4] dark:text-[#1c1b18] text-[11px] font-medium whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 pointer-events-none transition-all duration-150 z-50 shadow-sm">
                    Agent Workflows
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Messages or Onboarding Screen */}
          {!hasMessages ? (
            <div className="relative w-full min-h-[calc(100vh-76px)] flex flex-col items-center justify-between px-4 sm:px-8 pt-16 sm:pt-24 pb-5 sm:pb-7 overflow-hidden">
              <div className="relative z-10 w-full max-w-2xl mx-auto flex flex-col items-center text-center pt-4">
                <motion.h1
                  key={greeting?.id ?? "neutral"}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                  animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                  transition={reduceMotion ? { duration: 0.15 } : { type: "spring", stiffness: 320, damping: 26 }}
                  className="text-4xl sm:text-5xl font-medium tracking-[-0.03em] text-[#1c1b18] dark:text-[#faf8f4] leading-[1.06]"
                  style={{ fontFamily: "var(--hm-font-display, ui-serif, Georgia, serif)" }}
                >
                  {greeting?.headline ?? "What are we building?"}
                </motion.h1>
                {greeting?.subtitle && (
                  <p className="mt-2 text-xs text-[#706c64] dark:text-[#a09c94]">
                    {greeting.subtitle}
                  </p>
                )}
              </div>

              {/* Bottom-Centered Floating Prompt Input Composer (metallic send/voice buttons preserved) */}
              <div className="relative z-10 w-full max-w-2xl mx-auto mt-auto flex flex-col items-center space-y-3">
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 28, delay: 0.05 }}
                  className="w-full"
                  data-ai-chat-input="true"
                >
                  <PromptComposer
                    prompt={prompt}
                    setPrompt={setPrompt}
                    onSend={handleSend}
                    loading={loading}
                    onAbort={() => {
                      abortControllerRef.current?.abort();
                      activity.setActivity('cancelled');
                    }}
                    currentAgent={currentAgent}
                    page={page}
                    attachments={attachments}
                    onAttachmentsChange={setAttachments}
                    onOpenKeySetup={(providerId) => {
                      if (providerId) setKeyProvider(providerId);
                      setShowKeyModal(true);
                    }}
                    onSkills={() => setShowSkillsModal(true)}
                    onConnectors={() => setShowConnectorsModal(true)}
                    onToast={onToast}
                    qualityMode={qualityMode}
                    onEffortChange={setActiveEffort}
                    onQualityModeChange={(m) => {
                      setQualityMode(m);
                      const cur = loadOrchestratorSettings();
                      saveOrchestratorSettings({ ...cur, mode: m });
                    }}
                    dynamicPlaceholder={greeting?.placeholder}
                    onInputFocusChange={setInputFocused}
                    promptHistory={
                      messages.some((m) => m.role === "user" && m.text?.trim())
                        ? messages.filter((m) => m.role === "user" && m.text?.trim()).map((m) => m.text)
                        : aiChats
                            .flatMap((c) => (c.messages as ChatPanelMessage[]) || [])
                            .filter((m) => m.role === "user" && m.text?.trim())
                            .map((m) => m.text)
                    }
                  />
                </motion.div>

                {/* Compact Single-Row Gen-Z Prompt Chips */}
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.08, ease: "easeOut" }}
                  className="flex items-center justify-center gap-1.5 flex-wrap sm:flex-nowrap pt-0.5"
                >
                  {(() => {
                    const chipMap: Record<ChipId, { label: string; icon: typeof FileText; promptText: string }> = {
                      summarize: {
                        label: "Summarize",
                        icon: FileText,
                        promptText: "Summarize the key takeaways, decisions, and action items from this workspace.",
                      },
                      spec: {
                        label: "Spec / PRD",
                        icon: Layers,
                        promptText: "Draft a concise Product Requirements Document (PRD) with architecture and data schemas.",
                      },
                      priorities: {
                        label: "Priorities",
                        icon: Compass,
                        promptText: "Review my current workspace context and plan a focused priority list for today.",
                      },
                      debug: {
                        label: "Debug",
                        icon: Zap,
                        promptText: "Inspect the current page/code and find potential bugs or improvements.",
                      },
                    };
                    const order: ChipId[] = greeting?.chipOrder ?? ["summarize", "spec", "priorities", "debug"];
                    return order.map((chipId) => {
                      const chip = chipMap[chipId];
                      const Icon = chip.icon;
                      return (
                        <motion.button
                          key={chip.label}
                          type="button"
                          whileHover={reduceMotion ? undefined : { scale: 1.03, y: -1.5 }}
                          whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                          transition={{ type: "spring", stiffness: 450, damping: 24 }}
                          onClick={() => {
                            setPrompt(chip.promptText);
                            handleSend(chip.promptText);
                          }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#faf8f4]/90 dark:bg-[#1b1b1e]/90 hover:bg-[#ecfccb]/70 dark:hover:bg-[#a3e635]/15 text-[#383631] dark:text-white/80 hover:text-[#1c1b18] dark:hover:text-[#ecfccb] border border-[#e3dfd5] dark:border-white/10 hover:border-[#84cc16]/60 backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Icon size={11} className="opacity-70 shrink-0" />
                        <span>{chip.label}</span>
                      </motion.button>
                    );
                  });
                  })()}
                </motion.div>
              </div>
            </div>
          ) : (
            /* Active Chat Stream */
            <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-6 space-y-4 relative">
              {messages.map((m, i) => {
                const isAnchorTarget = (i === messages.length - 2 && m.role === 'user') || (i === messages.length - 1 && m.role === 'user');
                return (
                  <div key={i} data-chat-msg-index={i} ref={isAnchorTarget ? lastUserMsgRef : undefined}>
                    <ChatMessage
                      message={m}
                      index={i}
                      total={messages.length}
                      isLastAi={i === messages.length - 1 && m.role === "ai"}
                      isStreaming={i === messages.length - 1 && activity.isGenerating}
                      onInsertBelow={handleInsertBelow}
                      onReplace={handleReplace}
                      onCopy={handleCopy}
                      onBranch={handleBranch}
                      onReaction={handleReaction}
                      onRetry={() => {
                        const stripAttBadge = (s: string) => s.replace(/^(?:📎 [^\n]+\n)+/, "").trim();
                        if (m.role === 'user') {
                          const prior = messages.slice(0, i);
                          handleSend(stripAttBadge(m.text), undefined, prior);
                        } else {
                          const lastUser = [...messages.slice(0, i + 1)].reverse().find(msg => msg.role === 'user');
                          if (lastUser?.text) {
                            const userIdx = messages.indexOf(lastUser);
                            const prior = userIdx !== -1 ? messages.slice(0, userIdx) : [];
                            handleSend(stripAttBadge(lastUser.text), undefined, prior);
                          }
                        }
                      }}
                      onEditAndResend={(editIndex, newText) => {
                        const prior = messages.slice(0, editIndex);
                        handleSend(newText.replace(/^(?:📎 [^\n]+\n)+/, "").trim(), undefined, prior);
                      }}
                    />
                    {m.role === "ai" && m.pendingWriteBatch?.status === "pending" && (
                      <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs space-y-2">
                        <div className="font-semibold text-foreground">
                          Write-Approval Preview ({m.pendingWriteBatch.ops.length} operation(s))
                          {m.pendingWriteBatch.hasDeletes ? " · Contains DELETE" : ""}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px]">
                          <div className="rounded-lg bg-black/[0.04] dark:bg-white/[0.04] p-2.5 overflow-hidden">
                            <div className="font-semibold text-muted-foreground mb-1 text-[10.5px] uppercase tracking-wider">Before</div>
                            <div
                              className="ai-md-container line-clamp-5 text-[11.5px]"
                              dangerouslySetInnerHTML={{
                                __html: renderAIMarkdown(
                                  (m.pendingWriteBatch.beforePreview || "").replace(/§\s*(\d+(?:\.\d+)?)/g, "Section $1"),
                                ),
                              }}
                            />
                          </div>
                          <div className="rounded-lg bg-emerald-500/10 p-2.5 overflow-hidden">
                            <div className="font-semibold text-emerald-700 dark:text-emerald-300 mb-1 text-[10.5px] uppercase tracking-wider">After</div>
                            <div
                              className="ai-md-container line-clamp-5 text-[11.5px]"
                              dangerouslySetInnerHTML={{
                                __html: renderAIMarkdown(
                                  (m.pendingWriteBatch.afterPreview || "").replace(/§\s*(\d+(?:\.\d+)?)/g, "Section $1"),
                                ),
                              }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              agentRuntime.clearPendingWriteBatch(`batch_${i}`);
                              if (m.flowTrace?.usedSkill?.id) {
                                recordHarnessFeedback({
                                  intent: m.flowTrace.originalInput || "",
                                  skillId: m.flowTrace.usedSkill.id,
                                  outcome: "rejected",
                                });
                              }
                              setMessages((prev) =>
                                prev.map((msg, idx) =>
                                  idx === i && msg.pendingWriteBatch
                                    ? { ...msg, pendingWriteBatch: { ...msg.pendingWriteBatch, status: "rejected" } }
                                    : msg,
                                ),
                              );
                              onToast?.("Rejected changes; nothing modified.");
                            }}
                            className="px-3 py-1 rounded-lg border border-black/15 dark:border-white/15 hover:bg-black/5 cursor-pointer"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const batch = m.pendingWriteBatch!;
                              if (batch.hasDeletes && !window.confirm("This batch includes destructive delete operations. Apply anyway?")) {
                                return;
                              }
                              const prevPageContent = Array.isArray(page?.content) ? page.content.join("\n") : (page?.content || "");
                              const commit = commitStagedBatchWithCheckpoint({
                                ops: batch.ops,
                                allowedPageId: page?.id,
                                allowedBlockIds: (page?.blocks || []).map((b: any) => b?.id).filter(Boolean),
                                targetPages: page ? [{ id: page.id, title: page.title || "Untitled", content: prevPageContent, blocks: page.blocks as unknown[] }] : [],
                                applyOps: (validOps) => {
                                  const combined = validOps.map((o) => o.content).filter(Boolean).join("\n\n");
                                  if (validOps.some((o) => o.op === "replace_selection") && onReplaceText) {
                                    onReplaceText(combined);
                                  } else {
                                    handleInsertBelow(combined || batch.afterPreview);
                                  }
                                },
                                restoreSnapshot: () => {
                                  if (onReplaceText) onReplaceText(prevPageContent);
                                },
                              });
                              if (!commit.ok) {
                                onToast?.(`Commit blocked: ${commit.errors.join("; ")}`);
                                return;
                              }
                              if (commit.revert) {
                                batchRevertRef.current.set(i, commit.revert);
                              }
                              agentRuntime.clearPendingWriteBatch(`batch_${i}`);
                              if (m.flowTrace?.usedSkill?.id) {
                                recordHarnessFeedback({
                                  intent: m.flowTrace.originalInput || "",
                                  skillId: m.flowTrace.usedSkill.id,
                                  outcome: "accepted",
                                });
                              }
                              setMessages((prev) =>
                                prev.map((msg, idx) =>
                                  idx === i && msg.pendingWriteBatch
                                    ? { ...msg, pendingWriteBatch: { ...msg.pendingWriteBatch, status: "accepted" } }
                                    : msg,
                                ),
                              );
                              onToast?.("Applied accepted changes (1-click Undo available).");
                            }}
                            className="px-3.5 py-1 rounded-lg bg-foreground text-background font-semibold cursor-pointer"
                          >
                            Accept &amp; Apply
                          </button>
                        </div>
                      </div>
                    )}
                    {m.role === "ai" && m.pendingWriteBatch?.status === "accepted" && batchRevertRef.current.has(i) && (
                      <div className="mt-1.5 flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-emerald-500/[0.08] border border-emerald-500/20 text-[11px] text-emerald-800 dark:text-emerald-200">
                        <span>Committed {m.pendingWriteBatch.ops.length} staged operation(s).</span>
                        <button
                          type="button"
                          onClick={() => {
                            const revert = batchRevertRef.current.get(i);
                            if (revert) {
                              revert();
                              batchRevertRef.current.delete(i);
                              onToast?.("Reverted changes back to pre-commit snapshot.");
                            }
                          }}
                          className="underline font-medium hover:opacity-75 cursor-pointer"
                        >
                          Undo / Revert
                        </button>
                      </div>
                    )}
                    {m.role === "ai" && !(i === messages.length - 1 && activity.isGenerating) && m.text !== "..." && (
                      <>
                        <InteractiveQuestionsCard
                          messageText={m.text}
                          userPrompt={[...messages.slice(0, i)].reverse().find((msg) => msg.role === "user")?.text}
                          priorUserMessages={messages.slice(0, i).filter((msg) => msg.role === "user").map((msg) => msg.text)}
                          disabled={loading}
                          onSubmitAnswers={(formattedAnswers) => handleSend(formattedAnswers)}
                        />
                        {qualityMode !== "fast" && (() => {
                          const pair = extractOptionAB(m.text);
                          if (!pair) return null;
                          return (
                            <PreferenceCompareCard
                              optionAText={pair.optionA}
                              optionBText={pair.optionB}
                              onChoose={(choice, chosenText) => {
                                if (m.flowTrace?.usedSkill) {
                                  recordHarnessFeedback({
                                    intent: m.flowTrace.originalInput,
                                    skillId: m.flowTrace.usedSkill.id,
                                    outcome: "accepted",
                                  });
                                }
                                onToast?.(`Selected Option ${choice} — preference recorded.`);
                                void navigator.clipboard?.writeText(chosenText).catch(() => {});
                              }}
                            />
                          );
                        })()}
                      </>
                    )}
                    {m.role === "ai" && m.flowTrace?.usedSkill && (
                      <div className="mt-1.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] text-[11px] text-muted-foreground">
                          <span className="truncate">
                            Used <strong className="font-mono text-foreground">{m.flowTrace.usedSkill.id}</strong> (v{m.flowTrace.usedSkill.version}) because {m.flowTrace.usedSkill.reason}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const skillId = m.flowTrace!.usedSkill!.id;
                              const intent = m.flowTrace!.originalInput;
                              recordWrongSkillFeedback(skillId, intent);
                              recordHarnessFeedback({ intent, skillId, outcome: "rejected" });
                              setSkillCorrectionQuery("");
                              setSkillCorrectionIndex((prev) => (prev === i ? null : i));
                            }}
                            className="shrink-0 underline hover:text-foreground cursor-pointer"
                          >
                            {skillCorrectionIndex === i ? "Close" : "Wrong skill?"}
                          </button>
                        </div>
                        {skillCorrectionIndex === i && (() => {
                          void studioVersion;
                          const registry = loadStudioRegistry();
                          const q = skillCorrectionQuery.trim().toLowerCase();
                          const categories = Array.from(registry.studios.values())
                            .map((studio) => ({
                              id: studio.id,
                              hasCustom: studio.skills.some((s) => s.custom),
                              skills: studio.skills
                                .filter((s) => s.name !== m.flowTrace?.usedSkill?.id)
                                .filter(
                                  (s) =>
                                    !q ||
                                    s.name.toLowerCase().includes(q) ||
                                    studio.id.toLowerCase().includes(q) ||
                                    s.description.toLowerCase().includes(q),
                                ),
                            }))
                            .filter((cat) => cat.skills.length > 0)
                            .sort((a, b) => (a.hasCustom === b.hasCustom ? 0 : a.hasCustom ? -1 : 1));
                          const totalShown = categories.reduce((acc, c) => acc + c.skills.length, 0);
                          return (
                            <div className="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[11px] space-y-2.5 max-h-[280px] overflow-y-auto">
                              <div className="flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                                <span className="font-medium shrink-0">Choose the right skill:</span>
                                <input
                                  type="text"
                                  value={skillCorrectionQuery}
                                  onChange={(e) => setSkillCorrectionQuery(e.target.value)}
                                  placeholder="Filter skills or studios..."
                                  className="flex-1 min-w-0 px-2 py-0.5 rounded-md border border-[var(--border)] bg-background text-foreground text-[11px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30"
                                />
                                <span className="font-mono tabular-nums shrink-0">
                                  {totalShown} skills
                                </span>
                              </div>
                              {categories.length === 0 ? (
                                <div className="text-[11px] text-muted-foreground py-2 text-center">
                                  No matching skills found.
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {categories.map((cat) => (
                                    <div key={cat.id} className="space-y-1">
                                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                                        {cat.id.replace(/-/g, " ")} ({cat.skills.length})
                                      </div>
                                      <div className="flex flex-wrap gap-1.5">
                                        {cat.skills.map((skill) => (
                                          <button
                                            key={`${cat.id}-${skill.name}`}
                                            type="button"
                                            title={skill.description || skill.name}
                                            onClick={() => {
                                              const usedId = m.flowTrace!.usedSkill!.id;
                                              const intent = m.flowTrace!.originalInput;
                                              recordHarnessFeedback({
                                                intent,
                                                skillId: usedId,
                                                outcome: "rejected",
                                                correctedToSkillId: skill.name,
                                              });
                                              recordSkillOutcome(skill.name, { outcome: "accept" });
                                              setSkillCorrectionQuery("");
                                              setSkillCorrectionIndex(null);
                                              onToast?.(`Feedback saved — Harness will auto-promote ${skill.name} once consensus is reached.`);
                                            }}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] hover:bg-foreground hover:text-background font-mono text-[10.5px] transition-colors cursor-pointer"
                                          >
                                            <span>{skill.name}</span>
                                            {skill.custom && (
                                              <span className="text-[9px] px-1 py-px rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-sans">
                                                Yours
                                              </span>
                                            )}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Image Generation Animation or Noska Thinking Indicator */}
              <ImageGeneratingAnimation
                visible={isGeneratingImage}
                prompt={generatingImagePrompt}
              />
              <NoskaThinkingIndicator
                state={activity.state}
                agentName={currentAgent.name}
                visible={activity.isActive && !isGeneratingImage}
              />

              {executingTools && toolResults.length > 0 && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
                    <Zap size={11} className="text-[var(--accent)]" /> Actions Completed
                  </div>
                  {toolResults.map((r, i) => (
                    <div key={i} className="flex items-center justify-between text-xs py-1">
                      <span className="font-mono text-xs text-[var(--text)]">{r.name}</span>
                      <span className="text-[10px] text-[var(--muted)] font-mono">{r.ok ? "Success" : "Failed"}</span>
                    </div>
                  ))}
                </div>
              )}

              {typingUsers.length > 0 && (
                <div className="text-xs text-[var(--muted)]">
                  {typingUsers.map((u) => u.userName).join(", ")} is typing...
                </div>
              )}
            </div>
          )}

          {/* Bottom Prompt Composer when in active chat */}
          {hasMessages && (
            <div
              className={`max-w-3xl mx-auto w-full sticky bottom-0 z-30 pt-2 pb-2 ${
                studioTheme || aiTheme
                  ? "bg-transparent"
                  : "bg-gradient-to-t from-[#faf9f6] via-[#faf9f6]/95 to-transparent dark:from-[#121214] dark:via-[#121214]/95"
              }`}
            >
              <ScrollToLatestButton
                visible={chatScroll.isDetached}
                onClick={chatScroll.scrollToLatest}
              />
              <PromptComposer
                prompt={prompt}
                setPrompt={setPrompt}
                onSend={handleSend}
                loading={loading}
                onAbort={() => {
                  abortControllerRef.current?.abort();
                  activity.setActivity('cancelled');
                }}
                currentAgent={currentAgent}
                page={page}
                attachments={attachments}
                onAttachmentsChange={setAttachments}
                onOpenKeySetup={(providerId) => {
                  if (providerId) setKeyProvider(providerId);
                  setShowKeyModal(true);
                }}
                onSkills={() => setShowSkillsModal(true)}
                onConnectors={() => setShowConnectorsModal(true)}
                onToast={onToast}
                qualityMode={qualityMode}
                onQualityModeChange={(m) => {
                  setQualityMode(m);
                  const cur = loadOrchestratorSettings();
                  saveOrchestratorSettings({ ...cur, mode: m });
                }}
                promptHistory={
                  messages.some((m) => m.role === "user" && m.text?.trim())
                    ? messages.filter((m) => m.role === "user" && m.text?.trim()).map((m) => m.text)
                    : aiChats
                        .flatMap((c) => (c.messages as ChatPanelMessage[]) || [])
                        .filter((m) => m.role === "user" && m.text?.trim())
                        .map((m) => m.text)
                }
              />
            </div>
          )}
          </div>
          {hasMessages && <ChatOutlineRail messages={messages} />}
        </div>
      </div>

      {/* Slide-over Context Panel */}
      <ContextPanel
        page={page}
        auditEvents={auditEvents}
        messages={messages}
        attachmentsCount={attachments.length}
        open={showContext}
        onToggle={() => setShowContext(!showContext)}
        onQuickPrompt={(q) => {
          setPrompt(q);
          handleSend(q);
        }}
        onToast={onToast}
      />

      <NoskaStudioDashboard
        open={showStudioDashboard}
        onClose={() => setShowStudioDashboard(false)}
        onInsertCommand={(cmd) => setPrompt(cmd)}
        onToast={onToast}
      />

      {/* Built-in AI Provider & Model Setup Dialog */}
      <AnimatePresence>
        {showKeyModal && (
          <div
            className={cn(
              "fixed inset-x-0 bottom-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4",
              isDesktop() && !isMobile() ? "top-7.5" : "top-0"
            )}
            onClick={() => setShowKeyModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[680px] rounded-3xl bg-white dark:bg-[#18181b] border border-[#e8e4db] dark:border-white/10 p-6 shadow-[0_30px_70px_-15px_rgba(28,27,24,0.22)] space-y-5 text-left"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#e8e4db] dark:border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#f8f6f0] dark:bg-white/10 border border-[#e8e4db] dark:border-white/10 text-[#1c1b18] dark:text-[#f4f3ef] flex items-center justify-center shrink-0">
                    <Key size={15} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#1c1b18] dark:text-[#f4f3ef] truncate">
                      AI Provider &amp; Model Setup
                    </h3>
                    <p className="text-[11px] text-[#706c64] dark:text-[#a09c94] truncate">
                      Connect cloud AI engines or local offline models
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowKeyModal(false)}
                  aria-label="Close setup"
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white hover:bg-[#ede8df] dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Clean Two-Column Split (no nested cards-inside-cards) */}
              <div className="grid grid-cols-1 sm:grid-cols-[215px_1fr] gap-5">
                {/* Left: Provider List */}
                <div className="max-h-[260px] overflow-y-auto pr-1 space-y-0.5 scrollbar-thin border-b sm:border-b-0 sm:border-r border-[#e8e4db] dark:border-white/10 pb-3 sm:pb-0 sm:pr-3">
                  {providers.map((p) => {
                    const isSelected = keyProvider === p.id;
                    const isLocal = p.type === "local";
                    const isConfigured = isLocal || Boolean(aiManager.config?.providers?.[p.id]?.apiKey);

                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setKeyProvider(p.id);
                          if (isLocal) {
                            setKeyInput(p.baseUrl);
                          } else {
                            setKeyInput(aiManager.config?.providers?.[p.id]?.apiKey || "");
                          }
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-xs transition-colors text-left flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? "bg-[#ede8df]/85 dark:bg-white/12 text-[#1c1b18] dark:text-white font-semibold"
                            : "text-[#5f5b53] dark:text-[#a09c94] hover:bg-[#f8f6f0] dark:hover:bg-white/5 hover:text-[#1c1b18] dark:hover:text-white"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <ProviderIcon providerId={p.id} className="size-6 shrink-0" />
                          <div className="flex flex-col min-w-0">
                            <span className="truncate text-[11.5px] font-medium">{p.name}</span>
                            <span className="text-[10px] text-[#706c64] dark:text-[#a09c94] truncate tabular-nums">
                              {isLocal ? "Local engine" : `${p.models?.length || 0} models`}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isConfigured ? "bg-emerald-500" : "bg-[#d5d0c4] dark:bg-white/20"
                          }`}
                          title={isConfigured ? "Connected" : "Not configured"}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Right: Active Provider Configurator Form */}
                <div className="flex flex-col justify-between min-w-0">
              {(() => {
                const currentProvider = providers.find((p) => p.id === keyProvider);
                const isLocal = currentProvider?.type === "local";
                const keyUrls: Record<string, string> = {
                  openrouter: "https://openrouter.ai/keys",
                  gemini: "https://aistudio.google.com/app/apikey",
                  openai: "https://platform.openai.com/api-keys",
                  anthropic: "https://console.anthropic.com/settings/keys",
                  groq: "https://console.groq.com/keys",
                  deepseek: "https://platform.deepseek.com/api_keys",
                  mistral: "https://console.mistral.ai/api-keys/",
                  together: "https://api.together.ai/settings/api-keys",
                  xai: "https://console.x.ai/",
                  nvidia: "https://build.nvidia.com/"
                };
                const keyUrl = currentProvider ? keyUrls[currentProvider.id] : null;

                if (isLocal) {
                  return (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[#1c1b18] dark:text-[#ececec]">
                            {currentProvider?.name} Server URL
                          </div>
                          <div className="text-[11px] text-[#706c64] dark:text-[#a09c94]">
                            Local offline engine
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-[10.5px]">
                          <button
                            type="button"
                            onClick={() => setKeyInput("http://localhost:11434")}
                            className="px-2 py-1 rounded-lg bg-[#f8f6f0] dark:bg-white/10 border border-[#e8e4db] dark:border-white/10 text-[#5f5b53] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white transition font-mono cursor-pointer"
                          >
                            :11434
                          </button>
                          <button
                            type="button"
                            onClick={() => setKeyInput("http://localhost:1234/v1")}
                            className="px-2 py-1 rounded-lg bg-[#f8f6f0] dark:bg-white/10 border border-[#e8e4db] dark:border-white/10 text-[#5f5b53] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white transition font-mono cursor-pointer"
                          >
                            :1234
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        autoFocus
                        placeholder={currentProvider?.baseUrl || "http://localhost:11434"}
                        value={keyInput || currentProvider?.baseUrl || ""}
                        onChange={(e) => setKeyInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveApiKey();
                        }}
                        className="w-full h-10 px-3.5 rounded-xl bg-[#faf8f4] dark:bg-black/30 border border-[#e8e4db] dark:border-white/12 text-xs text-[#1c1b18] dark:text-[#ececec] placeholder:text-[#a09c94] outline-none focus:border-[#1c1b18]/40 dark:focus:border-white/40 transition-colors font-mono"
                      />
                      <p className="text-[11px] text-[#706c64] dark:text-[#a09c94] leading-relaxed">
                        Zero cloud keys required. Ensure your local daemon is running on your device.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#1c1b18] dark:text-[#ececec]">
                          {currentProvider?.name} API Key
                        </div>
                        <div className="text-[11px] text-[#706c64] dark:text-[#a09c94]">
                          Cloud provider · {currentProvider?.models?.length || 0} models
                        </div>
                      </div>
                      {keyUrl && (
                        <a
                          href={keyUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-[11px] text-[#1c1b18] dark:text-[#f4f3ef] underline underline-offset-2 hover:opacity-75 font-medium cursor-pointer"
                        >
                          <span>Get API key</span>
                          <ExternalLink size={10} />
                        </a>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <input
                        type="password"
                        autoFocus
                        placeholder={currentProvider?.keyPlaceholder || "Paste API key..."}
                        value={keyInput}
                        onChange={(e) => setKeyInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveApiKey();
                        }}
                        className="w-full h-10 px-3.5 rounded-xl bg-[#faf8f4] dark:bg-black/30 border border-[#e8e4db] dark:border-white/12 text-xs text-[#1c1b18] dark:text-[#ececec] placeholder:text-[#a09c94] outline-none focus:border-[#1c1b18]/40 dark:focus:border-white/40 transition-colors font-mono pr-8"
                      />
                    </div>
                    <p className="text-[11px] text-[#706c64] dark:text-[#a09c94] leading-relaxed">
                      Stored locally in your browser and used securely for workspace reasoning &amp; completions.
                    </p>
                  </div>
                );
              })()}

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2 pt-4 mt-4 border-t border-[#e8e4db] dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setShowKeyModal(false)}
                      className="px-4 py-2 rounded-xl text-xs font-medium text-[#706c64] dark:text-[#a09c94] hover:bg-[#ede8df] dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={
                        providers.find((p) => p.id === keyProvider)?.type !== "local" &&
                        (!keyInput.trim() || testingKey)
                      }
                      onClick={handleSaveApiKey}
                      className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-[#1c1b18] hover:bg-black dark:bg-white dark:text-[#18181a] text-white transition-all disabled:opacity-40 cursor-pointer"
                    >
                      {testingKey ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                      <span>Save &amp; Connect</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Skills & Specialist Agents Modal */}
      <AnimatePresence>
        {showSkillsModal && (
          <div
            className={cn(
              "fixed inset-x-0 bottom-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4",
              isDesktop() && !isMobile() ? "top-7.5" : "top-0"
            )}
            onClick={() => setShowSkillsModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-3xl bg-[#fcfbf9] dark:bg-[#18181a] border border-[#e8e4db] dark:border-[#2e2e33] p-6 shadow-2xl space-y-4 text-left"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                    <Puzzle size={16} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#1c1b18] dark:text-[#ececec]">Skills & Specialist Agents</h3>
                    <p className="text-xs text-[#706c64] dark:text-[#a09c94]">
                      Switch active specialist agent or insert a skill workflow prompt.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSkillsModal(false)}
                  className="p-1.5 rounded-xl text-[#706c64] hover:text-[#1c1b18] dark:hover:text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#706c64]" />
                <input
                  value={skillSearch}
                  onChange={(e) => setSkillSearch(e.target.value)}
                  placeholder="Search 35+ specialist agents & skills..."
                  className="w-full rounded-xl border border-[#e8e4db] dark:border-[#2e2e33] bg-white dark:bg-[#232328] pl-8 pr-3 py-2 text-xs text-[#1c1b18] dark:text-[#ececec] outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "Interactive Visual", prompt: "Create an interactive HTML/SVG visual explaining " },
                  { label: "Animated Scene", prompt: "Create an animated SVG/Canvas scene showing " },
                  { label: "Run Simulation", prompt: "Create an interactive simulation to model " },
                  { label: "Agent Swarm Debate", prompt: "Run a multi-agent swarm debate on " },
                  { label: "Workspace Triage", prompt: "Run autopilot triage across my workspace to find untagged pages, orphans, and open todos." },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => {
                      setPrompt((prev) => (prev ? `${prev} ${q.prompt}` : q.prompt));
                      setShowSkillsModal(false);
                      onToast?.(`Skill "${q.label}" inserted`);
                    }}
                    className="rounded-lg border border-purple-500/25 bg-purple-500/10 px-2.5 py-1 text-[11px] font-medium text-purple-700 dark:text-purple-300 hover:bg-purple-500/20 cursor-pointer"
                  >
                    + {q.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                {getAgentList()
                  .filter((a) => {
                    const q = skillSearch.trim().toLowerCase();
                    if (!q) return true;
                    return a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q) || a.id.toLowerCase().includes(q);
                  })
                  .map((a) => {
                    const isSelected = activeAgent === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setActiveAgent(a.id);
                          setShowSkillsModal(false);
                          onToast?.(`Switched to ${a.name}`);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          isSelected
                            ? "border-purple-500/40 bg-purple-500/10"
                            : "border-[#e8e4db] dark:border-[#2e2e33] bg-white/70 dark:bg-[#232328]/70 hover:bg-[#ede8df]/60 dark:hover:bg-white/5"
                        }`}
                      >
                        <span className="text-base shrink-0">{a.icon}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-[#1c1b18] dark:text-[#ececec] truncate">{a.name}</span>
                            {isSelected && <span className="text-[9px] font-semibold text-purple-600 dark:text-purple-400">Active</span>}
                          </div>
                          <p className="text-[11px] text-[#706c64] dark:text-[#a09c94] line-clamp-2 mt-0.5">{a.description}</p>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Connectors & Custom Integrations Modal */}
      <AnimatePresence>
        {showConnectorsModal && (
          <div
            className={cn(
              "fixed inset-x-0 bottom-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4",
              isDesktop() && !isMobile() ? "top-7.5" : "top-0"
            )}
            onClick={() => setShowConnectorsModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl rounded-3xl bg-[#fcfbf9] dark:bg-[#18181a] border border-[#e8e4db] dark:border-[#2e2e33] p-6 shadow-2xl space-y-4 text-left"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                    <Unplug size={16} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#1c1b18] dark:text-[#ececec]">Connectors & MCP Endpoints</h3>
                    <p className="text-xs text-[#706c64] dark:text-[#a09c94]">
                      Connect custom HTTPS APIs, Webhooks, or MCP servers for Noska AI to use.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConnectorsModal(false)}
                  className="p-1.5 rounded-xl text-[#706c64] hover:text-[#1c1b18] dark:hover:text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Search Integrations & Connectors */}
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#706c64]" />
                <input
                  value={connectorSearch}
                  onChange={(e) => setConnectorSearch(e.target.value)}
                  placeholder="Search all integrations, connectors & MCP servers..."
                  className="w-full rounded-xl border border-[#e8e4db] dark:border-[#2e2e33] bg-white dark:bg-[#232328] pl-8 pr-3 py-2 text-xs text-[#1c1b18] dark:text-[#ececec] outline-none"
                />
              </div>

              {/* Add Custom Connector Form */}
              <div className="rounded-2xl border border-[#e8e4db] dark:border-[#2e2e33] bg-white/70 dark:bg-[#232328]/70 p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={connectorName}
                    onChange={(e) => setConnectorName(e.target.value)}
                    placeholder="Connector name (e.g. Linear)"
                    className="rounded-xl border border-[#e8e4db] dark:border-[#2e2e33] bg-white dark:bg-[#18181a] px-3 py-1.5 text-xs outline-none"
                  />
                  <select
                    value={connectorType}
                    onChange={(e) => setConnectorType(e.target.value as "http_api" | "webhook" | "mcp_server")}
                    className="rounded-xl border border-[#e8e4db] dark:border-[#2e2e33] bg-white dark:bg-[#18181a] px-3 py-1.5 text-xs outline-none"
                  >
                    <option value="http_api">HTTPS API</option>
                    <option value="webhook">Webhook</option>
                    <option value="mcp_server">MCP Server</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const n = connectorName.trim();
                      const u = connectorUrl.trim();
                      if (!n || !u.startsWith("https://")) {
                        onToast?.("Enter a name and a valid https:// endpoint URL");
                        return;
                      }
                      const next = [
                        { id: `conn_${Date.now()}`, name: n, type: connectorType, endpoint: u },
                        ...customConnectors,
                      ];
                      setCustomConnectors(next);
                      try { localStorage.setItem("noska_custom_connectors", JSON.stringify(next)); } catch {}
                      setConnectorName("");
                      setConnectorUrl("");
                      onToast?.(`Connector "${n}" added`);
                    }}
                    className="rounded-xl bg-[#1c1b18] dark:bg-white text-white dark:text-[#18181a] px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-90"
                  >
                    + Add Connector
                  </button>
                </div>
                <input
                  value={connectorUrl}
                  onChange={(e) => setConnectorUrl(e.target.value)}
                  placeholder="https://api.example.com/v1"
                  className="w-full rounded-xl border border-[#e8e4db] dark:border-[#2e2e33] bg-white dark:bg-[#18181a] px-3 py-1.5 text-xs font-mono outline-none"
                />
              </div>

              {/* All Integrations & Custom Connectors List */}
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {customConnectors.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#706c64] dark:text-[#a09c94]">
                      Custom Connectors ({customConnectors.length})
                    </div>
                    {customConnectors
                      .filter((c) => !connectorSearch.trim() || c.name.toLowerCase().includes(connectorSearch.toLowerCase()) || c.endpoint.toLowerCase().includes(connectorSearch.toLowerCase()))
                      .map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#e8e4db] dark:border-[#2e2e33] bg-white/70 dark:bg-[#232328]/70 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-[#1c1b18] dark:text-[#ececec]">{c.name}</span>
                              <span className="text-[10px] rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 px-1.5 py-0.2 font-medium">{c.type}</span>
                            </div>
                            <p className="text-[11px] font-mono text-[#706c64] dark:text-[#a09c94] truncate">{c.endpoint}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const next = customConnectors.filter((x) => x.id !== c.id);
                              setCustomConnectors(next);
                              try { localStorage.setItem("noska_custom_connectors", JSON.stringify(next)); } catch {}
                              onToast?.(`Removed "${c.name}"`);
                            }}
                            className="p-1.5 rounded-lg text-[#706c64] hover:text-red-500 cursor-pointer"
                            title="Remove connector"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#706c64] dark:text-[#a09c94]">
                    Workspace Integrations ({ecosystemManager.getAllDefinitions().length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ecosystemManager
                      .getAllDefinitions()
                      .filter((def) => {
                        const q = connectorSearch.trim().toLowerCase();
                        if (!q) return true;
                        return def.name.toLowerCase().includes(q) || def.description.toLowerCase().includes(q) || def.category.toLowerCase().includes(q);
                      })
                      .map((def) => {
                        const conn = ecosystemManager.getConnection(def.id);
                        const isConnected = conn?.status === "connected";
                        return (
                          <div
                            key={def.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#e8e4db] dark:border-[#2e2e33] bg-white/70 dark:bg-[#232328]/70 px-3 py-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="size-7 rounded-lg bg-white dark:bg-[#18181a] border border-[#e8e4db] dark:border-[#2e2e33] flex items-center justify-center shrink-0">
                                <BrandIcon id={def.id} name={def.name} className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-semibold text-[#1c1b18] dark:text-[#ececec] truncate">{def.name}</span>
                                </div>
                                <p className="text-[10px] text-[#706c64] dark:text-[#a09c94] truncate">{def.category}</p>
                              </div>
                            </div>
                            <span className={`shrink-0 text-[10px] px-2 py-0.5 rounded-lg font-medium ${
                              isConnected
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                : "bg-[#ede8df]/60 dark:bg-white/5 text-[#706c64] dark:text-[#a09c94]"
                            }`}>
                              {isConnected ? "Connected" : "Available"}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
