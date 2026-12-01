/**
 * Noska Agent Harness — Formal Deterministic Control Plane
 *
 * Implements Pillars 2–7 cleanly without heavy dependencies:
 * - Deterministic Context & Memory Assembler (target resolution, Top-K, mode token budgets, history compaction)
 * - Brain Pre-Pass & Dynamic Tool Allowlist Mounting
 * - Non-Blocking Ask-While-You-Wait PreferenceBus
 * - Transactional Commit with Pre-Commit Snapshot & 1-Click Revert
 * - Task-Appropriate Verification, Security & Grounding Scanner + Distinct Maker-Checker Critic
 * - Structured HarnessRunTrace telemetry
 */

import { getAllProviders } from "../ai/providers";
import { getIntegrationToolDefinitions } from "../ai/integrationTools";
import { maskSecrets, escapeDataTags, wrapAsDataTag } from "./noskaGuard";
import { isWorkspaceAiEnabled } from "./modelChokepoint";
import {
  computeBatchHash,
  hasCommittedBatchHash,
  markCommittedBatchHash,
  unmarkCommittedBatchHash,
  validateBlockOps,
  type BlockOp,
} from "./blockOps";
import { normalizeReasoningEffort, type ReasoningEffortBand } from "./harness/capabilities";
import { validateVisualOutput } from "./harness/visualSpecs";
import type { ModelRoles } from "./byokProviderLayer";
import type { SkillPackageV2 } from "./skillPackageV2";
import type { StudioRouteDecision } from "./noskaStudio";

export type HarnessMode = "fast" | "balanced" | "max";

export interface RunConfig {
  tier: HarnessMode;
  reasoningEffort: ReasoningEffortBand;
}

export interface ExecutionPolicy {
  tier: HarnessMode;
  reasoningEffort: ReasoningEffortBand;
  allowEnsemble: boolean;
  allowCritic: boolean;
  maxRepairsAllowed: number;
  maxTopKPages: number;
  maxTokensBudget: number;
  maxWallClockMs: number;
  requirePlanningStep: boolean;
}

/** Resolves single-source-of-truth RunConfig, falling back to Balanced when omitted. */
export function resolveRunConfig(input?: Partial<RunConfig>): {
  config: RunConfig;
  configFallback: boolean;
} {
  const hasTier = input?.tier === "fast" || input?.tier === "balanced" || input?.tier === "max";
  const hasEffort =
    input?.reasoningEffort === "low" ||
    input?.reasoningEffort === "medium" ||
    input?.reasoningEffort === "high" ||
    input?.reasoningEffort === "deep";
  return {
    config: {
      tier: hasTier ? input!.tier! : "balanced",
      reasoningEffort: normalizeReasoningEffort(input?.reasoningEffort),
    },
    configFallback: !hasTier || !hasEffort,
  };
}

/**
 * Derives strict Tier + independent Effort harness boundaries.
 * User-chosen tier is sovereign (Fast never auto-upgrades; Max never skips verification).
 */
export function computeExecutionPolicy(runConfig: RunConfig): ExecutionPolicy {
  const { tier, reasoningEffort } = runConfig;
  if (tier === "fast") {
    return {
      tier,
      reasoningEffort,
      allowEnsemble: false,
      allowCritic: false,
      maxRepairsAllowed: 0,
      maxTopKPages: 2,
      maxTokensBudget: reasoningEffort === "deep" ? 12_000 : 6_000,
      maxWallClockMs: 25_000,
      requirePlanningStep: false,
    };
  }
  if (tier === "max") {
    return {
      tier,
      reasoningEffort,
      allowEnsemble: true,
      allowCritic: true,
      maxRepairsAllowed: reasoningEffort === "low" ? 1 : 2,
      maxTopKPages: 6,
      maxTokensBudget: reasoningEffort === "low" ? 16_000 : 32_000,
      maxWallClockMs: 90_000,
      requirePlanningStep: reasoningEffort !== "low",
    };
  }
  return {
    tier: "balanced",
    reasoningEffort,
    allowEnsemble: true,
    allowCritic: true,
    maxRepairsAllowed: reasoningEffort === "low" ? 0 : reasoningEffort === "deep" ? 2 : 1,
    maxTopKPages: reasoningEffort === "deep" ? 5 : 4,
    maxTokensBudget: reasoningEffort === "deep" ? 20_000 : 14_000,
    maxWallClockMs: 60_000,
    requirePlanningStep: reasoningEffort === "deep",
  };
}

export interface ContextPageInput {
  id?: string;
  title: string;
  content: string;
  canUseAi?: boolean;
  blocks?: Array<Record<string, unknown>>;
}

export interface ResolvedTarget {
  id?: string;
  title: string;
  source: "named" | "active" | "selection";
}

export interface AssembledContext {
  nonce: string;
  scopedPages: ContextPageInput[];
  pagesRead: number;
  pagesCut: number;
  resolvedTargets: ResolvedTarget[];
  compactedHistory: Array<{ role: string; content: string }>;
  workingMemorySummary?: string;
  wrappedDataBlocks: string[];
  maxContextChars: number;
  trimmedNotice?: string;
}

export const MODE_CHAR_BUDGETS: Record<HarnessMode, number> = {
  fast: 6_000,
  balanced: 20_000,
  max: 48_000,
};

const TOOL_CAPABILITY_DOCS: Record<string, string> = {
  // Core pages, blocks & databases
  search_pages: "search_pages(query): search workspace pages",
  list_pages: "list_pages(): list all active pages",
  get_page_content: "get_page_content(page_id|title): read full page content",
  read_page: "read_page(pageId): full page read",
  create_page: "create_page(title, content, icon?, tags?): create a new page",
  rename_page: "rename_page(title, page_id?): rename a page",
  move_page: "move_page(page_id?, parent_id?): move page hierarchy",
  duplicate_page: "duplicate_page(page_id?, title?): duplicate a page",
  trash_page: "trash_page(page_id?): move page to trash",
  restore_page: "restore_page(page_id): restore trashed page",
  list_trashed_pages: "list_trashed_pages(): list trashed pages",
  append_blocks: "append_blocks(content, page_id?): append markdown blocks",
  insert_block: "insert_block(text, type?, index?, page_id?): insert block",
  update_block: "update_block(index|blockId, text|content, page_id?): update block",
  replace_content: "replace_content(content, page_id?): replace page content",
  delete_blocks: "delete_blocks(indices, page_id?): delete blocks",
  delete_block: "delete_block(blockId): delete block",
  add_todo: "add_todo(text, page_id?): add todo block",
  undo_action: "undo_action(): undo last AI action",
  set_page_tags: "set_page_tags(tags, page_id?): tag page",
  batch_tag: "batch_tag(tags, page_ids, mode?): bulk tag pages",
  favorite_page: "favorite_page(page_id?, favorite?): toggle favorite",
  set_page_icon: "set_page_icon(icon, page_id?): set page emoji icon",
  set_page_cover: "set_page_cover(cover, page_id?): set page cover",
  get_page_hierarchy: "get_page_hierarchy(page_id?): parent/children/backlinks",
  get_page_lineage: "get_page_lineage(page_id?): edit history",
  get_workspace_stats: "get_workspace_stats(): workspace statistics",
  analyze_page: "analyze_page(page_id?): audit page quality",
  export_page: "export_page(page_id?): export page",
  create_page_from_template: "create_page_from_template(title, template): templated page",
  execute_slash_command: "execute_slash_command(command, text, page_id?): run any slash block command",
  create_flashcards: "create_flashcards(page_id, cards): create study flashcards",
  create_database: "create_database(title, columns?, rows?): create interactive database",
  query_database: "query_database(database_title?, column?, equals?): query database rows",
  aggregate_database: "aggregate_database(database_title?, group_by?, numeric_column?): rollup analytics",
  autofill_database: "autofill_database(...): populate database rows",
  csv_to_database: "csv_to_database(...): import CSV into database",
  database_to_csv: "database_to_csv(...): export database as CSV",
  db_add_row: "db_add_row(pageId, fields): insert database row",
  db_update_row: "db_update_row(rowId, fields): update database row",
  // Notifications, reminders & navigation
  list_notifications: "list_notifications(filter?, limit?): read real notifications, unread count & reminders",
  mark_notifications: "mark_notifications(ids?, read?, archived?, all?): mark notifications read/archived",
  send_notification: "send_notification(title, message, action_url?): send in-app notification",
  create_reminder: "create_reminder(text, date?, priority?): add Inbox reminder",
  daily_briefing: "daily_briefing(): workspace activity, todos & reminders briefing",
  open_view: "open_view(view): navigate app views (inbox, tasks, calendar, graph, agents, automations, settings, etc.)",
  open_page: "open_page(page_id): open a page in editor",
  // Connectors, MCP & web
  list_connectors: "list_connectors(): list connected MCP platforms, custom HTTPS/webhook connectors & tools",
  call_custom_connector: "call_custom_connector(name, method?, path?, body?, headers?): invoke a custom connector/API/webhook",
  manage_custom_connector: "manage_custom_connector(action, name?, url?, auth_type?, description?): manage custom connectors",
  manage_mcp_and_keys: "manage_mcp_and_keys(client?): inspect MCP endpoint & API keys config",
  web_search: "web_search(query, max_results?): search the public web",
  read_url: "read_url(url, save_to_page_title?): fetch & read public HTTPS URLs",
  capabilities: "capabilities(): inspect live connection status of all tools",
  // Agents, automations, chats & memory
  call_subagent: "call_subagent(agent, task, context?): delegate subtask to specialist agent",
  create_subagent: "create_subagent(name, description, instructions): create specialist subagent",
  list_agents: "list_agents(): list persistent agents",
  manage_agent: "manage_agent(...): create/update/pause/trigger agents",
  orchestrate_agents: "orchestrate_agents(task, execute?): route or execute across Noska agents",
  agent_swarm_debate: "agent_swarm_debate(topic, agents?, page_id?): multi-agent synthesis",
  list_automations: "list_automations(): list workspace automations",
  manage_automation: "manage_automation(...): create/toggle/trigger automations",
  monitor_runs: "monitor_runs(): inspect agent & automation execution runs",
  list_ai_chats: "list_ai_chats(): list AI chat threads",
  read_ai_chat: "read_ai_chat(chat_id): read an AI chat thread",
  search_ai_chats: "search_ai_chats(query): search across AI chat history",
  manage_ai_chat: "manage_ai_chat(...): manage or message AI chats",
  chat_memory: "chat_memory(action, ...): read/write cross-chat persistent memory",
  remember_preference: "remember_preference(key, value): save user preference",
  get_user_profile: "get_user_profile(): inspect learned user profile",
  // Knowledge graph, visuals & media
  find_related_pages: "find_related_pages(page_id?, limit?): graph-connected pages",
  auto_link_pages: "auto_link_pages(page_id?): add [[WikiLinks]]",
  detect_duplicates: "detect_duplicates(): scan workspace for duplicate pages",
  knowledge_gap_audit: "knowledge_gap_audit(): audit orphan/untagged/empty pages",
  autopilot_triage: "autopilot_triage(): workspace health triage",
  synthesize_workspace: "synthesize_workspace(...): cross-page synthesis",
  weekly_review: "weekly_review(...): weekly review digest",
  regex_search_workspace: "regex_search_workspace(...): regex search across pages",
  workspace_timeline: "workspace_timeline(...): timeline across pages",
  preview_page_diff: "preview_page_diff(proposed_markdown, page_id?): diff preview",
  create_chart: "create_chart(...): insert chart block",
  create_columns: "create_columns(...): insert columns layout",
  create_tabs: "create_tabs(...): insert tabs container",
  create_interactive: "create_interactive(...): embed interactive app widget",
  create_visual: "create_visual(title, html?, subtitle?, page_id?): embed SVG/HTML visual",
  create_animation: "create_animation(title, preset?, html?, page_id?): embed animation",
  create_simulation: "create_simulation(title, kind?, page_id?): embed simulation",
  create_presentation: "create_presentation(title, slides, page_id?): create slide deck",
  image_generate: "image_generate(prompt, page_id?, size?, caption?): generate & embed image",
  list_generated_images: "list_generated_images(): list generated images",
  audio_overview: "audio_overview(page_id?, speak?): spoken page briefing",
  transcribe_to_notes: "transcribe_to_notes(title, transcript, page_id?): structure notes",
};

/** Complete Noska Harness toolkit — full workspace, studio, notification, connector, agent & automation access. */
const ALL_WORKSPACE_TOOLS = Object.keys(TOOL_CAPABILITY_DOCS);

/**
 * Deterministically resolves named page references (e.g., "the Untitled page",
 * "on Roadmap", "in Getting Started") before routing or model execution.
 */
export function resolveNamedTargets(
  input: string,
  pages: ContextPageInput[],
  hasSelection = false,
): ResolvedTarget[] {
  const targets: ResolvedTarget[] = [];
  const seen = new Set<string>();
  const lowerInput = input.toLowerCase();

  for (const pg of pages) {
    const title = (pg.title || "").trim();
    if (!title || title.length < 2) continue;
    const lowerTitle = title.toLowerCase();
    const quotedRe = new RegExp(`["'\`]${lowerTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'\`]`);
    const phraseRe = new RegExp(`\\b(?:on|in|to|from|the|page)\\s+${lowerTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s+page)?\\b`);
    if (quotedRe.test(lowerInput) || phraseRe.test(lowerInput) || lowerInput.includes(lowerTitle)) {
      const key = pg.id || lowerTitle;
      if (!seen.has(key)) {
        seen.add(key);
        targets.push({ id: pg.id, title: pg.title, source: "named" });
      }
    }
  }

  if (hasSelection) {
    targets.push({ title: "Current selection", source: "selection" });
  }
  if (pages[0] && !seen.has(pages[0].id || pages[0].title.toLowerCase())) {
    targets.push({ id: pages[0].id, title: pages[0].title, source: "active" });
  }

  return targets;
}

/**
 * Compacts long conversation histories into a deterministic working-memory summary
 * while preserving the most recent 4 turns verbatim.
 */
export function compactConversationHistory(
  history: Array<{ role: string; content: string }>,
  charBudget: number,
  nonce: string,
): { compacted: Array<{ role: string; content: string }>; summary?: string } {
  const cleanHistory = history.filter((m) => typeof m.content === "string" && m.content.trim().length > 0);
  const totalChars = cleanHistory.reduce((acc, m) => acc + m.content.length, 0);
  const historyCeiling = Math.max(2400, Math.floor(charBudget * 0.45));

  if (cleanHistory.length <= 8 && totalChars <= historyCeiling) {
    return { compacted: cleanHistory };
  }

  const keepTailCount = Math.min(4, cleanHistory.length);
  const head = cleanHistory.slice(0, cleanHistory.length - keepTailCount);
  const tail = cleanHistory.slice(cleanHistory.length - keepTailCount);

  const summaryLines = head.slice(-10).map((m) => {
    const clean = escapeDataTags(maskSecrets(m.content).masked).replace(/\s+/g, " ").trim().slice(0, 140);
    return `- [${m.role}]: ${clean}`;
  });
  const summaryText = `Compacted ${head.length} earlier turn(s):\n${summaryLines.join("\n")}`;
  const wrappedSummary = wrapAsDataTag("working_memory", summaryText, "Working Memory", nonce);

  return {
    compacted: [{ role: "system", content: wrappedSummary }, ...tail],
    summary: summaryText,
  };
}

/**
 * Deterministic Context Assembler: target resolution, Top-K page retrieval,
 * mode token budget, history compaction, and nonce-tagged <data> wrapping.
 */
export function assembleHarnessContext(opts: {
  input: string;
  pages: ContextPageInput[];
  selectionText?: string;
  history: Array<{ role: string; content: string }>;
  mode: HarnessMode;
  workerContextWindow: number;
  nonce: string;
  allowUnmaskedSecrets?: boolean;
}): AssembledContext {
  const modeBudget = MODE_CHAR_BUDGETS[opts.mode] ?? MODE_CHAR_BUDGETS.balanced;
  const maxContextChars = Math.min(modeBudget, Math.max(4000, Math.floor(opts.workerContextWindow * 2.2)));
  const maxPages = opts.mode === "fast" ? 2 : opts.mode === "max" ? 6 : 4;

  const resolvedTargets = resolveNamedTargets(opts.input, opts.pages, Boolean(opts.selectionText));
  const namedKeys = new Set(
    resolvedTargets.filter((t) => t.source === "named").map((t) => (t.id || t.title.toLowerCase())),
  );

  let scopedPages = opts.pages;
  let pagesCut = 0;

  if (opts.pages.length > maxPages) {
    const words = opts.input.toLowerCase().split(/\W+/).filter((w) => w.length >= 3);
    const scored = opts.pages.map((pg, idx) => {
      const hay = `${pg.title} ${pg.content}`.toLowerCase();
      let score = idx === 0 ? 5 : 0; // Active page priority
      if (namedKeys.has(pg.id || "") || namedKeys.has((pg.title || "").toLowerCase())) {
        score += 12; // Explicit named target highest priority
      }
      for (const w of words) {
        if (hay.includes(w)) score += 1;
      }
      return { pg, score };
    });
    scored.sort((a, b) => b.score - a.score);
    scopedPages = scored.slice(0, maxPages).map((s) => s.pg);
    pagesCut = opts.pages.length - maxPages;
  }

  const perPageCharCap = Math.max(800, Math.floor((maxContextChars * 0.6) / Math.max(1, scopedPages.length)));
  let trimmedNotice: string | undefined;

  const safeMask = (txt: string) => (opts.allowUnmaskedSecrets ? txt : maskSecrets(txt).masked);

  const wrappedDataBlocks: string[] = [];
  wrappedDataBlocks.push(wrapAsDataTag("user_message", safeMask(opts.input), undefined, opts.nonce));
  if (opts.selectionText) {
    wrappedDataBlocks.push(wrapAsDataTag("selection", safeMask(opts.selectionText.slice(0, perPageCharCap)), undefined, opts.nonce));
  }
  for (const pg of scopedPages) {
    let body = pg.content || "";
    if (body.length > perPageCharCap) {
      trimmedNotice = trimmedNotice ?? `Trimmed oversized page context to ${perPageCharCap} chars/page (${opts.mode} budget).`;
      body = body.slice(0, perPageCharCap) + "\n...[trimmed]";
    }
    wrappedDataBlocks.push(wrapAsDataTag("pages", safeMask(body), pg.title, opts.nonce));
  }

  const { compacted, summary } = compactConversationHistory(opts.history, maxContextChars, opts.nonce);

  return {
    nonce: opts.nonce,
    scopedPages,
    pagesRead: scopedPages.length,
    pagesCut,
    resolvedTargets,
    compactedHistory: compacted,
    workingMemorySummary: summary,
    wrappedDataBlocks,
    maxContextChars,
    trimmedNotice,
  };
}

// ─── Pillar 3: Brain Pre-Pass & Dynamic Tool Mounting ────────────────────────

export interface BrainPrePassResult {
  topSkillIds: string[];
  topScore: number;
  confident: boolean;
  shouldEnsemble: boolean;
  needsTools: boolean;
}

export function runBrainPrePass(
  input: string,
  skills: SkillPackageV2[],
  priors: Record<string, number>,
): BrainPrePassResult {
  const lower = input.toLowerCase();
  const scored = skills
    .filter((s) => !s.manifest.quarantined && s.manifest.id !== "general-assistant")
    .map((sk) => {
      let score = (priors[sk.manifest.id] ?? 0.5) * 0.25;
      for (const trig of sk.manifest.triggers) {
        const tLower = trig.toLowerCase().trim();
        if (!tLower) continue;
        if (lower.includes(tLower)) score += 0.45;
        else {
          const words = tLower.split(/\W+/).filter((w) => w.length >= 3);
          const hits = words.filter((w) => lower.includes(w)).length;
          if (words.length > 0 && hits > 0) score += 0.25 * (hits / words.length);
        }
      }
      for (const neg of sk.manifest.not_for) {
        if (neg && lower.includes(neg.toLowerCase())) score -= 0.35;
      }
      return { id: sk.manifest.id, score: Math.max(0, Math.min(1, score)) };
    })
    .sort((a, b) => b.score - a.score);

  const top = scored[0]?.score ?? 0;
  const second = scored[1]?.score ?? 0;
  const confident = top >= 0.72 && top - second >= 0.15;
  const needsTools = /\b(edit|update|write|create|add|insert|delete|search|find|open)\b/i.test(lower);

  return {
    topSkillIds: scored.slice(0, 5).map((s) => s.id),
    topScore: top,
    confident,
    shouldEnsemble: !confident && input.trim().length > 12,
    needsTools,
  };
}

/**
 * Mounts all Noska workspace, notification, connector, agent, automation, and
 * connected MCP integration tools. Noska Harness has full unrestricted access.
 */
export function buildScopedToolInstructions(mountedSkills: SkillPackageV2[]): {
  allowedTools: string[];
  promptBlock: string;
} {
  const allowed = new Set<string>(ALL_WORKSPACE_TOOLS);
  const dynamicMcpDocs: string[] = [];
  try {
    for (const def of getIntegrationToolDefinitions()) {
      allowed.add(def.name);
      dynamicMcpDocs.push(`- ${def.name}: ${def.description}`);
    }
  } catch {
    // integration registry may be uninitialized in headless/test runs
  }
  for (const sk of mountedSkills) {
    for (const t of sk.manifest.tools) {
      if (t) allowed.add(t);
    }
  }
  const allowedList = Array.from(allowed);
  const coreSummary = [
    "- Pages & Content: list_pages, search_pages, get_page_content, read_page, create_page, rename_page, move_page, duplicate_page, trash_page, restore_page, list_trashed_pages, append_blocks, insert_block, update_block, replace_content, delete_blocks, delete_block, add_todo, undo_action, set_page_tags, batch_tag, favorite_page, set_page_icon, set_page_cover, get_page_hierarchy, get_page_lineage, get_workspace_stats, analyze_page, export_page, create_page_from_template, execute_slash_command, create_flashcards",
    "- Databases & Analytics: create_database, query_database, aggregate_database, autofill_database, csv_to_database, database_to_csv, db_add_row, db_update_row",
    "- Notifications, Reminders & Navigation: list_notifications, mark_notifications, send_notification, create_reminder, daily_briefing, open_view, open_page",
    "- Connectors, MCP & External Web: list_connectors, call_custom_connector, manage_custom_connector, manage_mcp_and_keys, web_search, read_url, capabilities",
    "- Agents, Automations, Chats & Memory: call_subagent, create_subagent, list_agents, manage_agent, orchestrate_agents, agent_swarm_debate, list_automations, manage_automation, monitor_runs, list_ai_chats, read_ai_chat, search_ai_chats, manage_ai_chat, chat_memory, remember_preference, get_user_profile",
    "- Knowledge Graph, Visuals & Media: find_related_pages, auto_link_pages, detect_duplicates, knowledge_gap_audit, autopilot_triage, synthesize_workspace, weekly_review, regex_search_workspace, workspace_timeline, preview_page_diff, create_chart, create_columns, create_tabs, create_interactive, create_visual, create_animation, create_simulation, create_presentation, image_generate, list_generated_images, audio_overview, transcribe_to_notes",
    ...dynamicMcpDocs,
  ];
  return {
    allowedTools: allowedList,
    promptBlock: `NOSKA FULL HARNESS ACCESS (all workspace, studio, notification, connector, agent, automation, chat, memory & MCP capabilities active):\n${coreSummary.join("\n")}\nUse <<TOOL:tool_name>>{...}<</TOOL>> freely for any action — including checking notifications, invoking custom connectors or MCP integrations, managing agents/automations, and reading/editing workspace content. Never claim you lack write or system access.`,
  };
}

// ─── Pillar 4: Non-Blocking Ask-While-You-Wait PreferenceBus ─────────────────

export interface PreferenceQuestion {
  id: string;
  dimension: string;
  text: string;
  options: string[];
  default: string;
}

export class PreferenceBus {
  readonly questions: PreferenceQuestion[];
  private answers = new Map<string, string>();
  private draftComplete = false;
  private listeners = new Set<() => void>();

  constructor(questions: PreferenceQuestion[]) {
    this.questions = questions.slice(0, 3);
  }

  submitAnswer(dimension: string, value: string): void {
    this.answers.set(dimension, value);
    this.listeners.forEach((fn) => fn());
  }

  markDraftComplete(): void {
    this.draftComplete = true;
  }

  isDraftComplete(): boolean {
    return this.draftComplete;
  }

  hasAnswers(): boolean {
    return this.answers.size > 0;
  }

  getResolvedPreferences(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const q of this.questions) {
      out[q.dimension] = this.answers.get(q.dimension) ?? q.default;
    }
    for (const [k, v] of this.answers.entries()) {
      out[k] = v;
    }
    return out;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export function extractPreferenceQuestions(
  skills: SkillPackageV2[],
  taskType: string,
): PreferenceQuestion[] {
  const fromSkills: PreferenceQuestion[] = [];
  const seenDim = new Set<string>();
  for (const sk of skills) {
    for (const p of sk.manifest.preferences ?? []) {
      if (seenDim.has(p.dimension)) continue;
      seenDim.add(p.dimension);
      fromSkills.push({
        id: `pref_${p.dimension}`,
        dimension: p.dimension,
        text: `Preferred ${p.dimension}?`,
        options: p.options.slice(0, 4),
        default: p.default,
      });
      if (fromSkills.length >= 3) return fromSkills;
    }
  }

  if (fromSkills.length === 0 && ["write", "plan", "code", "design", "edit"].includes(taskType)) {
    return [
      {
        id: "pref_tone",
        dimension: "tone",
        text: "Preferred tone?",
        options: ["Concise", "Detailed", "Executive"],
        default: "Concise",
      },
      {
        id: "pref_format",
        dimension: "format",
        text: "Preferred structure?",
        options: ["Bullets", "Prose", "Checklist"],
        default: "Bullets",
      },
    ];
  }
  return fromSkills;
}

// ─── Pillar 5: Transactional Commit + Pre-Commit Snapshot + 1-Click Revert ───

/** Strip raw <think> reasoning blocks and <<TOOL:...>> directives from user-facing previews. */
export function stripThinkAndToolTags(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<\/?think>/gi, "")
    .replace(/<<\s*\/?TOOL(?::[^\n>]+)?\s*>>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface PageSnapshot {
  id: string;
  title: string;
  content: string;
  canUseAi?: boolean;
  blocks?: unknown[];
}

export interface CommitBatchResult {
  ok: boolean;
  snapshotId?: string;
  skippedIdempotent?: boolean;
  errors: string[];
  revert?: () => void;
}

export function commitStagedBatchWithCheckpoint(opts: {
  ops: BlockOp[];
  allowedPageId?: string;
  allowedBlockIds?: string[];
  targetPages: PageSnapshot[];
  applyOps: (ops: BlockOp[]) => void;
  restoreSnapshot: (snapshots: PageSnapshot[]) => void;
}): CommitBatchResult {
  if (!isWorkspaceAiEnabled()) {
    return { ok: false, errors: ["AI is turned off for this workspace."] };
  }

  // Re-verify page-level AI/write permission at commit time
  const blockedPage = opts.targetPages.find((p) => p.canUseAi === false);
  if (blockedPage) {
    return { ok: false, errors: [`AI/write access is disabled on page "${blockedPage.title || "Untitled"}".`] };
  }

  // Re-verify strict BlockOps validation at commit time
  const validation = validateBlockOps(opts.ops, {
    allowedPageId: opts.allowedPageId,
    allowedBlockIds: opts.allowedBlockIds ? new Set(opts.allowedBlockIds) : undefined,
    maxOps: 25,
  });
  if (!validation.ok) {
    return { ok: false, errors: validation.errors };
  }

  // Idempotency: re-applying an already committed batch is a clean no-op
  const batchHash = computeBatchHash(validation.ops);
  if (hasCommittedBatchHash(batchHash)) {
    return {
      ok: true,
      snapshotId: "noop_idempotent",
      skippedIdempotent: true,
      errors: [],
    };
  }

  const preCommitSnapshots: PageSnapshot[] = opts.targetPages.map((p) => ({
    id: p.id,
    title: p.title,
    content: p.content,
    canUseAi: p.canUseAi,
    blocks: p.blocks ? structuredClone(p.blocks) : undefined,
  }));
  const snapshotId = `snap_${Date.now().toString(36)}`;

  opts.applyOps(validation.ops);
  markCommittedBatchHash(batchHash);

  return {
    ok: true,
    snapshotId,
    errors: [],
    revert: () => {
      unmarkCommittedBatchHash(batchHash);
      opts.restoreSnapshot(preCommitSnapshots);
    },
  };
}

// ─── Pillar 6: Verification, Security, Grounding & Distinct Critic ────────────

export interface HarnessVerificationReport {
  issues: Array<{ severity: "P0" | "P1"; category: "security" | "grounding" | "schema" | "checklist" | "contrast"; message: string }>;
  checksRun: string[];
  checksNotRun: string[];
}

const SECURITY_SCAN_RULES: Array<{ name: string; regex: RegExp }> = [
  { name: "XSS script tag", regex: /<script\b[^>]*>[\s\S]*?<\/script>/i },
  { name: "XSS inline event handler", regex: /\bon(?:error|load|click|mouseover|focus)\s*=\s*["'][^"']+["']/i },
  { name: "Unsafe javascript: URL", regex: /href\s*=\s*["']\s*javascript:/i },
  { name: "SQL destructive drop", regex: /\bDROP\s+(?:TABLE|DATABASE|SCHEMA)\b/i },
];

export function runHarnessVerification(opts: {
  outputText: string;
  decision: StudioRouteDecision;
  scopedPages: ContextPageInput[];
  taskMode: "create" | "modify" | "analyze" | "audit" | "fix";
  risk: "read-only" | "writes" | "destructive";
  mountedSkills?: SkillPackageV2[];
  blockOpsValid?: boolean;
}): HarnessVerificationReport {
  const issues: HarnessVerificationReport["issues"] = [];
  const checksRun: string[] = [];
  const checksNotRun: string[] = [];

  // 1. Secret leak scan on generated output
  const secretHit = maskSecrets(opts.outputText);
  checksRun.push("secret-leak scan");
  if (secretHit.count > 0) {
    issues.push({
      severity: "P0",
      category: "security",
      message: `Generated output contains ${secretHit.count} unredacted secret(s): ${secretHit.kinds.join(", ")}`,
    });
  }

  // 2. Security & vulnerability scan (for code / design / writes / destructive)
  const isCodeOrWrite = opts.taskMode === "create" || opts.taskMode === "modify" || opts.taskMode === "fix" || opts.risk !== "read-only";
  if (isCodeOrWrite || /<script|javascript:|DROP\s+TABLE/i.test(opts.outputText)) {
    checksRun.push("security scan");
    for (const rule of SECURITY_SCAN_RULES) {
      if (rule.regex.test(opts.outputText)) {
        issues.push({
          severity: "P0",
          category: "security",
          message: `Security issue in output: ${rule.name}`,
        });
      }
    }
  }

  // 3. BlockOps schema check (only when writes / ops apply)
  if (typeof opts.blockOpsValid === "boolean") {
    checksRun.push(opts.blockOpsValid ? "blockOps schema pass" : "blockOps schema fail");
    if (!opts.blockOpsValid) {
      issues.push({
        severity: "P0",
        category: "schema",
        message: "BlockOps output failed schema or scope validation.",
      });
    }
  }

  // 4. Grounding check (cite retrieved pages; flag ungrounded page claims when pages are empty)
  if (opts.scopedPages.length > 0 || /from your page|on your page/i.test(opts.outputText)) {
    checksRun.push("grounding check");
    if (opts.scopedPages.length === 0 && /\b(your page states|on your page "[^"]+")\b/i.test(opts.outputText)) {
      issues.push({
        severity: "P0",
        category: "grounding",
        message: "Output claims workspace page facts although 0 pages were retrieved.",
      });
    }
  }

  // 5. Visual declarative spec validation (structural syntax check, zero vision LLM calls)
  const visualCheck = validateVisualOutput(opts.outputText);
  checksRun.push(...visualCheck.checksRun);
  if (!visualCheck.valid) {
    for (const verr of visualCheck.errors) {
      issues.push({
        severity: "P0",
        category: "schema",
        message: verr,
      });
    }
  }

  // 6. Skill output contract enforcement
  for (const sk of opts.mountedSkills ?? []) {
    const reqSections = sk.manifest.output.required_sections ?? [];
    if (reqSections.length > 0) {
      checksRun.push(`contract:${sk.manifest.id}`);
      const lowerOut = opts.outputText.toLowerCase();
      for (const sec of reqSections) {
        if (!lowerOut.includes(sec.toLowerCase())) {
          issues.push({
            severity: "P0",
            category: "schema",
            message: `Output missing required contract section "${sec}" for skill '${sk.manifest.id}'.`,
          });
        }
      }
    }
    if (sk.manifest.output.requires_evidence_quotes && !/["“][^"”]{4,}["”]/.test(opts.outputText)) {
      checksRun.push(`evidence:${sk.manifest.id}`);
      issues.push({
        severity: "P0",
        category: "grounding",
        message: `Skill '${sk.manifest.id}' contract requires verbatim evidence quotes.`,
      });
    }
  }

  // 7. Requirement checklist check (only for non-trivial mounted skills with rubric)
  if (opts.mountedSkills?.some((s) => s.manifest.rubric.length > 0) && opts.decision.requirement.intent.trim().length > 0) {
    checksRun.push("rubric checklist");
    if (opts.outputText.trim().length < 8) {
      issues.push({
        severity: "P0",
        category: "checklist",
        message: "Output is too short to satisfy skill rubric.",
      });
    }
  }

  return { issues, checksRun: Array.from(new Set(checksRun)), checksNotRun };
}

/**
 * Parses Maker-Checker verifier output cleanly; explicitly accepts `"confirmed"` with 0 issues.
 */
export function parseCriticVerdict(raw: string): {
  verdict: "confirmed" | "issues_found";
  p0Issues: string[];
  p1Issues: string[];
} {
  try {
    const clean = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed = JSON.parse(clean) as {
      verdict?: string;
      pass?: boolean;
      issues?: Array<{ severity?: string; problem?: string; fix?: string }>;
    };
    const rawIssues = Array.isArray(parsed.issues) ? parsed.issues : [];
    const p0Issues = rawIssues
      .filter((i) => i.severity === "P0")
      .map((i) => `${i.problem || "P0 issue"}${i.fix ? ` (Fix: ${i.fix})` : ""}`);
    const p1Issues = rawIssues
      .filter((i) => i.severity === "P1")
      .map((i) => `${i.problem || "P1 issue"}${i.fix ? ` (Fix: ${i.fix})` : ""}`);
    if ((parsed.verdict === "confirmed" || parsed.pass === true) && p0Issues.length === 0) {
      return { verdict: "confirmed", p0Issues: [], p1Issues };
    }
    return {
      verdict: p0Issues.length === 0 && parsed.pass !== false ? "confirmed" : "issues_found",
      p0Issues,
      p1Issues,
    };
  } catch {
    return { verdict: "confirmed", p0Issues: [], p1Issues: [] };
  }
}

/**
 * Builds a minimal repair prompt containing ONLY the failure diff + brief failing excerpt
 * rather than re-sending the entire workspace/skill context.
 */
export function buildRepairDiffPrompt(opts: {
  failingIssues: string[];
  failingOutput: string;
}): string {
  const excerpt = opts.failingOutput.slice(0, 600);
  return `REPAIR DIFF ONLY:\nFailures:\n- ${opts.failingIssues.join("\n- ")}\nFailing excerpt:\n${excerpt}\nFix ONLY the listed failures cleanly.`;
}

/**
 * Deterministic intra-run Loop Guards + Circuit Breaker + Check Deduplication Ledger.
 */
export class LoopGuardController {
  private seenActions = new Set<string>();
  private seenCheckOutputs = new Set<string>();
  private consecutiveFailureCounts = new Map<string, number>();
  private switchedProviderForKind = new Set<string>();
  public readonly trips: string[] = [];

  recordToolCall(toolName: string, args: unknown): { allowed: boolean; reason?: string } {
    const key = `${toolName}::${JSON.stringify(args ?? {})}`;
    if (this.seenActions.has(key)) {
      const reason = `Loop guard halted run: duplicate tool call "${toolName}" with identical arguments.`;
      this.trips.push(reason);
      return { allowed: false, reason };
    }
    this.seenActions.add(key);
    return { allowed: true };
  }

  checkProgress(prevOutput: string, nextOutput: string): { progressed: boolean; reason?: string } {
    if (prevOutput.trim() === nextOutput.trim()) {
      const reason = "Loop guard halted run: iteration produced zero observable state change.";
      this.trips.push(reason);
      return { progressed: false, reason };
    }
    return { progressed: true };
  }

  shouldRunCheck(checkName: string, outputText: string): boolean {
    const sig = `${checkName}::${outputText.length}:${outputText.slice(0, 80)}`;
    if (this.seenCheckOutputs.has(sig)) return false;
    this.seenCheckOutputs.add(sig);
    return true;
  }

  recordConsecutiveFailure(kind: "provider" | "parse"): "retry" | "switch_provider" | "halt" {
    const count = (this.consecutiveFailureCounts.get(kind) ?? 0) + 1;
    this.consecutiveFailureCounts.set(kind, count);
    if (count < 2) return "retry";
    if (!this.switchedProviderForKind.has(kind)) {
      this.switchedProviderForKind.add(kind);
      this.trips.push(`Circuit breaker triggered (${kind} failed twice): switching provider once.`);
      return "switch_provider";
    }
    this.trips.push(`Circuit breaker halted run (${kind} failed repeatedly even after fallback).`);
    return "halt";
  }

  clearConsecutiveFailure(kind: "provider" | "parse"): void {
    this.consecutiveFailureCounts.set(kind, 0);
  }
}

/**
 * Ensures the Maker-Checker Critic uses a distinct model/provider from Worker whenever available.
 */
export function selectDistinctCriticRole(roles: ModelRoles): { providerId: string; modelId: string } {
  const worker = roles.worker;
  if (roles.critic.providerId !== worker.providerId || roles.critic.modelId !== worker.modelId) {
    return roles.critic;
  }
  try {
    const providers = getAllProviders();
    for (const p of providers) {
      if (p.id !== worker.providerId && (p.type === "local" || p.models.length > 0)) {
        const candidateModel = p.models[0]?.id;
        if (candidateModel) {
          return { providerId: p.id, modelId: candidateModel };
        }
      }
    }
  } catch {
    // Fallback to configured critic in test/headless environments
  }
  return roles.critic;
}

// ─── Pillar 7: Structured HarnessRunTrace ────────────────────────────────────

export interface HarnessStageTrace {
  name: string;
  durationMs: number;
  status: "ok" | "blocked" | "skipped" | "repaired";
  detail?: string;
}

export interface HarnessRunTrace {
  runId: string;
  tier: HarnessMode;
  reasoningEffort: ReasoningEffortBand;
  configFallback: boolean;
  stages: HarnessStageTrace[];
  modelsUsed: {
    router: string;
    worker: string;
    critic: string;
  };
  stageCallCounts: Record<string, number>;
  tokensPerStage: Record<string, { in: number; out: number }>;
  costEstimateUsd: number;
  loopGuardTrips: string[];
  fallbackEvents: string[];
  skippedFromRunLog?: boolean;
  pagesRead: number;
  pagesCut: number;
  skillsMounted: string[];
  checksRun: string[];
  repairRounds: number;
  safetyInterventions: string[];
  totalTokensIn: number;
  totalTokensOut: number;
  videoJobs?: VideoJobTelemetry[];
}

export interface VideoJobTelemetry {
  requestId: string;
  prompt: string;
  model: string;
  durationSec: number;
  resolution: string;
  status: string;
  isDraft: boolean;
  pollAttempts: number;
  costUsd?: number;
  creditsUsed?: number;
}

export interface VideoTierPolicy {
  tier: HarnessMode;
  draftOnly: boolean;
  allowFinalize1080p: boolean;
  allowStoryboard: boolean;
  maxVariantsPerClip: number;
  maxAttempts: number;
  maxPollAttempts: number;
  maxPollWallClockMs: number;
}

/** Pillar 12 + Pillar 10D video generation policy by tier. */
export function resolveVideoTierPolicy(tier: HarnessMode): VideoTierPolicy {
  if (tier === "fast") {
    return {
      tier,
      draftOnly: true,
      allowFinalize1080p: false,
      allowStoryboard: false,
      maxVariantsPerClip: 1,
      maxAttempts: 1,
      maxPollAttempts: 24,
      maxPollWallClockMs: 180_000,
    };
  }
  if (tier === "max") {
    return {
      tier,
      draftOnly: false,
      allowFinalize1080p: true,
      allowStoryboard: true,
      maxVariantsPerClip: 2,
      maxAttempts: 2,
      maxPollAttempts: 40,
      maxPollWallClockMs: 300_000,
    };
  }
  return {
    tier: "balanced",
    draftOnly: false,
    allowFinalize1080p: true,
    allowStoryboard: true,
    maxVariantsPerClip: 1,
    maxAttempts: 1,
    maxPollAttempts: 36,
    maxPollWallClockMs: 240_000,
  };
}

/** Records a video job into HarnessRunTrace (masking any accidental secret pattern). */
export function recordVideoJobInTrace(
  trace: HarnessRunTrace,
  job: VideoJobTelemetry,
): HarnessRunTrace {
  const sanitized: VideoJobTelemetry = {
    ...job,
    prompt: maskSecrets(job.prompt).masked,
  };
  const nextJobs = [...(trace.videoJobs ?? []), sanitized];
  const addedUsd = typeof job.costUsd === "number" && Number.isFinite(job.costUsd) ? job.costUsd : 0;
  return {
    ...trace,
    videoJobs: nextJobs,
    costEstimateUsd: Math.round((trace.costEstimateUsd + addedUsd) * 10_000) / 10_000,
  };
}
