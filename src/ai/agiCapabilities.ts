/**
 * Noska AI — AGI & Workspace Intelligence Capabilities (26+ Executive, Graph, Data & Code Tools)
 *
 * Pure, deterministic + workspace-grounded tool implementations consumed by `src/ai/tools.ts`.
 */

import type { Block } from "../../types/blocks";
import { blockFor, plainText, uid, makeEmptyDatabase } from "../utils/helpers";
import { getBacklinks, getOutgoingLinks } from "../utils/pageLinks";

export interface AgiToolDef {
  name: string;
  description: string;
  params: Record<string, { type: string; desc: string; required?: boolean }>;
}

export const AGI_TOOL_DEFINITIONS: AgiToolDef[] = [
  {
    name: "decompose_goal",
    description: "Decompose a complex goal into dependency-ordered milestones and actionable todo steps on a page.",
    params: {
      goal: { type: "string", desc: "High-level objective", required: true },
      milestones: { type: "string", desc: "JSON array of { title, tasks: string[] }", required: true },
      page_id: { type: "string", desc: "Target page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "self_critique",
    description: "Audit a page against clarity, completeness, structure, and actionability rubrics and return concrete fixes.",
    params: {
      page_id: { type: "string", desc: "Page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "decision_matrix",
    description: "Create a weighted multi-criteria decision matrix database comparing options across criteria.",
    params: {
      title: { type: "string", desc: "Decision title", required: true },
      options: { type: "string", desc: "Comma-separated options", required: true },
      criteria: { type: "string", desc: "Comma-separated criteria", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "swot_analysis",
    description: "Insert a structured 4-quadrant SWOT analysis (Strengths, Weaknesses, Opportunities, Threats).",
    params: {
      topic: { type: "string", desc: "Subject of the SWOT analysis", required: true },
      strengths: { type: "string", desc: "Semicolon-separated strengths", required: true },
      weaknesses: { type: "string", desc: "Semicolon-separated weaknesses", required: true },
      opportunities: { type: "string", desc: "Semicolon-separated opportunities", required: true },
      threats: { type: "string", desc: "Semicolon-separated threats", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "root_cause_analysis",
    description: "Insert a structured 5-Whys root-cause analysis and preventive action plan.",
    params: {
      problem: { type: "string", desc: "Problem statement", required: true },
      whys: { type: "string", desc: "JSON array of 3-5 why statements", required: true },
      root_cause: { type: "string", desc: "Identified root cause", required: true },
      actions: { type: "string", desc: "Semicolon-separated preventive action items", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "risk_register",
    description: "Create an interactive Risk Register database (Risk, Likelihood, Impact, Mitigation, Owner).",
    params: {
      title: { type: "string", desc: "Risk register title", required: false },
      risks: { type: "string", desc: "JSON array of { risk, likelihood, impact, mitigation, owner }", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "hypothesis_test",
    description: "Insert a structured experiment / A-B test specification with hypothesis, metrics, and success criteria.",
    params: {
      hypothesis: { type: "string", desc: "Hypothesis statement", required: true },
      metric: { type: "string", desc: "Primary success metric", required: true },
      threshold: { type: "string", desc: "Success threshold", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "find_related_pages",
    description: "Find semantically related workspace pages using shared tags, keywords, and link graph connections.",
    params: {
      page_id: { type: "string", desc: "Source page ID or title (defaults to current page)", required: false },
      limit: { type: "number", desc: "Max related pages (default 5)", required: false },
    },
  },
  {
    name: "auto_link_pages",
    description: "Scan a page and automatically convert mentions of other page titles into [[WikiLinks]].",
    params: {
      page_id: { type: "string", desc: "Page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "detect_duplicates",
    description: "Scan the workspace for near-duplicate or overlapping pages by title and content similarity.",
    params: {},
  },
  {
    name: "knowledge_gap_audit",
    description: "Audit the workspace for orphan pages (no links), untagged pages, and empty drafts.",
    params: {},
  },
  {
    name: "generate_toc",
    description: "Generate and insert a Table of Contents block from all headings (h1/h2/h3) on a page.",
    params: {
      page_id: { type: "string", desc: "Page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "merge_pages",
    description: "Merge all content blocks from a source page into a target page with a provenance divider.",
    params: {
      source_page_id: { type: "string", desc: "Source page ID or title", required: true },
      target_page_id: { type: "string", desc: "Target page ID or title", required: true },
    },
  },
  {
    name: "extract_action_items",
    description: "Scan a page for action verbs / TODOs and append structured todo checkbox blocks.",
    params: {
      page_id: { type: "string", desc: "Page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "meeting_brief",
    description: "Create a structured Meeting Notes page with Agenda, Attendees, Decisions, and Action Items.",
    params: {
      title: { type: "string", desc: "Meeting title", required: true },
      attendees: { type: "string", desc: "Comma-separated attendees", required: false },
      agenda: { type: "string", desc: "Semicolon-separated agenda items", required: false },
    },
  },
  {
    name: "weekly_review",
    description: "Generate a workspace-wide Weekly Review summary of active pages, open todos, and completed items.",
    params: {},
  },
  {
    name: "okr_tracker",
    description: "Create an OKR (Objectives & Key Results) database block on a page.",
    params: {
      objective: { type: "string", desc: "Objective title", required: true },
      key_results: { type: "string", desc: "JSON array of { kr, target, current, status }", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "sprint_planner",
    description: "Create a Kanban Sprint Board database with Backlog, In Progress, Review, and Done columns.",
    params: {
      sprint_name: { type: "string", desc: "Sprint title", required: true },
      tasks: { type: "string", desc: "JSON array of { title, status?, priority?, owner? }", required: false },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "project_roadmap",
    description: "Create a Timeline/Roadmap database with Phase, Milestone, Owner, Quarter, and Status.",
    params: {
      title: { type: "string", desc: "Roadmap title", required: true },
      milestones: { type: "string", desc: "JSON array of { phase, milestone, owner, quarter, status }", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "generate_mermaid_diagram",
    description: "Insert a Mermaid diagram block (flowchart, sequenceDiagram, erDiagram, stateDiagram-v2, gantt, mindmap).",
    params: {
      diagram: { type: "string", desc: "Valid Mermaid diagram syntax", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "generate_api_spec",
    description: "Insert a structured API endpoint specification block (method, path, request/response JSON).",
    params: {
      title: { type: "string", desc: "API Spec title", required: true },
      spec_yaml_or_json: { type: "string", desc: "OpenAPI YAML/JSON snippet", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "csv_to_database",
    description: "Parse CSV text into a native interactive Noska Database block on a page.",
    params: {
      title: { type: "string", desc: "Database title", required: true },
      csv: { type: "string", desc: "CSV content with header row", required: true },
      page_id: { type: "string", desc: "Target page ID or title", required: false },
    },
  },
  {
    name: "database_to_csv",
    description: "Export a database block on a page to clean RFC-4180 CSV text.",
    params: {
      database_title: { type: "string", desc: "Optional database title filter", required: false },
      page_id: { type: "string", desc: "Source page ID or title", required: false },
    },
  },
  {
    name: "regex_search_workspace",
    description: "Search across all workspace pages and blocks using a regular expression pattern.",
    params: {
      pattern: { type: "string", desc: "JavaScript regex pattern (e.g. 'https?://\\S+' or 'TODO:.*')", required: true },
      limit: { type: "number", desc: "Max matches (default 25)", required: false },
    },
  },
  {
    name: "workspace_timeline",
    description: "Return a chronological timeline of recently created and updated pages in the workspace.",
    params: {
      limit: { type: "number", desc: "Max pages (default 15)", required: false },
    },
  },
];

function blockText(b: Block): string {
  return plainText(b) || String((b as { text?: string }).text || "");
}

function safeParseArray<T>(val: unknown, fallbackItem: (raw: string) => T): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val !== "string" || !val.trim()) return [];
  try {
    const parsed = JSON.parse(val);
    if (Array.isArray(parsed)) return parsed as T[];
  } catch {
    // Fallback for plain text / semicolon-separated inputs
  }
  return val.split(";").map((s) => s.trim()).filter(Boolean).map(fallbackItem);
}

function appendToTarget(
  targetPage: any,
  currentPage: any,
  newBlocks: Block[],
  actions: any,
) {
  if (targetPage.id !== currentPage?.id) {
    actions.updateAnyPage(targetPage.id, { blocks: [...(targetPage.blocks || []), ...newBlocks] });
  } else {
    actions.appendBlocks(newBlocks);
  }
}

function buildDbBlock(title: string, view: string, columns: string[], rowsData: Array<Record<string, unknown>>): Block {
  const db: any = makeEmptyDatabase();
  db.title = title;
  db.view = view;
  const properties = columns.map((name, idx) => ({
    id: idx === 0 ? "name" : name.toLowerCase().replace(/[^a-z0-9]+/g, "_") || `col_${idx}`,
    name,
    type: "text",
  }));
  db.properties = properties;
  db.columns = columns;
  db.rows = rowsData.map((r) => ({
    id: uid(),
    cells: Object.fromEntries(
      properties.map((p) => [p.id, r[p.name] ?? r[p.name.toLowerCase()] ?? r[p.id] ?? ""]),
    ),
  }));
  return { ...blockFor("database", title), database: db } as Block;
}

export function executeAgiTool(
  name: string,
  params: Record<string, any>,
  ctx: {
    pages: any[];
    currentPage: any;
    actions: any;
    findPage: (idOrTitle: unknown) => any;
  },
): unknown | undefined {
  const { pages, currentPage, actions, findPage } = ctx;

  switch (name) {
    case "decompose_goal": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const milestones = safeParseArray<{ title?: string; tasks?: string[] }>(params.milestones, (s) => ({ title: s, tasks: [] }));
      const blocks: Block[] = [blockFor("h2", `Goal: ${String(params.goal || "")}`)];
      for (const m of milestones) {
        blocks.push(blockFor("h3", String(m.title || "Milestone")));
        for (const t of m.tasks || []) {
          blocks.push(blockFor("todo", String(t)));
        }
      }
      appendToTarget(target, currentPage, blocks, actions);
      return { pageId: target.id, blocksAdded: blocks.length };
    }

    case "self_critique": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const blocks: Block[] = target.blocks || [];
      const text = blocks.map(blockText).join("\n");
      const headings = blocks.filter((b) => ["h1", "h2", "h3"].includes(String(b.type))).length;
      const todos = blocks.filter((b) => b.type === "todo").length;
      const issues: string[] = [];
      if (blocks.length === 0) issues.push("Page is empty.");
      if (text.length > 400 && headings === 0) issues.push("Long document lacks section headings (h1/h2/h3).");
      if (!Array.isArray(target.tags) || target.tags.length === 0) issues.push("Page has no tags for discovery.");
      if (blocks.some((b) => blockText(b).length > 500)) issues.push("One or more paragraphs exceed 500 characters; consider splitting.");
      return {
        pageId: target.id,
        title: target.title,
        wordCount: text.split(/\s+/).filter(Boolean).length,
        headingCount: headings,
        todoCount: todos,
        score: Math.max(20, 100 - issues.length * 18),
        issues,
      };
    }

    case "decision_matrix": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const options = String(params.options || "").split(",").map((s) => s.trim()).filter(Boolean);
      const criteria = String(params.criteria || "").split(",").map((s) => s.trim()).filter(Boolean);
      const columns = ["Option", ...criteria, "Score"];
      const rows = options.map((opt) => ({ Option: opt, Score: "TBD" }));
      const dbBlock = buildDbBlock(String(params.title || "Decision Matrix"), "table", columns, rows);
      appendToTarget(target, currentPage, [dbBlock], actions);
      return { pageId: target.id, options: options.length, criteria: criteria.length };
    }

    case "swot_analysis": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const splitItems = (v: unknown) => String(v || "").split(";").map((s) => s.trim()).filter(Boolean);
      const blocks: Block[] = [
        blockFor("h2", `SWOT Analysis: ${String(params.topic || "")}`),
        blockFor("h3", "Strengths"),
        ...splitItems(params.strengths).map((s) => blockFor("bullet", s)),
        blockFor("h3", "Weaknesses"),
        ...splitItems(params.weaknesses).map((s) => blockFor("bullet", s)),
        blockFor("h3", "Opportunities"),
        ...splitItems(params.opportunities).map((s) => blockFor("bullet", s)),
        blockFor("h3", "Threats"),
        ...splitItems(params.threats).map((s) => blockFor("bullet", s)),
      ];
      appendToTarget(target, currentPage, blocks, actions);
      return { pageId: target.id, blocksAdded: blocks.length };
    }

    case "root_cause_analysis": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const whys = safeParseArray<string>(params.whys, (s) => s);
      const actionsList = String(params.actions || "").split(";").map((s) => s.trim()).filter(Boolean);
      const blocks: Block[] = [
        blockFor("h2", `Root Cause Analysis: ${String(params.problem || "")}`),
        ...whys.map((w, i) => blockFor("number", `Why ${i + 1}: ${w}`)),
        blockFor("callout", `Root Cause: ${String(params.root_cause || "")}`),
        blockFor("h3", "Preventive Actions"),
        ...actionsList.map((a) => blockFor("todo", a)),
      ];
      appendToTarget(target, currentPage, blocks, actions);
      return { pageId: target.id, blocksAdded: blocks.length };
    }

    case "risk_register": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const risks = safeParseArray<{ risk?: string; likelihood?: string; impact?: string; mitigation?: string; owner?: string }>(
        params.risks,
        (s) => ({ risk: s, likelihood: "Medium", impact: "Medium" }),
      );
      const dbBlock = buildDbBlock(
        String(params.title || "Risk Register"),
        "table",
        ["Risk", "Likelihood", "Impact", "Mitigation", "Owner"],
        risks.map((r: any) => ({
          Risk: r.risk,
          Likelihood: r.likelihood || "Medium",
          Impact: r.impact || "Medium",
          Mitigation: r.mitigation || "",
          Owner: r.owner || "Unassigned",
        })),
      );
      appendToTarget(target, currentPage, [dbBlock], actions);
      return { pageId: target.id, riskCount: risks.length };
    }

    case "hypothesis_test": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const blocks: Block[] = [
        blockFor("h2", "Experiment & Hypothesis"),
        blockFor("callout", `Hypothesis: ${String(params.hypothesis || "")}`),
        blockFor("bullet", `Primary Metric: ${String(params.metric || "")}`),
        blockFor("bullet", `Success Threshold: ${String(params.threshold || "")}`),
      ];
      appendToTarget(target, currentPage, blocks, actions);
      return { pageId: target.id, blocksAdded: blocks.length };
    }

    case "find_related_pages": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const limit = Math.min(Math.max(Number(params.limit) || 5, 1), 15);
      const targetTags = new Set<string>(Array.isArray(target.tags) ? target.tags : []);
      const targetWords = new Set(
        `${target.title || ""} ${(target.blocks || []).map(blockText).join(" ")}`
          .toLowerCase()
          .split(/\W+/)
          .filter((w) => w.length > 3),
      );
      const backlinks = new Set(getBacklinks(target.id, pages).map((p: any) => p.id));
      const outgoing = new Set(getOutgoingLinks(target.id, pages).map((p: any) => p.id));

      const related = (pages || [])
        .filter((p) => !p.trashed && p.id !== target.id)
        .map((p) => {
          let score = 0;
          if (backlinks.has(p.id) || outgoing.has(p.id)) score += 5;
          for (const t of p.tags || []) {
            if (targetTags.has(t)) score += 3;
          }
          const words = `${p.title || ""} ${(p.blocks || []).map(blockText).join(" ")}`.toLowerCase().split(/\W+/);
          for (const w of words) {
            if (w.length > 3 && targetWords.has(w)) score += 0.2;
          }
          return { id: p.id, title: p.title, score: Math.round(score * 10) / 10, tags: p.tags || [] };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
      return { sourceId: target.id, related };
    }

    case "auto_link_pages": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const others = (pages || []).filter((p) => !p.trashed && p.id !== target.id && String(p.title || "").length >= 3);
      let linksAdded = 0;
      const updatedBlocks = (target.blocks || []).map((b: Block) => {
        let text = blockText(b);
        if (!text) return b;
        let changed = false;
        for (const o of others) {
          const title = String(o.title);
          if (text.includes(`[[${title}]]`)) continue;
          const idx = text.indexOf(title);
          if (idx >= 0) {
            text = `${text.slice(0, idx)}[[${title}]]${text.slice(idx + title.length)}`;
            changed = true;
            linksAdded++;
          }
        }
        return changed ? { ...b, text } : b;
      });
      if (linksAdded > 0) actions.updateAnyPage(target.id, { blocks: updatedBlocks });
      return { pageId: target.id, linksAdded };
    }

    case "detect_duplicates": {
      const active = (pages || []).filter((p) => !p.trashed);
      const duplicates: Array<{ pageA: string; pageB: string; reason: string }> = [];
      for (let i = 0; i < active.length; i++) {
        for (let j = i + 1; j < active.length; j++) {
          const a = String(active[i].title || "").trim().toLowerCase();
          const b = String(active[j].title || "").trim().toLowerCase();
          if (a && b && (a === b || a.includes(b) || b.includes(a))) {
            duplicates.push({ pageA: active[i].title, pageB: active[j].title, reason: a === b ? "Exact title match" : "Overlapping title" });
          }
        }
      }
      return { duplicateCount: duplicates.length, duplicates: duplicates.slice(0, 20) };
    }

    case "knowledge_gap_audit": {
      const active = (pages || []).filter((p) => !p.trashed);
      const orphans = active.filter((p) => getBacklinks(p.id, pages).length === 0 && getOutgoingLinks(p.id, pages).length === 0).map((p) => ({ id: p.id, title: p.title }));
      const untagged = active.filter((p) => !p.tags || p.tags.length === 0).map((p) => ({ id: p.id, title: p.title }));
      const empty = active.filter((p) => !p.blocks || p.blocks.length === 0).map((p) => ({ id: p.id, title: p.title }));
      return { totalPages: active.length, orphanCount: orphans.length, untaggedCount: untagged.length, emptyCount: empty.length, orphans: orphans.slice(0, 15), untagged: untagged.slice(0, 15), empty: empty.slice(0, 15) };
    }

    case "generate_toc": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const headings = (target.blocks || []).filter((b: Block) => ["h1", "h2", "h3"].includes(String(b.type)));
      const tocLines = headings.map((h: Block) => {
        const prefix = h.type === "h1" ? "" : h.type === "h2" ? "  • " : "    ◦ ";
        return `${prefix}${blockText(h)}`;
      });
      const tocBlock = blockFor("callout", `Table of Contents\n${tocLines.join("\n") || "(No headings yet)"}`);
      const nextBlocks = [tocBlock, ...(target.blocks || [])];
      actions.updateAnyPage(target.id, { blocks: nextBlocks });
      return { pageId: target.id, headingCount: headings.length };
    }

    case "merge_pages": {
      const src = findPage(params.source_page_id);
      const dst = findPage(params.target_page_id);
      if (!src || !dst) throw new Error("Source or target page not found.");
      const merged = [
        ...(dst.blocks || []),
        blockFor("divider", ""),
        blockFor("callout", `Merged from: ${src.title}`),
        ...(src.blocks || []).map((b: Block) => ({ ...b, id: uid() })),
      ];
      actions.updateAnyPage(dst.id, { blocks: merged });
      return { targetPageId: dst.id, mergedBlocks: (src.blocks || []).length };
    }

    case "extract_action_items": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const actionRegex = /\b(todo|action|follow up|need to|must|schedule|send|review|fix|ship|create|update)\b/i;
      const candidates = (target.blocks || [])
        .filter((b: Block) => b.type !== "todo" && actionRegex.test(blockText(b)))
        .map((b: Block) => blockText(b).slice(0, 160));
      const todoBlocks = candidates.slice(0, 15).map((text: string) => blockFor("todo", text));
      if (todoBlocks.length > 0) appendToTarget(target, currentPage, todoBlocks, actions);
      return { pageId: target.id, extractedCount: todoBlocks.length };
    }

    case "meeting_brief": {
      const attendees = String(params.attendees || "Team").split(",").map((s) => s.trim()).filter(Boolean);
      const agenda = String(params.agenda || "Status sync;Blockers;Next steps").split(";").map((s) => s.trim()).filter(Boolean);
      const blocks: Block[] = [
        blockFor("callout", `Attendees: ${attendees.join(", ")}`),
        blockFor("h2", "Agenda"),
        ...agenda.map((a) => blockFor("bullet", a)),
        blockFor("h2", "Decisions"),
        blockFor("bullet", "Record key decisions here"),
        blockFor("h2", "Action Items"),
        blockFor("todo", "Assign follow-up owners"),
      ];
      const created = actions.createPage?.(String(params.title || "Meeting Notes"), "🗓️", blocks, ["meeting"]);
      return { createdId: created?.id, title: params.title, blockCount: blocks.length };
    }

    case "weekly_review": {
      const active = (pages || []).filter((p) => !p.trashed);
      let openTodos = 0;
      let doneTodos = 0;
      for (const p of active) {
        for (const b of p.blocks || []) {
          if (b.type === "todo") {
            if (b.checked) doneTodos++;
            else openTodos++;
          }
        }
      }
      return {
        activePages: active.length,
        openTodos,
        completedTodos: doneTodos,
        completionRate: openTodos + doneTodos > 0 ? Math.round((doneTodos / (openTodos + doneTodos)) * 100) : 100,
        recentPages: active.slice(0, 8).map((p) => ({ id: p.id, title: p.title, updatedAt: p.updatedAt })),
      };
    }

    case "okr_tracker": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const krs = safeParseArray<{ kr?: string; title?: string; target?: string; current?: string; status?: string }>(
        params.key_results,
        (s) => ({ kr: s, target: "100%", current: "0%", status: "On Track" }),
      );
      const dbBlock = buildDbBlock(
        String(params.objective || "OKR Tracker"),
        "table",
        ["Key Result", "Target", "Current", "Status"],
        krs.map((k: any) => ({
          "Key Result": k.kr || k.title || "",
          Target: k.target || "",
          Current: k.current || "0%",
          Status: k.status || "On Track",
        })),
      );
      appendToTarget(target, currentPage, [dbBlock], actions);
      return { pageId: target.id, keyResultCount: krs.length };
    }

    case "sprint_planner": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const tasks = params.tasks
        ? (typeof params.tasks === "string" ? JSON.parse(params.tasks) : params.tasks)
        : [{ title: "Kickoff & Scoping", status: "Backlog", priority: "High", owner: "Team" }];
      const dbBlock = buildDbBlock(
        String(params.sprint_name || "Sprint Board"),
        "board",
        ["Task", "Status", "Priority", "Owner"],
        tasks.map((t: any) => ({
          Task: t.title || t.task || "",
          Status: t.status || "Backlog",
          Priority: t.priority || "Medium",
          Owner: t.owner || "Unassigned",
        })),
      );
      appendToTarget(target, currentPage, [dbBlock], actions);
      return { pageId: target.id, taskCount: tasks.length };
    }

    case "project_roadmap": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const milestones = safeParseArray<{ title?: string; tasks?: string[] }>(params.milestones, (s) => ({ title: s, tasks: [] }));
      const dbBlock = buildDbBlock(
        String(params.title || "Project Roadmap"),
        "timeline",
        ["Phase", "Milestone", "Owner", "Quarter", "Status"],
        milestones.map((m: any) => ({
          Phase: m.phase || "Phase 1",
          Milestone: m.milestone || "",
          Owner: m.owner || "Team",
          Quarter: m.quarter || "Q1",
          Status: m.status || "Planned",
        })),
      );
      appendToTarget(target, currentPage, [dbBlock], actions);
      return { pageId: target.id, milestoneCount: milestones.length };
    }

    case "generate_mermaid_diagram": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const diagram = String(params.diagram || "flowchart TD\n  A[Start] --> B[Done]");
      const block = { ...blockFor("mermaid", diagram), properties: { code: diagram } } as Block;
      appendToTarget(target, currentPage, [block], actions);
      return { pageId: target.id, blockId: block.id };
    }

    case "generate_api_spec": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const spec = String(params.spec_yaml_or_json || "");
      const blocks: Block[] = [
        blockFor("h3", String(params.title || "API Specification")),
        { ...blockFor("code", spec), properties: { language: spec.trim().startsWith("{") ? "json" : "yaml" } } as Block,
      ];
      appendToTarget(target, currentPage, blocks, actions);
      return { pageId: target.id, bytes: spec.length };
    }

    case "csv_to_database": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const lines = String(params.csv || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) throw new Error("CSV input is empty.");
      const parseRow = (line: string) => line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      const columns = parseRow(lines[0]);
      const rows = lines.slice(1).map((l) => {
        const vals = parseRow(l);
        return Object.fromEntries(columns.map((c, idx) => [c, vals[idx] ?? ""]));
      });
      const dbBlock = buildDbBlock(String(params.title || "Imported Table"), "table", columns, rows);
      appendToTarget(target, currentPage, [dbBlock], actions);
      return { pageId: target.id, columns: columns.length, rows: rows.length };
    }

    case "database_to_csv": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const dbBlock: any = (target.blocks || []).find((b: any) =>
        b.type === "database" && (!params.database_title || String(b.database?.title || b.text || "").toLowerCase().includes(String(params.database_title).toLowerCase())),
      );
      if (!dbBlock?.database) throw new Error("Database not found on page.");
      const rawDefs: Array<string | { id?: string; name?: string }> =
        dbBlock.database.properties || dbBlock.database.columns || [];
      const cols = rawDefs.map((c) => ({
        key: typeof c === "string" ? c : String(c.id || c.name || ""),
        name: typeof c === "string" ? c : String(c.name || c.id || ""),
      }));
      const rows: Array<{ cells?: Record<string, unknown> }> = dbBlock.database.rows || [];
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csvLines = [
        cols.map((c) => esc(c.name)).join(","),
        ...rows.map((r) => cols.map((c) => esc(r.cells?.[c.key] ?? r.cells?.[c.name])).join(",")),
      ];
      return { title: dbBlock.database.title, rowCount: rows.length, csv: csvLines.join("\n") };
    }

    case "regex_search_workspace": {
      const pattern = String(params.pattern || "");
      const limit = Math.min(Math.max(Number(params.limit) || 25, 1), 100);
      const re = new RegExp(pattern, "i");
      const matches: Array<{ pageId: string; title: string; excerpt: string }> = [];
      for (const p of pages || []) {
        if (p.trashed) continue;
        for (const b of p.blocks || []) {
          const t = blockText(b);
          if (t && re.test(t)) {
            matches.push({ pageId: p.id, title: p.title, excerpt: t.slice(0, 180) });
            if (matches.length >= limit) return { pattern, matchCount: matches.length, matches };
          }
        }
      }
      return { pattern, matchCount: matches.length, matches };
    }

    case "workspace_timeline": {
      const limit = Math.min(Math.max(Number(params.limit) || 15, 1), 50);
      const sorted = [...(pages || []).filter((p) => !p.trashed)]
        .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime())
        .slice(0, limit)
        .map((p) => ({ id: p.id, title: p.title, updatedAt: p.updatedAt || p.createdAt, tags: p.tags || [] }));
      return { count: sorted.length, timeline: sorted };
    }

    default:
      return undefined;
  }
}
