import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { calendarKeyFor, loadCalendarEvents, saveCalendarEvent } from "../lib/calendarStore";
import { reconcileMeetingCalendarEvents, type MeetingRecord } from "../lib/meetingStore";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

describe("Phase 2.3: atomic meeting cancel/delete and calendar reconciliation", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createMemoryStorage());
  });

  it("reconcileMeetingCalendarEvents removes linked calendar copies for cancelled or deleted meetings", () => {
    const ws = "ws-test";
    const calKey = calendarKeyFor(ws);

    saveCalendarEvent({
      id: "meeting-mtg-cancelled",
      title: "Cancelled Meeting",
      startTime: new Date("2026-12-03T10:00:00Z"),
      endTime: new Date("2026-12-03T11:00:00Z"),
      color: "purple",
      category: "Meetings",
      status: "confirmed",
    }, calKey, ws);

    saveCalendarEvent({
      id: "meeting-mtg-deleted",
      title: "Deleted Meeting",
      startTime: new Date("2026-12-03T12:00:00Z"),
      endTime: new Date("2026-12-03T13:00:00Z"),
      color: "purple",
      category: "Meetings",
      status: "confirmed",
    }, calKey, ws);

    saveCalendarEvent({
      id: "ev-regular",
      title: "Regular Event",
      startTime: new Date("2026-12-03T14:00:00Z"),
      endTime: new Date("2026-12-03T15:00:00Z"),
      color: "blue",
      category: "Tasks",
      status: "confirmed",
    }, calKey, ws);

    const serverMeetings: MeetingRecord[] = [
      {
        id: "mtg-cancelled",
        workspaceId: ws,
        title: "Cancelled Meeting",
        description: "",
        startTime: "2026-12-03T10:00:00Z",
        endTime: "2026-12-03T11:00:00Z",
        durationMinutes: 60,
        platform: "google_meet",
        meetingUrl: "",
        status: "cancelled",
        attendees: [],
        agenda: [],
        notes: "",
        summary: "",
        transcript: [],
        actionItems: [],
        createdAt: "2026-12-03T09:00:00Z",
        updatedAt: "2026-12-03T09:30:00Z",
      },
    ];

    reconcileMeetingCalendarEvents(serverMeetings, ws);

    const remaining = loadCalendarEvents(calKey);
    expect(remaining.some((e) => e.id === "meeting-mtg-cancelled")).toBe(false);
    expect(remaining.some((e) => e.id === "meeting-mtg-deleted")).toBe(false);
    expect(remaining.some((e) => e.id === "ev-regular")).toBe(true);
  });

  it("defines atomic cancel/delete RPCs and uses getAuthUserId in meeting stores", () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/migrations/20261203222000_meeting_atomic_ops.sql"),
      "utf8",
    );
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.cancel_meeting_atomic/);
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.delete_meeting_atomic/);

    const storeSrc = fs.readFileSync(path.resolve(process.cwd(), "src/lib/meetingStore.ts"), "utf8");
    expect(storeSrc).not.toMatch(/supabase\.auth\.getUser/);
    expect(storeSrc).toMatch(/cancel_meeting_atomic/);
    expect(storeSrc).toMatch(/delete_meeting_atomic/);

    const pageSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/features/meeting/meetingPagePersistence.ts"),
      "utf8",
    );
    expect(pageSrc).not.toMatch(/supabase\.auth\.getUser/);
  });
});
