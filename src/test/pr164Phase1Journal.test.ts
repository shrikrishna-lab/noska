import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_JOURNAL_BOOKS,
  loadJournalBooks,
  loadJournalEntries,
  saveJournalBook,
  saveJournalEntry,
  setActiveJournalOwner,
  type JournalBook,
  type JournalEntryRecord,
} from "../features/daily/journalDb";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

describe("Phase 1.3: journal cache scoping across account switches", () => {
  beforeEach(() => {
    const mem = createMemoryStorage();
    vi.stubGlobal("localStorage", mem);
  });

  it("isolates books and entries per account and purges legacy unscoped keys", () => {
    localStorage.setItem("noska_journal_books_v1", JSON.stringify([{ id: "legacy-book", title: "Legacy" }]));
    localStorage.setItem("noska_journal_entries_v2", JSON.stringify([{ id: "legacy-entry", title: "Legacy" }]));

    setActiveJournalOwner("user-a");
    expect(localStorage.getItem("noska_journal_books_v1")).toBeNull();
    expect(localStorage.getItem("noska_journal_entries_v2")).toBeNull();

    const bookA: JournalBook = { ...DEFAULT_JOURNAL_BOOKS[0], id: "book-a", title: "Account A Secret" };
    const entryA: JournalEntryRecord = {
      id: "entry-a",
      bookId: "book-a",
      entryDate: "2026-12-03",
      title: "Private A",
      reflectionText: "Account A private text",
      mood: "calm",
      locationTag: "",
      quoteText: "",
      quoteAuthor: "",
      photos: [],
      palette: [],
      updatedAt: new Date().toISOString(),
    };
    saveJournalBook(bookA, "user-a");
    saveJournalEntry(entryA, "user-a");

    expect(loadJournalBooks("user-a").some((b) => b.id === "book-a")).toBe(true);
    expect(loadJournalEntries(undefined, "user-a").some((e) => e.id === "entry-a")).toBe(true);

    // Switch to Account B: Account A's books and entries must NOT render or export
    setActiveJournalOwner("user-b");
    const booksB = loadJournalBooks("user-b");
    const entriesB = loadJournalEntries(undefined, "user-b");
    expect(booksB.some((b) => b.id === "book-a")).toBe(false);
    expect(entriesB).toHaveLength(0);
  });
});
