# Notion Editor — Reverse-Engineering Review Package (A–J)

Goal: before any editor implementation in Noska (an AI-first workspace inspired by Notion), produce a complete, evidence-backed review package covering how Notion's editor actually behaves — documented behavior (official help pages), interaction model, visuals, schemas, component architecture, keyboard shortcuts, test plan, and an implementation roadmap.

This package defines *what* to build and *why*, with a citation behind every claim. It does not modify application code.

## Deliverables and status

| # | File | Contents | Status |
|---|---|---|---|
| — | `README.md` | This index: status, sources, conventions | drafted |
| A | `A-executive-summary.md` | Executive summary | pending |
| B | `B-feature-inventory.md` | Feature inventory | drafted |
| C | `C-research-evidence-log.md` | Research evidence log | drafted |
| D | `D-editor-interaction-spec.md` | Editor interaction spec | pending |
| E | `E-visual-design-spec.md` | Visual design spec | pending |
| F | `F-block-and-state-schemas.md` | Block and state schemas | pending |
| G | `G-component-architecture.md` | Component architecture | pending |
| H | `H-keyboard-shortcuts.md` | Keyboard shortcut reference | drafted |
| I | `I-test-plan-and-results.md` | Test plan and results | pending |
| J | `J-implementation-roadmap.md` | Implementation roadmap | pending |

Status values: `pending` (not written) / `drafted` (written, not yet cross-verified) / `verified` (cross-checked against sources).

## Sources

| Tag | Source | Size | Captured |
|---|---|---|---|
| S1 | `https://www.notion.com/help/keyboard-shortcuts` | 12,589 chars / 384 lines | 2026-10-17T15:47:58.962Z |
| S2 | `https://www.notion.com/help/writing-and-editing-basics` | 13,692 chars / 405 lines | 2026-10-17T15:59:17.286Z |
| S3 | `https://www.notion.com/help/duplicate-delete-and-restore-content` | 10,181 chars / 303 lines | 2026-10-17T16:04:08.447Z |
| R | Repo recon: `editor/` sources (incl. `interactive/`), `ui/` tree, `HELP.md`, related docs | — | no capture file; file/line citations |

All three help pages were fetched with a headless browser (Playwright) on 2026-10-17 and persisted:

- Raw originals (JSON-wrapped capture payloads, kept as-is): `.playwright-mcp/notion-s1-keyboard-shortcuts.txt`, `.playwright-mcp/notion-s2-writing-and-editing-basics.txt`, `.playwright-mcp/notion-s3-duplicate-delete-and-restore-content.txt`.
- Normalized plain-text working copies (real newlines, UTF-8, no BOM): `%TEMP%\opencode\notion-captures\` — same base names.

Citations in deliverable documents reference the normalized copies as `S#:line` (e.g. `S1:41`). Footer copyright on all three pages: "© 2026 Notion Labs, Inc."

## Conventions

- Keyboard notation: `cmd/ctrl` means command on Mac, control on Windows/Linux (S1:41). Shortcuts are documented for English/QWERTY keyboards only; internationalization is on Notion's roadmap and out of scope here.
- Confidence labels used across deliverables: **verified** (live-checked in the product) / **strongly supported** (stated by an official source, single source) / **inferred** (derived from recon, flagged `[i]`) / **unknown** (flagged `[?]`).
- Open items queued for live product verification are flagged `[v]` where they appear; each deliverable ending with a backlog section also collects them in one table.
- No emoji glyphs are written into deliverables; emoji examples use shortcodes (`:apple`, `:clapping`).
- Verdicts are granular per item (per shortcut, per behavior) — a single unverified row does not downgrade a section.

## Build order

1. `README.md` + `H-keyboard-shortcuts.md`
2. `B-feature-inventory.md` + `C-research-evidence-log.md`
3. `D-editor-interaction-spec.md`, `E-visual-design-spec.md`, `F-block-and-state-schemas.md`, `G-component-architecture.md`
4. `I-test-plan-and-results.md`
5. `A-executive-summary.md` + `J-implementation-roadmap.md` (last; both depend on all prior deliverables)
