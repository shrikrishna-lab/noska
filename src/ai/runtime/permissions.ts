/**
 * Noska Intelligence — Permission Gate
 *
 * Every tool call made anywhere in the intelligence platform (Noska AI,
 * agents, automations) passes through this gate before execution. Tools map
 * to coarse permission categories; each category has a mode:
 *   auto     → execute
 *   approval → pause the run and request human approval
 *   disabled → refuse with an honest error
 */

import type { PermissionCategory, PermissionMode, PermissionSpec } from "./types";
import { defaultPermissions } from "./types";
import { integrationCategoryForTool } from "../integrationTools";

const TOOL_CATEGORY: Record<string, PermissionCategory> = {
  // Reads
  search_pages: "read",
  get_page_content: "read",
  list_pages: "read",
  list_trashed_pages: "read",
  get_page_hierarchy: "read",
  get_workspace_stats: "read",
  get_page_lineage: "read",
  analyze_page: "read",
  capabilities: "read",
  get_user_profile: "read",
  export_page: "read",
  list_generated_images: "read",
  list_ai_chats: "read",
  read_ai_chat: "read",
  search_ai_chats: "read",
  manage_ai_chat: "update",
  chat_memory: "memory",
  // Asking the user a clarifying question mutates nothing. AgentRuntime
  // intercepts it before evaluatePermission (it needs to suspend the run for
  // the reply), but leaving it out of this map meant categoryForTool returned
  // null — "Unknown tool" to anything else that consults the map, e.g. the
  // verifier or a permission audit. Classifying it keeps the map complete
  // without changing runtime behaviour.
  ask_user: "read",
  // Navigation — UI-only, no data changes
  open_view: "read",
  open_page: "read",
  // Briefing
  daily_briefing: "read",
  // Web search — read-only; only functional after the user opts in with a key
  web_search: "read",
  // Creates
  create_reminder: "create",
  create_page: "create",
  create_page_from_template: "create",
  duplicate_page: "create",
  create_database: "create",
  create_chart: "create",
  create_columns: "create",
  create_tabs: "create",
  create_interactive: "create",
  image_generate: "create",
  create_pdf: "create",
  create_video: "create",
  create_artifact: "create",
  create_presentation: "create",
  meeting_brief: "create",
  transcribe_to_notes: "create",
  read_url: "external",
  audio_overview: "read",
  preview_page_diff: "read",
  autopilot_triage: "read",
  synthesize_workspace: "read",
  find_related_pages: "read",
  detect_duplicates: "read",
  knowledge_gap_audit: "read",
  weekly_review: "read",
  self_critique: "read",
  database_to_csv: "read",
  query_database: "read",
  aggregate_database: "read",
  regex_search_workspace: "read",
  workspace_timeline: "read",
  agent_swarm_debate: "agents",
  orchestrate_agents: "agents",
  create_visual: "create",
  create_animation: "create",
  create_simulation: "create",
  manage_custom_connector: "external",
  manage_mcp_and_keys: "read",
  autofill_database: "update",
  decompose_goal: "update",
  decision_matrix: "create",
  swot_analysis: "update",
  root_cause_analysis: "update",
  risk_register: "create",
  hypothesis_test: "update",
  auto_link_pages: "update",
  generate_toc: "update",
  merge_pages: "update",
  extract_action_items: "update",
  okr_tracker: "create",
  sprint_planner: "create",
  project_roadmap: "create",
  generate_mermaid_diagram: "create",
  generate_api_spec: "create",
  csv_to_database: "create",
  append_blocks: "update",
  add_todo: "update",
  insert_block: "update",
  execute_slash_command: "update",
  // Updates
  rename_page: "update",
  update_block: "update",
  replace_content: "update",
  set_page_tags: "update",
  batch_tag: "update",
  set_page_icon: "update",
  set_page_cover: "update",
  move_page: "update",
  favorite_page: "update",
  restore_page: "update",
  undo_action: "update",
  // Deletes (and destructive moves)
  delete_blocks: "delete",
  trash_page: "delete",
  // Memory
  remember_preference: "memory",
  // External / cross-cutting
  list_notifications: "read",
  mark_notifications: "update",
  send_notification: "external",
  list_connectors: "read",
  call_custom_connector: "external",
  create_flashcards: "update",
  // Multi-agent delegation, agents & automations management
  call_subagent: "agents",
  create_subagent: "agents",
  list_agents: "read",
  manage_agent: "agents",
  list_automations: "read",
  manage_automation: "automations",
  monitor_runs: "read",
};

export function categoryForTool(toolName: string): PermissionCategory | null {
  // Connected-platform tools (MCP integrations) map by their MCP
  // annotations: read-only tools → 'read', everything else → 'external'.
  const integrationCategory = integrationCategoryForTool(toolName);
  if (integrationCategory) return integrationCategory;
  return TOOL_CATEGORY[toolName] ?? null;
}

export interface GateDecision {
  allowed: boolean;
  requiresApproval: boolean;
  category: PermissionCategory | null;
  reason?: string;
}

export function evaluatePermission(toolName: string, permissions: PermissionSpec | undefined): GateDecision {
  const category = categoryForTool(toolName);
  const spec = permissions || defaultPermissions();
  if (!category) {
    // Unknown tool names are refused outright — never silently allowed.
    return { allowed: false, requiresApproval: false, category: null, reason: `Unknown tool "${toolName}"` };
  }
  const mode: PermissionMode = spec[category] ?? defaultPermissions()[category];
  if (mode === "disabled") {
    return { allowed: false, requiresApproval: false, category, reason: `Permission for "${category}" actions is disabled` };
  }
  return { allowed: true, requiresApproval: mode === "approval", category };
}

/** Human-readable permission summary for proposal cards / builder UI. */
export function describePermissions(spec: PermissionSpec): Array<{ category: PermissionCategory; mode: PermissionMode }> {
  const order: PermissionCategory[] = ["read", "create", "update", "delete", "memory", "agents", "automations", "external"];
  return order.map((category) => ({ category, mode: spec[category] }));
}
