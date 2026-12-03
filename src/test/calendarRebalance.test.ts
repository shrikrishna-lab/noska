import { describe, expect, it, vi } from "vitest";
import {
  computeAvailableSlots,
  computeRebalancePlan,
  countOverlapsSweep,
  type SchedulableEvent,
} from "../lib/calendar/rebalance";
import { exportCalendarBackupJson, hasCalendarConflict } from "../lib/calendarStore";

function dt(hour: number, minute = 0, day = 3): Date {
  return new Date(2026, 11, day, hour, minute, 0, 0);
}

describe("Calendar Rebalance & Schedule Engine", () => {
  it("resolves chained overlaps to fixpoint and provides exact undo snapshot", () => {
    const events: SchedulableEvent[] = [
      { id: "e1", title: "Standup", startTime: dt(9, 0), endTime: dt(10, 0) },
      { id: "e2", title: "Design", startTime: dt(9, 30), endTime: dt(10, 30) },
      { id: "e3", title: "Review", startTime: dt(10, 0), endTime: dt(11, 0) },
    ];

    const plan = computeRebalancePlan(events, {
      strategy: "conflicts",
      bufferMinutes: 15,
    });

    expect(plan.remainingConflicts).toBe(0);
    expect(plan.moves.length).toBe(2);
    expect(plan.snapshotBefore.map((s) => s.id)).toEqual(["e2", "e3"]);
    expect(plan.snapshotBefore[0].startTime.getTime()).toBe(dt(9, 30).getTime());
    expect(plan.snapshotBefore[0].endTime.getTime()).toBe(dt(10, 30).getTime());
    expect(plan.snapshotBefore[1].startTime.getTime()).toBe(dt(10, 0).getTime());
    expect(plan.snapshotBefore[1].endTime.getTime()).toBe(dt(11, 0).getTime());
    expect(plan.appliedEvents[0].startTime.getTime()).toBe(dt(10, 0).getTime());
    expect(plan.appliedEvents[0].endTime.getTime()).toBe(dt(11, 0).getTime());
    expect(plan.appliedEvents[1].startTime.getTime()).toBe(dt(11, 0).getTime());
    expect(plan.appliedEvents[1].endTime.getTime()).toBe(dt(12, 0).getTime());
  });

  it("enforces hard dayEndHour bounds and reports unplaceable events", () => {
    const events: SchedulableEvent[] = [
      { id: "e1", title: "Late Workshop", startTime: dt(18, 30), endTime: dt(19, 45) },
      { id: "e2", title: "Overrun", startTime: dt(19, 0), endTime: dt(20, 0) },
    ];

    const plan = computeRebalancePlan(events, {
      strategy: "circadian",
      bufferMinutes: 30,
      dayEndHour: 20,
    });

    expect(plan.unplaceable).toHaveLength(1);
    expect(plan.unplaceable[0].eventId).toBe("e2");
    expect(plan.unplaceable[0].reason).toContain("20:00");
  });

  it("locks external-source meetings (google/notion/wispr) by default", () => {
    const events: SchedulableEvent[] = [
      { id: "e1", title: "Noska Task", startTime: dt(9, 0), endTime: dt(10, 0), source: "noska" },
      { id: "e2", title: "Google Meet", startTime: dt(9, 30), endTime: dt(10, 30), source: "google" },
    ];

    const plan = computeRebalancePlan(events, {
      strategy: "conflicts",
      bufferMinutes: 15,
    });

    expect(plan.moves.find((m) => m.eventId === "e2")).toBeUndefined();
  });

  it("reads blockSizeMinutes in deepwork strategy", () => {
    const events: SchedulableEvent[] = [
      { id: "e1", title: "Block A", startTime: dt(9, 0), endTime: dt(9, 45) },
      { id: "e2", title: "Block B", startTime: dt(10, 0), endTime: dt(11, 15) }, // 75m
    ];

    const tightPlan = computeRebalancePlan(events, {
      strategy: "deepwork",
      bufferMinutes: 30,
      blockSizeMinutes: 90,
    });
    const smallBlockPlan = computeRebalancePlan(events, {
      strategy: "deepwork",
      bufferMinutes: 30,
      blockSizeMinutes: 45,
    });

    expect(tightPlan.appliedEvents[0].startTime.getTime()).toBe(dt(9, 50).getTime());
    expect(smallBlockPlan.appliedEvents[0].startTime.getTime()).toBe(dt(10, 15).getTime());
  });

  it("finds merged free gaps accurately without fake scores", () => {
    const events: SchedulableEvent[] = [
      { id: "e1", title: "Morning", startTime: dt(9, 0), endTime: dt(10, 0) },
      { id: "e2", title: "Overlap", startTime: dt(9, 30), endTime: dt(11, 0) },
    ];

    const slots = computeAvailableSlots(events, dt(0), {
      workStartHour: 8,
      workEndHour: 13,
      minDurationMinutes: 30,
    });

    expect(slots).toHaveLength(2);
    expect(slots[0].durationMinutes).toBe(60); // 8:00 - 9:00
    expect(slots[0].windowLabel).toBe("Morning window");
    expect(slots[1].durationMinutes).toBe(120); // 11:00 - 13:00
  });

  it("detects booking conflicts and exports localStorage backup JSON", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
    });

    localStorage.setItem(
      "noska_test_cal",
      JSON.stringify([
        {
          id: "ev-1",
          title: "Booked",
          startTime: dt(10, 0).toISOString(),
          endTime: dt(11, 0).toISOString(),
        },
      ])
    );

    expect(hasCalendarConflict(dt(10, 30), dt(11, 30), "noska_test_cal")).toBe(true);
    expect(hasCalendarConflict(dt(11, 0), dt(12, 0), "noska_test_cal")).toBe(false);
    const backup = JSON.parse(exportCalendarBackupJson("noska_test_cal"));
    expect(backup.events).toHaveLength(1);
    expect(countOverlapsSweep([{ startTime: dt(9, 0), endTime: dt(10, 0) }])).toBe(0);
  });
});
