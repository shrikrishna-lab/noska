/**
 * Voice Orchestrator v2:
 * Connects STT transcripts -> Fast Path / Entity Resolution / Smart Path -> ActionRegistry.
 * Supports multi-step sequential plans, confirmation/disambiguation gates,
 * barge-in TTS, and privacy-safe metadata-only audit logging.
 */

import { actionRegistry, type ActionRuntimeContext } from "../../core/actions/ActionRegistry";
import { isVoiceControlV2Enabled } from "../../core/actions/featureFlag";
import { getFocusStack, setPendingDisambiguation } from "../../core/actions/focusStack";
import { parseFastCommand, splitMultiStepUtterance, type ParsedFastAction } from "./command-grammar";
import { resolveEntity, type ResolvableEntity } from "./entity-resolver";
import { smartRouteVoiceCommand } from "./smart-router";
import { fetchAgents } from "../../features/agents/agentStore";
import { fetchAutomations } from "../../features/automations/automationStore";
import { supabase } from "../supabase";

export interface VoiceHudStep {
  index: number;
  label: string;
  status: "pending" | "running" | "done" | "failed" | "awaiting_confirm";
}

export interface VoiceHudState {
  visible: boolean;
  micState: "idle" | "listening" | "processing" | "speaking";
  interimTranscript: string;
  finalTranscript: string;
  parsedLabel: string | null;
  responseMessage: string | null;
  steps: VoiceHudStep[];
  canUndo: boolean;
}

let hudState: VoiceHudState = {
  visible: false,
  micState: "idle",
  interimTranscript: "",
  finalTranscript: "",
  parsedLabel: null,
  responseMessage: null,
  steps: [],
  canUndo: false,
};

const hudListeners = new Set<(s: VoiceHudState) => void>();

export function getVoiceHudState(): VoiceHudState {
  return hudState;
}

export function subscribeVoiceHud(fn: (s: VoiceHudState) => void): () => void {
  hudListeners.add(fn);
  return () => hudListeners.delete(fn);
}

export function updateVoiceHud(patch: Partial<VoiceHudState>): void {
  hudState = { ...hudState, ...patch };
  for (const fn of hudListeners) {
    try {
      fn(hudState);
    } catch {
      // ignore
    }
  }
}

export function cancelSpeechOutput(): void {
  try {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

export function speakConcise(text: string, enabled: boolean): void {
  if (!enabled || !text) return;
  try {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.08;
      window.speechSynthesis.speak(utter);
    }
  } catch {
    // ignore TTS errors
  }
}

export interface EntityCatalog {
  pages: ResolvableEntity[];
  workspaces: ResolvableEntity[];
}

let auditInstalled = false;
export function installMetadataAuditSink(): void {
  if (auditInstalled) return;
  auditInstalled = true;
  actionRegistry.setAuditSink((entry) => {
    if (!entry.userId) return;
    // Metadata-only audit log: NO raw transcript or private body text.
    void supabase
      .from("voice_command_audit" as any)
      .insert({
        user_id: entry.userId,
        workspace_id: entry.workspaceId || null,
        command_name: entry.commandName,
        params_hash: entry.paramsHash,
        risk_tier: entry.riskTier,
        confidence: entry.confidence ?? null,
        confirmed: entry.confirmed,
        status: entry.status,
        latency_ms: entry.latencyMs,
      })
      .then(() => {}, () => {});
  });
}

async function resolveTargetForAction(
  parsed: ParsedFastAction,
  catalog: EntityCatalog,
): Promise<{ ok: true; params: Record<string, unknown> } | { ok: false; message: string; ambiguous?: boolean }> {
  if (!parsed.resolveTarget) {
    return { ok: true, params: parsed.params };
  }
  const { kind, query, paramKey } = parsed.resolveTarget;
  let pool: ResolvableEntity[] = [];
  if (kind === "page") pool = catalog.pages;
  else if (kind === "workspace") pool = catalog.workspaces;
  else if (kind === "agent") pool = (await fetchAgents()).map((a) => ({ id: a.id, label: a.name }));
  else if (kind === "automation") pool = (await fetchAutomations()).map((a) => ({ id: a.id, label: a.name }));

  const res = resolveEntity(query, pool);
  if (res.status === "matched") {
    return { ok: true, params: { ...parsed.params, [paramKey]: res.item.id } };
  }
  if (res.status === "ambiguous") {
    setPendingDisambiguation(
      parsed.actionName,
      paramKey,
      parsed.params,
      res.candidates.map((c) => ({ id: c.id, label: c.label })),
      res.prompt,
    );
    return { ok: false, message: res.prompt, ambiguous: true };
  }
  return { ok: false, message: `Couldn't find ${kind} "${query}".` };
}

export async function handleVoiceUtterance(
  transcript: string,
  ctx: ActionRuntimeContext,
  catalog: EntityCatalog,
  options: { ttsEnabled?: boolean; allowSmartPath?: boolean } = {},
): Promise<{ handled: boolean; message: string }> {
  if (!isVoiceControlV2Enabled()) {
    return { handled: false, message: "Voice Control v2 is disabled." };
  }

  installMetadataAuditSink();
  cancelSpeechOutput();

  const trimmed = transcript.trim();
  if (!trimmed) return { handled: false, message: "" };

  updateVoiceHud({
    visible: true,
    micState: "processing",
    finalTranscript: trimmed,
    interimTranscript: "",
    responseMessage: null,
  });

  // 1. Check multi-step clauses (unless currently dictating or awaiting confirm/disambig)
  const focus = getFocusStack();
  const clauses =
    focus.pendingDictation || focus.pendingConfirmation || focus.pendingDisambiguation
      ? [trimmed]
      : splitMultiStepUtterance(trimmed);

  if (clauses.length > 1) {
    const parsedSteps = clauses.map((c) => ({ raw: c, parsed: parseFastCommand(c) }));
    if (parsedSteps.every((s) => s.parsed !== null)) {
      const hudSteps: VoiceHudStep[] = parsedSteps.map((s, i) => ({
        index: i,
        label: s.parsed!.actionName,
        status: "pending",
      }));
      updateVoiceHud({ steps: hudSteps, parsedLabel: `Plan (${hudSteps.length} steps)` });

      let lastMsg = "";
      for (let i = 0; i < parsedSteps.length; i++) {
        hudSteps[i] = { ...hudSteps[i], status: "running" };
        updateVoiceHud({ steps: [...hudSteps] });

        const resolved = await resolveTargetForAction(parsedSteps[i].parsed!, catalog);
        if (resolved.ok === false) {
          hudSteps[i] = { ...hudSteps[i], status: "failed" };
          updateVoiceHud({ steps: [...hudSteps], micState: "idle", responseMessage: resolved.message });
          speakConcise(resolved.message, Boolean(options.ttsEnabled));
          return { handled: true, message: resolved.message };
        }

        const res = await actionRegistry.execute(parsedSteps[i].parsed!.actionName, resolved.params, ctx);
        if (res.status === "needs_confirmation") {
          hudSteps[i] = { ...hudSteps[i], status: "awaiting_confirm" };
          updateVoiceHud({
            steps: [...hudSteps],
            micState: "idle",
            responseMessage: res.confirmationPrompt || res.message,
          });
          speakConcise(res.confirmationPrompt || res.message, Boolean(options.ttsEnabled));
          return { handled: true, message: res.message };
        }
        if (!res.ok) {
          hudSteps[i] = { ...hudSteps[i], status: "failed" };
          updateVoiceHud({ steps: [...hudSteps], micState: "idle", responseMessage: res.message });
          speakConcise(res.message, Boolean(options.ttsEnabled));
          return { handled: true, message: res.message };
        }
        hudSteps[i] = { ...hudSteps[i], status: "done" };
        lastMsg = res.message;
      }

      updateVoiceHud({
        steps: [...hudSteps],
        micState: "idle",
        responseMessage: lastMsg || "Done.",
        canUndo: Boolean(getFocusStack().lastAction?.undoToken),
      });
      speakConcise(lastMsg, Boolean(options.ttsEnabled));
      return { handled: true, message: lastMsg };
    }
  }

  // 2. Single-step Fast Path
  const fast = parseFastCommand(trimmed);
  if (fast) {
    const resolved = await resolveTargetForAction(fast, catalog);
    if (resolved.ok === false) {
      updateVoiceHud({
        micState: "idle",
        parsedLabel: fast.actionName,
        responseMessage: resolved.message,
        steps: [],
      });
      speakConcise(resolved.message, Boolean(options.ttsEnabled));
      return { handled: true, message: resolved.message };
    }

    const res = await actionRegistry.execute(fast.actionName, resolved.params, ctx);
    updateVoiceHud({
      micState: "idle",
      parsedLabel: fast.actionName,
      responseMessage: res.confirmationPrompt || res.message,
      steps: [],
      canUndo: Boolean(getFocusStack().lastAction?.undoToken),
    });
    speakConcise(res.confirmationPrompt || res.message, Boolean(options.ttsEnabled));
    return { handled: true, message: res.message };
  }

  // 3. Smart Path (LLM tool-calling over ActionRegistry)
  if (options.allowSmartPath !== false) {
    const [agents, automations] = await Promise.all([fetchAgents(), fetchAutomations()]);
    const plan = await smartRouteVoiceCommand(trimmed, {
      pages: catalog.pages.map((p) => p.label),
      agents: agents.map((a) => a.name),
      automations: automations.map((a) => a.name),
    });

    if (plan && plan.steps.length > 0) {
      const hudSteps: VoiceHudStep[] = plan.steps.map((s, i) => ({
        index: i,
        label: s.actionName,
        status: "pending",
      }));
      updateVoiceHud({ steps: hudSteps, parsedLabel: plan.steps[0].actionName });

      let lastMsg = plan.spokenSummary || "Done.";
      for (let i = 0; i < plan.steps.length; i++) {
        hudSteps[i] = { ...hudSteps[i], status: "running" };
        updateVoiceHud({ steps: [...hudSteps] });

        const step = plan.steps[i];
        const res = await actionRegistry.execute(step.actionName, step.params, ctx);
        if (res.status === "needs_confirmation") {
          hudSteps[i] = { ...hudSteps[i], status: "awaiting_confirm" };
          updateVoiceHud({
            steps: [...hudSteps],
            micState: "idle",
            responseMessage: res.confirmationPrompt || res.message,
          });
          speakConcise(res.confirmationPrompt || res.message, Boolean(options.ttsEnabled));
          return { handled: true, message: res.message };
        }
        if (!res.ok) {
          hudSteps[i] = { ...hudSteps[i], status: "failed" };
          updateVoiceHud({ steps: [...hudSteps], micState: "idle", responseMessage: res.message });
          speakConcise(res.message, Boolean(options.ttsEnabled));
          return { handled: true, message: res.message };
        }
        hudSteps[i] = { ...hudSteps[i], status: "done" };
        lastMsg = res.message;
      }

      updateVoiceHud({
        steps: [...hudSteps],
        micState: "idle",
        responseMessage: lastMsg,
        canUndo: Boolean(getFocusStack().lastAction?.undoToken),
      });
      speakConcise(lastMsg, Boolean(options.ttsEnabled));
      return { handled: true, message: lastMsg };
    }
  }

  const fallback = "I didn't catch that. Say \"what can I say\" for commands.";
  updateVoiceHud({ micState: "idle", parsedLabel: null, responseMessage: fallback, steps: [] });
  speakConcise(fallback, Boolean(options.ttsEnabled));
  return { handled: false, message: fallback };
}
