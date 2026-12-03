import { getAuthUserId, supabase } from "../../lib/supabase";

export interface JournalPhoto {
  id: string;
  url: string;
  caption?: string;
}

export interface JournalBook {
  id: string;
  title: string;
  subtitle: string;
  quote: string;
  coverStyle: "landscape" | "linen" | "minimal" | "topo";
  coverImage: string;
  spineColor: string;
  accentColor: string;
  shelfSection: "current" | "all" | "archive";
  createdAt: string;
  updatedAt: string;
}

export interface JournalEntryRecord {
  id: string;
  bookId: string;
  entryDate: string; // YYYY-MM-DD
  title: string;
  reflectionText: string;
  mood: string;
  locationTag: string;
  quoteText: string;
  quoteAuthor: string;
  photos: JournalPhoto[];
  palette: string[];
  updatedAt: string;
}

const BOOKS_KEY = "noska_journal_books_v1";
const ENTRIES_KEY = "noska_journal_entries_v2";
export const JOURNAL_STORE_EVENT = "noska:journal-store-changed";

let activeJournalOwner: string | null = null;

function normalizeOwner(ownerId?: string | null): string {
  const trimmed = (ownerId ?? activeJournalOwner ?? "").trim();
  if (!trimmed || trimmed === "user_default" || trimmed === "user_me") return "anon";
  return trimmed;
}

function booksKeyFor(ownerId?: string | null): string {
  return `${BOOKS_KEY}:${normalizeOwner(ownerId)}`;
}

function entriesKeyFor(ownerId?: string | null): string {
  return `${ENTRIES_KEY}:${normalizeOwner(ownerId)}`;
}

function pendingKeyFor(baseKey: string): string {
  return `${baseKey}:pending`;
}

function readPendingIds(baseKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(pendingKeyFor(baseKey));
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function writePendingIds(baseKey: string, ids: Set<string>): void {
  try {
    localStorage.setItem(pendingKeyFor(baseKey), JSON.stringify([...ids]));
  } catch { /* ignore */ }
}

/**
 * Sets the active account owner for journal caching and purges legacy unscoped keys
 * so cached records from a prior account never render or export after switching accounts.
 */
export function setActiveJournalOwner(ownerId?: string | null): void {
  activeJournalOwner = ownerId && ownerId.trim() ? ownerId.trim() : null;
  try {
    localStorage.removeItem(BOOKS_KEY);
    localStorage.removeItem(ENTRIES_KEY);
  } catch { /* ignore */ }
}

export function clearJournalCaches(): void {
  activeJournalOwner = null;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(BOOKS_KEY) || k.startsWith(ENTRIES_KEY))) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) localStorage.removeItem(k);
  } catch { /* ignore */ }
}

export const DEFAULT_JOURNAL_BOOKS: JournalBook[] = [
  {
    id: "book_daily",
    title: "Daily Reflections",
    subtitle: "Morning intentions & evening clarity",
    quote: "you're gonna go far",
    coverStyle: "landscape",
    coverImage: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&q=80&auto=format&fit=crop",
    spineColor: "#18181b",
    accentColor: "#10b981",
    shelfSection: "current",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "book_creative",
    title: "Design & Ideas",
    subtitle: "Visual notes, quotes & sketches",
    quote: "The details make the design",
    coverStyle: "linen",
    coverImage: "https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=600&q=80&auto=format&fit=crop",
    spineColor: "#0f766e",
    accentColor: "#0ea5e9",
    shelfSection: "current",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "book_travel",
    title: "Field Notes & Trips",
    subtitle: "Places, postcards & snapshots",
    quote: "Collect moments, not things",
    coverStyle: "topo",
    coverImage: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=600&q=80&auto=format&fit=crop",
    spineColor: "#9a3412",
    accentColor: "#f59e0b",
    shelfSection: "all",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function notifyJournalChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(JOURNAL_STORE_EVENT));
  }
}

export function subscribeJournalStore(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(JOURNAL_STORE_EVENT, cb);
  return () => window.removeEventListener(JOURNAL_STORE_EVENT, cb);
}

export function loadJournalBooks(ownerId?: string | null): JournalBook[] {
  try {
    const raw = localStorage.getItem(booksKeyFor(ownerId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch { /* ignore */ }
  return DEFAULT_JOURNAL_BOOKS;
}

export function saveJournalBook(book: JournalBook, ownerId?: string | null): JournalBook[] {
  const key = booksKeyFor(ownerId);
  const books = loadJournalBooks(ownerId);
  const next = [book, ...books.filter((b) => b.id !== book.id)];
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch { /* ignore */ }
  const pending = readPendingIds(key);
  pending.add(book.id);
  writePendingIds(key, pending);
  notifyJournalChanged();
  void (async () => {
    const userId = await getAuthUserId();
    if (!userId) return;
    const authKey = booksKeyFor(userId);
    try {
      const { error } = await (supabase.from("journal_books" as any) as any).upsert({
        id: book.id,
        user_id: userId,
        title: book.title,
        subtitle: book.subtitle,
        quote: book.quote,
        cover_style: book.coverStyle,
        cover_image: book.coverImage,
        spine_color: book.spineColor,
        accent_color: book.accentColor,
        shelf_section: book.shelfSection,
        is_archived: book.shelfSection === "archive",
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });
      if (!error) {
        const p = readPendingIds(authKey);
        p.delete(book.id);
        writePendingIds(authKey, p);
        const pCur = readPendingIds(key);
        pCur.delete(book.id);
        writePendingIds(key, pCur);
      }
    } catch { /* ignore */ }
  })();
  return next;
}

export function deleteJournalBook(id: string, ownerId?: string | null): JournalBook[] {
  const key = booksKeyFor(ownerId);
  const books = loadJournalBooks(ownerId).filter((b) => b.id !== id);
  const next = books.length > 0 ? books : DEFAULT_JOURNAL_BOOKS;
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch { /* ignore */ }
  const p = readPendingIds(key);
  p.delete(id);
  writePendingIds(key, p);
  notifyJournalChanged();
  void (async () => {
    const userId = await getAuthUserId();
    if (!userId) return;
    try {
      await (supabase.from("journal_books" as any) as any).delete().eq("id", id).eq("user_id", userId);
    } catch { /* ignore */ }
  })();
  return next;
}

export async function fetchJournalBooksFromDb(ownerId?: string | null): Promise<JournalBook[]> {
  const userId = await getAuthUserId();
  const effectiveOwner = userId ?? ownerId ?? null;
  if (userId) setActiveJournalOwner(userId);
  const key = booksKeyFor(effectiveOwner);
  const local = loadJournalBooks(effectiveOwner);
  if (!userId) return local;
  try {
    const { data, error } = await (supabase.from("journal_books" as any) as any)
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (error || !Array.isArray(data)) return local;
    const dbBooks: JournalBook[] = data.map((row: any) => ({
      id: row.id,
      title: row.title,
      subtitle: row.subtitle || "",
      quote: row.quote || "",
      coverStyle: row.cover_style || "landscape",
      coverImage: row.cover_image || "",
      spineColor: row.spine_color || "#18181b",
      accentColor: row.accent_color || "#10b981",
      shelfSection: row.shelf_section || "current",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
    // Authoritative replace: drop non-pending cached records absent from this account's cloud result
    const pending = readPendingIds(key);
    const byId = new Map<string, JournalBook>();
    for (const b of dbBooks) byId.set(b.id, b);
    for (const b of local) {
      if (pending.has(b.id) && !byId.has(b.id)) byId.set(b.id, b);
    }
    const merged = byId.size > 0 ? Array.from(byId.values()) : DEFAULT_JOURNAL_BOOKS;
    localStorage.setItem(key, JSON.stringify(merged));
    return merged;
  } catch {
    return local;
  }
}

export function loadJournalEntries(bookId?: string, ownerId?: string | null): JournalEntryRecord[] {
  try {
    const raw = localStorage.getItem(entriesKeyFor(ownerId));
    const all: JournalEntryRecord[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(all)) return [];
    return bookId ? all.filter((e) => e.bookId === bookId) : all;
  } catch {
    return [];
  }
}

export function saveJournalEntry(entry: JournalEntryRecord, ownerId?: string | null): void {
  const key = entriesKeyFor(ownerId);
  const all = loadJournalEntries(undefined, ownerId);
  const next = [entry, ...all.filter((e) => e.id !== entry.id)];
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch { /* ignore */ }
  const pending = readPendingIds(key);
  pending.add(entry.id);
  writePendingIds(key, pending);
  notifyJournalChanged();
  void (async () => {
    const userId = await getAuthUserId();
    if (!userId) return;
    const authKey = entriesKeyFor(userId);
    try {
      const { error } = await (supabase.from("journal_entries" as any) as any).upsert({
        id: entry.id,
        user_id: userId,
        book_id: entry.bookId,
        entry_date: entry.entryDate,
        title: entry.title,
        reflection_text: entry.reflectionText,
        mood: entry.mood,
        location_tag: entry.locationTag,
        quote_text: entry.quoteText,
        quote_author: entry.quoteAuthor,
        photos_json: entry.photos,
        palette_json: entry.palette,
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });
      if (!error) {
        const p = readPendingIds(authKey);
        p.delete(entry.id);
        writePendingIds(authKey, p);
        const pCur = readPendingIds(key);
        pCur.delete(entry.id);
        writePendingIds(key, pCur);
      }
    } catch { /* ignore */ }
  })();
}

export async function fetchJournalEntriesFromDb(bookId?: string, ownerId?: string | null): Promise<JournalEntryRecord[]> {
  const userId = await getAuthUserId();
  const effectiveOwner = userId ?? ownerId ?? null;
  if (userId) setActiveJournalOwner(userId);
  const key = entriesKeyFor(effectiveOwner);
  const local = loadJournalEntries(undefined, effectiveOwner);
  if (!userId) return bookId ? local.filter((e) => e.bookId === bookId) : local;
  try {
    const { data, error } = await (supabase.from("journal_entries" as any) as any)
      .select("*")
      .eq("user_id", userId)
      .order("entry_date", { ascending: false });
    if (error || !Array.isArray(data)) return bookId ? local.filter((e) => e.bookId === bookId) : local;
    const dbEntries: JournalEntryRecord[] = data.map((row: any) => ({
      id: row.id,
      bookId: row.book_id || "book_daily",
      entryDate: row.entry_date,
      title: row.title || "",
      reflectionText: row.reflection_text || "",
      mood: row.mood || "calm",
      locationTag: row.location_tag || "",
      quoteText: row.quote_text || "",
      quoteAuthor: row.quote_author || "",
      photos: Array.isArray(row.photos_json) ? row.photos_json : [],
      palette: Array.isArray(row.palette_json) ? row.palette_json : [],
      updatedAt: row.updated_at,
    }));
    // Authoritative replace: drop non-pending cached records absent from this account's cloud result
    const pending = readPendingIds(key);
    const byId = new Map<string, JournalEntryRecord>();
    for (const e of dbEntries) byId.set(e.id, e);
    for (const e of local) {
      if (pending.has(e.id) && !byId.has(e.id)) byId.set(e.id, e);
    }
    const merged = Array.from(byId.values());
    localStorage.setItem(key, JSON.stringify(merged));
    return bookId ? merged.filter((e) => e.bookId === bookId) : merged;
  } catch {
    return bookId ? local.filter((e) => e.bookId === bookId) : local;
  }
}
