import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, Code2, X as XIcon, AlertTriangle } from 'lucide-react';
import { realtimeCollab } from '../../lib/realtimeCollab';
import { aiManager } from '../../ai/AIManager';
import { modelRegistry } from '../../ai/models/ModelRegistry';
import { readFileAsAttachment, type AIAttachment } from '../../ai/multimodal';
import {
  AiPromptInput,
  type AiModelSelection,
  type AiPromptSendStatus,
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
}: PromptComposerProps) {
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
  }, [models]);

  const handleSubmit = useCallback((value: string, selection: AiModelSelection) => {
    let finalPrompt = value.trim();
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
    setPrompt(val);
    if (page?.id && realtimeCollab.isJoined()) {
      realtimeCollab.sendTyping(page.id);
    }
  }, [setPrompt, page?.id]);

  const [voiceAssistantOpen, setVoiceAssistantOpen] = useState(false);
  const status: AiPromptSendStatus = loading ? "loading" : "idle";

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
          <div className="mb-2 px-1 space-y-2">
            {hasImages && !canViewImages && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-500" />
                <div>
                  <span className="font-semibold">Model does not support image view:</span>{" "}
                  <span className="font-medium">{activeModelObj?.label || modelSelection.id}</span> is text-only and cannot inspect images. Switch to a vision-capable model (e.g. Gemini, GPT-4o, Claude, or Llama Vision) or remove the image.
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => {
                const sizeKb = Math.max(1, Math.round(att.sizeBytes / 1024));
                const unsupportedImg = att.kind === "image" && !canViewImages;
                return (
                  <div
                    key={att.id}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs ${
                      unsupportedImg
                        ? "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200"
                        : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--text)]"
                    }`}
                  >
                    {att.kind === "image" && att.dataUrl ? (
                      <img src={att.dataUrl} alt={att.name} className="w-5 h-5 rounded object-cover" />
                    ) : att.kind === "code" ? (
                      <Code2 size={13} className="text-[var(--accent)]" />
                    ) : (
                      <FileText size={13} className="text-[var(--accent)]" />
                    )}
                    <span className="max-w-[140px] truncate">{att.name}</span>
                    <span className="text-[10px] text-[var(--muted)]">{sizeKb} KB</span>
                    {unsupportedImg && (
                      <span className="rounded px-1 py-0.2 text-[10px] font-medium bg-amber-500/20 text-amber-700 dark:text-amber-300">
                        No image view
                      </span>
                    )}
                    {onAttachmentsChange && (
                      <button
                        type="button"
                        onClick={() => onAttachmentsChange(attachments.filter((a) => a.id !== att.id))}
                        className="text-[var(--muted)] hover:text-[var(--text)]"
                        title="Remove attachment"
                      >
                        <XIcon size={12} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}
      {(deepResearch || webSearch) && (
        <div className="flex flex-wrap gap-1.5 mb-2 px-1">
          {deepResearch && (
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/10 border border-purple-500/25 px-2.5 py-0.5 text-[11px] font-medium text-purple-700 dark:text-purple-300">
              Deep Research
              <button type="button" onClick={() => setDeepResearch(false)} className="hover:opacity-75" aria-label="Disable Deep Research">
                <XIcon size={11} />
              </button>
            </span>
          )}
          {webSearch && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 border border-sky-500/25 px-2.5 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
              Web Search
              <button type="button" onClick={() => setWebSearch(false)} className="hover:opacity-75" aria-label="Disable Web Search">
                <XIcon size={11} />
              </button>
            </span>
          )}
        </div>
      )}
      {/* Clean Minimalist AI Prompt Card */}
      <AiPromptInput
        value={prompt}
        onChange={handleChange}
        onSubmit={handleSubmit}
        status={status}
        models={models}
        modelSelection={modelSelection}
        onModelSelectionChange={handleModelSelectionChange}
        onOpenKeySetup={onOpenKeySetup}
        placeholders={WORKSPACE_PLACEHOLDERS}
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
        aria-label="AI prompt"
      />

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
