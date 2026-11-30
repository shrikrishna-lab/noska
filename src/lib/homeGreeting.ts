/**
 * Time-aware, personalized home-screen greeting engine.
 * Zero AI calls, zero network requests, device-local time & storage only.
 */

export type TimeBucket = "morning" | "afternoon" | "evening" | "night" | "late_night";

export type HomeGreetingSetting = "personalized" | "simple" | "off";

export type MascotMood = "sparkle" | "excited" | "chill" | "sleepy";

export type ChipId = "summarize" | "spec" | "priorities" | "debug";

export interface GreetingVisitData {
  lastSeenAt: number | null;
  lastGreetingId: string | null;
  firstVisitDone: boolean;
  sessionSeed: number;
}

export interface GreetingResult {
  id: string;
  headline: string;
  bucket: TimeBucket;
  placeholder: string;
  chipOrder: ChipId[];
  mascotMood: MascotMood;
  mascotBubble: string;
  subtitle?: string;
}

export interface GreetingLineTemplate {
  id: string;
  named: string;
  anon: string;
}

export interface LocaleGreetingPack {
  firstVisit: GreetingLineTemplate[];
  longAbsence: GreetingLineTemplate[];
  lateNight: GreetingLineTemplate[];
  mondayMorning: GreetingLineTemplate[];
  fridayWrap: GreetingLineTemplate[];
  weekend: GreetingLineTemplate[];
  morning: GreetingLineTemplate[];
  afternoon: GreetingLineTemplate[];
  evening: GreetingLineTemplate[];
  night: GreetingLineTemplate[];
  fallback: GreetingLineTemplate[];
  placeholders: Record<TimeBucket, string>;
  voiceOpening: Record<TimeBucket, { named: string; anon: string }>;
}

const VISIT_STORAGE_KEY = "noska_home_visit_v1";
const SETTING_STORAGE_KEY = "noska_home_greeting_setting_v1";
const RESUME_OPTIN_KEY = "noska_home_greeting_resume_optin_v1";
const SEASONAL_OPTIN_KEY = "noska_home_greeting_seasonal_optin_v1";
const SESSION_SEED_KEY = "noska_home_session_seed_v1";

export const HOME_GREETING_STORAGE_KEYS = [
  VISIT_STORAGE_KEY,
  SETTING_STORAGE_KEY,
  RESUME_OPTIN_KEY,
  SEASONAL_OPTIN_KEY,
] as const;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const LOCALE_PACKS: Record<string, LocaleGreetingPack> = {
  en: {
    firstVisit: [
      { id: "fv-1", named: "Welcome to NOSka, {name}", anon: "Welcome to NOSka" },
      { id: "fv-2", named: "Glad you're here, {name}", anon: "What are we building?" },
    ],
    longAbsence: [
      { id: "la-1", named: "Welcome back, {name}", anon: "Welcome back" },
      { id: "la-2", named: "Good to see you again, {name}", anon: "Good to see you again" },
    ],
    lateNight: [
      { id: "ln-1", named: "Burning the midnight oil, {name}?", anon: "Burning the midnight oil?" },
      { id: "ln-2", named: "Quiet hours, {name}. What's on your mind?", anon: "Quiet hours. What's on your mind?" },
      { id: "ln-3", named: "Late-night studio, {name}", anon: "Late-night studio" },
    ],
    mondayMorning: [
      { id: "mm-1", named: "Fresh week, {name}. Where do we start?", anon: "Fresh week. Where do we start?" },
      { id: "mm-2", named: "New week ahead, {name}", anon: "New week ahead" },
    ],
    fridayWrap: [
      { id: "fw-1", named: "Friday, {name}. Let's wrap up strong", anon: "Friday. Let's wrap up strong" },
      { id: "fw-2", named: "Finishing the week, {name}?", anon: "Finishing the week?" },
    ],
    weekend: [
      { id: "wk-1", named: "Weekend project, {name}?", anon: "Weekend project?" },
      { id: "wk-2", named: "Happy weekend, {name}", anon: "Happy weekend" },
    ],
    morning: [
      { id: "mo-1", named: "Good morning, {name}", anon: "Good morning" },
      { id: "mo-2", named: "Morning, {name}. Ready to build?", anon: "Morning. Ready to build?" },
      { id: "mo-3", named: "Start fresh, {name}", anon: "What are we building today?" },
    ],
    afternoon: [
      { id: "af-1", named: "Good afternoon, {name}", anon: "Good afternoon" },
      { id: "af-2", named: "Afternoon focus, {name}", anon: "What are we building?" },
      { id: "af-3", named: "Keeping momentum, {name}?", anon: "Keeping momentum?" },
    ],
    evening: [
      { id: "ev-1", named: "Good evening, {name}", anon: "Good evening" },
      { id: "ev-2", named: "Evening, {name}. What's next?", anon: "Evening. What's next?" },
      { id: "ev-3", named: "Winding down or building, {name}?", anon: "Winding down or building?" },
    ],
    night: [
      { id: "ni-1", named: "Still going, {name}?", anon: "Still going?" },
      { id: "ni-2", named: "Evening wrap-up, {name}?", anon: "Evening wrap-up?" },
      { id: "ni-3", named: "Calm night, {name}", anon: "Calm night" },
    ],
    fallback: [
      { id: "fb-1", named: "What are we building, {name}?", anon: "What are we building?" },
    ],
    placeholders: {
      morning: "What should we get done today?",
      afternoon: "Ask anything about your workspace...",
      evening: "Brainstorm ideas or analyze structure...",
      night: "Wrap up a note or draft a quick plan...",
      late_night: "Quick idea before you sleep?",
    },
    voiceOpening: {
      morning: { named: "Good morning, {name}. What are we working on?", anon: "Good morning. What are we working on?" },
      afternoon: { named: "Good afternoon, {name}. What are we working on?", anon: "Good afternoon. What are we working on?" },
      evening: { named: "Good evening, {name}. What are we working on?", anon: "Good evening. What are we working on?" },
      night: { named: "Good evening, {name}. What are we wrapping up?", anon: "Good evening. What are we wrapping up?" },
      late_night: { named: "Hi {name}. What quick idea should we capture?", anon: "What quick idea should we capture?" },
    },
  },
};

const SEASONAL_GREETINGS: Array<{ month: number; day: number; line: GreetingLineTemplate }> = [
  { month: 1, day: 1, line: { id: "sn-ny", named: "Happy New Year, {name}", anon: "Happy New Year" } },
];

const UNSAFE_NAME_CHAR_RE = /[@<>\/\\{}]/;

/**
 * Sanitizes an untrusted display name.
 * Uses only the first whitespace-separated word; returns null if invalid or unsafe.
 */
export function sanitizeGreetingName(rawName?: string | null): string | null {
  if (!rawName || typeof rawName !== "string") return null;
  const trimmed = rawName.trim();
  if (!trimmed) return null;
  if (UNSAFE_NAME_CHAR_RE.test(trimmed)) return null;
  const firstWord = trimmed.split(/\s+/)[0] ?? "";
  if (firstWord.length < 2 || firstWord.length > 20) return null;
  if (/^\d+$/.test(firstWord)) return null;
  if (UNSAFE_NAME_CHAR_RE.test(firstWord)) return null;
  return firstWord;
}

/**
 * Maps device local time to one of 5 time buckets.
 */
export function getTimeBucket(date: Date = new Date()): TimeBucket {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  if (hour >= 21 && hour <= 23) return "night";
  return "late_night";
}

export function getChipOrderForBucket(bucket: TimeBucket): ChipId[] {
  switch (bucket) {
    case "morning":
      return ["priorities", "summarize", "spec", "debug"];
    case "afternoon":
      return ["spec", "debug", "priorities", "summarize"];
    case "evening":
    case "night":
    case "late_night":
      return ["summarize", "priorities", "spec", "debug"];
  }
}

export function getMascotStateForBucket(bucket: TimeBucket): {
  mood: MascotMood;
  bubble: string;
} {
  switch (bucket) {
    case "morning":
      return { mood: "sparkle", bubble: "✦" };
    case "afternoon":
      return { mood: "excited", bubble: "</>" };
    case "evening":
      return { mood: "chill", bubble: "♪" };
    case "night":
      return { mood: "chill", bubble: "·" };
    case "late_night":
      return { mood: "sleepy", bubble: "zzz" };
  }
}

export function loadHomeGreetingSetting(): HomeGreetingSetting {
  if (typeof window === "undefined") return "personalized";
  try {
    const raw = window.localStorage.getItem(SETTING_STORAGE_KEY);
    if (raw === "personalized" || raw === "simple" || raw === "off") return raw;
  } catch {}
  return "personalized";
}

export function saveHomeGreetingSetting(next: HomeGreetingSetting): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTING_STORAGE_KEY, next);
    window.dispatchEvent(new CustomEvent("noska:home-greeting-setting", { detail: next }));
  } catch {}
}

export function loadResumePageOptIn(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(RESUME_OPTIN_KEY) === "true";
  } catch {
    return false;
  }
}

export function loadSeasonalOptIn(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SEASONAL_OPTIN_KEY) === "true";
  } catch {
    return false;
  }
}

function getOrCreateSessionSeed(): number {
  if (typeof window === "undefined") return 1;
  try {
    const existing = window.sessionStorage.getItem(SESSION_SEED_KEY);
    if (existing && /^\d+$/.test(existing)) return Number(existing);
    const seed = Math.floor(Math.random() * 100_000) + 1;
    window.sessionStorage.setItem(SESSION_SEED_KEY, String(seed));
    return seed;
  } catch {
    return 1;
  }
}

export function loadVisitData(): GreetingVisitData {
  const sessionSeed = getOrCreateSessionSeed();
  if (typeof window === "undefined") {
    return { lastSeenAt: null, lastGreetingId: null, firstVisitDone: false, sessionSeed };
  }
  try {
    const raw = window.localStorage.getItem(VISIT_STORAGE_KEY);
    if (!raw) {
      return { lastSeenAt: null, lastGreetingId: null, firstVisitDone: false, sessionSeed };
    }
    const parsed = JSON.parse(raw) as Partial<GreetingVisitData>;
    return {
      lastSeenAt: typeof parsed.lastSeenAt === "number" ? parsed.lastSeenAt : null,
      lastGreetingId: typeof parsed.lastGreetingId === "string" ? parsed.lastGreetingId : null,
      firstVisitDone: Boolean(parsed.firstVisitDone),
      sessionSeed,
    };
  } catch {
    return { lastSeenAt: null, lastGreetingId: null, firstVisitDone: false, sessionSeed };
  }
}

export function recordVisitGreeting(greetingId: string, nowMs: number = Date.now()): void {
  if (typeof window === "undefined") return;
  try {
    const current = loadVisitData();
    const next = {
      lastSeenAt: nowMs,
      lastGreetingId: greetingId,
      firstVisitDone: true,
    };
    window.localStorage.setItem(VISIT_STORAGE_KEY, JSON.stringify({ ...current, ...next }));
  } catch {}
}

function pickLineFromPool(
  pool: GreetingLineTemplate[],
  seed: number,
  lastGreetingId: string | null,
): GreetingLineTemplate {
  if (pool.length === 0) {
    return { id: "fb-1", named: "What are we building, {name}?", anon: "What are we building?" };
  }
  if (pool.length === 1) return pool[0];
  const idx = Math.abs(seed) % pool.length;
  const candidate = pool[idx];
  if (lastGreetingId && candidate.id === lastGreetingId) {
    return pool[(idx + 1) % pool.length];
  }
  return candidate;
}

export function resolveHomeGreeting(options?: {
  now?: Date;
  rawName?: string | null;
  setting?: HomeGreetingSetting;
  visitData?: GreetingVisitData;
  locale?: string;
  resumePageTitle?: string | null;
  resumeOptIn?: boolean;
  seasonalOptIn?: boolean;
}): GreetingResult {
  const now = options?.now ?? new Date();
  const bucket = getTimeBucket(now);
  const setting = options?.setting ?? loadHomeGreetingSetting();
  const localeKey = (options?.locale ?? "en").split("-")[0].toLowerCase();
  const pack = LOCALE_PACKS[localeKey] ?? LOCALE_PACKS.en;
  const chipOrder = getChipOrderForBucket(bucket);
  const mascot = getMascotStateForBucket(bucket);
  const placeholder = pack.placeholders[bucket];

  if (setting === "off") {
    return {
      id: "off-default",
      headline: "What are we building?",
      bucket,
      placeholder,
      chipOrder,
      mascotMood: mascot.mood,
      mascotBubble: mascot.bubble,
    };
  }

  const visit = options?.visitData ?? loadVisitData();
  const safeName = setting === "simple" ? null : sanitizeGreetingName(options?.rawName);

  let pool: GreetingLineTemplate[];

  if (setting === "simple") {
    pool = pack[bucket] ?? pack.fallback;
  } else {
    const isFirstVisit = !visit.firstVisitDone;
    const isLongAbsence =
      visit.firstVisitDone &&
      visit.lastSeenAt !== null &&
      now.getTime() - visit.lastSeenAt > SEVEN_DAYS_MS;

    const day = now.getDay(); // 0=Sun, 1=Mon, 5=Fri, 6=Sat
    const isWeekend = day === 0 || day === 6;
    const isMondayMorning = day === 1 && bucket === "morning";
    const isFridayNonMorning = day === 5 && bucket !== "morning" && bucket !== "late_night";

    if (isFirstVisit) {
      pool = pack.firstVisit;
    } else if (isLongAbsence) {
      pool = pack.longAbsence;
    } else if (bucket === "late_night") {
      pool = pack.lateNight;
    } else if (options?.seasonalOptIn) {
      const match = SEASONAL_GREETINGS.find(
        (s) => s.month === now.getMonth() + 1 && s.day === now.getDate(),
      );
      pool = match ? [match.line] : pack[bucket];
    } else if (isMondayMorning) {
      pool = pack.mondayMorning;
    } else if (isFridayNonMorning) {
      pool = pack.fridayWrap;
    } else if (isWeekend) {
      pool = pack.weekend;
    } else {
      pool = pack[bucket] ?? pack.fallback;
    }
  }

  const chosen = pickLineFromPool(pool, visit.sessionSeed, visit.lastGreetingId);
  const headline = safeName
    ? chosen.named.replace(/\{name\}/g, safeName)
    : chosen.anon;

  const subtitle =
    options?.resumeOptIn && options?.resumePageTitle
      ? `You left off on ${options.resumePageTitle}. Continue?`
      : undefined;

  return {
    id: chosen.id,
    headline,
    bucket,
    placeholder,
    chipOrder,
    mascotMood: mascot.mood,
    mascotBubble: mascot.bubble,
    subtitle,
  };
}

export function buildVoiceOpeningGreeting(options?: {
  now?: Date;
  rawName?: string | null;
  setting?: HomeGreetingSetting;
  locale?: string;
}): string {
  const now = options?.now ?? new Date();
  const bucket = getTimeBucket(now);
  const setting = options?.setting ?? loadHomeGreetingSetting();
  const localeKey = (options?.locale ?? "en").split("-")[0].toLowerCase();
  const pack = LOCALE_PACKS[localeKey] ?? LOCALE_PACKS.en;
  const tpl = pack.voiceOpening[bucket];

  if (setting === "off") {
    return "What are we working on?";
  }
  const safeName = setting === "simple" ? null : sanitizeGreetingName(options?.rawName);
  return safeName ? tpl.named.replace(/\{name\}/g, safeName) : tpl.anon;
}
