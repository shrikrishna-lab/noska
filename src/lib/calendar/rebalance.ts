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
  if (allowMoveExternal) return false;
  return ev.source === "google" || ev.source === "notion" || ev.source === "wispr";
}

function isHighPriority(ev: SchedulableEvent): boolean {
  return ev.priority === "urgent" || ev.priority === "high" || ev.color === "rose" || ev.category === "Deep Work";
}

/** O(n log n) sorted sweep conflict count. */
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

  const working = events
    .filter((ev) => {
      const s = toDate(ev.startTime);
      const e = toDate(ev.endTime);
      if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) return false;
      if (targetDay && !sameLocalDay(s, targetDay)) return false;
      return true;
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

  const unplaceable: UnplaceableEvent[] = [];
  const unplaceableIds = new Set<string>();

  // Group by local day so an event is never pushed into tomorrow
  const byDay = new Map<string, typeof working>();
  for (const item of working) {
    const key = `${item.startTime.getFullYear()}-${item.startTime.getMonth()}-${item.startTime.getDate()}`;
    const arr = byDay.get(key) || [];
    arr.push(item);
    byDay.set(key, arr);
  }

  for (const dayItems of byDay.values()) {
    const ref = dayItems[0].startTime;
    const dayFloor = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), dayStartHour, 0, 0, 0).getTime();
    const dayCeiling = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), dayEndHour, 0, 0, 0).getTime();
    const peakStartMs = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), peakStartHour, 0, 0, 0).getTime();
    const peakEndMs = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), peakEndHour, 0, 0, 0).getTime();

    // Fixpoint passes (max 5)
    for (let pass = 0; pass < 5; pass++) {
      let changed = false;
      dayItems.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

      for (let i = 1; i < dayItems.length; i++) {
        const prev = dayItems[i - 1];
        const curr = dayItems[i];
        if (curr.locked || unplaceableIds.has(curr.id)) continue;

        const durationMs = curr.endTime.getTime() - curr.startTime.getTime();
        const prevEndMs = prev.endTime.getTime();
        const currStartMs = curr.startTime.getTime();

        // Protect peak: keep high-priority items inside [peakStart, peakEnd] if already there
        const currInPeak =
          protectPeak &&
          isHighPriority(curr.raw) &&
          currStartMs >= peakStartMs &&
          curr.endTime.getTime() <= peakEndMs;

        const gapRequiredMs =
          options.strategy === "conflicts"
            ? 0
            : options.strategy === "deepwork"
              ? durationMs <= blockSizeMins * 60_000
                ? 5 * 60_000
                : bufferMins * 60_000
              : bufferMins * 60_000;

        const isDeepWorkCompact =
          options.strategy === "deepwork" &&
          durationMs <= blockSizeMins * 60_000 &&
          currStartMs - prevEndMs > 5 * 60_000 &&
          currStartMs - prevEndMs <= 30 * 60_000;

        const hasOverlap = currStartMs < prevEndMs;
        const needsBuffer =
          options.strategy !== "conflicts" &&
          !currInPeak &&
          currStartMs - prevEndMs < gapRequiredMs;

        if (!hasOverlap && !needsBuffer && !isDeepWorkCompact) continue;

        const candidateStart = Math.max(dayFloor, prevEndMs + gapRequiredMs);
        const candidateEnd = candidateStart + durationMs;

        if (candidateEnd > dayCeiling) {
          unplaceableIds.add(curr.id);
          unplaceable.push({
            eventId: curr.id,
            title: curr.title,
            reason: `Cannot place after ${dayEndHour}:00 without crossing day boundary`,
          });
          continue;
        }

        if (candidateStart !== currStartMs) {
          curr.startTime = new Date(candidateStart);
          curr.endTime = new Date(candidateEnd);
          changed = true;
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

  return {
    strategy: options.strategy,
    moves,
    unplaceable,
    remainingConflicts: countOverlapsSweep(working),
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
