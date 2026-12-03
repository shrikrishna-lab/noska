import { beforeEach, describe, expect, it, vi } from "vitest";
import { isUuid } from "../lib/supabase";
import { clearCalendarCaches, updateCalendarEvent } from "../lib/calendarStore";
import {
  clearMeetingCaches,
  createMeeting,
  loadMeetings,
  setActiveMeetingOwner,
} from "../lib/meetingStore";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() { return map.size; },
  };
}

describe("PR #164 Review 5 security & sync fixes", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createMemoryStorage());
  });

  it("isUuid distinguishes Clerk web user IDs from desktop UUIDs", () => {
    expect(isUuid("user_2abcXYZ123")).toBe(false);
    expect(isUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
  });

  it("partitions meeting caches by owner ID and clears on logout", () => {
    setActiveMeetingOwner("user_account_a");
    createMeeting({
      title: "Account A Confidential",
      description: "",
      startTime: "2026-12-03T10:00:00Z",
      endTime: "2026-12-03T10:30:00Z",
      durationMinutes: 30,
      platform: "google_meet",
      meetingUrl: "",
      status: "scheduled",
      attendees: [],
      agenda: [],
      notes: "secret notes",
      summary: "",
      transcript: [],
      actionItems: [],
    });
    expect(loadMeetings()).toHaveLength(1);

    setActiveMeetingOwner("user_account_b");
    expect(loadMeetings()).toHaveLength(0);

    clearMeetingCaches();
    clearCalendarCaches();
    setActiveMeetingOwner("user_account_a");
    expect(loadMeetings()).toHaveLength(0);
  });

  it("updateCalendarEvent returns false when the target event row does not exist", async () => {
    const ok = await updateCalendarEvent("non-existent-id", { title: "Updated" });
    expect(ok).toBe(false);
  });
});
