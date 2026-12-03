/**
 * Real Noska Page & Task persistence for Meeting Notes (Wispr Notetaker + Live Capture).
 *
 * Saves meetings as real rows in `public.pages` via `savePage` so they appear in
 * Thought Graph, Infinite Canvas, Search, and Real-time Sync — never a silo.
 * Saving the same meeting twice is idempotent via deterministic page IDs.
 */
import { supabase } from "../../lib/supabase";
import { savePage, type PageInput } from "../../lib/supabaseService";

export interface MeetingPageActionItem {
  id?: string;
  text: string;
  assignee?: string;
  dueDate?: string;
  done?: boolean;
}

export interface SaveMeetingAsPageInput {
  meetingId: string;
  wisprMeetingId?: string;
  title: string;
  startTime?: string;
  durationMinutes?: number;
  attendees?: string[];
  summary?: string;
  notes?: string;
  transcriptText?: string;
  actionItems?: MeetingPageActionItem[];
  recordingUrl?: string;
  workspaceId?: string | null;
}

export function deterministicMeetingPageId(input: {
  meetingId: string;
  wisprMeetingId?: string;
}): string {
  const raw = input.wisprMeetingId
    ? `wispr-mtg-${input.wisprMeetingId}`
    : `noska-mtg-${input.meetingId}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function makeBlockId(prefix: string, idx: number): string {
  return `${prefix}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

export function buildMeetingPageBlocks(input: SaveMeetingAsPageInput) {
  const blocks: Array<Record<string, unknown>> = [];
  let idx = 0;

  const metaParts: string[] = [];
  if (input.startTime) {
    const d = new Date(input.startTime);
    if (!Number.isNaN(d.getTime())) {
      metaParts.push(`Date: ${d.toLocaleString()}`);
    }
  }
  if (input.durationMinutes) metaParts.push(`Duration: ${input.durationMinutes} mins`);
  if (input.attendees && input.attendees.length > 0) {
    metaParts.push(`Attendees: ${input.attendees.join(", ")}`);
  }
  if (input.recordingUrl) metaParts.push(`Recording: ${input.recordingUrl}`);
  if (input.wisprMeetingId) metaParts.push(`Wispr Meeting ID: ${input.wisprMeetingId}`);

  if (metaParts.length > 0) {
    blocks.push({
      id: makeBlockId("mtg-meta", idx++),
      type: "callout",
      text: metaParts.join(" · "),
      icon: "calendar",
    });
  }

  if (input.summary?.trim()) {
    blocks.push({ id: makeBlockId("mtg-h-sum", idx++), type: "heading_2", text: "Summary" });
    for (const para of input.summary.trim().split(/\n{2,}/)) {
      if (para.trim()) {
        blocks.push({ id: makeBlockId("mtg-sum", idx++), type: "paragraph", text: para.trim() });
      }
    }
  }

  if (input.notes?.trim()) {
    blocks.push({ id: makeBlockId("mtg-h-notes", idx++), type: "heading_2", text: "Notes" });
    for (const line of input.notes.trim().split(/\n+/)) {
      if (line.trim()) {
        blocks.push({ id: makeBlockId("mtg-note", idx++), type: "paragraph", text: line.trim() });
      }
    }
  }

  if (input.actionItems && input.actionItems.length > 0) {
    blocks.push({ id: makeBlockId("mtg-h-tasks", idx++), type: "heading_2", text: "Action Items" });
    for (const item of input.actionItems) {
      if (!item.text?.trim()) continue;
      const suffix = [
        item.assignee ? `@${item.assignee}` : "",
        item.dueDate ? `Due ${item.dueDate}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      blocks.push({
        id: item.id || makeBlockId("mtg-todo", idx++),
        type: "todo",
        text: suffix ? `${item.text.trim()} (${suffix})` : item.text.trim(),
        checked: Boolean(item.done),
      });
    }
  }

  if (input.transcriptText?.trim()) {
    blocks.push({ id: makeBlockId("mtg-h-tr", idx++), type: "heading_2", text: "Transcript" });
    for (const line of input.transcriptText.trim().split(/\n+/).slice(0, 250)) {
      if (line.trim()) {
        blocks.push({ id: makeBlockId("mtg-tr", idx++), type: "paragraph", text: line.trim() });
      }
    }
  }

  return blocks;
}

export async function saveMeetingAsNoskaPage(
  input: SaveMeetingAsPageInput
): Promise<{ pageId: string; syncedToCloud: boolean }> {
  const pageId = deterministicMeetingPageId({
    meetingId: input.meetingId,
    wisprMeetingId: input.wisprMeetingId,
  });
  const nowIso = new Date().toISOString();
  const blocks = buildMeetingPageBlocks(input);

  const pagePayload: PageInput = {
    id: pageId,
    title: input.title.trim() || "Untitled Meeting",
    icon: "file-text",
    tags: input.wisprMeetingId ? ["meeting", "wispr-notetaker"] : ["meeting", "ai-notes"],
    blocks: blocks as PageInput["blocks"],
    workspaceId: input.workspaceId ?? null,
    visibility: "private",
    updatedAt: nowIso,
    createdAt: nowIso,
  };

  let syncedToCloud = false;
  try {
    const { data } = await supabase.auth.getUser();
    const userId = data?.user?.id;
    if (userId) {
      await savePage(pagePayload, userId);
      syncedToCloud = true;
    }
  } catch {
    // Fallback to local event notification when offline or unauthenticated
  }

  if (typeof window !== "undefined") {
    try {
      const cacheKey = "noska_meeting_pages_v1";
      const existing = JSON.parse(localStorage.getItem(cacheKey) || "{}") as Record<string, unknown>;
      existing[pageId] = pagePayload;
      localStorage.setItem(cacheKey, JSON.stringify(existing));
      window.dispatchEvent(new CustomEvent("noska:pages-changed", { detail: { pageId } }));
    } catch {
      // ignore storage errors
    }
  }

  return { pageId, syncedToCloud };
}

export function syncActionItemsToNoskaTasks(
  meetingId: string,
  meetingTitle: string,
  items: MeetingPageActionItem[]
): number {
  if (typeof window === "undefined" || !items.length) return 0;
  try {
    const storageKey = "noska_local_tasks";
    const existing = JSON.parse(localStorage.getItem(storageKey) || "[]") as Array<Record<string, unknown>>;
    const existingIds = new Set(existing.map((t) => String(t.id || "")));
    let added = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.text?.trim()) continue;
      const taskId = item.id ? `mtg-task-${meetingId}-${item.id}` : `mtg-task-${meetingId}-${i}`;
      if (existingIds.has(taskId)) continue;
      existing.unshift({
        id: taskId,
        type: "todo",
        text: item.text.trim(),
        subtitle: item.assignee ? `Owner: ${item.assignee}` : `From: ${meetingTitle}`,
        due: item.dueDate || undefined,
        priority: "medium",
        checked: Boolean(item.done),
        pageTitle: meetingTitle,
        pageId: deterministicMeetingPageId({ meetingId }),
        sourceType: "user_created",
      });
      existingIds.add(taskId);
      added++;
    }

    if (added > 0) {
      localStorage.setItem(storageKey, JSON.stringify(existing));
      window.dispatchEvent(new CustomEvent("noska:tasks-changed"));
    }
    return added;
  } catch {
    return 0;
  }
}
