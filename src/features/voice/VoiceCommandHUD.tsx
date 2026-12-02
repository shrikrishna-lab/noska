import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Mic, Check, X, RotateCcw, Loader2, ShieldAlert, MessageSquare } from "lucide-react";
import {
  getFocusStack,
  subscribeFocusStack,
  type FocusStackState,
} from "../../core/actions/focusStack";
import { actionRegistry, type ActionRuntimeContext } from "../../core/actions/ActionRegistry";
import {
  getVoiceHudState,
  subscribeVoiceHud,
  updateVoiceHud,
  type VoiceHudState,
} from "../../lib/voice/voice-orchestrator";
import { SPRING_PRESETS } from "../motion/MotionSystem";

export default function VoiceCommandHUD({
  runtimeContext,
}: {
  runtimeContext: ActionRuntimeContext;
}) {
  const [hud, setHud] = useState<VoiceHudState>(getVoiceHudState);
  const [focus, setFocus] = useState<FocusStackState>(getFocusStack);

  useEffect(() => {
    const unsubHud = subscribeVoiceHud(setHud);
    const unsubFocus = subscribeFocusStack(setFocus);
    return () => {
      unsubHud();
      unsubFocus();
    };
  }, []);

  const hasInteractiveState =
    Boolean(focus.pendingConfirmation) ||
    Boolean(focus.pendingDisambiguation) ||
    Boolean(focus.pendingDictation);

  if (!hud.visible && !hasInteractiveState) return null;

  return (
    <AnimatePresence>
      <motion.aside
        aria-live="polite"
        aria-label="Voice Command HUD"
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97 }}
        transition={SPRING_PRESETS.soft}
        className="fixed bottom-5 right-5 z-[70] w-[360px] max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--border)] bg-white/95 p-3.5 text-[var(--text)] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.28)] backdrop-blur-md"
      >
        {/* Top status row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`grid h-6 w-6 place-items-center rounded-lg ${
                hud.micState === "listening"
                  ? "bg-rose-600 text-white animate-pulse"
                  : "bg-[var(--text)] text-[var(--bg)]"
              }`}
            >
              {hud.micState === "processing" ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Mic size={13} />
              )}
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {hud.micState === "listening"
                ? "Listening"
                : hud.micState === "processing"
                  ? "Thinking"
                  : focus.pendingDictation
                    ? "Dictating Reply"
                    : "Voice Ready"}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {hud.canUndo && (
              <button
                type="button"
                onClick={() => void actionRegistry.execute("system.undo", {}, runtimeContext)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-2)] px-2 py-1 text-[10px] font-semibold text-[var(--text)] hover:bg-[var(--surface-3)] cursor-pointer"
              >
                <RotateCcw size={10} /> Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => updateVoiceHud({ visible: false })}
              aria-label="Hide voice HUD"
              className="grid h-6 w-6 place-items-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        {/* Live transcript */}
        {(hud.interimTranscript || hud.finalTranscript) && (
          <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text)]">
            {hud.interimTranscript || hud.finalTranscript}
          </div>
        )}

        {/* Active reply dictation buffer */}
        {focus.pendingDictation && (
          <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 text-xs">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <MessageSquare size={10} />
              Reply to {focus.pendingDictation.targetRef.recipientLabel || "thread"}
            </div>
            <p className="text-[var(--text)]">
              {focus.pendingDictation.buffer || "Speak your reply, then say \"send it\"."}
            </p>
          </div>
        )}

        {/* Multi-step plan progress */}
        {hud.steps.length > 0 && (
          <div className="mt-2 space-y-1">
            {hud.steps.map((s) => (
              <div key={s.index} className="flex items-center gap-2 text-[11px]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    s.status === "done"
                      ? "bg-emerald-600"
                      : s.status === "failed"
                        ? "bg-rose-600"
                        : s.status === "running"
                          ? "bg-amber-500 animate-pulse"
                          : "bg-[#d5cfc3]"
                  }`}
                />
                <span className="font-mono text-[10px] text-[var(--text-secondary)]">{s.label}</span>
              </div>
            ))}
          </div>
        )}

        {/* Tier 2 Confirmation Prompt */}
        {focus.pendingConfirmation && (
          <div className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5">
            <div className="flex items-start gap-2 text-xs text-[var(--text)]">
              <ShieldAlert size={14} className="mt-0.5 shrink-0 text-amber-600" />
              <span>{focus.pendingConfirmation.spokenPrompt}</span>
            </div>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                onClick={() => void actionRegistry.execute("system.confirm_pending", {}, runtimeContext)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[var(--text)] py-1.5 text-[11px] font-semibold text-white hover:bg-[#33312c] cursor-pointer"
              >
                <Check size={12} /> Confirm
              </button>
              <button
                type="button"
                onClick={() => void actionRegistry.execute("system.cancel_pending", {}, runtimeContext)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[var(--surface-2)] py-1.5 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--surface-3)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Disambiguation Candidates */}
        {focus.pendingDisambiguation && (
          <div className="mt-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-2.5 space-y-1.5">
            <div className="text-xs font-medium text-[var(--text)]">
              {focus.pendingDisambiguation.spokenPrompt}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {focus.pendingDisambiguation.candidates.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    void actionRegistry.execute(
                      "system.resolve_disambiguation",
                      { index: idx },
                      runtimeContext,
                    )
                  }
                  className="rounded-lg border border-[var(--border)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  {idx + 1}. {c.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Result message */}
        {hud.responseMessage && !focus.pendingConfirmation && !focus.pendingDisambiguation && (
          <p className="mt-2 text-xs leading-snug text-[var(--text-secondary)]">{hud.responseMessage}</p>
        )}
      </motion.aside>
    </AnimatePresence>
  );
}
