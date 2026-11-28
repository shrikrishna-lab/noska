/**
 * Deterministic Fast-Path Command Grammar (<10ms parse, offline-capable).
 * Supports English (US/UK/IN) and common Hinglish/Hindi voice phrasings,
 * plus multi-step clause splitting.
 */

import { getFocusStack } from "../../core/actions/focusStack";

export interface ParsedFastAction {
  actionName: string;
  params: Record<string, unknown>;
  /** Raw target query if entity resolution is needed before execution. */
  resolveTarget?: {
    kind: "page" | "agent" | "automation" | "workspace" | "inbox_item";
    query: string;
    paramKey: string;
  };
}

const ORDINALS: Record<string, number> = {
  first: 0, "1st": 0, one: 0, "1": 0, pehla: 0, pehle: 0,
  second: 1, "2nd": 1, two: 1, "2": 1, dusra: 1,
  third: 2, "3rd": 2, three: 2, "3": 2, tisra: 2,
  fourth: 3, "4th": 3, four: 3, "4": 3,
  fifth: 4, "5th": 4, five: 4, "5": 4,
};

const VIEW_ALIASES: Record<string, string> = {
  inbox: "inbox",
  notifications: "inbox",
  notification: "inbox",
  alerts: "inbox",
  home: "home",
  dashboard: "home",
  tasks: "tasks",
  task: "tasks",
  todos: "tasks",
  "my tasks": "tasks",
  library: "library",
  calendar: "calendar",
  agents: "agents",
  agent: "agents",
  automations: "automations",
  automation: "automations",
  "command center": "commandCenter",
  daily: "daily",
  marketplace: "marketplace",
  support: "support",
  chats: "chats",
  meetings: "meetings",
  shared: "shared",
};

function cleanSpoken(raw: string): string {
  return raw
    .replace(/^(?:(?:hey\s+noska|ok\s+noska|noska|please|can\s+you|could\s+you|kindly)\s+)+/i, "")
    .replace(/[.!?]+$/g, "")
    .trim();
}

export function splitMultiStepUtterance(raw: string): string[] {
  const cleaned = cleanSpoken(raw);
  if (!cleaned) return [];
  return cleaned
    .split(
      /\s*(?:,\s*(?:and\s+)?then\s+|\s+and\s+then\s+|\s+then\s+|,\s*(?:and\s+)?(?=(?:open|go|reply|send|create|add|mark|move|undo|stop|run|ask|search)\b))\s*/i,
    )
    .map((p) => p.replace(/^and\s+/i, "").trim())
    .filter(Boolean);
}

export function parseFastCommand(rawText: string): ParsedFastAction | null {
  const text = cleanSpoken(rawText);
  if (!text) return null;
  const lower = text.toLowerCase();
  const focus = getFocusStack();

  // 1. Active Confirmation Gate
  if (focus.pendingConfirmation) {
    if (/^(?:confirm|yes|yeah|yep|do it|go ahead|send it|ok|okay|haan|haanji|karo|bhej do)$/i.test(lower)) {
      return { actionName: "system.confirm_pending", params: { confirmed: true } };
    }
    if (/^(?:cancel|no|nope|stop|abort|never mind|nahi|mat karo|ruko)$/i.test(lower)) {
      return { actionName: "system.cancel_pending", params: {} };
    }
  }

  // 2. Active Disambiguation Gate
  if (focus.pendingDisambiguation) {
    const ordMatch = lower.match(/\b(first|1st|one|1|second|2nd|two|2|third|3rd|three|3)\b/);
    if (ordMatch && ORDINALS[ordMatch[1]] !== undefined) {
      return {
        actionName: "system.resolve_disambiguation",
        params: { index: ORDINALS[ordMatch[1]] },
      };
    }
    if (/^(?:cancel|no|never mind|nahi)$/i.test(lower)) {
      return { actionName: "system.cancel_pending", params: {} };
    }
    return {
      actionName: "system.resolve_disambiguation",
      params: { query: text },
    };
  }

  // 3. Active Dictation Mode (Inbox reply / Comment)
  if (focus.pendingDictation) {
    if (/^(?:send|send it|send reply|submit|bhej do|send karo)$/i.test(lower)) {
      return { actionName: "inbox.reply_send", params: {} };
    }
    if (/^(?:read it back|read back|read|preview|kya likha)$/i.test(lower)) {
      return { actionName: "inbox.reply_preview", params: {} };
    }
    if (/^(?:clear|reset|start over|erase)$/i.test(lower)) {
      return { actionName: "inbox.reply_clear", params: {} };
    }
    if (/^(?:cancel|abort|never mind|close reply|band karo)$/i.test(lower)) {
      return { actionName: "system.cancel_pending", params: {} };
    }
    // Otherwise dictate into buffer!
    return { actionName: "inbox.reply_dictate_append", params: { text } };
  }

  // 4. Help
  if (/^(?:what can i say|help|voice help|commands|list commands)$/i.test(lower)) {
    return { actionName: "system.help", params: {} };
  }

  // 5. Undo / Redo
  if (/^(?:undo|undo that|undo last|undo karo|wapas)$/i.test(lower)) {
    return { actionName: "system.undo", params: {} };
  }
  if (/^(?:redo|redo that)$/i.test(lower)) {
    return { actionName: "system.redo", params: {} };
  }

  // 6. Back / Forward / Next / Previous
  if (/^(?:go back|back|previous page|wapas jao|piche jao)$/i.test(lower)) {
    return { actionName: "nav.go_back", params: {} };
  }
  if (/^(?:go forward|forward)$/i.test(lower)) {
    return { actionName: "nav.go_forward", params: {} };
  }
  if (/^(?:next|next one|open next|agla|next item)$/i.test(lower)) {
    return { actionName: "nav.next_item", params: {} };
  }
  if (/^(?:previous|prev|previous one|open previous|pichla)$/i.test(lower)) {
    return { actionName: "nav.prev_item", params: {} };
  }

  // 7. Ordinal item open ("open the first one", "open first", "first wala open karo")
  const ordOpenMatch =
    lower.match(/^(?:open|select|show|read)\s+(?:the\s+)?(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th)(?:\s+(?:one|item|message|notification|page))?$/) ||
    lower.match(/^(first|1st|second|2nd|third|3rd)\s+(?:wala\s+)?(?:open|kholo)(?:\s+karo)?$/);
  if (ordOpenMatch && ORDINALS[ordOpenMatch[1]] !== undefined) {
    return {
      actionName: "inbox.open_item",
      params: { index: ORDINALS[ordOpenMatch[1]] },
    };
  }

  // 8. Reply ("reply", "reply to the first message saying ...", "reply saying ...")
  const replyOrdSayingMatch = text.match(
    /^reply\s+(?:to\s+)?(?:the\s+)?(first|1st|second|2nd|third|3rd)\s+(?:one|message|notification|item)?\s*(?:saying|that|:)?\s*(.+)$/i,
  );
  if (replyOrdSayingMatch && ORDINALS[replyOrdSayingMatch[1].toLowerCase()] !== undefined) {
    return {
      actionName: "inbox.reply_to_index",
      params: {
        index: ORDINALS[replyOrdSayingMatch[1].toLowerCase()],
        body: replyOrdSayingMatch[2].trim(),
      },
    };
  }
  const replySayingMatch = text.match(/^reply\s+(?:saying|that|:)\s+(.+)$/i);
  if (replySayingMatch) {
    return {
      actionName: "inbox.reply_start",
      params: { initialBody: replySayingMatch[1].trim() },
    };
  }
  if (/^(?:reply|reply to this|reply to it|iska reply|jawab do)$/i.test(lower)) {
    return { actionName: "inbox.reply_start", params: {} };
  }
  if (/^(?:send|send it|send reply|bhej do)$/i.test(lower)) {
    return { actionName: "inbox.reply_send", params: {} };
  }

  // 9. Inbox actions
  if (/^(?:mark (?:it )?read|mark as read)$/i.test(lower)) {
    return { actionName: "inbox.mark_read", params: {} };
  }
  if (/^(?:archive|archive (?:it|this))$/i.test(lower)) {
    return { actionName: "inbox.archive_item", params: {} };
  }

  // 10. Open View / Settings / Page
  if (/^(?:open\s+)?settings(?:\s+kholo)?$/i.test(lower)) {
    return { actionName: "system.open_settings", params: {} };
  }
  const viewMatch =
    lower.match(/^(?:open|go to|show|switch to|navigate to)\s+(?:the\s+)?(.+)$/) ||
    lower.match(/^(.+?)\s+(?:kholo|dikhao)$/);
  if (viewMatch) {
    const target = viewMatch[1].trim();
    if (VIEW_ALIASES[target]) {
      return { actionName: "nav.open_view", params: { view: VIEW_ALIASES[target] } };
    }
    return {
      actionName: "nav.open_page",
      params: {},
      resolveTarget: { kind: "page", query: viewMatch[1].trim(), paramKey: "pageId" },
    };
  }

  // 11. Create Page
  const createPageMatch = text.match(
    /^(?:create|new|make)\s+(?:a\s+)?page\s+(?:called|named|titled)\s+(.+)$/i,
  );
  if (createPageMatch) {
    return {
      actionName: "page.create",
      params: { title: createPageMatch[1].trim() },
    };
  }

  // 12. Tasks ("add a task buy milk to today", "mark it done")
  const addTaskMatch = text.match(
    /^(?:add|create)\s+(?:a\s+)?(?:task|todo|to-do)\s+(.+?)(?:\s+to\s+today|\s+for\s+today)?$/i,
  );
  if (addTaskMatch) {
    return {
      actionName: "tasks.add",
      params: { title: addTaskMatch[1].trim(), due: /\btoday\b/i.test(text) ? "today" : undefined },
    };
  }
  if (/^(?:mark it done|mark done|complete it|check it off|done karo)$/i.test(lower)) {
    return { actionName: "tasks.mark_done", params: {} };
  }

  // 13. Move Page ("move this to Projects")
  const moveMatch = text.match(/^move\s+(?:this|this page|it)\s+to\s+(.+)$/i);
  if (moveMatch) {
    return {
      actionName: "page.move_to_parent",
      params: {},
      resolveTarget: { kind: "page", query: moveMatch[1].trim(), paramKey: "parentId" },
    };
  }

  // 14. Search ("search for invoices")
  const searchMatch = text.match(/^(?:search(?:\s+for)?|find)\s+(.+)$/i);
  if (searchMatch) {
    return {
      actionName: "search.global",
      params: { query: searchMatch[1].trim() },
    };
  }

  // 15. Agent Control
  if (/^(?:stop|cancel|abort|halt)\s+(?:the\s+)?(?:agent|automation|run)(?:\s+roko)?$/i.test(lower) || /^(?:agent roko)$/i.test(lower)) {
    return { actionName: "agent.stop", params: {} };
  }
  if (/^(?:approve|approve it|yes approve|approve karo)$/i.test(lower)) {
    return { actionName: "agent.approve", params: { approved: true } };
  }
  if (/^(?:reject|decline|deny|reject it|reject karo)$/i.test(lower)) {
    return { actionName: "agent.reject", params: { approved: false } };
  }
  const statusMatch = lower.match(/^(?:what did (?:the )?(.+?)\s+do|what is (?:the )?(.+?)\s+doing|agent status)$/);
  if (statusMatch) {
    const agentQuery = (statusMatch[1] || statusMatch[2] || "").trim();
    if (agentQuery && agentQuery !== "agent") {
      return {
        actionName: "agent.status",
        params: {},
        resolveTarget: { kind: "agent", query: agentQuery, paramKey: "agentId" },
      };
    }
    return { actionName: "agent.status", params: {} };
  }

  const askAgentMatch = text.match(
    /^(?:ask|tell)\s+(?:the\s+)?(.+?)\s+agent\s+to\s+(.+)$/i,
  );
  if (askAgentMatch) {
    return {
      actionName: "agent.run",
      params: { prompt: askAgentMatch[2].trim() },
      resolveTarget: { kind: "agent", query: askAgentMatch[1].trim(), paramKey: "agentId" },
    };
  }

  const runAutomationMatch = text.match(
    /^run\s+(?:my\s+|the\s+)?(.+?)(?:\s+automation)?$/i,
  );
  if (runAutomationMatch) {
    return {
      actionName: "agent.run_automation",
      params: {},
      resolveTarget: { kind: "automation", query: runAutomationMatch[1].trim(), paramKey: "automationId" },
    };
  }

  return null;
}
