/**
 * Pure, deterministic Calendar Rebalance & Free-Gap Engine (Phase 2 & 3).
 *
 * - Preview IS the exact engine output (nothing simulated).
 * - Respects hard day bounds (never pushes past dayEndHour into tomorrow).
 * - Locks external-source meetings (google / notion / wispr) by default.
 * - Uses O(n log n) sorted sweep for conflict detection and gap finding.
 */

export type RebalanceStrategy = "circadian" | "conflicts" | "deepwork";

export interface SchedulableEvent {
  id: string;
  title: string;
  startTime: Date | string;
  endTime: Date | string;
  source?: "noska" | "google" | "notion" | "wispr";
  status?: string;
  category?: string;
  color?: string;
  priority?: string;
}

export interface RebalanceOptions {
  strategy: RebalanceStrategy;
  bufferMinutes?: number;
  blockSizeMinutes?: number;
  protectPeak?: boolean;
  peakStartHour?: number;
  peakEndHour?: number;
  dayStartHour?: number;
  dayEndHour?: number;
  allowMoveExternal?: boolean;
  targetDate?: Date;
}

export interface RebalanceMove {
  eventId: string;
  title: string;
  fromStart: Date;
  fromEnd: Date;
  toStart: Date;
  toEnd: Date;
}

export interface UnplaceableEvent {
  eventId: string;
  title: string;
  reason: string;
}

export interface RebalancePlan {
  strategy: RebalanceStrategy;
  moves: RebalanceMove[];
  unplaceable: UnplaceableEvent[];
  remainingConflicts: number;
  snapshotBefore: Array<{ id: string; startTime: Date; endTime: Date }>;
  appliedEvents: Array<{ id: string; startTime: Date; endTime: Date }>;
}

export interface FreeGapSlot {
  startTime: Date;
  endTime: Date;
  durationMinutes: number;
  windowLabel: "Morning window" | "Midday window" | "Afternoon window" | "Evening window";
}

function toDate(v: Date | string): Date {
  return v instanceof Date ? new Date(v.getTime()) : new Date(v);
}

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isExternalOrLocked(ev: SchedulableEvent, allowMoveExternal: boolean): boolean {
  // Derived task/review items have no calendarStore persistence path
  if (ev.id.startsWith("task-") || ev.id.startsWith("review-")) return true;
  if (allowMoveExternal) return false;
  return ev.source === "google" || ev.source === "notion" || ev.source === "wispr";
}

function isHighPriority(ev: SchedulableEvent): boolean {
  return ev.priority === "urgent" || ev.priority === "high" || ev.color === "rose" || ev.category === "Deep Work";
}

/** O(n log n) sorted sweep conflict count (events overlapping an earlier event). */
export function countOverlapsSweep(items: Array<{ startTime: Date; endTime: Date }>): number {
  if (items.length < 2) return 0;
  const sorted = [...items].sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  let conflicts = 0;
  let maxEnd = sorted[0].endTime.getTime();
  for (let i = 1; i < sorted.length; i++) {
    const s = sorted[i].startTime.getTime();
    const e = sorted[i].endTime.getTime();
    if (s < maxEnd) {
      conflicts++;
    }
    if (e > maxEnd) maxEnd = e;
  }
  return conflicts;
}

/** Count of events involved in at least one overlap (matches UI `overlappingEventIds.size`). */
export function countOverlappingEvents(items: Array<{ startTime: Date; endTime: Date }>): number {
  if (items.length < 2) return 0;
  const sorted = items
    .map((it, idx) => ({ idx, s: it.startTime.getTime(), e: it.endTime.getTime() }))
    .sort((a, b) => a.s - b.s || a.e - b.e);
  const overlapping = new Set<number>();
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      if (sorted[j].s >= sorted[i].e) break;
      overlapping.add(sorted[i].idx);
      overlapping.add(sorted[j].idx);
    }
  }
  return overlapping.size;
}

export function computeRebalancePlan(
  events: SchedulableEvent[],
  options: RebalanceOptions
): RebalancePlan {
  const bufferMins = Math.max(0, options.bufferMinutes ?? 15);
  const blockSizeMins = Math.max(15, options.blockSizeMinutes ?? 90);
  const protectPeak = options.protectPeak ?? true;
  const peakStartHour = options.peakStartHour ?? 9;
  const peakEndHour = options.peakEndHour ?? 13;
  const dayStartHour = options.dayStartHour ?? 8;
  const dayEndHour = options.dayEndHour ?? 20;
  const allowMoveExternal = options.allowMoveExternal ?? false;

  const targetDay = options.targetDate ? toDate(options.targetDate) : null;

  const allValid = events
    .filter((ev) => {
      const s = toDate(ev.startTime);
      const e = toDate(ev.endTime);
      return !Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e > s;
    })
    .map((ev) => ({
      raw: ev,
      id: ev.id,
      title: ev.title,
      origStart: toDate(ev.startTime),
      origEnd: toDate(ev.endTime),
      startTime: toDate(ev.startTime),
      endTime: toDate(ev.endTime),
      locked: isExternalOrLocked(ev, allowMoveExternal),
    }))
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

  const working = targetDay
    ? allValid.filter((item) => sameLocalDay(item.origStart, targetDay))
    : allValid;

  const unplaceable: UnplaceableEvent[] = [];
  const unplaceableIds = new Set<string>();
  const markUnplaceable = (item: (typeof working)[number], reason: string) => {
    item.startTime = new Date(item.origStart.getTime());
    item.endTime = new Date(item.origEnd.getTime());
    if (!unplaceableIds.has(item.id)) {
      unplaceableIds.add(item.id);
      unplaceable.push({ eventId: item.id, title: item.title, reason });
    }
  };

  // Group by local start day so each movable event is owned by exactly one day
  const byDay = new Map<string, typeof working>();
  for (const item of working) {
    const key = `${item.startTime.getFullYear()}-${item.startTime.getMonth()}-${item.startTime.getDate()}`;
    const arr = byDay.get(key) || [];
    arr.push(item);
    byDay.set(key, arr);
  }

  for (const dayItems of byDay.values()) {
    const ref = dayItems[0].origStart;
    const dayStart00 = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 0, 0, 0, 0).getTime();
    const dayEnd24 = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + 1, 0, 0, 0, 0).getTime();
    const dayFloor = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), dayStartHour, 0, 0, 0).getTime();
    const dayCeiling = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), dayEndHour, 0, 0, 0).getTime();
    const peakStartMs = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), peakStartHour, 0, 0, 0).getTime();
    const peakEndMs = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), peakEndHour, 0, 0, 0).getTime();

    const ownedIds = new Set(dayItems.map((d) => d.id));
    // Include overnight or cross-day events intersecting this day's window as locked obstacles
    const externalDayObstacles = allValid
      .filter((other) => !ownedIds.has(other.id) && other.origStart.getTime() < dayEnd24 && other.origEnd.getTime() > dayStart00)
      .map((other) => ({ ...other, locked: true }));

    // Determine original overlaps (before any moves) so Resolve Conflicts keeps originally non-overlapping events fixed
    const origCheckList = [...dayItems, ...externalDayObstacles];
    const originallyOverlappingIds = new Set<string>();
    for (let i = 0; i < origCheckList.length; i++) {
      for (let j = i + 1; j < origCheckList.length; j++) {
        const a = origCheckList[i];
        const b = origCheckList[j];
        if (a.origStart.getTime() < b.origEnd.getTime() && a.origEnd.getTime() > b.origStart.getTime()) {
          originallyOverlappingIds.add(a.id);
          originallyOverlappingIds.add(b.id);
        }
      }
    }

    const isHardObstacle = (item: (typeof dayItems)[number]) =>
      item.locked ||
      (options.strategy === "conflicts" && !originallyOverlappingIds.has(item.id));

    const isFixed = (item: (typeof dayItems)[number]) =>
      isHardObstacle(item) || unplaceableIds.has(item.id);

    const fixedObstacles = () =>
      [...externalDayObstacles, ...dayItems.filter((d) => isHardObstacle(d))].sort(
        (a, b) => a.startTime.getTime() - b.startTime.getTime()
      );

    // Fixpoint passes (max 5)
    for (let pass = 0; pass < 5; pass++) {
      let changed = false;
      const combined = [...dayItems, ...externalDayObstacles].sort(
        (a, b) => a.startTime.getTime() - b.startTime.getTime()
      );

      let activeMaxEndMs = 0;
      for (let i = 0; i < combined.length; i++) {
        const curr = combined[i];
        const prevEndMs = i === 0 ? 0 : activeMaxEndMs;
        const currStartMs = curr.startTime.getTime();
        const currEndMs = curr.endTime.getTime();
        const durationMs = currEndMs - currStartMs;

        if (!ownedIds.has(curr.id) || isFixed(curr)) {
          if (currEndMs > activeMaxEndMs) activeMaxEndMs = currEndMs;
          continue;
        }

        const currInPeak =
          protectPeak &&
          isHighPriority(curr.raw) &&
          curr.origStart.getTime() >= peakStartMs &&
          curr.origEnd.getTime() <= peakEndMs;

        const gapRequiredMs =
          options.strategy === "conflicts"
            ? 0
            : options.strategy === "deepwork"
              ? durationMs <= blockSizeMins * 60_000
                ? 5 * 60_000
                : bufferMins * 60_000
              : bufferMins * 60_000;

        // Check if curr starts before a later fixed obstacle overlaps it (C21)
        const fixedList = fixedObstacles();
        const overlappingFixed = fixedList.find((obs) => {
          if (obs.id === curr.id) return false;
          return currStartMs < obs.endTime.getTime() && currEndMs > obs.startTime.getTime();
        });

        const isDeepWorkCompact =
          i > 0 &&
          options.strategy === "deepwork" &&
          durationMs <= blockSizeMins * 60_000 &&
          currStartMs - prevEndMs > 5 * 60_000 &&
          currStartMs - prevEndMs <= 30 * 60_000;

        const hasOverlap = (i > 0 && currStartMs < prevEndMs) || Boolean(overlappingFixed);
        const needsBuffer =
          i > 0 &&
          options.strategy !== "conflicts" &&
          !currInPeak &&
          currStartMs - prevEndMs < gapRequiredMs;

        if (!hasOverlap && !needsBuffer && !isDeepWorkCompact) {
          if (currEndMs > activeMaxEndMs) activeMaxEndMs = currEndMs;
          continue;
        }

        const baseAnchor = Math.max(
          dayFloor,
          i > 0 ? prevEndMs + gapRequiredMs : dayFloor,
          overlappingFixed ? overlappingFixed.endTime.getTime() : dayFloor
        );
        let candidateStart = baseAnchor;
        for (const obs of fixedList) {
          if (obs.id === curr.id) continue;
          const obsStart = obs.startTime.getTime();
          const obsEnd = obs.endTime.getTime();
          if (candidateStart < obsEnd && candidateStart + durationMs > obsStart) {
            candidateStart = Math.max(candidateStart, obsEnd);
          }
        }
        const candidateEnd = candidateStart + durationMs;

        if (currInPeak && (candidateStart < peakStartMs || candidateEnd > peakEndMs)) {
          markUnplaceable(curr, `Cannot move without leaving protected peak hours (${peakStartHour}:00–${peakEndHour}:00)`);
          if (curr.endTime.getTime() > activeMaxEndMs) activeMaxEndMs = curr.endTime.getTime();
          changed = true;
          continue;
        }

        if (candidateEnd > dayCeiling) {
          markUnplaceable(curr, `Cannot place after ${dayEndHour}:00 without crossing day boundary`);
          if (curr.endTime.getTime() > activeMaxEndMs) activeMaxEndMs = curr.endTime.getTime();
          changed = true;
          continue;
        }

        if (candidateStart !== currStartMs) {
          curr.startTime = new Date(candidateStart);
          curr.endTime = new Date(candidateEnd);
          if (candidateEnd > activeMaxEndMs) activeMaxEndMs = candidateEnd;
          changed = true;
        } else if (currEndMs > activeMaxEndMs) {
          activeMaxEndMs = currEndMs;
        }
      }

      if (!changed) break;
    }
  }

  const moves: RebalanceMove[] = [];
  for (const item of working) {
    if (
      item.startTime.getTime() !== item.origStart.getTime() ||
      item.endTime.getTime() !== item.origEnd.getTime()
    ) {
      moves.push({
        eventId: item.id,
        title: item.title,
        fromStart: item.origStart,
        fromEnd: item.origEnd,
        toStart: item.startTime,
        toEnd: item.endTime,
      });
    }
  }

  // Count final overlaps involving at least one target/working event (including overnight obstacles on targetDay)
  const workingIds = new Set(working.map((w) => w.id));
  const checkPool = targetDay
    ? [
        ...working,
        ...allValid.filter(
          (o) =>
            !workingIds.has(o.id) &&
            o.origStart.getTime() <
              new Date(targetDay.getFullYear(), targetDay.getMonth(), targetDay.getDate() + 1, 0, 0, 0, 0).getTime() &&
            o.origEnd.getTime() >
              new Date(targetDay.getFullYear(), targetDay.getMonth(), targetDay.getDate(), 0, 0, 0, 0).getTime()
        ),
      ]
    : working;
  const overlappingFinal = new Set<string>();
  for (let i = 0; i < checkPool.length; i++) {
    for (let j = i + 1; j < checkPool.length; j++) {
      const a = checkPool[i];
      const b = checkPool[j];
      if (!workingIds.has(a.id) && !workingIds.has(b.id)) continue;
      if (a.startTime.getTime() < b.endTime.getTime() && a.endTime.getTime() > b.startTime.getTime()) {
        if (workingIds.has(a.id)) overlappingFinal.add(a.id);
        if (workingIds.has(b.id)) overlappingFinal.add(b.id);
      }
    }
  }

  return {
    strategy: options.strategy,
    moves,
    unplaceable,
    remainingConflicts: overlappingFinal.size,
    snapshotBefore: moves.map((m) => ({
      id: m.eventId,
      startTime: m.fromStart,
      endTime: m.fromEnd,
    })),
    appliedEvents: moves.map((m) => ({
      id: m.eventId,
      startTime: m.toStart,
      endTime: m.toEnd,
    })),
  };
}

export function computeAvailableSlots(
  events: SchedulableEvent[],
  day: Date,
  options: {
    workStartHour?: number;
    workEndHour?: number;
    minDurationMinutes?: number;
  } = {}
): FreeGapSlot[] {
  const workStartHour = options.workStartHour ?? 8;
  const workEndHour = options.workEndHour ?? 20;
  const minDurationMs = (options.minDurationMinutes ?? 15) * 60_000;

  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), workStartHour, 0, 0, 0).getTime();
  const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), workEndHour, 0, 0, 0).getTime();

  const busy = events
    .map((ev) => ({
      start: Math.max(dayStart, toDate(ev.startTime).getTime()),
      end: Math.min(dayEnd, toDate(ev.endTime).getTime()),
    }))
    .filter((b) => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > b.start)
    .sort((a, b) => a.start - b.start);

  // Merge overlapping intervals
  const merged: Array<{ start: number; end: number }> = [];
  for (const b of busy) {
    const last = merged[merged.length - 1];
    if (!last || b.start > last.end) {
      merged.push({ ...b });
    } else if (b.end > last.end) {
      last.end = b.end;
    }
  }

  const classifyWindow = (ms: number): FreeGapSlot["windowLabel"] => {
    const h = new Date(ms).getHours();
    if (h < 12) return "Morning window";
    if (h < 14) return "Midday window";
    if (h < 17) return "Afternoon window";
    return "Evening window";
  };

  const gaps: FreeGapSlot[] = [];
  let cursor = dayStart;
  for (const b of merged) {
    if (b.start - cursor >= minDurationMs) {
      gaps.push({
        startTime: new Date(cursor),
        endTime: new Date(b.start),
        durationMinutes: Math.round((b.start - cursor) / 60_000),
        windowLabel: classifyWindow(cursor),
      });
    }
    cursor = Math.max(cursor, b.end);
  }
  if (dayEnd - cursor >= minDurationMs) {
    gaps.push({
      startTime: new Date(cursor),
      endTime: new Date(dayEnd),
      durationMinutes: Math.round((dayEnd - cursor) / 60_000),
      windowLabel: classifyWindow(cursor),
    });
  }

  return gaps;
}
