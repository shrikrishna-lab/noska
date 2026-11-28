/**
 * Noska Intelligence — Planner
 *
 * Turns an intent + goal into a concrete ExecutionPlan. Plans are built
 * from deterministic, intent-specific templates (testable, predictable)
 * rather than free-form LLM planning; the model still decides *how* to
 * execute each step, guided by instructions and tools.
 *
 * No chain-of-thought is ever surfaced — plans expose only concise,
 * user-facing labels.
 */

import { uid } from "../../utils/blockModel";
import type { ExecutionPlan, IntentResult, PlanStep, RuntimeJobOptions } from "./types";

function step(label: string, kind: PlanStep["kind"], extra: Partial<PlanStep> = {}): PlanStep {
  return { id: `st_${uid().slice(0, 8)}`, kind, label, ...extra };
}

const INTENT_PLANS: Record<string, (goal: string) => { approach: string; steps: PlanStep[] }> = {
  question: (goal) => ({
    approach: "Answer directly using workspace context where helpful.",
    steps: [step("Understanding your question", "answer", { instruction: goal })],
  }),
  autonomous: (goal) => ({
    approach: "Decompose goal, synthesize workspace context, execute tools/subagents, self-critique, and persist learnings.",
    steps: [
      step("Decomposing goal & synthesizing workspace", "ai_step", {
        instruction: `Use synthesize_workspace / get_workspace_stats / find_related_pages to gather ground truth, then decompose the objective:\n${goal}`,
      }),
      step("Executing autonomous strategy", "ai_step", {
        instruction: `Execute the plan using the best-fit Noska tools (create_page, create_database, create_artifact, create_pdf, create_video, image_generate, decompose_goal, call_subagent):\n${goal}`,
      }),
      step("Self-critique & verification", "ai_step", {
        instruction: "Run self_critique / auto_link_pages / get_workspace_stats on created or modified pages, fix any gaps, and deliver a concise executive summary.",
      }),
    ],
  }),
  search: (goal) => ({
    approach: "Search the workspace, then summarize what was found.",
    steps: [
      step("Searching workspace", "ai_step", {
        instruction: `Search the workspace for pages matching this request. Use search_pages / list_pages / get_page_content as needed:\n${goal}\n\nReturn a concise summary of what you found with page names.`,
      }),
      step("Summarizing findings", "answer", { instruction: "Summarize the findings above in 3-6 bullet points. Reference page titles exactly as they exist." }),
    ],
  }),
  create: (goal) => ({
    approach: "Gather context, create the requested content, verify it exists.",
    steps: [
      step("Reviewing relevant context", "ai_step", {
        instruction: `Before creating anything, check existing pages to avoid duplicates and gather useful context. Use search_pages if helpful.\nRequest: ${goal}\nBriefly note (1-2 sentences max) what already exists that's relevant.`,
      }),
      step("Creating content", "ai_step", {
        instruction: `Now fulfill the creation request. Pick the best-fitting tool and block type for the content: text, headings, lists, todos, callouts, quotes, tables, code via create_page / append_blocks / insert_block / update_block / execute_slash_command; structured records via create_database; data visuals via create_chart; layouts via create_columns / create_tabs; page metadata via add_todo / set_page_tags. Use create_interactive ONLY when the request genuinely needs an interactive app or widget (calculator, timer, tracker, game, form) — never for regular written content. Make the content well-structured with real data, headings, lists, and appropriate detail.\nRequest: ${goal}`,
      }),
      step("Verifying result", "tool", { toolName: "get_workspace_stats" }),
    ],
  }),
  edit: (goal) => ({
    approach: "Read current content, apply careful edits, verify.",
    steps: [
      step("Reading current content", "ai_step", {
        instruction: `Read the target page(s) to understand their current state before editing. Use get_page_content.\nEdit request: ${goal}\nState briefly what you found.`,
      }),
      step("Applying edits", "ai_step", {
        instruction: `Apply the edit now using update_block / append_blocks / insert_block / replace_content / rename_page and the best-fitting block tools for the content: create_database for structured data, create_chart for visuals, create_columns / create_tabs for layouts, execute_slash_command for other native blocks. Use create_interactive ONLY when the edit genuinely needs an interactive app or widget — never for regular written content. Preserve the author's voice and use real data.\nEdit request: ${goal}`,
      }),
      step("Verifying changes", "tool", { toolName: "get_page_content" }),
    ],
  }),
  analyze: (goal) => ({
    approach: "Collect relevant data from across the workspace, then analyze.",
    steps: [
      step("Gathering workspace data", "ai_step", {
        instruction: `Gather all data relevant to this analysis. Use search_pages, list_pages, get_page_content, get_workspace_stats.\nAnalysis goal: ${goal}\nCollect facts only — no conclusions yet.`,
      }),
      step("Analyzing", "answer", {
        instruction: `Based ONLY on the data gathered above, perform this analysis:\n${goal}\nQuantify findings, prioritize insights, flag gaps in the data honestly.`,
      }),
      step("Reporting findings", "answer", { instruction: "Produce the final report: key findings first, then supporting details, then recommended next actions as todos." }),
    ],
  }),
  organize: (goal) => ({
    approach: "Inspect structure, propose changes, apply after confirmation.",
    steps: [
      step("Inspecting workspace structure", "ai_step", {
        instruction: `Inspect the workspace structure: list_pages, get_page_hierarchy on key pages, get_workspace_stats.\nOrganization goal: ${goal}\nList issues found (duplicates, misplaced pages, missing hierarchy).`,
      }),
      step("Preparing organization proposal", "answer", {
        instruction: "Propose a specific organization plan as a numbered list of concrete move/tag/archive operations. Be conservative: do not propose trashing anything unless clearly a duplicate.",
      }),
      step("Applying organization", "ai_step", {
        instruction: `Apply the approved organizational changes using move_page, set_page_tags, batch_tag, trash_page (only clear duplicates).\nOriginal goal: ${goal}`,
      }),
      step("Verifying new structure", "tool", { toolName: "get_workspace_stats" }),
    ],
  }),
  plan: (goal) => ({
    approach: "Gather context, draft a structured plan, save it as a page.",
    steps: [
      step("Gathering context", "ai_step", {
        instruction: `Gather context relevant to this planning request from the workspace (search_pages, get_page_content).\nPlanning request: ${goal}\nNote constraints, related projects, and existing tasks.`,
      }),
      step("Drafting plan", "answer", {
        instruction: `Draft a structured plan for: ${goal}\nInclude phases/milestones, concrete tasks as todos, owners where inferable, and realistic sequencing.`,
      }),
      step("Saving plan to workspace", "ai_step", {
        instruction: "Create a well-formatted page containing the plan using create_page (with headings, todos, and a summary section). Return the page title.",
      }),
      step("Verifying saved plan", "tool", { toolName: "get_workspace_stats" }),
    ],
  }),
  action: (goal) => ({
    approach: "Execute the requested action with the available tools, then verify.",
    steps: [
      step("Executing action", "ai_step", {
        instruction: `Perform this action using the available tools:\n${goal}\nIf multiple tools are needed, call them in sequence.`,
      }),
      step("Verifying outcome", "tool", { toolName: "get_workspace_stats" }),
    ],
  }),
  automation_intent: (goal) => ({
    approach: "Prepare automation details for review.",
    steps: [step("Preparing automation proposal", "answer", { instruction: goal })],
  }),
  agent_intent: (goal) => ({
    approach: "Prepare agent configuration for review.",
    steps: [step("Preparing agent proposal", "answer", { instruction: goal })],
  }),
};

export function buildPlan(goal: string, intentResult: IntentResult, options?: Partial<RuntimeJobOptions>): ExecutionPlan {
  const builder = INTENT_PLANS[intentResult.intent] || INTENT_PLANS.question;
  const built = builder(goal);
  const maxSteps = options?.maxSteps ?? 8;
  const steps = built.steps.slice(0, maxSteps);
  return {
    goal,
    intent: intentResult.intent,
    approach: options?.instructions ? `${built.approach} Additional guidance provided.` : built.approach,
    steps,
  };
}

export { INTENT_PLANS };
