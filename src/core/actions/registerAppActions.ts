/**
 * Registers all user-facing Noska actions into the unified ActionRegistry.
 * Voice, UI, Shortcuts, and Agents all execute through these definitions.
 */

import { actionRegistry } from "./ActionRegistry";
import {
  appendDictation,
  clearDictation,
  clearPendingConfirmation,
  clearPendingDisambiguation,
  getFocusStack,
  moveListFocus,
  setDictationBuffer,
  setOpenItem,
  startDictation,
} from "./focusStack";
import { notificationStore } from "../../features/notifications/api";
import { parseNotificationTarget, requestNotificationOpen } from "../../features/notifications/navigation";
import { addComment } from "../../features/collab/comments";
import { fetchAgents } from "../../features/agents/agentStore";
import { fetchAutomations } from "../../features/automations/automationStore";
import { agentRuntime } from "../../ai/runtime/AgentRuntime";
import { listRuns } from "../../ai/runtime/runStore";
import { getPendingApprovals, respondToApproval } from "../../ai/runtime/approvals";
import { launchAutomationManually } from "../../intelligence/triggerService";
import { supabase } from "../../lib/supabase";

export interface AppActionBridge {
  openView: (view: string) => void;
  openPage: (pageId: string) => void;
  goBack: () => void;
  goForward: () => void;
  createPage: (title: string) => string | null;
  movePage: (pageId: string, parentId: string | null) => void;
  addTask: (title: string, due?: string) => string | null;
  markActiveTaskDone: () => boolean;
  searchGlobal: (query: string) => void;
  undo: () => boolean;
  redo: () => boolean;
  openSettings: (tab?: string) => void;
  getUserName: () => string;
  getAgentContext: () => unknown;
  openHelp?: () => void;
}

let bridgeRef: AppActionBridge | null = null;
let registered = false;

export function setAppActionBridge(bridge: AppActionBridge): void {
  bridgeRef = bridge;
  if (!registered) {
    registered = true;
    registerCoreActions();
  }
}

function getBridge(): AppActionBridge {
  if (!bridgeRef) {
    throw new Error("AppActionBridge not initialized.");
  }
  return bridgeRef;
}

export function registerCoreActions(): void {
  actionRegistry.registerMany([
    /* ─── Navigation ─── */
    {
      name: "nav.open_view",
      category: "navigation",
      description: "Open a workspace view such as inbox, tasks, home, agents, or library.",
      examples: ["Open inbox", "Go to tasks", "Open agents"],
      parameters: {
        view: { type: "string", required: true, description: "Target view key (e.g. inbox, tasks, home)." },
      },
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ view }: { view: string }) {
        getBridge().openView(view);
        return { ok: true, status: "executed", message: `Opened ${view}.` };
      },
    },
    {
      name: "nav.open_page",
      category: "navigation",
      description: "Open a page by ID.",
      examples: ["Open Weekly Review"],
      parameters: {
        pageId: { type: "string", required: true, description: "Target page UUID." },
      },
      requiredScopes: ["pages:read"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ pageId }: { pageId: string }) {
        getBridge().openPage(pageId);
        return { ok: true, status: "executed", message: "Opened page." };
      },
    },
    {
      name: "nav.go_back",
      category: "navigation",
      description: "Navigate back to the previous page.",
      examples: ["Go back"],
      parameters: {},
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        getBridge().goBack();
        return { ok: true, status: "executed", message: "Went back." };
      },
    },
    {
      name: "nav.go_forward",
      category: "navigation",
      description: "Navigate forward to the next page.",
      examples: ["Go forward"],
      parameters: {},
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        getBridge().goForward();
        return { ok: true, status: "executed", message: "Went forward." };
      },
    },
    {
      name: "nav.next_item",
      category: "navigation",
      description: "Select or open the next item in the current list context.",
      examples: ["Next", "Next one"],
      parameters: {},
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute(_p, ctx) {
        const moved = moveListFocus(1);
        if (!moved) {
          getBridge().goForward();
          return { ok: true, status: "executed", message: "Moved to next." };
        }
        const focus = getFocusStack();
        if (focus.listContext?.kind === "inbox") {
          return actionRegistry.execute("inbox.open_item", { index: moved.index }, ctx);
        }
        if (focus.listContext?.kind === "pages") {
          getBridge().openPage(moved.id);
        }
        return { ok: true, status: "executed", message: `Opened item ${moved.index + 1}.` };
      },
    },
    {
      name: "nav.prev_item",
      category: "navigation",
      description: "Select or open the previous item in the current list context.",
      examples: ["Previous", "Previous one"],
      parameters: {},
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute(_p, ctx) {
        const moved = moveListFocus(-1);
        if (!moved) {
          getBridge().goBack();
          return { ok: true, status: "executed", message: "Moved to previous." };
        }
        const focus = getFocusStack();
        if (focus.listContext?.kind === "inbox") {
          return actionRegistry.execute("inbox.open_item", { index: moved.index }, ctx);
        }
        if (focus.listContext?.kind === "pages") {
          getBridge().openPage(moved.id);
        }
        return { ok: true, status: "executed", message: `Opened item ${moved.index + 1}.` };
      },
    },

    /* ─── Inbox & Reply Flow ─── */
    {
      name: "inbox.open_item",
      category: "inbox",
      description: "Open an inbox notification by 0-based index.",
      examples: ["Open the first one", "Open second notification"],
      parameters: {
        index: { type: "number", required: true, description: "0-based index in the inbox list." },
      },
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ index }: { index: number }) {
        const focus = getFocusStack();
        const notifs = notificationStore.getSnapshot().notifications.filter((n) => !n.is_archived);
        const targetId =
          focus.listContext?.kind === "inbox" && focus.listContext.orderedIds[index]
            ? focus.listContext.orderedIds[index]
            : notifs[index]?.id;

        if (!targetId) {
          return { ok: false, status: "error", message: `No inbox item found at position ${index + 1}.` };
        }

        const notif = notifs.find((n) => n.id === targetId);
        const parsed = notif ? parseNotificationTarget(notif) : { pageId: undefined, commentId: undefined, blockId: undefined };

        setOpenItem({
          kind: "notification",
          id: targetId,
          title: notif?.title || "Notification",
          pageId: parsed.pageId,
          commentId: parsed.commentId,
          blockId: parsed.blockId,
          authorName: (notif?.metadata?.actor_name as string | undefined) || notif?.title || "Sender",
          canReply: Boolean(parsed.pageId),
        });

        requestNotificationOpen(targetId);

        const summary = notif ? `${notif.title}${notif.body ? `: ${notif.body.slice(0, 80)}` : ""}` : `item ${index + 1}`;
        return {
          ok: true,
          status: "executed",
          data: { id: targetId, pageId: parsed.pageId, commentId: parsed.commentId },
          message: `Opened ${summary}`,
        };
      },
    },
    {
      name: "inbox.reply_start",
      category: "inbox",
      description: "Start replying to the currently open inbox item or comment thread.",
      examples: ["Reply", "Reply saying I'll join at 5"],
      parameters: {
        initialBody: { type: "string", required: false, description: "Optional initial dictated reply text." },
      },
      requiredScopes: ["pages:read"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ initialBody }: { initialBody?: string }) {
        const focus = getFocusStack();
        const item = focus.openItem;
        const pageId = item?.pageId ?? focus.screen.pageId ?? undefined;
        if (!pageId) {
          return {
            ok: false,
            status: "error",
            message: "Open an inbox notification or page first before replying.",
          };
        }
        startDictation({
          targetKind: "inbox_reply",
          targetRef: {
            pageId,
            parentCommentId: item?.commentId,
            blockId: item?.blockId,
            notificationId: item?.id,
            recipientLabel: item?.authorName || item?.title || "thread",
          },
          buffer: initialBody?.trim() || "",
          mode: "dictating",
        });
        const label = item?.authorName || item?.title || "this item";
        return {
          ok: true,
          status: "executed",
          message: initialBody?.trim()
            ? `Drafted reply to ${label}: "${initialBody.trim()}". Say "send it" when ready.`
            : `Replying to ${label}. Dictate your message, then say "send it".`,
        };
      },
    },
    {
      name: "inbox.reply_to_index",
      category: "inbox",
      description: "Open an inbox item by index and draft a reply body.",
      examples: ["Reply to the first message saying I'll join at 5"],
      parameters: {
        index: { type: "number", required: true, description: "0-based inbox item index." },
        body: { type: "string", required: true, description: "Reply text." },
      },
      requiredScopes: ["pages:read"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ index, body }: { index: number; body: string }, ctx) {
        const opened = await actionRegistry.execute("inbox.open_item", { index }, ctx);
        if (!opened.ok) return opened;
        return actionRegistry.execute("inbox.reply_start", { initialBody: body }, ctx);
      },
    },
    {
      name: "inbox.reply_dictate_append",
      category: "inbox",
      description: "Append dictated text to the active reply draft.",
      parameters: {
        text: { type: "string", required: true, description: "Spoken reply content." },
      },
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ text }: { text: string }) {
        const next = appendDictation(text);
        return { ok: true, status: "executed", data: { buffer: next }, message: `Draft: "${next}"` };
      },
    },
    {
      name: "inbox.reply_preview",
      category: "inbox",
      description: "Read back the current dictated reply draft.",
      parameters: {},
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        const draft = getFocusStack().pendingDictation?.buffer;
        return {
          ok: true,
          status: "executed",
          message: draft ? `Your reply says: "${draft}". Say "send it" to send.` : "Your reply draft is empty.",
        };
      },
    },
    {
      name: "inbox.reply_clear",
      category: "inbox",
      description: "Clear the current reply draft.",
      parameters: {},
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        setDictationBuffer("", "dictating");
        return { ok: true, status: "executed", message: "Cleared reply draft." };
      },
    },
    {
      name: "inbox.reply_send",
      category: "inbox",
      description: "Send the active reply draft (requires explicit confirmation).",
      examples: ["Send it"],
      parameters: {},
      requiredScopes: ["pages:write"],
      riskTier: "tier2_destructive_outbound",
      confirmPolicy: "explicit_spoken_confirm",
      minConfidence: 0.8,
      availableOn: "*",
      supportsUndo: false,
      confirmPrompt() {
        const dict = getFocusStack().pendingDictation;
        const who = dict?.targetRef.recipientLabel || "this thread";
        const body = dict?.buffer?.trim() || "(empty)";
        return `Send reply to ${who}: "${body}"? Say confirm or cancel.`;
      },
      async execute(_p, ctx) {
        const dict = getFocusStack().pendingDictation;
        if (!dict || !dict.buffer.trim()) {
          return { ok: false, status: "error", message: "No reply text to send." };
        }
        if (!ctx.userId) {
          return { ok: false, status: "denied", message: "Sign in to send replies." };
        }
        const userName = getBridge().getUserName();
        const created = await addComment(
          dict.targetRef.pageId,
          ctx.userId,
          userName,
          dict.buffer.trim(),
          dict.targetRef.blockId,
          dict.targetRef.parentCommentId,
        );
        if (!created) {
          return {
            ok: false,
            status: "denied",
            message: "Unable to send reply — check page permissions.",
          };
        }
        clearDictation();
        return { ok: true, status: "executed", data: created, message: "Reply sent." };
      },
    },
    {
      name: "inbox.mark_read",
      category: "inbox",
      description: "Mark the open inbox notification as read.",
      parameters: {},
      requiredScopes: ["ui:nav"],
      riskTier: "tier1_reversible",
      confirmPolicy: "toast_with_undo",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        const item = getFocusStack().openItem;
        if (!item || item.kind !== "notification") {
          return { ok: false, status: "error", message: "No open notification." };
        }
        await notificationStore.mark({ ids: [item.id], read: true });
        return { ok: true, status: "executed", message: "Marked as read." };
      },
    },
    {
      name: "inbox.archive_item",
      category: "inbox",
      description: "Archive the open inbox notification.",
      parameters: {},
      requiredScopes: ["ui:nav"],
      riskTier: "tier1_reversible",
      confirmPolicy: "toast_with_undo",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        const item = getFocusStack().openItem;
        if (!item || item.kind !== "notification") {
          return { ok: false, status: "error", message: "No open notification." };
        }
        await notificationStore.mark({ ids: [item.id], archived: true });
        return { ok: true, status: "executed", message: "Archived notification." };
      },
    },

    /* ─── Pages, Tasks & Search ─── */
    {
      name: "page.create",
      category: "pages",
      description: "Create a new page with a given title.",
      examples: ["Create a page called weekly review"],
      parameters: {
        title: { type: "string", required: true, description: "New page title." },
      },
      requiredScopes: ["pages:write"],
      riskTier: "tier1_reversible",
      confirmPolicy: "toast_with_undo",
      availableOn: "*",
      supportsUndo: true,
      async execute({ title }: { title: string }) {
        const id = getBridge().createPage(title);
        return { ok: true, status: "executed", data: { id, title }, message: `Created page "${title}".` };
      },
      async undo() {
        getBridge().undo();
      },
    },
    {
      name: "page.move_to_parent",
      category: "pages",
      description: "Move the current page under another page.",
      examples: ["Move this to Projects"],
      parameters: {
        parentId: { type: "string", required: true, description: "Destination parent page UUID." },
      },
      requiredScopes: ["pages:write"],
      riskTier: "tier1_reversible",
      confirmPolicy: "toast_with_undo",
      availableOn: "*",
      supportsUndo: true,
      async execute({ parentId }: { parentId: string }) {
        const pageId = getFocusStack().screen.pageId;
        if (!pageId) return { ok: false, status: "error", message: "No active page to move." };
        getBridge().movePage(pageId, parentId);
        return { ok: true, status: "executed", message: "Moved page." };
      },
      async undo() {
        getBridge().undo();
      },
    },
    {
      name: "tasks.add",
      category: "tasks",
      description: "Add a new task or todo item.",
      examples: ["Add a task buy milk to today"],
      parameters: {
        title: { type: "string", required: true, description: "Task description." },
        due: { type: "string", required: false, description: "Optional due label like 'today'." },
      },
      requiredScopes: ["tasks:write"],
      riskTier: "tier1_reversible",
      confirmPolicy: "toast_with_undo",
      availableOn: "*",
      supportsUndo: true,
      async execute({ title, due }: { title: string; due?: string }) {
        const id = getBridge().addTask(title, due);
        return { ok: true, status: "executed", data: { id }, message: `Added task "${title}".` };
      },
      async undo() {
        getBridge().undo();
      },
    },
    {
      name: "tasks.mark_done",
      category: "tasks",
      description: "Mark the current or focused task as done.",
      examples: ["Mark it done"],
      parameters: {},
      requiredScopes: ["tasks:write"],
      riskTier: "tier1_reversible",
      confirmPolicy: "toast_with_undo",
      availableOn: "*",
      supportsUndo: true,
      async execute() {
        const ok = getBridge().markActiveTaskDone();
        return ok
          ? { ok: true, status: "executed", message: "Marked task done." }
          : { ok: false, status: "error", message: "No active task selected to mark done." };
      },
      async undo() {
        getBridge().undo();
      },
    },
    {
      name: "search.global",
      category: "search",
      description: "Search across pages, blocks, and tasks.",
      examples: ["Search for invoices"],
      parameters: {
        query: { type: "string", required: true, description: "Search query." },
      },
      requiredScopes: ["search:read"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ query }: { query: string }) {
        getBridge().searchGlobal(query);
        return { ok: true, status: "executed", message: `Searching for "${query}".` };
      },
    },

    /* ─── Agent Control ─── */
    {
      name: "agent.run",
      category: "agents",
      description: "Run an AI agent with a spoken instruction.",
      examples: ["Ask the research agent to summarize this page"],
      parameters: {
        agentId: { type: "string", required: true, description: "Agent ID." },
        prompt: { type: "string", required: true, description: "Task prompt for the agent." },
      },
      requiredScopes: ["agents:run"],
      riskTier: "tier1_reversible",
      confirmPolicy: "toast_with_undo",
      availableOn: "*",
      supportsUndo: false,
      async execute({ agentId, prompt }: { agentId: string; prompt: string }) {
        const agents = await fetchAgents();
        const agent = agents.find((a) => a.id === agentId);
        if (!agent) return { ok: false, status: "error", message: "Agent not found." };
        void agentRuntime.execute({
          sourceKind: "agent",
          sourceId: agent.id,
          trigger: "manual",
          goal: prompt,
          instructions: agent.instructions,
          permissions: agent.permissions,
          memoryMode: agent.memoryMode,
          modelClassOverride: agent.modelClass,
          preferredProvider: agent.preferredProvider,
          preferredModel: agent.preferredModel,
          getContext: () => getBridge().getAgentContext() as any,
        });
        return { ok: true, status: "executed", message: `Started ${agent.name}.` };
      },
    },
    {
      name: "agent.run_automation",
      category: "agents",
      description: "Run a saved automation by ID.",
      examples: ["Run my daily standup automation"],
      parameters: {
        automationId: { type: "string", required: true, description: "Automation ID." },
      },
      requiredScopes: ["automations:run"],
      riskTier: "tier1_reversible",
      confirmPolicy: "toast_with_undo",
      availableOn: "*",
      supportsUndo: false,
      async execute({ automationId }: { automationId: string }) {
        const automations = await fetchAutomations();
        const auto = automations.find((a) => a.id === automationId);
        if (!auto) return { ok: false, status: "error", message: "Automation not found." };
        await launchAutomationManually(auto);
        return { ok: true, status: "executed", message: `Running ${auto.name}.` };
      },
    },
    {
      name: "agent.status",
      category: "agents",
      description: "Report what an agent is currently doing or what it last did.",
      examples: ["What did the agent do?"],
      parameters: {
        agentId: { type: "string", required: false, description: "Optional agent ID filter." },
      },
      requiredScopes: ["agents:read"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ agentId }: { agentId?: string }) {
        const runs = listRuns(20).filter((r) => (!agentId ? true : r.sourceId === agentId));
        const latest = runs[0];
        if (!latest) {
          return { ok: true, status: "executed", message: "No recent agent runs found." };
        }
        const summary = latest.summary ? ` — ${latest.summary.slice(0, 120)}` : "";
        return {
          ok: true,
          status: "executed",
          data: latest,
          message: `${latest.sourceId} is ${latest.status}${summary}`,
        };
      },
    },
    {
      name: "agent.stop",
      category: "agents",
      description: "Stop the currently running agent or automation.",
      examples: ["Stop the agent"],
      parameters: {},
      requiredScopes: ["agents:run"],
      riskTier: "tier1_reversible",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        const active = listRuns(20).filter((r) => r.status === "running" || r.status === "queued");
        if (active.length === 0) {
          return { ok: true, status: "executed", message: "No active agent run to stop." };
        }
        for (const r of active) {
          agentRuntime.abort(r.id);
          void supabase
            .from("agent_runs" as any)
            .update({ status: "cancelled" })
            .eq("id", r.id);
        }
        return { ok: true, status: "executed", message: `Stopped ${active[0].sourceId}.` };
      },
    },
    {
      name: "agent.approve",
      category: "agents",
      description: "Approve a pending agent tool request.",
      examples: ["Approve"],
      parameters: {},
      requiredScopes: ["agents:run"],
      riskTier: "tier2_destructive_outbound",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        const pending = getPendingApprovals();
        if (pending.length === 0) {
          return { ok: false, status: "error", message: "No pending agent approval." };
        }
        respondToApproval(pending[0].id, true);
        return { ok: true, status: "executed", message: `Approved ${pending[0].action}.` };
      },
    },
    {
      name: "agent.reject",
      category: "agents",
      description: "Reject a pending agent tool request.",
      examples: ["Reject"],
      parameters: {},
      requiredScopes: ["agents:run"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        const pending = getPendingApprovals();
        if (pending.length === 0) {
          return { ok: false, status: "error", message: "No pending agent approval." };
        }
        respondToApproval(pending[0].id, false);
        return { ok: true, status: "executed", message: `Rejected ${pending[0].action}.` };
      },
    },

    /* ─── System & Dialogue Control ─── */
    {
      name: "system.confirm_pending",
      category: "system",
      description: "Confirm the pending Tier 2 voice action.",
      parameters: {},
      requiredScopes: [],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute(_p, ctx) {
        const pending = getFocusStack().pendingConfirmation;
        if (!pending) return { ok: false, status: "error", message: "Nothing pending to confirm." };
        clearPendingConfirmation();
        return actionRegistry.execute(pending.actionName, pending.params, { ...ctx, confirmed: true });
      },
    },
    {
      name: "system.cancel_pending",
      category: "system",
      description: "Cancel the current confirmation, disambiguation, or reply draft.",
      parameters: {},
      requiredScopes: [],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        clearPendingConfirmation();
        clearPendingDisambiguation();
        clearDictation();
        return { ok: true, status: "executed", message: "Cancelled." };
      },
    },
    {
      name: "system.resolve_disambiguation",
      category: "system",
      description: "Pick one of the disambiguation candidates by index or name.",
      parameters: {
        index: { type: "number", required: false, description: "0-based candidate index." },
        query: { type: "string", required: false, description: "Spoken candidate name." },
      },
      requiredScopes: [],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ index, query }: { index?: number; query?: string }, ctx) {
        const pending = getFocusStack().pendingDisambiguation;
        if (!pending) return { ok: false, status: "error", message: "Nothing to disambiguate." };
        const chosen =
          typeof index === "number"
            ? pending.candidates[index]
            : pending.candidates.find((c) => c.label.toLowerCase().includes((query || "").toLowerCase()));
        if (!chosen) {
          return { ok: false, status: "error", message: "Please pick one of the listed options." };
        }
        clearPendingDisambiguation();
        return actionRegistry.execute(
          pending.actionName,
          { ...pending.baseParams, [pending.paramKey]: chosen.id },
          ctx,
        );
      },
    },
    {
      name: "system.undo",
      category: "system",
      description: "Undo the last reversible action.",
      examples: ["Undo that"],
      parameters: {},
      requiredScopes: ["pages:write"],
      riskTier: "tier1_reversible",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        const last = getFocusStack().lastAction;
        if (last?.undoToken) {
          await last.undoToken.undo();
          return { ok: true, status: "executed", message: `Undid ${last.undoToken.label}.` };
        }
        const ok = getBridge().undo();
        return ok
          ? { ok: true, status: "executed", message: "Undid last change." }
          : { ok: false, status: "error", message: "Nothing to undo." };
      },
    },
    {
      name: "system.redo",
      category: "system",
      description: "Redo the last undone action.",
      parameters: {},
      requiredScopes: ["pages:write"],
      riskTier: "tier1_reversible",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        const ok = getBridge().redo();
        return ok
          ? { ok: true, status: "executed", message: "Redid change." }
          : { ok: false, status: "error", message: "Nothing to redo." };
      },
    },
    {
      name: "system.open_settings",
      category: "system",
      description: "Open the Settings modal.",
      parameters: {
        tab: { type: "string", required: false, description: "Optional settings tab." },
      },
      requiredScopes: ["ui:nav"],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute({ tab }: { tab?: string }) {
        getBridge().openSettings(tab);
        return { ok: true, status: "executed", message: "Opened Settings." };
      },
    },
    {
      name: "system.help",
      category: "system",
      description: "Show available voice commands.",
      examples: ["What can I say?"],
      parameters: {},
      requiredScopes: [],
      riskTier: "tier0_read_nav",
      confirmPolicy: "none",
      availableOn: "*",
      supportsUndo: false,
      async execute() {
        getBridge().openHelp?.();
        return {
          ok: true,
          status: "executed",
          message:
            'Try: "Open inbox", "Open the first one", "Reply", "Send it", "Create a page called weekly review", "Ask the research agent to summarize this page", or "Undo that".',
        };
      },
    },
  ]);
}
