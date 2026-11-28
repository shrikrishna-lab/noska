# C — Research Evidence Log

Status: drafted
Sources: Notion Help Center captures (2026-10-17) + repository recon:
- S1 — Keyboard shortcuts — https://www.notion.com/help/keyboard-shortcuts
- S2 — Writing and editing basics — https://www.notion.com/help/writing-and-editing-basics
- S3 — Duplicate, delete, and restore content — https://www.notion.com/help/duplicate-delete-and-restore-content
- R — Repository recon (register in section 5)

Purpose: trace every documented behavior claim used by deliverables A/B/D–J to an exact captured line (`S#:line`) or recon pointer (`R#`), with short quotes and implementation implications for the Noska stack (React 19, TipTap/ProseMirror, Zustand, Supabase, dark-mode-first design system).

Quotes are reproduced from the normalized captures (see README Sources). Items flagged `[v]` should be re-checked word-for-word against the live page before any claim is upgraded to verified.

Confidence legend: verbatim, strongly supported, inferred `[i]`, unknown `[?]`.

## 1. Capture register

| Id | URL | Captured (UTC) | Chars | Lines | Normalized file |
|---|---|---|---|---|---|
| S1 | https://www.notion.com/help/keyboard-shortcuts | 2026-10-17 | 12,589 | 384 | notion-captures/notion-s1-keyboard-shortcuts.txt |
| S2 | https://www.notion.com/help/writing-and-editing-basics | 2026-10-17T15:59:17.286Z | 13,692 | 405 | notion-captures/notion-s2-writing-and-editing-basics.txt |
| S3 | https://www.notion.com/help/duplicate-delete-and-restore-content | 2026-10-17T16:04:08.447Z | 10,181 | 303 | notion-captures/notion-s3-duplicate-delete-and-restore-content.txt |

Original raw captures are preserved (JSON-escaped) under `.playwright-mcp/`. Normalized files with real newlines live under `%TEMP%\opencode\notion-captures\`.

## 2. Verbatim quote index

| Id | Quote / paraphrase | Ref | Notes |
|---|---|---|---|
| Q-101 | "Appears in the left margin whenever you hover over a new line. Click it to open a menu of content types you can add to your page." | S2:45 | add-block handle |
| Q-102 | "…appears in the left margin whenever you hover over a new line or content block. Click and drag to move a block. Or click it to open a menu of actions." | S2:47 | grip handle |
| Q-103 | "/ menu and commands: The easiest way to both add content to your page or apply any of the actions above…" | S2:69 | slash menu |
| Q-104 | "Just your regular old plain text!" | S2:85 | text block |
| Q-105 | "Adds a sub-page inside your page. You can put pages inside pages inside pages." | S2:87 | sub-page |
| Q-106 | "Bullets. Shortcut - + space." | S2:99 | punctuation `[v]` |
| Q-107 | "Indents your list and automatically generates the next number." | S2:101 | numbered list |
| Q-108 | "Creates larger text to break quotes out from the rest of your document." | S2:105 | quote block |
| Q-109 | "Creates a thin gray line to break up text. Shortcut ---." | S2:107 | divider |
| Q-110 | "…boxed text for tips, warnings, disclaimers, etc. With emoji!" | S2:111 | callout |
| Q-111 | "Add a database inline in the body…" | S2:115 | inline database |
| Q-112 | "…any language, complete with formatting" | S2:139 | code block |
| Q-113 | "…embed content from 500+ apps… /embed works for nearly any other" | S2:145 | embeds |
| Q-114 | "/tweet + enter" | S2:149 | tweet embed |
| Q-115 | "…options that aren't technically blocks. Instead, they're / commands… For dates or mentions, you can also @." | S2:185 | inline options |
| Q-116 | "Disable spell check" | S2:201–203 | right-click menu item |
| Q-117 | "Enable spell check" | S2:205–209 | right-click menu item |
| Q-118 | "Highlight any text to see the editing menu" | S2:215 | styling entry point |
| Q-119 | "Partial text selection across blocks will be supported on all platforms except Firefox. We're actively working with the Mozilla team…" | S2:235 | selection limitation |
| Q-120 | "Select the blocks you want to count." | S2:241 | word count |
| Q-121 | "…a four-block section might show 281 words" | S2:245 | count example |
| Q-122 | "…good way to nest bullets and to-do's" | S2:255 | blue guides |
| Q-123 | "…no / commands… no icons that appear on hover… editing toolbar located above your keyboard" | S2:303 | mobile; condensed `[v]` |
| Q-124 | "Message support" | S2:343 | FAQ pointer |
| Q-201 | "…retained for 30 days before they become inaccessible to all users, even workspace owners." | S3:77 | Trash retention |
| Q-202 | "Delete properties from a database" | S3:209 | section heading |
| Q-203 | Deleted properties: arrow restores, trash-can permanently and irreversibly deletes (paraphrase) | S3:231 | exact wording `[v]` |
| Q-204 | Database restore restores pages and properties but not page contents (paraphrase) | S3:193 | scope caveat |
| Q-205 | Version snapshots every 10 minutes of active editing, plus one 2 minutes after the last edit (paraphrase) | S3:139 | cadence |
| Q-206 | Tiers: Free 7 days / Plus 30 / Business 90 / Enterprise unlimited (paraphrase) | S3:143–153 | retention |
| Q-207 | Archived pages show a yellow banner and are hidden from search (paraphrase) | S3:123–125 | archive semantics |
| Q-208 | Restored version can be shared by URL (paraphrase) | S3:191 | sharing |

## 3. S2 evidence and implications

| Cluster | Evidence (quote/paraphrase) | Source | Confidence | Implementation implication | Open questions |
|---|---|---|---|---|---|
| Block handles | Q-101, Q-102 | S2:45–47 | verbatim | Gutter overlay with hover hit-zones; TipTap node decorations + React portal; debounce hover intent | Exact hit-zone sizes/animations `[v]` |
| Block menu | Turn into, Color, Copy link to block, Duplicate, Move to, Delete, Comment, Suggest edits, Ask AI, Word and character count | S2:49–67 | verbatim | Command registry keyed by node type; actions map to ProseMirror transactions and app services (comments, AI) | Which types support Color exactly `[v]`; scope of "Move to" `[v]` |
| Slash menu | Q-103; examples `/bullet` `/heading` `/delete` `/duplicate` `/red` | S2:69–75 | verbatim | TipTap suggestion plugin over a shared command registry; `/` should not fire inside code blocks | Full catalog + gating rules `[v]` |
| Slash recents | Most-used and recently-used blocks surface first | S2:77 | verbatim `[v]` | Persist usage counts (Zustand + Supabase) and rank commands | Ranking algorithm, reset behavior `[v]` |
| Basic blocks | Q-104, Q-105, Q-107, Q-108, Q-109, Q-110; to-do `[]`; headings `#`–`###` | S2:85–111 | verbatim | TipTap nodes: paragraph, pageLink, taskItem, heading, bulletList, orderedList, toggle, blockquote, horizontalRule, callout | Toggle persistence semantics `[v]` |
| Databases | Inline database + table/board/gallery/list/calendar views | S2:115–125 | verbatim | Database block hosting view switchers; data model separate from page content (Supabase tables) | Minimum viable view set for v1 `[?]` |
| Advanced blocks | Inline equation; Button; Breadcrumb; ToC | S2:175–181 | verbatim `[v]` | Equation needs a math renderer; ToC derives from heading nodes; breadcrumb from page tree | Button action model `[?]`; AI block scope `[?]` |
| Inline options | Q-115; person/page mention; date/reminder; emoji picker with custom upload | S2:185–193 | verbatim | TipTap mention extension + suggestion popovers; reminders require scheduling service | Reminder delivery channel `[?]` |
| Media blocks | Image, video, audio, file, code, web bookmark | S2:127–141 | verbatim | Upload pipeline (Supabase storage); bookmark fetch (edge function, SSRF care); oEmbed whitelist | Upload limits and plan gating `[?]` |
| Embeds | Q-113, Q-114; 12 named sources | S2:143–171 | verbatim | Provider whitelist with iframe sandbox; `/embed` fallback iframe; per-provider URL parsing | Full provider list and fallbacks `[?]` |
| Appearance | Typography Default/Serif/Mono; Small text; Full width; Q-118 | S2:215–221 | verbatim | Page-level settings in Zustand + persisted; CSS variables per typography mode | Per-block vs per-page scope `[v]` |
| Selection | Margin drag select; Q-119; Esc selects block | S2:229–235 | verbatim | ProseMirror selection commands + gutter drag mapping to NodeSelections | Firefox parity plan `[v]` |
| Word count | Q-120, Q-121; selection-scoped | S2:237–247 | verbatim | Count via `doc.textBetween(range)`; toolbar chip; page-level count in page options | Definition of "word" (spaces, CJK) `[v]` |
| Drag and drop | Q-122; blocks, table rows, board/gallery cards draggable | S2:249–259 | verbatim | ProseMirror dropcursor + custom drag preview; nesting guides; sidebar DnD with dnd-kit | Cross-page drop behavior `[?]` |
| Markdown input | `**` `*` backtick `~`; list/heading/toggle/quote inputs | S2:261–291 | verbatim | TipTap input rules; note `[]`, `>`, `"`, `~` are not all in default StarterKit — add custom rules | Conflict rules with IMEs `[v]` |
| Collaboration | Person mentions notify; Q-124; comments via icon or `cmd/ctrl + shift + m` | S2:293–299 | verbatim | Comments as separate entity with anchors (mark IDs); mention notifications service | Real-time transport choice `[?]` |
| Spell check | Q-116, Q-117; web uses browser, desktop built-in | S2:195–209 | verbatim | Web build: rely on browser `spellcheck`; no custom engine in v1 | Desktop (Electron) strategy `[?]` |
| Mobile | Q-123; double-tap drag; `+` menu; toolbar action list | S2:301–331 | verbatim | Coarse-pointer media queries; suppress hover/slash affordances; keyboard-adjacent toolbar component | Toolbar overflow behavior `[v]` |

## 4. S3 evidence and implications

| Cluster | Evidence (quote/paraphrase) | Source | Confidence | Implementation implication | Open questions |
|---|---|---|---|---|---|
| Deleting blocks | Grip menu; `•••` on media/sub-pages; mobile; right-click; `backspace`/`delete` | S3:40–57 | verbatim | Deletion must be Unicode-transaction-safe; right-click context menu on block chrome; keyboard delete only when block selected | Confirmation thresholds `[?]` |
| Deleting pages | Five documented ways incl. drag to Trash | S3:59–71 | verbatim | Sidebar drag-to-trash zone; page delete = soft delete | Accidental-delete undo window `[?]` |
| Trash retention | Q-201; Enterprise customization | S3:73–79 | verbatim | Add `deleted_at`/`archived_at` columns; scheduled purge (Supabase cron/edge fn) at 30 days; Enterprise override config | Purge job guarantees `[?]` |
| Trash UI | Search + filters (Last edited by/in, Teamspace); frozen content | S3:81–95 | verbatim | Trash view with filter parity; read-only rendering of trashed items | Snapshot rendering fidelity `[v]` |
| Trash mobile | `•••` top-left on iOS/Android | S3:97 | verbatim | Mobile navigation entry parity | — |
| Archive | Beta; Business/Enterprise; `•••` → Archive; yellow banner; unarchive | S3:99–117 | verbatim | Archive flag distinct from Trash; banner component; unarchive restore path | Beta scope in our v1 `[?]` |
| Archive semantics | Hidden from search; All pages filter includes archived; links work; parent cascade; db archived pages view | S3:119–135 | strongly supported | Search index excludes archived; parent cascade logic in tree operations | Cascade edge cases `[v]` |
| Version history | Q-205, Q-206; access ≥ Can edit | S3:137–161 | verbatim | Snapshot table + retention config per plan; capture on edit debounce (10 min + final 2 min) | Storage cost budget `[?]` |
| Change view | Renamed/moved/edited change types; highlights may be partial | S3:163–183 | strongly supported | Diff view with highlight layer; per-block diff algorithm | Diff granularity `[v]` |
| Restore | Q-208, Q-204; copy blocks; inline db choice; view caveats; mobile limits | S3:185–207 | verbatim | Restore = create new version from snapshot (non-destructive); copy-blocks uses clipboard write of slice | Clipboard format `[v]` |
| Property deletion | Q-202, Q-203 | S3:208–231 | verbatim | DB property soft-delete with Deleted Properties list; hard delete needs strong confirm | Restore fidelity (select/multi-select options) `[v]` |

## 5. R — repository recon register

| Id | Location | Relevance |
|---|---|---|
| R1 | HELP.md:508–515 | UI standards: dark-mode-first, 4px/8px rounding, spring 380/28, "Notion-quality feel" |
| R2 | HELP.md:519–529 | AI-forward feature goals for the editor |
| R3 | HELP.md:532 | Checked; not an A–J deliverable brief |
| R4 | HELP.md:549+ | Build Status; editor implementation listed as not started |
| R5 | features_list.md:13 | Feature list mention of editor work |
| R6 | MIGRATION_LOG.md:2730 | Migration context for editor area |
| R7 | docs/platform/mcp.md:89–97 | Platform docs touching editor integration |
| R8 | docs/integrations/ECOSYSTEM_ARCHITECTURE.md §6 | Architecture context |
| R9 | editor/ (37 files) + editor/interactive/ (5 files) | Current TipTap-based editor surface |
| R10 | ui/ (72 files) | Existing UI component inventory |
| R11 | Editor.tsx (onKeyDown handler) | Existing keyboard handling to reconcile with H |
| R12 | index.css | Design tokens for spacing/rounding/animation |
| R13 | PageOptionsMenu.tsx + test | Existing page-options surface (typography/full width analogues) |
| R14 | WidgetEditorBlock | Block/widget host used by the editor |

## 6. Consolidated open questions

1. Exact slash-menu catalog and gating rules (code blocks, tables). `[v]`
2. Slash menu recents ranking algorithm and reset behavior. `[v]`
3. Toggle list semantics: bulk expand/collapse, per-toggle persistence. `[v]`
4. Which block types support Color, and "Move to" scope. `[v]`
5. Word count definition (spaces, punctuation, non-Latin scripts). `[v]`
6. Firefox partial multi-block selection timeline (Notion-side). `[v]`
7. Version history diff granularity and storage budget for our snapshots. `[?]`
8. Trash purge and restore guarantees (children ordering, database items). `[?]`
9. Archive plan gating in our v1 (Beta on Business/Enterprise in Notion). `[?]`
10. Real-time collaboration transport for comments/mentions. `[?]`
11. Button and Ask AI action internals. `[?]`
12. Synced blocks behavior (page not yet captured). `[?]`
