import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  Code2,
  X as XIcon,
  AlertTriangle,
  Palette,
  Compass,
  Layers,
  ShieldCheck,
  Database,
  Sparkles,
  Check,
  ChevronRight,
  Terminal,
  FolderKanban,
} from 'lucide-react';
import { realtimeCollab } from '../../lib/realtimeCollab';
import { aiManager } from '../../ai/AIManager';
import { modelRegistry } from '../../ai/models/ModelRegistry';
import { readFileAsAttachment, type AIAttachment } from '../../ai/multimodal';
import { DESIGN_SUBCOMMANDS } from '../../lib/designSkill';
import {
  getStudioRegistryVersion,
  loadCategoryOrder,
  loadStudioRegistry,
  parseSlashSkillMentions,
  subscribeStudioRegistry,
  type StudioCatalogEntry,
} from '../../lib/noskaStudio';
import {
  AiPromptInput,
  type AiModelSelection,
  type AiPromptSendStatus,
  type AiQualityMode,
  getRealAiModels,
} from '../ui/ai-prompt-input';

import LiveVoiceAssistant from './LiveVoiceAssistant';

interface PromptComposerProps {
  prompt: string;
  setPrompt: (value: string) => void;
  onSend: (overrideText?: string, selection?: AiModelSelection) => void;
  loading: boolean;
  onAbort?: () => void;
  currentAgent?: { name: string; icon?: string | React.ReactNode };
  page?: { id?: string; title?: string };
  onOpenKeySetup?: (providerId?: string) => void;
  onUploadFile?: () => void;
  attachments?: AIAttachment[];
  onAttachmentsChange?: (next: AIAttachment[]) => void;
  onSkills?: () => void;
  onConnectors?: () => void;
  onToast?: (msg: string) => void;
  promptHistory?: string[];
  qualityMode?: AiQualityMode;
  onQualityModeChange?: (mode: AiQualityMode) => void;
  onEffortChange?: (effort: "low" | "medium" | "high") => void;
  dynamicPlaceholder?: string;
  onInputFocusChange?: (focused: boolean) => void;
}

const WORKSPACE_PLACEHOLDERS = [
  "Ask anything about your workspace...",
  "Summarize this document...",
  "Extract action items and todo tasks...",
  "Draft a response or new page section...",
  "Brainstorm ideas or analyze structure...",
] as const;

const SELECTION_STORAGE_KEY = "noska_active_model_selection";

function getSavedModelSelection(models: any[]): AiModelSelection {
  try {
    const raw = typeof window !== "undefined" ? localStorage.getItem(SELECTION_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id) {
        const found = models.find(
          (m) =>
            m.id === parsed.id ||
            m.id.toLowerCase() === parsed.id.toLowerCase() ||
            m.id.endsWith(`/${parsed.id}`) ||
            parsed.id.endsWith(`/${m.id}`)
        );
        if (found) {
          return {
            id: found.id,
            effort: parsed.effort || found.defaultEffort || "medium",
            context: parsed.context || found.defaultContext || "128K",
            fast: parsed.fast ?? found.defaultFast ?? true,
            thinking: parsed.thinking ?? found.defaultThinking ?? false,
          };
        }
      }
    }
  } catch {}

  const activeModelId = aiManager.getActiveModel();
  if (activeModelId) {
    const found = models.find(
      (m) =>
        m.id === activeModelId ||
        m.id.toLowerCase() === activeModelId.toLowerCase() ||
        m.id.endsWith(`/${activeModelId}`) ||
        activeModelId.endsWith(`/${m.id}`)
    );
    if (found) {
      return {
        id: found.id,
        effort: found.defaultEffort || "medium",
        context: String(found.defaultContext || "128K"),
        fast: found.defaultFast ?? true,
        thinking: found.defaultThinking ?? false,
      };
    }
  }

  // Prioritize any configured/ready model if available
  const readyModel = models.find((m) => m.configured || m.providerType === "local");
  const target = readyModel || models[0];

  return {
    id: target?.id || "google/gemini-2.5-flash",
    effort: target?.defaultEffort || "medium",
    context: String(target?.defaultContext || "1M"),
    fast: target?.defaultFast ?? true,
    thinking: target?.defaultThinking ?? false,
  };
}

const PROMPT_HISTORY_KEY = "noska_ai_prompt_history";

function loadStoredPromptHistory(): string[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(PROMPT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0) : [];
  } catch {
    return [];
  }
}

function saveStoredPromptHistory(items: string[]): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(PROMPT_HISTORY_KEY, JSON.stringify(items.slice(-50)));
  } catch {
    // ignore storage errors
  }
}

export default function PromptComposer({
  prompt,
  setPrompt,
  onSend,
  loading,
  onAbort,
  currentAgent,
  page,
  onOpenKeySetup,
  onUploadFile,
  attachments = [],
  onAttachmentsChange,
  onSkills,
  onConnectors,
  onToast,
  promptHistory,
  qualityMode,
  onQualityModeChange,
  onEffortChange,
  dynamicPlaceholder,
  onInputFocusChange,
}: PromptComposerProps) {
  const historyCursorRef = useRef<number | null>(null);
  const draftBeforeHistoryRef = useRef<string>("");
  const sessionHistoryRef = useRef<string[]>(loadStoredPromptHistory());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handleFilesSelected = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0 || !onAttachmentsChange) return;
    const loaded: AIAttachment[] = [];
    for (const f of Array.from(files).slice(0, 6)) {
      try {
        loaded.push(await readFileAsAttachment(f));
      } catch {
        onToast?.(`Could not read ${f.name}`);
      }
    }
    if (loaded.length > 0) {
      onAttachmentsChange([...attachments, ...loaded].slice(0, 6));
    }
  }, [attachments, onAttachmentsChange, onToast]);
  const [modelVersion, setModelVersion] = useState(0);
  useEffect(() => {
    return modelRegistry.subscribe(() => setModelVersion(v => v + 1));
  }, []);
  const models = useMemo(() => getRealAiModels(), [modelVersion]);
  const [modelSelection, setModelSelection] = useState<AiModelSelection>(() => getSavedModelSelection(models));
  const [deepResearch, setDeepResearch] = useState(false);
  const [webSearch, setWebSearch] = useState(false);

  const handleModelSelectionChange = useCallback((next: AiModelSelection) => {
    setModelSelection(next);
    if (next?.effort) onEffortChange?.(next.effort);
    if (next?.id) {
      const found = models.find(m => m.id === next.id);
      if (found?.providerId) {
        aiManager.setActiveProvider(found.providerId, next.id);
      } else {
        aiManager.setActiveModel(next.id);
      }
      try {
        localStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(next));
      } catch {}
    }
  }, [models, onEffortChange]);

  const handleSubmit = useCallback((value: string, selection: AiModelSelection) => {
    let finalPrompt = value.trim();
    historyCursorRef.current = null;
    if (finalPrompt) {
      const nextHist = [...sessionHistoryRef.current.filter((x) => x !== finalPrompt), finalPrompt].slice(-50);
      sessionHistoryRef.current = nextHist;
      saveStoredPromptHistory(nextHist);
    }
    if (!finalPrompt && attachments.length > 0) {
      finalPrompt = "Analyze the attached file(s).";
    }
    if (deepResearch) {
      finalPrompt = `[Deep Research Mode] ${finalPrompt}`;
    }
    if (webSearch) {
      finalPrompt = `[Web Search Active] ${finalPrompt}`;
    }
    onSend(finalPrompt, selection);
  }, [deepResearch, webSearch, attachments.length, onSend]);

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const items = e.clipboardData?.files;
    if (items && items.length > 0) {
      e.preventDefault();
      void handleFilesSelected(items);
    }
  }, [handleFilesSelected]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      e.preventDefault();
      void handleFilesSelected(files);
    }
  }, [handleFilesSelected]);

  const handleChange = useCallback((val: string) => {
    historyCursorRef.current = null;
    setPrompt(val);
    if (page?.id && realtimeCollab.isJoined()) {
      realtimeCollab.sendTyping(page.id);
    }
  }, [setPrompt, page?.id]);

  const handleTextareaKeyDown = useCallback((event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    const chatHistory = (promptHistory ?? []).filter((x) => x.trim().length > 0);
    const stored = sessionHistoryRef.current;
    const effectiveHistory =
      chatHistory.length > 0
        ? [...stored.filter((x) => !chatHistory.includes(x)), ...chatHistory]
        : stored;
    if (effectiveHistory.length === 0) return;

    const el = event.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (start !== end) return;

    if (event.key === "ArrowUp") {
      const onFirstLine = !prompt.slice(0, start).includes("\n");
      if (historyCursorRef.current === null && !onFirstLine) return;
      event.preventDefault();
      if (historyCursorRef.current === null) {
        draftBeforeHistoryRef.current = prompt;
        historyCursorRef.current = effectiveHistory.length - 1;
      } else {
        historyCursorRef.current = Math.max(0, historyCursorRef.current - 1);
      }
      const nextVal = effectiveHistory[historyCursorRef.current] ?? "";
      setPrompt(nextVal);
      requestAnimationFrame(() => {
        el.setSelectionRange(nextVal.length, nextVal.length);
      });
      return;
    }

    if (event.key === "ArrowDown" && historyCursorRef.current !== null) {
      const onLastLine = !prompt.slice(end).includes("\n");
      if (!onLastLine) return;
      event.preventDefault();
      if (historyCursorRef.current >= effectiveHistory.length - 1) {
        const restored = draftBeforeHistoryRef.current;
        historyCursorRef.current = null;
        setPrompt(restored);
        requestAnimationFrame(() => {
          el.setSelectionRange(restored.length, restored.length);
        });
      } else {
        historyCursorRef.current += 1;
        const nextVal = effectiveHistory[historyCursorRef.current] ?? "";
        setPrompt(nextVal);
        requestAnimationFrame(() => {
          el.setSelectionRange(nextVal.length, nextVal.length);
        });
      }
    }
  }, [prompt, promptHistory, setPrompt]);

  const [voiceAssistantOpen, setVoiceAssistantOpen] = useState(false);
  const [slashTab, setSlashTab] = useState<"skills" | "commands">("skills");
  const [hoveredStudioId, setHoveredStudioId] = useState<string | null>(null);
  const status: AiPromptSendStatus = loading ? "loading" : "idle";

  const formatStudioTitle = useCallback((id: string) => {
    const map: Record<string, string> = {
      "visual-design": "Design",
      "code-and-debug": "Code & Debug",
      "writing-and-docs": "Writing & Docs",
    };
    if (map[id]) return map[id];
    return id
      .split(/[-_]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }, []);

  const getStudioIcon = useCallback((id: string) => {
    const lower = id.toLowerCase();
    if (lower.includes("design") || lower.includes("visual")) return <Palette size={13} />;
    if (lower.includes("code") || lower.includes("debug")) return <Code2 size={13} />;
    if (lower.includes("arch")) return <Layers size={13} />;
    if (lower.includes("writ") || lower.includes("doc")) return <FileText size={13} />;
    if (lower.includes("research")) return <Compass size={13} />;
    if (lower.includes("sec")) return <ShieldCheck size={13} />;
    if (lower.includes("data")) return <Database size={13} />;
    return <FolderKanban size={13} />;
  }, []);

  // Active trailing /query token (works at start OR after previous /tokens or text)
  const activeSlashMatch = useMemo(() => {
    const match = prompt.match(/(?:^|\s)(\/([a-z0-9-_]*))$/i);
    if (!match) return null;
    const token = match[1];
    const query = (match[2] ?? "").toLowerCase();
    const startIdx = prompt.length - token.length;
    return { token, query, startIdx };
  }, [prompt]);

  // Subscribe to dynamic skill/studio edits & uploads
  const [studioVersion, setStudioVersion] = useState(() => getStudioRegistryVersion());
  useEffect(() => subscribeStudioRegistry(() => setStudioVersion(getStudioRegistryVersion())), []);

  // User account's live categories & skills
  const studioEntries = useMemo<StudioCatalogEntry[]>(() => {
    const reg = loadStudioRegistry();
    const order = loadCategoryOrder();
    const entries = Array.from(reg.studios.values());
    entries.sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.id.localeCompare(b.id);
    });
    return entries;
  }, [prompt, studioVersion]);

  const activeMentions = useMemo(() => parseSlashSkillMentions(prompt), [prompt, studioVersion]);

  const totalSelectedSkillCount = useMemo(() => {
    const reg = loadStudioRegistry();
    const set = new Set<string>(activeMentions.skills);
    for (const studioId of activeMentions.studios) {
      const entry = reg.studios.get(studioId);
      if (!entry) continue;
      const usable = entry.skills.filter((s) => !s.stub);
      const pool = usable.length > 0 ? usable : entry.skills;
      for (const sk of pool) set.add(sk.name);
    }
    return set.size;
  }, [activeMentions, studioVersion]);

  const filteredStudios = useMemo(() => {
    if (!activeSlashMatch) return [];
    const q = activeSlashMatch.query;
    if (!q) return studioEntries;
    return studioEntries.filter(
      (entry) =>
        entry.id.toLowerCase().includes(q) ||
        formatStudioTitle(entry.id).toLowerCase().includes(q) ||
        entry.skills.some(
          (sk) => sk.name.toLowerCase().includes(q) || sk.description.toLowerCase().includes(q),
        ),
    );
  }, [activeSlashMatch, studioEntries, formatStudioTitle]);

  const resolvedHoveredStudio = useMemo(() => {
    if (filteredStudios.length === 0) return null;
    if (hoveredStudioId) {
      const found = filteredStudios.find((s) => s.id === hoveredStudioId);
      if (found) return found;
    }
    return filteredStudios[0];
  }, [filteredStudios, hoveredStudioId]);

  const systemCommands = useMemo(() => {
    if (!activeSlashMatch) return [];
    const q = activeSlashMatch.query;
    const all = [
      ...DESIGN_SUBCOMMANDS.map((cmd) => ({
        command: `/design ${cmd.name}`,
        description: cmd.description,
      })),
      { command: "/studios", description: "List all Noska Studios and skill counts" },
      { command: "/custom-theme new", description: "Create a custom studio theme from a brief" },
      { command: "/custom-theme list", description: "List available studio themes" },
      { command: "/custom-theme reset", description: "Restore the default Noska theme" },
      { command: "/reset-studio", description: "Clear cached Noska Studio session route" },
      { command: "/route", description: "Dry-run the Noska Studio router" },
    ];
    if (!q) return all;
    return all.filter(
      (item) =>
        item.command.slice(1).toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q),
    );
  }, [activeSlashMatch]);

  const insertSlashToken = useCallback(
    (slug: string) => {
      const tokenText = `/${slug}`;
      if (!activeSlashMatch) {
        setPrompt(prompt ? `${prompt.trimEnd()} ${tokenText} ` : `${tokenText} `);
        return;
      }
      const before = prompt.slice(0, activeSlashMatch.startIdx);
      setPrompt(`${before}${tokenText} `);
    },
    [activeSlashMatch, prompt, setPrompt],
  );

  const removeSlashToken = useCallback(
    (slugOrAlias: string) => {
      const re = new RegExp(`(?:^|\\s)\\/${slugOrAlias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "gi");
      let next = prompt.replace(re, " ").replace(/\s{2,}/g, " ").trimStart();
      if (slugOrAlias === "visual-design") {
        next = next.replace(/(?:^|\s)\/design(?=\s|$)/gi, " ").replace(/\s{2,}/g, " ").trimStart();
      }
      if (slugOrAlias === "code-and-debug") {
        next = next.replace(/(?:^|\s)\/code(?=\s|$)/gi, " ").replace(/\s{2,}/g, " ").trimStart();
      }
      setPrompt(next);
    },
    [prompt, setPrompt],
  );

  return (
    <div
      className="w-full px-4 pb-6 pt-2"
      onPaste={handlePaste}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
      }}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql"
        className="sr-only"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />
      {attachments.length > 0 && (() => {
        const hasImages = attachments.some((a) => a.kind === "image");
        const activeModelObj = models.find((m) => m.id === modelSelection.id);
        const canViewImages = activeModelObj?.supportsVision ?? aiManager.supportsVision(modelSelection.id);
        return (
          <div className="px-2">
            {hasImages && !canViewImages && (
              <div className="mb-2 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-500" />
                <div>
                  <span className="font-semibold">Model does not support image view:</span>{" "}
                  <span className="font-medium">{activeModelObj?.label || modelSelection.id}</span> is text-only and cannot inspect images. Switch to a vision-capable model (e.g. Gemini, GPT-4o, Claude, or Llama Vision) or remove the image.
                </div>
              </div>
            )}
            {/* Fanned mini document & image cards peeking out above the prompt bar */}
            <div className="relative z-0 -mb-3.5 flex items-end justify-between gap-2 px-3 pt-1">
              <div className="flex items-end overflow-x-auto scrollbar-none">
              {attachments.map((att, idx) => {
                const sizeKb = Math.max(1, Math.round(att.sizeBytes / 1024));
                const unsupportedImg = att.kind === "image" && !canViewImages;
                const tiltPattern = [-4.5, -1, 3, 5.5, -2.5];
                const tilt = attachments.length === 1 ? -1.5 : tiltPattern[idx % tiltPattern.length];
                return (
                  <div
                    key={att.id}
                    style={{ transform: `rotate(${tilt}deg)` }}
                    className={`group/att relative shrink-0 w-[112px] sm:w-[126px] h-[68px] rounded-t-xl rounded-b-md border transition-all duration-200 ease-out hover:-translate-y-2.5 hover:rotate-0 hover:z-20 shadow-[0_4px_14px_rgba(28,27,24,0.09)] overflow-hidden select-none ${
                      idx > 0 ? "-ml-4 sm:-ml-3" : ""
                    } ${
                      unsupportedImg
                        ? "bg-amber-50 dark:bg-amber-950/60 border-amber-400/50"
                        : "bg-white dark:bg-[#1f1f24] border-[#e4e0d6] dark:border-white/15"
                    }`}
                  >
                    {att.kind === "image" && att.dataUrl ? (
                      <div className="relative w-full h-full">
                        <img src={att.dataUrl} alt={att.name} className="w-full h-full object-cover" />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-1.5 py-1">
                          <div className="text-[9px] font-medium text-white truncate">{att.name}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-2 h-full flex flex-col justify-between">
                        <div className="flex items-center gap-1 min-w-0">
                          {att.kind === "code" ? (
                            <Code2 size={10} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <FileText size={10} className="shrink-0 text-[#706c64] dark:text-[#a09c94]" />
                          )}
                          <span className="text-[9.5px] font-semibold text-[#1c1b18] dark:text-[#f4f3ef] truncate">
                            {att.name}
                          </span>
                        </div>
                        {/* Mini document line skeleton */}
                        <div className="space-y-1 opacity-45">
                          <div className="h-[2px] w-4/5 rounded bg-[#706c64]" />
                          <div className="h-[2px] w-full rounded bg-[#706c64]" />
                          <div className="h-[2px] w-3/5 rounded bg-[#706c64]" />
                        </div>
                        <div className="text-[8.5px] text-[#706c64] dark:text-[#a09c94] font-medium">
                          {unsupportedImg ? "No vision" : `${sizeKb} KB`}
                        </div>
                      </div>
                    )}
                    {onAttachmentsChange && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAttachmentsChange(attachments.filter((a) => a.id !== att.id));
                        }}
                        className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#1c1b18]/75 text-white flex items-center justify-center opacity-0 group-hover/att:opacity-100 transition-opacity cursor-pointer"
                        title="Remove attachment"
                        aria-label={`Remove ${att.name}`}
                      >
                        <XIcon size={9} />
                      </button>
                    )}
                  </div>
                );
              })}
              </div>
              <span className="mb-4 shrink-0 rounded-full bg-[#ede8df]/95 dark:bg-white/10 border border-[#e2ddd2] dark:border-white/12 px-2 py-0.5 text-[10px] font-medium text-[#5f5b53] dark:text-[#c7c3ba]">
                {attachments.length} {attachments.length === 1 ? "file" : "files"}
              </span>
            </div>
          </div>
        );
      })()}
      {/* Modern Compact Slash Command & Skill Picker */}
      <AnimatePresence>
        {activeSlashMatch && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.99 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            role="listbox"
            aria-label="Slash commands and skills"
            className="mb-2.5 rounded-2xl border border-[#e3dfd5] dark:border-white/12 bg-[#faf8f4]/98 dark:bg-[#161618]/98 backdrop-blur-xl shadow-[0_14px_40px_-10px_rgba(28,27,24,0.16)] overflow-hidden"
          >
            {/* Compact Header Bar */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#e8e4db] dark:border-white/10 bg-white/60 dark:bg-white/[0.02]">
              <div className="flex items-center gap-1 bg-[#ede8df]/70 dark:bg-white/5 p-0.5 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSlashTab("skills")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    slashTab === "skills"
                      ? "bg-white dark:bg-[#232328] text-[#1c1b18] dark:text-white shadow-xs"
                      : "text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white"
                  }`}
                >
                  Categories &amp; Skills
                </button>
                <button
                  type="button"
                  onClick={() => setSlashTab("commands")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    slashTab === "commands"
                      ? "bg-white dark:bg-[#232328] text-[#1c1b18] dark:text-white shadow-xs"
                      : "text-[#706c64] dark:text-[#a09c94] hover:text-[#1c1b18] dark:hover:text-white"
                  }`}
                >
                  <Terminal size={11} />
                  Commands
                </button>
              </div>
              <span className="hidden sm:inline text-[10.5px] text-[#706c64] dark:text-[#a09c94]">
                Hover category to inspect · Click to use all or pick skills
              </span>
            </div>

            {slashTab === "skills" ? (
              filteredStudios.length > 0 && resolvedHoveredStudio ? (
                <div className="grid grid-cols-1 sm:grid-cols-[210px_1fr] max-h-[250px]">
                  {/* Left: User's Account Categories */}
                  <div className="border-b sm:border-b-0 sm:border-r border-[#e8e4db] dark:border-white/10 overflow-y-auto p-1.5 space-y-0.5 max-h-[140px] sm:max-h-[250px]">
                    {filteredStudios.map((entry) => {
                      const isHovered = resolvedHoveredStudio.id === entry.id;
                      const isSelected = activeMentions.studios.includes(entry.id);
                      const count = entry.skills.filter((s) => !s.stub).length || entry.skills.length;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onMouseEnter={() => setHoveredStudioId(entry.id)}
                          onFocus={() => setHoveredStudioId(entry.id)}
                          onClick={() => {
                            if (isSelected) removeSlashToken(entry.id);
                            else insertSlashToken(entry.id);
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
                            isSelected
                              ? "bg-emerald-500/[0.11] text-emerald-800 dark:text-emerald-200 border border-emerald-500/25"
                              : isHovered
                              ? "bg-amber-500/[0.10] text-amber-900 dark:text-amber-100 border border-amber-500/20"
                              : "text-[#4a4740] dark:text-[#c7c3ba] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] border border-transparent"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className={`shrink-0 ${isSelected ? "text-emerald-600 dark:text-emerald-400" : isHovered ? "text-amber-600 dark:text-amber-400" : "text-[#706c64]"}`}>
                              {getStudioIcon(entry.id)}
                            </span>
                            <span className="text-xs font-medium truncate">
                              {formatStudioTitle(entry.id)}
                            </span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            {isSelected ? (
                              <Check size={12} className="text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] text-[#706c64] dark:text-[#a09c94]">
                                {count}
                              </span>
                            )}
                            <ChevronRight size={11} className="opacity-45" />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right: All Skills inside the hovered category */}
                  <div className="flex flex-col min-w-0 min-h-0 max-h-[250px] overflow-hidden bg-white/55 dark:bg-black/15">
                    <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#e8e4db]/80 dark:border-white/10 shrink-0 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#1c1b18] dark:text-white truncate">
                          {formatStudioTitle(resolvedHoveredStudio.id)}
                        </div>
                        <div className="text-[10.5px] text-[#706c64] dark:text-[#a09c94] truncate">
                          /{resolvedHoveredStudio.id} · {resolvedHoveredStudio.skills.length} skills
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeMentions.studios.includes(resolvedHoveredStudio.id)) {
                            removeSlashToken(resolvedHoveredStudio.id);
                          } else {
                            insertSlashToken(resolvedHoveredStudio.id);
                          }
                        }}
                        className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                          activeMentions.studios.includes(resolvedHoveredStudio.id)
                            ? "bg-emerald-500/[0.12] border-emerald-500/30 text-emerald-800 dark:text-emerald-200"
                            : "bg-amber-500/[0.10] border-amber-500/25 text-amber-800 dark:text-amber-200 hover:bg-amber-500/[0.18]"
                        }`}
                      >
                        {activeMentions.studios.includes(resolvedHoveredStudio.id)
                          ? "Active ✓"
                          : `Use all ${resolvedHoveredStudio.skills.filter((s) => !s.stub).length || resolvedHoveredStudio.skills.length}`}
                      </button>
                    </div>

                    <div className="overflow-y-auto p-1.5 space-y-0.5 flex-1">
                      {resolvedHoveredStudio.skills.length === 0 ? (
                        <div className="px-3 py-4 text-center text-[11px] text-[#706c64] dark:text-[#a09c94]">
                          No skills in this category yet.
                        </div>
                      ) : (
                        resolvedHoveredStudio.skills
                          .filter((sk) => {
                            const q = activeSlashMatch.query;
                            if (!q) return true;
                            if (
                              resolvedHoveredStudio.id.toLowerCase().includes(q) ||
                              formatStudioTitle(resolvedHoveredStudio.id).toLowerCase().includes(q)
                            ) {
                              return true;
                            }
                            return (
                              sk.name.toLowerCase().includes(q) ||
                              sk.description.toLowerCase().includes(q)
                            );
                          })
                          .map((sk) => {
                            const isSkillSelected = activeMentions.skills.includes(sk.name);
                            const isCoveredByCat = activeMentions.studios.includes(resolvedHoveredStudio.id);
                            return (
                              <button
                                key={sk.name}
                                type="button"
                                onClick={() => {
                                  if (isSkillSelected) removeSlashToken(sk.name);
                                  else insertSlashToken(sk.name);
                                }}
                                className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition cursor-pointer ${
                                  isSkillSelected || isCoveredByCat
                                    ? "bg-emerald-500/[0.09] text-emerald-900 dark:text-emerald-100 border border-emerald-500/20"
                                    : "hover:bg-amber-500/[0.08] text-[#1c1b18] dark:text-white border border-transparent"
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-[11.5px] font-semibold truncate">
                                      /{sk.name}
                                    </span>
                                    {sk.stub && (
                                      <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-black/5 dark:bg-white/10 text-[#706c64]">
                                        stub
                                      </span>
                                    )}
                                  </div>
                                  {sk.description && (
                                    <p className="text-[10.5px] text-[#706c64] dark:text-[#a09c94] truncate">
                                      {sk.description}
                                    </p>
                                  )}
                                </div>
                                {(isSkillSelected || isCoveredByCat) && (
                                  <Check size={13} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                                )}
                              </button>
                            );
                          })
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="px-4 py-3 text-xs text-[#706c64] dark:text-[#a09c94]">
                  No matching category or skill. Switch to <button type="button" onClick={() => setSlashTab("commands")} className="underline text-amber-700 dark:text-amber-300 cursor-pointer">Commands</button> for system commands.
                </div>
              )
            ) : (
              <div className="max-h-[220px] overflow-y-auto p-1.5 space-y-0.5">
                {systemCommands.map((item) => (
                  <button
                    key={item.command}
                    type="button"
                    onClick={() => setPrompt(`${item.command} `)}
                    className="w-full px-3 py-1.5 rounded-xl text-left flex items-center justify-between gap-3 hover:bg-amber-500/[0.08] transition cursor-pointer"
                  >
                    <span className="font-mono text-xs font-semibold text-[#1c1b18] dark:text-white">{item.command}</span>
                    <span className="text-[11px] text-[#706c64] dark:text-[#a09c94] truncate">{item.description}</span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean Minimalist AI Prompt Card */}
      <div
        onFocusCapture={() => onInputFocusChange?.(true)}
        onBlurCapture={() => onInputFocusChange?.(false)}
      >
      <AiPromptInput
        value={prompt}
        onChange={handleChange}
        onSubmit={handleSubmit}
        status={status}
        models={models}
        modelSelection={modelSelection}
        onModelSelectionChange={handleModelSelectionChange}
        qualityMode={qualityMode}
        onQualityModeChange={onQualityModeChange}
        onOpenKeySetup={onOpenKeySetup}
        placeholders={loading ? ["Queue a follow-up..."] : dynamicPlaceholder ? [dynamicPlaceholder] : WORKSPACE_PLACEHOLDERS}
        placeholderInterval={3200}
        deepResearch={deepResearch}
        onDeepResearchChange={setDeepResearch}
        webSearch={webSearch}
        onWebSearchChange={setWebSearch}
        onVoiceChange={(active) => setVoiceAssistantOpen(active)}
        hasAttachments={attachments.length > 0}
        onUploadFile={onUploadFile ?? (() => fileInputRef.current?.click())}
        onSkills={onSkills ?? (() => onToast?.("AI Skills activated"))}
        onConnectors={onConnectors ?? (() => onToast?.("Connectors ready"))}
        onTextareaKeyDown={handleTextareaKeyDown}
        highlightedTokens={activeMentions.matchedTokens}
        extraActiveChips={
          activeMentions.studios.length > 0 || activeMentions.skills.length > 0 ? (
            <>
              {activeMentions.studios.map((studioId) => {
                const entry = studioEntries.find((s) => s.id === studioId);
                const skillCount = entry ? (entry.skills.filter((s) => !s.stub).length || entry.skills.length) : 0;
                return (
                  <span
                    key={`cat-${studioId}`}
                    className="inline-flex h-7 items-center gap-1.5 rounded-full bg-amber-500/[0.09] border border-amber-500/25 px-2.5 text-xs font-medium text-amber-800 dark:text-amber-200"
                  >
                    {getStudioIcon(studioId)}
                    <span>{formatStudioTitle(studioId)}</span>
                    <span className="text-[10.5px] opacity-75">· {skillCount} skills</span>
                    <button
                      type="button"
                      onClick={() => removeSlashToken(studioId)}
                      className="rounded-full p-0.5 hover:bg-amber-500/15 cursor-pointer"
                      aria-label={`Remove ${studioId}`}
                    >
                      <XIcon size={11} />
                    </button>
                  </span>
                );
              })}
              {activeMentions.skills.map((skillName) => (
                <span
                  key={`sk-${skillName}`}
                  className="inline-flex h-7 items-center gap-1.5 rounded-full bg-emerald-500/[0.09] border border-emerald-500/25 px-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200"
                >
                  <Sparkles size={11} />
                  <span>/{skillName}</span>
                  <button
                    type="button"
                    onClick={() => removeSlashToken(skillName)}
                    className="rounded-full p-0.5 hover:bg-emerald-500/15 cursor-pointer"
                    aria-label={`Remove ${skillName}`}
                  >
                    <XIcon size={11} />
                  </button>
                </span>
              ))}
            </>
          ) : undefined
        }
        aria-label="AI prompt"
      />
      </div>

      {/* 2-Way Conversational Voice Assistant Mode */}
      <LiveVoiceAssistant
        open={voiceAssistantOpen}
        onClose={() => setVoiceAssistantOpen(false)}
        page={page as any}
        modelName={modelSelection.id}
        onToast={onToast}
      />

      {/* Real-time processing feedback */}
      <AnimatePresence>
        {loading && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center justify-between px-3 pt-2 text-xs text-[var(--muted)]"
          >
            <div className="flex items-center gap-2">
              <span className="flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" style={{ animationDelay: '120ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" style={{ animationDelay: '240ms' }} />
              </span>
              <span>{currentAgent?.name || 'AI'} is thinking with {modelSelection.id}...</span>
            </div>
            {onAbort && (
              <button
                type="button"
                onClick={onAbort}
                className="text-[var(--danger)] hover:underline font-medium"
              >
                Cancel
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
