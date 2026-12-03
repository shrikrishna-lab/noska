import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { computeRebalancePlan, countOverlappingEvents, type SchedulableEvent } from "../lib/calendar/rebalance";

const d = (hour: number, min = 0, dayOffset = 0) =>
  new Date(2026, 11, 3 + dayOffset, hour, min, 0, 0);

describe("PR #164 rebalance fixes (C15-C21)", () => {
  it("C15: treats overnight locked event from previous day as obstacle", () => {
    const events: SchedulableEvent[] = [
      { id: "overnight", title: "Night Deploy", startTime: d(23, 0, -1), endTime: d(10, 0, 0), source: "google" },
      { id: "morning", title: "Standup", startTime: d(9, 0, 0), endTime: d(9, 30, 0), source: "noska" },
    ];
    const plan = computeRebalancePlan(events, { strategy: "conflicts", targetDate: d(0, 0, 0) });
    expect(plan.moves.length).toBe(1);
    expect(plan.moves[0].toStart.getTime()).toBeGreaterThanOrEqual(d(10, 0, 0).getTime());
  });

  it("C16: checks all active overlaps even when a shorter nested event ends earlier", () => {
    const events: SchedulableEvent[] = [
      { id: "long-lock", title: "Workshop", startTime: d(9, 0), endTime: d(12, 0), source: "google" },
      { id: "short-lock", title: "Quick Sync", startTime: d(9, 15), endTime: d(9, 30), source: "google" },
      { id: "movable", title: "Review", startTime: d(10, 0), endTime: d(11, 0), source: "noska" },
    ];
    const plan = computeRebalancePlan(events, { strategy: "conflicts" });
    expect(plan.moves.length).toBe(1);
    expect(plan.moves[0].toStart.getTime()).toBeGreaterThanOrEqual(d(12, 0).getTime());
  });

  it("C17: keeps originally non-overlapping events fixed in Resolve Conflicts", () => {
    const events: SchedulableEvent[] = [
      { id: "a", title: "A", startTime: d(9, 0), endTime: d(10, 0), source: "noska" },
      { id: "b", title: "B", startTime: d(9, 30), endTime: d(10, 30), source: "noska" },
      { id: "c", title: "C", startTime: d(10, 45), endTime: d(11, 15), source: "noska" },
    ];
    const plan = computeRebalancePlan(events, { strategy: "conflicts" });
    expect(plan.moves.find((m) => m.eventId === "c")).toBeUndefined();
  });

  it("C18: never moves an event onto a locked meeting", () => {
    const events: SchedulableEvent[] = [
      { id: "a", title: "A", startTime: d(9, 0), endTime: d(10, 0), source: "noska" },
      { id: "b", title: "B", startTime: d(9, 30), endTime: d(10, 0), source: "noska" },
      { id: "lock", title: "Locked 10:30", startTime: d(10, 30), endTime: d(11, 0), source: "google" },
    ];
    const plan = computeRebalancePlan(events, { strategy: "circadian", bufferMinutes: 15 });
    const moveB = plan.moves.find((m) => m.eventId === "b");
    if (moveB) {
      expect(moveB.toStart.getTime() >= d(11, 0).getTime() || moveB.toEnd.getTime() <= d(10, 30).getTime()).toBe(true);
    }
    expect(plan.remainingConflicts).toBe(0);
  });

  it("C19 & C20: enforces peak bounds on proposed moves and never includes unplaceable in moves", () => {
    const events: SchedulableEvent[] = [
      { id: "lock", title: "Locked", startTime: d(11, 30), endTime: d(12, 30), source: "google" },
      { id: "peak-hi", title: "Deep Peak", startTime: d(12, 0), endTime: d(13, 0), priority: "high", source: "noska" },
    ];
    const plan = computeRebalancePlan(events, { strategy: "circadian", bufferMinutes: 15, protectPeak: true });
    expect(plan.moves.find((m) => m.eventId === "peak-hi")).toBeUndefined();
    expect(plan.unplaceable.some((u) => u.eventId === "peak-hi")).toBe(true);
  });

  it("C21: reports remainingConflicts using affected-event count matching before panel", () => {
    const events: SchedulableEvent[] = [
      { id: "l1", title: "L1", startTime: d(9, 0), endTime: d(10, 0), source: "google" },
      { id: "l2", title: "L2", startTime: d(9, 30), endTime: d(10, 30), source: "google" },
    ];
    const plan = computeRebalancePlan(events, { strategy: "conflicts" });
    expect(countOverlappingEvents(events as Array<{ startTime: Date; endTime: Date }>)).toBe(2);
    expect(plan.remainingConflicts).toBe(2);
  });
});

describe("PR #164 security & store static checks", () => {
  it("removes dangerouslySetInnerHTML from noska-intelligence.tsx and uses local date keys", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "src/components/ui/noska-intelligence.tsx"), "utf8");
    expect(src).not.toMatch(/dangerouslySetInnerHTML/);
    expect(src).toMatch(/toLocalDateKey/);
  });

  it("uses getAuthUserId instead of supabase.auth.getUser in calendarStore.ts", () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), "src/lib/calendarStore.ts"), "utf8");
    expect(src).not.toMatch(/supabase\.auth\.getUser/);
    expect(src).toMatch(/getAuthUserId/);
    expect(src).toMatch(/meeting_id/);
    expect(src).toMatch(/metadata/);
  });
});
