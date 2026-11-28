# B — Notion Editor Feature Inventory

Status: drafted
Source: Notion Help Center (captured 2026-10-17):
- S1 — Keyboard shortcuts —https://www.notion.com/help/keyboard-shortcuts
- S2 — Writing and editing basics — https://www.notion.com/help/writing-and-editing-basics
- S3 — Duplicate, delete, and restore content — https://www.notion.com/help/duplicate-delete-and-restore-content

Line references (`S#:line`) point into the normalized captures listed in the README Sources section. Statements describe behavior as documented by Notion's help content, not the behavior of our current implementation. Recon pointers (`R#`) refer to the register in C-research-evidence-log.md.

Confidence legend:
- verbatim — stated directly in captured help content
- strongly supported — stated and consistent across captured pages
- inferred `[i]` — implied by captured content, not stated
- unknown `[?]` — no evidence gathered

Flags: `[v]` queued for live verification in a real Notion workspace.

## 1. Editor shell and block handles

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Add-block handle (+) | Appears in the left margin on hover over a new line; opens a menu of content types to add | S2:45 | verbatim |
| Block handle (grip) | Appears in the left margin on hover over a new line or content block; click-drag moves the block, click opens an actions menu | S2:47 | verbatim |
| Handles are hover-revealed | Handles appear on hover rather than persistently | S2:45, S2:47 | verbatim |
| Sidebar drag | Dragging in the sidebar reorders, nests, and moves pages between sections | S2:259 | verbatim |
| Page options menu | Upper-right menu holds typography, Small text, Full width, and whole-page word count | S2:217–221, S2:247 | strongly supported |

## 2. Content types

### 2.1 Basic blocks

| Block | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Text | Plain text block | S2:85 | verbatim |
| Sub-page | Adds a page inside a page; nesting is recursive | S2:87 | verbatim |
| To-do | Checkbox item; markdown `[]` shortcut | S2:89, S2:279 | verbatim |
| Headings 1/2/3 | Three heading levels; `/h1` `/h2` `/h3`; `#`/`##`/`###` + space | S2:91–95, S2:283–287 | verbatim |
| Table (simple) | Table block listed under basic blocks | S2:97 | verbatim `[v]` |
| Bulleted list | Bullets; `-` + space input shortcut | S2:99, S2:277 | verbatim |
| Numbered list | Indents and auto-generates the next number | S2:101, S2:281 | verbatim |
| Toggle list | `>` + space; open/close manually; no bulk expand/collapse or default state documented | S2:103, S2:289 | strongly supported |
| Quote | Larger text to break quotes out of the document | S2:105, S2:291 | verbatim |
| Divider | Thin gray line; `---` input shortcut | S2:107 | verbatim |
| Link to page | Block-level link to a page | S2:109 | verbatim `[v]` |
| Callout | Boxed text for tips, warnings, disclaimers; supports emoji | S2:111 | verbatim |

### 2.2 Databases

| Block | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Inline database | Adds a database inline in the page body | S2:115 | verbatim |
| Table view | Database view: table | S2:117 | verbatim |
| Board view | Database view: board | S2:119 | verbatim |
| Gallery view | Database view: gallery | S2:121 | verbatim |
| List view | Database view: list | S2:123 | verbatim |
| Calendar view | Database view: calendar | S2:125 | verbatim |

### 2.3 Advanced blocks

| Block | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Inline equation | Inline math as an advanced block | S2:175 | verbatim |
| Button | Automates actions with one click | S2:177 | verbatim `[v]` |
| Breadcrumb | Auto-generated from page hierarchy | S2:179 | verbatim |
| Table of contents | Links to all headings on the page | S2:181 | verbatim |

## 3. Block modification and slash menu

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Turn into | Converts a block to another type, e.g. plain text into a heading, or into a page | S2:49 | verbatim |
| Color | Applies color; only for certain block types such as text, files, and web bookmarks | S2:51 | verbatim |
| Copy link to block | Copies an anchor link to the block | S2:53 | verbatim |
| Duplicate | Duplicates the block | S2:55 | verbatim |
| Move to | Moves the block elsewhere | S2:57 | verbatim |
| Delete | Deletes the block | S2:59 | verbatim |
| Comment | Comments attached to the block | S2:61 | verbatim |
| Suggest edits | Enters suggest-edits mode for the block | S2:63 | verbatim `[v]` |
| Ask AI | Sends the block to AI assistance | S2:65 | verbatim `[v]` |
| Word and character count | Counts the current selection from the block menu | S2:67 | verbatim |
| Slash menu | `/` opens a command surface that mirrors the + and grip menus | S2:69 | verbatim |
| Slash examples | `/bullet`, `/heading`, `/delete`, `/duplicate`, `/red` | S2:71–75 | verbatim |
| Slash ordering | Most-used and recently-used blocks surface at the top | S2:77 | verbatim `[v]` |

## 4. Inline options

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Not blocks | Inline options are `/` commands rather than blocks; dates and mentions also work via `@` | S2:185 | verbatim |
| Mention a person | Inline person mention (also used in discussions/comments) | S2:187, S2:297 | verbatim |
| Mention a page | Inline page link | S2:189 | verbatim |
| Date or reminder | Inserts a dynamic timestamp or a reminder that notifies | S2:191 | verbatim |
| Emoji | Emoji picker; `+` inside the picker uploads a custom emoji | S2:193 | verbatim `[v]` |
| Highlight menu | Selecting text reveals the editing menu | S2:215 | verbatim |

## 5. Media and embeds

### 5.1 Media blocks

| Block | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Audio/video overview | Add, view, and play audio and video | S2:129 | verbatim |
| Image | Image block | S2:131 | verbatim |
| Video | Upload or embed from YouTube/Vimeo | S2:133 | verbatim |
| Audio | Streaming sources such as Spotify/SoundCloud | S2:135 | verbatim |
| File | File attachment block | S2:137 | verbatim |
| Code | Code block with any language, with formatting | S2:139 | verbatim |
| Web bookmark | Clickable link preview | S2:141 | verbatim |

### 5.2 Embeds

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Embed | Embeds content from 500+ apps; `/embed` works for nearly any other source | S2:145 | verbatim |
| Named embed sources | Google Drive, Tweet, GitHub Gist, Google Maps, Framer, Invision, PDF, Figma, Loom, Typeform, CodePen, Whimsical | S2:147–169 | verbatim |
| URL prompt | Embeds prompt for a URL | S2:171 | verbatim |
| Tweet shortcut | `/tweet` + Enter | S2:149 | verbatim |

## 6. Appearance and typography

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Typography | Default, Serif, Mono via page options | S2:217 | verbatim |
| Small text | Page options → Appearance & layout | S2:219 | verbatim |
| Full width | Page options → Appearance & layout | S2:221 | verbatim |
| Text color / highlight | Block Color action; text color and highlight in the mobile toolbar | S2:51, S2:319 | verbatim |
| Center/right alignment | FAQ entry exists; no dedicated alignment control documented in captured content | S2:337 | inferred `[i]` `[v]` |
| Disable slash menu | FAQ entry exists ("disable the / menu"); answer not fully captured | S2:339 | unknown `[?]` |

## 7. Selection and word count

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Margin drag select | Dragging in the left margin selects entire block(s) | S2:229 | verbatim |
| Partial selection across blocks | Works across paragraphs, bullets, and callouts | S2:231 | verbatim |
| Esc selects block | Pressing Esc while in a block selects the whole block | S2:233 | verbatim |
| Firefox limitation | Partial multi-block selection is not yet supported on Firefox | S2:235 | verbatim |
| Selection word count | Select blocks → menu shows word and character count | S2:241–243 | verbatim |
| Selection-only | Counts are selection-scoped; whole-page count is in the page options menu | S2:247 | strongly supported |
| Copy across blocks | FAQ covers copying text from multiple blocks | S2:341 | verbatim `[v]` |

## 8. Drag and drop

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Draggable targets | Any block (including lines of text), table rows, and board/gallery cards | S2:251 | verbatim |
| Hover handle | Grip appears on hover as the drag handle | S2:253 | verbatim |
| Blue guides | Blue guides indicate drop position; useful for nesting bullets and to-dos | S2:255 | verbatim |
| Sidebar reorder | Sidebar drag reorders, nests, and moves pages between sections | S2:259 | verbatim |

## 9. Markdown input rules

| Input | Effect | Evidence | Confidence |
|---|---|---|---|
| `**` | Bold | S2:267 | verbatim |
| `*` | Italic | S2:269 | verbatim |
| Backtick | Inline code (key left of 1) | S2:271 | verbatim |
| `~` | Strikethrough | S2:273 | verbatim |
| `*`, `-`, or `+` + space | Bulleted list | S2:277 | verbatim |
| `[]` | To-do (no space needed) | S2:279 | verbatim |
| `1.` / `a.` / `i.` + space | Numbered list | S2:281 | verbatim |
| `#` + space | Heading 1 | S2:283 | verbatim |
| `##` + space | Heading 2 | S2:285 | verbatim |
| `###` + space | Heading 3 | S2:287 | verbatim |
| `>` + space | Toggle list | S2:289 | verbatim |
| `"` + space | Quote | S2:291 | verbatim |

## 10. Collaboration and comments

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Person mention | `@` a person inline, in a discussion, or in a comment; notifies them | S2:297 | verbatim |
| Comment | Highlight text, then comment icon or `cmd/ctrl + shift + m` | S2:299 | verbatim |
| Block comment | Comment action from the block grip menu | S2:61 | verbatim |
| Suggest edits | Suggest-edits mode available from the block menu | S2:63 | verbatim `[v]` |

## 11. Spell check

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Web | Browser spell check; toggled in browser settings | S2:197 | verbatim |
| Desktop | Built-in spell check on by default | S2:199 | verbatim |
| Disable | Right-click a misspelled word → "Disable spell check" | S2:201–203 | verbatim |
| Enable | Right-click any word → "Enable spell check" | S2:205–209 | verbatim |

## 12. Deletion, Trash, and archive

### 12.1 Deleting blocks

| Method | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Block menu | Grip menu → Delete | S3:41–43 | verbatim |
| Overflow menu | `•••` on images, embeds, sub-pages, and web bookmarks | S3:45–47 | verbatim |
| Mobile | Delete from the mobile block UI | S3:49 | verbatim |
| Right-click | Context menu delete | S3:51–53 | verbatim |
| Keyboard | Select block, press `backspace`/`delete` | S3:55–57 | verbatim |

### 12.2 Deleting pages

| Method | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Multiple paths | Five documented ways, including dragging the page to Trash | S3:59–69 | verbatim |
| Keyboard | `backspace`/`delete` with the page selected in the sidebar/page context | S3:71 | verbatim `[v]` |

### 12.3 Trash

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Retention | Items stay 30 days, then become inaccessible to all users, even workspace owners | S3:75–77 | verbatim |
| Plan customization | Can be customized on Enterprise | S3:79 | verbatim `[v]` |
| Location and search | Trash at the sidebar bottom; searchable; filters: Last edited by, Last edited in, Teamspace | S3:83–93 | verbatim |
| Frozen items | Content cannot be edited while trashed | S3:95 | verbatim |
| Mobile | Trash reachable from `•••` (top-left) on iOS/Android | S3:97 | verbatim |

### 12.4 Archive

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Availability | Archive is in Beta; Business/Enterprise plans | S3:101–103 | verbatim |
| Action | Page `•••` → Archive | S3:111–113 | verbatim |
| Banner | Archived pages show a yellow banner | S3:115 | verbatim |
| Unarchive | Restore from the banner/menu | S3:117 | verbatim |
| Visibility | Hidden from search; visible under Content status "All pages"; links still work; parent archive cascades | S3:123–131 | strongly supported |
| Archived db pages | A filtered database can reveal archived pages via DB Settings → View archived pages | S3:133 | verbatim `[v]` |

## 13. Version history and restore

### 13.1 History

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Cadence | Snapshot every 10 minutes of active editing, plus one 2 minutes after the last edit | S3:139 | verbatim |
| Retention tiers | Free 7 days, Plus 30, Business 90, Enterprise unlimited | S3:143–153 | verbatim |
| Access | Requires at least Can edit; open via `•••` → Version history | S3:159–161 | verbatim |
| Change types | Renamed, moved, edited, and more; changes are highlighted | S3:171–179 | verbatim |
| Partial coverage | Highlights emphasize changes but not necessarily everything that changed | S3:181 | strongly supported |
| Mobile limits | Version history on mobile is limited | S3:183 | strongly supported |

### 13.2 Restore

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Copy blocks | Copy blocks from an old version and paste into current | S3:187 | verbatim |
| Restore | Restore reverts the page to the selected version | S3:189 | verbatim |
| Sharing | A restored version can be shared by URL | S3:191 | strongly supported |
| Database scope | Restoring a database restores pages and their properties but not page contents | S3:193 | verbatim |
| Inline databases | When inline, choose what gets restored | S3:195 | verbatim `[v]` |
| Views | Database views have restore caveats | S3:197 | strongly supported |
| Mobile | Mobile restore flows are limited | S3:199–207 | strongly supported |

## 14. Database property deletion

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| Flow | Database Settings → Edit Properties → Delete | S3:213–219 | verbatim |
| Deleted Properties | Recovery list of deleted properties | S3:229 | verbatim |
| Restore vs permanent | Arrow restores the property; trash-can permanently and irreversibly deletes it | S3:231 | verbatim |

## 15. Mobile behavior

| Feature | Behavior (documented) | Evidence | Confidence |
|---|---|---|---|
| No slash commands | Mobile has no `/` menu, no hover icons; an editing toolbar sits above the keyboard | S2:303 | verbatim |
| Drag select | Double-tap and drag across blocks to select | S2:305 | verbatim |
| Block insert | `+` opens the full block menu | S2:307 | verbatim |
| Toolbar actions | Mention person/page, comment, insert image, delete content, indent/unindent, text color and highlight, block delete/duplicate, copy link to block (under `•••`) | S2:311–325 | verbatim |
| Style | Style control (typography) available on mobile | S2:329 | verbatim |
| Undo/redo | Toolbar undo and redo | S2:331 | verbatim |
| Trash and history | Trash via `•••` (S3:97); version history and restore are limited on mobile (S3:183, S3:199–207) | S3:97, S3:183, S3:199–207 | strongly supported |

## 16. Keyboard shortcuts (cross-reference)

| Item | Note | Evidence | Confidence |
|---|---|---|---|
| Full shortcut tables | Transcribed in H-keyboard-shortcuts.md (source S1) | S1 via H | verbatim |
| Comment shortcut | `cmd/ctrl + shift + m` | S2:299 | verbatim |
| Live-verify backlog | `cmd/ctrl + enter`, `/link`, `/math` vs `/latex` vs `/equation` | H `[v]` list | unknown `[?]` |

## 17. Coverage gaps and unknowns

- Slash-menu full catalog is not enumerated in the captured pages — only examples and the recents behavior. `[?]` Live enumeration queued `[v]`.
- Toggle open/close states: bulk expand/collapse and per-toggle default state are not documented. `[?]`
- Table block editing internals (row/column operations) are not documented in captured content. `[?]`
- Button and Ask AI action internals are not documented in captured content. `[?]`
- Synced blocks page was not captured (optional fourth source). `[?]`
- Page icon/cover controls are not described in the captured pages. `[?]`
- Every `[v]` flag above needs a live workspace check before final verification.
- Firefox partial multi-block selection is documented as in progress by Notion (S2:235).
