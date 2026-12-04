import type { Event } from "@/components/ui/event-manager";

export type RepeatFrequency = "none" | "daily" | "weekly" | "monthly" | "custom";

export function buildRecurrenceRule(
  freq: RepeatFrequency,
  options?: { intervalDays?: number; endDate?: string | null },
): string | undefined {
  if (freq === "none") return undefined;
  const parts: string[] = [];
  if (freq === "daily") parts.push("FREQ=DAILY");
  else if (freq === "weekly") parts.push("FREQ=WEEKLY");
  else if (freq === "monthly") parts.push("FREQ=MONTHLY");
  else if (freq === "custom") {
    const interval = Math.max(1, Math.min(365, Math.floor(options?.intervalDays || 2)));
    parts.push("FREQ=DAILY", `INTERVAL=${interval}`);
  }
  if (options?.endDate && options.endDate.trim()) {
    const compact = options.endDate.trim().replace(/-/g, "");
    if (/^\d{8}$/.test(compact)) {
      parts.push(`UNTIL=${compact}T235959Z`);
    }
  }
  return parts.join(";");
}

export function parseRecurrenceRule(rule?: string | null): {
  freq: RepeatFrequency;
  interval: number;
  untilMs: number | null;
} {
  if (!rule || typeof rule !== "string") return { freq: "none", interval: 1, untilMs: null };
  const upper = rule.toUpperCase();
  let freq: RepeatFrequency = "none";
  if (upper.includes("FREQ=WEEKLY")) freq = "weekly";
  else if (upper.includes("FREQ=MONTHLY")) freq = "monthly";
  else if (upper.includes("FREQ=DAILY")) freq = "daily";

  let interval = 1;
  const intervalMatch = upper.match(/INTERVAL=(\d+)/);
  if (intervalMatch) {
    interval = Math.max(1, parseInt(intervalMatch[1], 10) || 1);
    if (freq === "daily" && interval > 1) freq = "custom";
  }

  let untilMs: number | null = null;
  const untilMatch = upper.match(/UNTIL=(\d{4})(\d{2})(\d{2})/);
  if (untilMatch) {
    const y = parseInt(untilMatch[1], 10);
    const m = parseInt(untilMatch[2], 10) - 1;
    const d = parseInt(untilMatch[3], 10);
    untilMs = new Date(y, m, d, 23, 59, 59, 999).getTime();
  }
  return { freq, interval, untilMs };
}

/**
 * Expand recurring events within [rangeStart, rangeEnd] without mutating the source list.
 * The original occurrence keeps its exact `id`; subsequent occurrences receive deterministic
 * synthetic IDs (`${ev.id}__occ_${timestamp}`).
 */
export function expandRecurringEvents(
  events: Event[],
  rangeStart: Date,
  rangeEnd: Date,
  maxOccurrencesPerEvent = 60,
): Event[] {
  const startMs = rangeStart.getTime();
  const endMs = rangeEnd.getTime();
  const out: Event[] = [];

  for (const ev of events) {
    out.push(ev);

    const anyEv = ev as Event & { recurrenceRule?: string; recurrenceEnd?: string };
    const rule = anyEv.recurrenceRule || (ev.recurring ? "FREQ=DAILY" : undefined);
    if (!rule) continue;

    const parsed = parseRecurrenceRule(rule);
    if (parsed.freq === "none") continue;

    let untilMs = parsed.untilMs;
    if (!untilMs && anyEv.recurrenceEnd) {
      const parsedEnd = new Date(`${anyEv.recurrenceEnd}T23:59:59`).getTime();
      if (Number.isFinite(parsedEnd)) untilMs = parsedEnd;
    }

    const baseStart = new Date(ev.startTime);
    const baseEnd = new Date(ev.endTime);
    const durationMs = Math.max(60_000, baseEnd.getTime() - baseStart.getTime());

    let cursor = new Date(baseStart);
    let count = 0;

    while (count < maxOccurrencesPerEvent) {
      const next = new Date(cursor);
      if (parsed.freq === "daily" || parsed.freq === "custom") {
        next.setDate(next.getDate() + parsed.interval);
      } else if (parsed.freq === "weekly") {
        next.setDate(next.getDate() + 7 * parsed.interval);
      } else if (parsed.freq === "monthly") {
        next.setMonth(next.getMonth() + parsed.interval);
      }

      const nextMs = next.getTime();
      if (nextMs > endMs) break;
      if (untilMs !== null && nextMs > untilMs) break;

      if (nextMs + durationMs >= startMs) {
        out.push({
          ...ev,
          id: `${ev.id}__occ_${nextMs}`,
          startTime: next,
          endTime: new Date(nextMs + durationMs),
        });
      }

      cursor = next;
      count++;
    }
  }

  return out;
}
