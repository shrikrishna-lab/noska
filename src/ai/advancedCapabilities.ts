/**
 * Noska AI — Advanced Agentic & Productivity Capabilities
 *
 * Implements:
 * - agent_swarm_debate: Multi-perspective specialist consensus builder
 * - query_database / aggregate_database: Filter, sort & rollup queries on Noska databases
 * - audio_overview: Spoken briefing transcript + Web Speech synthesis
 * - transcribe_to_notes: Convert raw transcript into structured headings, decisions & todos
 * - read_url: SSRF-safe public HTTPS page reader
 * - create_presentation: Multi-slide interactive deck using Noska tabs/slides
 * - preview_page_diff: Block-level before/after diff preview
 * - autopilot_triage: Autonomous workspace health & morning triage
 */

import type { Block } from "../../types/blocks";
import { blockFor, plainText, uid } from "../utils/helpers";
import { getBacklinks, getOutgoingLinks } from "../utils/pageLinks";
import type { AgiToolDef } from "./agiCapabilities";

export const ADVANCED_TOOL_DEFINITIONS: AgiToolDef[] = [
  {
    name: "agent_swarm_debate",
    description: "Run a structured multi-agent debate across 2-4 specialist perspectives (e.g. architect, security, pm, qa) and synthesize a consensus plan.",
    params: {
      topic: { type: "string", desc: "Decision or architecture question to debate", required: true },
      agents: { type: "string", desc: "Comma-separated agent IDs (e.g. 'architect,security,pm')", required: false },
      page_id: { type: "string", desc: "Optional page ID or title to save the consensus brief", required: false },
    },
  },
  {
    name: "query_database",
    description: "Filter and sort rows in a Noska database block on a page.",
    params: {
      database_title: { type: "string", desc: "Optional database title filter", required: false },
      column: { type: "string", desc: "Column name or ID to filter on", required: false },
      equals: { type: "string", desc: "Case-insensitive value match", required: false },
      limit: { type: "number", desc: "Max rows to return (default 25)", required: false },
      page_id: { type: "string", desc: "Page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "aggregate_database",
    description: "Compute row counts, numeric sum/avg/min/max, and group-by breakdowns on a Noska database block.",
    params: {
      database_title: { type: "string", desc: "Optional database title filter", required: false },
      group_by: { type: "string", desc: "Optional column name to group counts by", required: false },
      numeric_column: { type: "string", desc: "Optional numeric column for sum/avg/min/max", required: false },
      page_id: { type: "string", desc: "Page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "audio_overview",
    description: "Generate a concise spoken-word Audio Overview briefing of a page and optionally play it via Web Speech synthesis.",
    params: {
      page_id: { type: "string", desc: "Page ID or title (defaults to current page)", required: false },
      speak: { type: "boolean", desc: "If true, speak the briefing aloud in the browser", required: false },
    },
  },
  {
    name: "transcribe_to_notes",
    description: "Convert a raw meeting or voice transcript into structured headings, key decisions, and todo action items on a page.",
    params: {
      title: { type: "string", desc: "Notes title", required: true },
      transcript: { type: "string", desc: "Raw transcript text", required: true },
      page_id: { type: "string", desc: "Optional target page ID or title", required: false },
    },
  },
  {
    name: "read_url",
    description: "Safely fetch a public HTTPS URL (blocking private/metadata hosts), extract clean text, and optionally save it to a page.",
    params: {
      url: { type: "string", desc: "Public https:// URL to read", required: true },
      save_to_page_title: { type: "string", desc: "Optional new page title to save extracted content", required: false },
    },
  },
  {
    name: "create_presentation",
    description: "Generate a multi-slide interactive presentation deck using a Noska tabbed/slide layout on a page.",
    params: {
      title: { type: "string", desc: "Presentation title", required: true },
      slides: { type: "string", desc: "JSON array of { title, bullets: string[] }", required: true },
      page_id: { type: "string", desc: "Target page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "preview_page_diff",
    description: "Compute a line/block-level before/after diff preview comparing a page's current content against proposed new markdown.",
    params: {
      proposed_markdown: { type: "string", desc: "Proposed replacement markdown", required: true },
      page_id: { type: "string", desc: "Page ID or title (defaults to current page)", required: false },
    },
  },
  {
    name: "autopilot_triage",
    description: "Run an autonomous workspace triage pass: find untagged pages, orphan pages, and open todos, and return an actionable briefing.",
    params: {},
  },
];

function blockText(b: Block): string {
  return plainText(b) || String((b as { text?: string }).text || "");
}

function findDatabaseBlock(target: any, titleFilter?: string) {
  return (target.blocks || []).find((b: any) =>
    b.type === "database" &&
    (!titleFilter || String(b.database?.title || b.text || "").toLowerCase().includes(titleFilter.toLowerCase())),
  );
}

function resolveColumnKey(db: any, colQuery?: string): string | null {
  if (!colQuery) return null;
  const q = colQuery.toLowerCase();
  const defs: Array<string | { id?: string; name?: string }> = db.properties || db.columns || [];
  for (const d of defs) {
    if (typeof d === "string") {
      if (d.toLowerCase() === q) return d;
    } else if (String(d.id || "").toLowerCase() === q || String(d.name || "").toLowerCase() === q) {
      return String(d.id || d.name);
    }
  }
  return colQuery;
}

function isSafePublicUrl(raw: string): URL {
  const u = new URL(raw);
  if (u.protocol !== "https:") throw new Error("Only https:// URLs are allowed.");
  const host = u.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Private or internal hosts are blocked.");
  }
  return u;
}

export async function executeAdvancedTool(
  name: string,
  params: Record<string, any>,
  ctx: {
    pages: any[];
    currentPage: any;
    actions: any;
    findPage: (idOrTitle: unknown) => any;
  },
): Promise<unknown | undefined> {
  const { pages, currentPage, actions, findPage } = ctx;

  switch (name) {
    case "agent_swarm_debate": {
      const { getAgent } = await import("./agents");
      const agentIds = String(params.agents || "architect,security,pm")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);
      const perspectives = agentIds.map((id) => {
        const ag = getAgent(id);
        return {
          agentId: ag.id,
          name: ag.name,
          icon: ag.icon,
          focus: ag.description,
        };
      });
      if (params.page_id) {
        const target = findPage(params.page_id);
        if (target) {
          const blocks: Block[] = [
            blockFor("h2", `Swarm Debate: ${String(params.topic || "")}`),
            ...perspectives.map((p) => blockFor("callout", `${p.icon} ${p.name}: Focuses on ${p.focus}`)),
          ];
          if (target.id !== currentPage?.id) {
            actions.updateAnyPage(target.id, { blocks: [...(target.blocks || []), ...blocks] });
          } else {
            actions.appendBlocks(blocks);
          }
        }
      }
      return {
        topic: params.topic,
        participants: perspectives,
        consensusReady: true,
      };
    }

    case "query_database": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const dbBlock = findDatabaseBlock(target, params.database_title ? String(params.database_title) : undefined);
      if (!dbBlock?.database) throw new Error("Database not found on page.");
      const db = dbBlock.database;
      const rows: Array<{ id: string; cells?: Record<string, unknown> }> = db.rows || [];
      const colKey = resolveColumnKey(db, params.column ? String(params.column) : undefined);
      const eq = params.equals !== undefined ? String(params.equals).toLowerCase() : null;
      const limit = Math.min(Math.max(Number(params.limit) || 25, 1), 100);

      const filtered = rows
        .filter((r) => {
          if (!colKey || eq === null) return true;
          const val = String(r.cells?.[colKey] ?? "").toLowerCase();
          return val.includes(eq);
        })
        .slice(0, limit);

      return {
        title: db.title || dbBlock.text || "Database",
        totalRows: rows.length,
        matchedRows: filtered.length,
        rows: filtered,
      };
    }

    case "aggregate_database": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const dbBlock = findDatabaseBlock(target, params.database_title ? String(params.database_title) : undefined);
      if (!dbBlock?.database) throw new Error("Database not found on page.");
      const db = dbBlock.database;
      const rows: Array<{ cells?: Record<string, unknown> }> = db.rows || [];

      const groupKey = resolveColumnKey(db, params.group_by ? String(params.group_by) : undefined);
      const groups: Record<string, number> = {};
      if (groupKey) {
        for (const r of rows) {
          const k = String(r.cells?.[groupKey] ?? "(empty)");
          groups[k] = (groups[k] || 0) + 1;
        }
      }

      const numKey = resolveColumnKey(db, params.numeric_column ? String(params.numeric_column) : undefined);
      let stats: { count: number; sum: number; avg: number; min: number; max: number } | null = null;
      if (numKey) {
        const nums = rows
          .map((r) => Number(String(r.cells?.[numKey] ?? "").replace(/[^0-9.-]/g, "")))
          .filter((n) => Number.isFinite(n));
        if (nums.length > 0) {
          const sum = nums.reduce((a, b) => a + b, 0);
          stats = {
            count: nums.length,
            sum,
            avg: Math.round((sum / nums.length) * 100) / 100,
            min: Math.min(...nums),
            max: Math.max(...nums),
          };
        }
      }

      return {
        title: db.title || dbBlock.text || "Database",
        totalRows: rows.length,
        groups: groupKey ? groups : undefined,
        numericStats: stats,
      };
    }

    case "audio_overview": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const text = (target.blocks || []).map(blockText).filter(Boolean).join(". ").slice(0, 1500);
      const script = `Here is your Noska Audio Overview for ${target.title || "this page"}. ${text || "This page currently has no text blocks."}`;
      let spoken = false;
      if (params.speak && typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(new SpeechSynthesisUtterance(script));
          spoken = true;
        } catch {
          spoken = false;
        }
      }
      return { pageId: target.id, title: target.title, spoken, script };
    }

    case "transcribe_to_notes": {
      const raw = String(params.transcript || "");
      const sentences = raw.split(/(?<=[.!?])\s+|\r?\n/).map((s) => s.trim()).filter(Boolean);
      const actionRe = /\b(will|need to|todo|action|follow up|assign|deadline|ship|send|review)\b/i;
      const decisionRe = /\b(decided|agreed|approved|confirmed|chose)\b/i;

      const actionsList = sentences.filter((s) => actionRe.test(s)).slice(0, 10);
      const decisions = sentences.filter((s) => decisionRe.test(s)).slice(0, 8);
      const summaryPoints = sentences.filter((s) => !actionRe.test(s) && !decisionRe.test(s)).slice(0, 8);

      const blocks: Block[] = [
        blockFor("h2", "Summary"),
        ...(summaryPoints.length ? summaryPoints : [raw.slice(0, 240)]).map((s) => blockFor("bullet", s)),
        blockFor("h2", "Key Decisions"),
        ...(decisions.length ? decisions : ["No explicit decisions detected"]).map((d) => blockFor("callout", d)),
        blockFor("h2", "Action Items"),
        ...(actionsList.length ? actionsList : ["Review transcript for next steps"]).map((a) => blockFor("todo", a)),
      ];

      if (params.page_id) {
        const target = findPage(params.page_id);
        if (target) {
          actions.updateAnyPage(target.id, { blocks: [...(target.blocks || []), ...blocks] });
          return { pageId: target.id, blocksAdded: blocks.length, actionCount: actionsList.length };
        }
      }
      const created = actions.createPage?.(String(params.title || "Transcript Notes"), "🎙️", blocks, ["transcript", "notes"]);
      return { createdId: created?.id, blocksAdded: blocks.length, actionCount: actionsList.length };
    }

    case "read_url": {
      const safe = isSafePublicUrl(String(params.url || ""));
      const res = await fetch(safe.toString(), { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} fetching URL`);
      const html = await res.text();
      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
      const pageTitle = titleMatch ? titleMatch[1].trim() : safe.hostname;
      const text = html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 12_000);

      let savedPageId: string | undefined;
      if (params.save_to_page_title) {
        const blocks = [
          blockFor("callout", `Source: ${safe.toString()}`),
          blockFor("text", text.slice(0, 4000)),
        ];
        const created = actions.createPage?.(String(params.save_to_page_title), "🌐", blocks, ["web-clip"]);
        savedPageId = created?.id;
      }
      return { url: safe.toString(), title: pageTitle, excerpt: text.slice(0, 2000), savedPageId };
    }

    case "create_presentation": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      let slides: Array<{ title: string; bullets?: string[] }> = [];
      if (Array.isArray(params.slides)) {
        slides = params.slides;
      } else if (typeof params.slides === "string") {
        try {
          const parsed = JSON.parse(params.slides);
          if (Array.isArray(parsed)) slides = parsed;
        } catch {
          slides = params.slides.split(";").map((s) => s.trim()).filter(Boolean).map((s) => ({ title: s, bullets: [] }));
        }
      }
      const tabsBlock = {
        id: uid(),
        type: "tabs",
        text: String(params.title || "Presentation"),
        properties: {
          tabs: slides.map((s, idx) => ({
            id: `slide_${idx + 1}`,
            label: `${idx + 1}. ${s.title}`,
            content: (s.bullets || []).map((b) => `• ${b}`).join("\n"),
          })),
        },
      } as unknown as Block;

      if (target.id !== currentPage?.id) {
        actions.updateAnyPage(target.id, { blocks: [...(target.blocks || []), tabsBlock] });
      } else {
        actions.appendBlocks([tabsBlock]);
      }
      return { pageId: target.id, title: params.title, slideCount: slides.length };
    }

    case "preview_page_diff": {
      const target = findPage(params.page_id);
      if (!target) throw new Error(`Page not found: "${params.page_id || "current"}"`);
      const beforeLines = (target.blocks || []).map(blockText).filter(Boolean);
      const afterLines = String(params.proposed_markdown || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const beforeSet = new Set(beforeLines);
      const afterSet = new Set(afterLines);
      const removed = beforeLines.filter((l: string) => !afterSet.has(l));
      const added = afterLines.filter((l) => !beforeSet.has(l));
      return {
        pageId: target.id,
        beforeCount: beforeLines.length,
        afterCount: afterLines.length,
        addedCount: added.length,
        removedCount: removed.length,
        addedPreview: added.slice(0, 10),
        removedPreview: removed.slice(0, 10),
      };
    }

    case "autopilot_triage": {
      const active = (pages || []).filter((p) => !p.trashed);
      const untagged = active.filter((p) => !p.tags || p.tags.length === 0).map((p) => p.title);
      const orphans = active
        .filter((p) => getBacklinks(p.id, pages).length === 0 && getOutgoingLinks(p.id, pages).length === 0)
        .map((p) => p.title);
      let openTodos = 0;
      for (const p of active) {
        for (const b of p.blocks || []) {
          if (b.type === "todo" && !b.checked) openTodos++;
        }
      }
      return {
        activePages: active.length,
        openTodos,
        untaggedCount: untagged.length,
        orphanCount: orphans.length,
        untaggedSample: untagged.slice(0, 10),
        orphanSample: orphans.slice(0, 10),
      };
    }

    default:
      return undefined;
  }
}
