# D — Editor Interaction Spec

Status: drafted
Source: S2 — Intro to writing & editing in Notion (https://www.notion.com/help/writing-and-editing-basics); S3 — Delete & restore content in Notion (https://www.notion.com/help/duplicate-delete-and-restore-content)
Captured: S2 2026-10-17T15:59:17.286Z (13,692 chars; normalized copy: 405 lines); S3 2026-10-17T16:04:08.447Z (10,181 chars; normalized copy: 303 lines)
Method: Direct transcription of the official Notion Help pages (normalized copies and quote register in C), with repository code consulted only to name comparable components. Behavior described is documented behavior; inference is marked in the Confidence column.
Confidence: high = stated in the help text; medium = implied or mechanic not fully spelled out; low = inferred from grouping or adjacent passages.

Related docs: B §3 (block modification inventory), C Q-101–Q-124 (S2 quotes), C Q-201–Q-208 (S3 quotes), E (visual tokens), F (block/state schemas), G (components), H (key bindings only).

## Notation and scope

- Evidence cells cite `S2:<line>` or `S3:<line>` against the normalized captures recorded in C; line numbers are 1-based on the normalized file.
- Icons in the captured source render as replacement glyphs; they are normalized here as `+`, `⋮⋮`, `/`, `•••`, `[]`, `→`.
- Scope is block-level editing interaction documented on the Notion Help center. Visual typography tokens live in E; data shapes live in F; component mapping lives in G; shortcuts live in H.
- Areas the help center does not document are collected in §15 rather than invented.

## 1. Editor shell

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Block menu via plus | Click the `+` icon in the left margin | Opens the block menu (same menu opened by `/` or `⋮⋮`) | S2:45, S2:81 | high |
| Block handle | Hover a block | `⋮⋮` handle appears in the left margin; drag to move, click to open the action menu | S2:47 | high |
| Slash menu | Type `/` in an empty block | Opens the slash menu | S2:69 | high |
| Slash menu ordering | Open the slash menu | Most-used and recently used actions appear at the top | S2:77 | high |
| Page options | Click `•••` at the top right of the page | Opens page-level editing options | S2:327 | high |
| Typography choice | `•••` → Style | Choose Default, Serif, or Mono typography | S2:217, S2:329 | high |
| Small text | `•••` → Appearance & layout | Toggle small text | S2:219 | high |
| Full width | `•••` → Appearance & layout | Toggle full width | S2:221 | high |

## 2. Block handles and action menu

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Turn into | Block action menu | Convert the block to another block type | S2:49 | high |
| Color | Block action menu | Change block text/background color | S2:51 | high |
| Copy link to block | Block action menu or `•••` | Copies a link that targets the block | S2:53, S2:325 | high |
| Duplicate | Block action menu | Creates a copy of the block | S2:55 | high |
| Move to | Block action menu | Moves the block to another location | S2:57 | high |
| Delete | Block action menu | Deletes the block | S2:59 | high |
| Comment | Block action menu | Starts a comment on the block | S2:61 | high |
| Suggest edits | Block action menu | Enters suggestion mode for edits | S2:63 | medium |
| Ask AI | Block action menu | Invokes AI on the block | S2:65 | medium |
| Media actions | `•••` on a media block | Opens media-specific actions | S3:41–57 | medium |

## 3. Slash menu

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Insert block | `/` + block name | Inserts the named block | S2:71, S2:81 | high |
| Run action | `/` + action name | Runs the named action | S2:73 | high |
| Apply color | `/` + color name | Applies the named color | S2:75 | high |
| Recent ordering | Open the slash menu | Most-used and recent entries sit at the top | S2:77 | high |
| Inline content menu | Highlight text | Non-block `/` commands (links, colors, etc.) and `@` for dates/mentions | S2:185 | high |
| Mention person | `@` + person | Inserts a person mention | S2:187 | high |
| Mention page | `@` + page | Inserts a page mention | S2:189 | high |
| Date or reminder | `@` + date phrase | Inserts a date or reminder | S2:191 | high |
| Emoji | Emoji picker | Pick an emoji or upload a custom one | S2:193 | high |
| Embed by name | `/` + embed name | Prompts for the embed URL | S2:171 | high |

## 4. Block types

### 4.1 Basic blocks

| Block | Documented description | Evidence | Confidence |
|---|---|---|---|
| Text | "Just your regular old plain text!" | S2:85 | high |
| Page | "Adds a sub-page inside your page. You can put pages inside pages inside pages." | S2:87 | high |
| To-do list | "Checkboxes for tasks and such. Shortcut []." | S2:89 | high |
| Heading 1 | "The largest heading, can be easily added with shortcut /h1." | S2:91 | high |
| Heading 2 | "The medium-sized heading, can be easily added with shortcut /h2." | S2:93 | high |
| Heading 3 | "The smallest heading, can be easily added with shortcut /h3." | S2:95 | high |
| Table | "Creates a simple set of columns and rows." | S2:97 | high |
| Bulleted list | "Bullets. Shortcut - + space." | S2:99 | high |
| Numbered list | "Indents your list and automatically generates the next number." | S2:101 | high |
| Toggle list | "Creates a toggle that can contain other content, and can be opened or closed. You can create a toggle using the shortcut > + space. At this time, you'll need to open and close toggles manually — there's no way to open and close them all at once, or make them open or closed by default." | S2:103 | high |
| Quote | Block quote block | S2:105 | medium |
| Divider | "Shortcut ---." | S2:107 | high |
| Link to page | Links another page | S2:109 | medium |
| Callout | Emphasized callout container | S2:111 | medium |

### 4.2 Databases and views

| Block | Documented description | Evidence | Confidence |
|---|---|---|---|
| Database | "Add a database inline in the body of a Notion page. A great way to create a page that includes both writing and databases. Learn more about databases here →" | S2:115 | high |
| Table view | "Adds a table on your page." | S2:117 | high |
| Board view | "Adds a kanban board on your page." | S2:119 | high |
| Gallery view | "Adds a gallery on your page." | S2:121 | high |
| List view | "Adds a list more minimal than a table to your page." | S2:123 | high |
| Calendar view | "Adds a calendar on your page." | S2:125 | high |

### 4.3 Media

| Block | Documented description | Evidence | Confidence |
|---|---|---|---|
| Media (general) | "There are several types of media you can add, view, and play (audio/video) right in Notion." | S2:129 | high |
| Image | "Upload images or add images on your page." | S2:131 | high |
| Video | "Upload your own file or embed from YouTube, Vimeo, etc." | S2:133 | high |
| Audio | "Upload your own recording or embed from Spotify, Soundcloud, etc." | S2:135 | high |
| File | "Upload any sort of file to a page to store it exactly where you want it." | S2:137 | high |
| Code | "Add a block of code in any language, complete with formatting." | S2:139 | high |
| Web bookmark | "Add a clickable link preview of a URL to your page." | S2:141 | high |

### 4.4 Embeds

| Embed | Documented description | Evidence | Confidence |
|---|---|---|---|
| Embeds (general) | "You can embed content from 500+ apps directly into Notion. We created shortcuts for a few of the most popular apps, but /embed works for nearly any other." | S2:145 | high |
| Google Drive | Named embed shortcut | S2:147 | medium |
| Tweet | "Adds interactive/clickable tweets into your page (/tweet + enter for example)." | S2:149 | high |
| GitHub Gist | Named embed shortcut | S2:151 | medium |
| Google Maps | Named embed shortcut | S2:153 | medium |
| Framer | Named embed shortcut | S2:155 | medium |
| Invision | Named embed shortcut | S2:157 | medium |
| PDF | "You can either paste a link to a PDF or upload one to display it in full on your page." | S2:159 | high |
| Figma | "Embed a Figma file so it appears in your page." | S2:161 | high |
| Loom | "Embed a playable Loom recording in your page." | S2:163 | high |
| Typeform | "Embed a survey that people can complete entirely in Notion." | S2:165 | high |
| CodePen | Named embed shortcut | S2:167 | medium |
| Whimsical | Named embed shortcut | S2:169 | medium |
| Embed by URL | "Type / followed by the name of any embed to add it. All of these will prompt you to input the URL for the embed you want." | S2:171 | high |

### 4.5 Advanced blocks

| Block | Documented description | Evidence | Confidence |
|---|---|---|---|
| Inline equation | "Displays beautifully formatted mathematical characters and expressions." | S2:175 | high |
| Button | "Lets you automate specific actions with one click. Learn more here →" | S2:177 | high |
| Breadcrumb | Inserts an auto-generated breadcrumb | S2:179 | medium |
| Table of contents | "Adds a list of links to all the headings on your page." | S2:181 | high |

## 5. Inline options (`/` and `@`)

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Inline commands | Highlight text, then `/` | Non-block commands for the selection plus `@` for dates and mentions | S2:185 | high |
| Person mention | `@` + person | Inserts a person mention | S2:187 | high |
| Page mention | `@` + page | Inserts a page mention | S2:189 | high |
| Date/reminder | `@` + date phrase | Inserts a date or reminder | S2:191 | high |
| Emoji picker | Emoji trigger | Choose an emoji or upload a custom one | S2:193 | high |

## 6. Text styling

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Formatting menu | Highlight text | The editing menu appears with styling options | S2:215 | high |
| Typography | `•••` → Style | Default, Serif, or Mono | S2:217, S2:329 | high |
| Small text | `•••` → Appearance & layout | Toggles small text | S2:219 | high |
| Full width | `•••` → Appearance & layout | Toggles full width | S2:221 | high |
| Colors | Editing menu or `/` + color | Applies text/background color | S2:75, S2:215 | medium |

## 7. Selection

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Whole-block drag | Click-drag from the left or right page margin | Selects an entire block or multiple blocks | S2:229 | high |
| Partial in-block drag | Click-drag within a block | Selects/cuts/copies/pastes partial text across paragraphs, bullet lists, callouts, etc., without selecting whole blocks | S2:231 | high |
| Escape | In editing mode, press Esc | Selects the entire block | S2:233 | high |
| Partial cross-block | Drag across blocks | Partial text selection across blocks works on all platforms except Firefox | S2:235 | high |
| Mobile select | Double-tap | Selects content on mobile | S2:305 | medium |

## 8. Drag and drop

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Move any block | Drag any block, including table rows, board cards, and gallery cards | The block moves with the pointer | S2:251 | high |
| Handle drag | Drag the `⋮⋮` handle | Moves the block | S2:253 | high |
| Drop guides | While dragging | Blue guides show the drop target and nesting | S2:255 | high |
| Release | Release the pointer | Block drops at the guided position | S2:257 | high |
| Sidebar pages | Drag pages in the sidebar | Reorders/moves pages | S2:259 | medium |

## 9. Markdown-style input

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Bold | `**bold**` | Bold text | S2:267 | high |
| Italic | `*italic*` | Italic text | S2:269 | high |
| Inline code | Backtick-wrapped text | Inline code | S2:271 | high |
| Strikethrough | `~strikethrough~` | Struck text | S2:273 | high |
| Bulleted list | `*`, `-`, or `+` + space | Bulleted list item | S2:277 | high |
| To-do | `[]` | To-do checkbox | S2:279 | high |
| Numbered list | `1.`, `a.`, or `i.` + space | Numbered list item | S2:281 | high |
| Heading 1/2/3 | `#`/`##`/`###` + space | Heading of that level | S2:283–287 | high |
| Toggle | `>` + space | Toggle list | S2:289 | high |
| Quote | `"` + space | Quote block | S2:291 | high |

## 10. Word and character count

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Selection count | Select text | Editing menu shows word and character count for the selection | S2:243 | high |
| Example | Four selected blocks | Count reports 281 words | S2:245 | high |
| Whole page | `•••` menu | Word count for the entire page | S2:247 | medium |

## 11. Undo/redo and spell check

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Undo/redo | Standard undo/redo | Takes back the last action or reinstates it | S2:331 | high |
| Spell check | Typing | Browser spell check underlines suspected typos | S2:195, S2:197 | high |
| Disable spell check | Right-click an underlined typo | Disable spell check | S2:201–203 | high |
| Enable spell check | Right-click a word | Enable spell check | S2:205–209 | high |

## 12. Deleting and restoring

### 12.1 Deleting blocks

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Hover delete | `⋮⋮` on hover | Delete action available on the block | S3:41–57 | medium |
| Media delete | `•••` on media | Delete action for the media block | S3:41–57 | medium |
| Context menu | Right-click a block | Delete via the context menu | S3:41–57 | medium |
| Keyboard | Select block(s), press Delete | Deletes the selected blocks | S3:41–57 | medium |

### 12.2 Deleting pages

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Delete page | Page options | Moves the page to Trash | S3:63–71 | medium |

### 12.3 Trash

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Retention | Page in Trash | "By default, pages will remain in Trash for 30 days before they are permanently deleted from Trash." | S3:75 | high |
| Post-deletion | Permanently deleted page | Retained 30 days before inaccessible to all users, even workspace owners | S3:77 | high |
| Enterprise override | Enterprise Plan workspace owners | May customize these settings | S3:79 | high |

### 12.4 Archive

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Availability | Archive feature | Beta; Business/Enterprise plans | S3:101, S3:103 | high |
| Semantics | Archive a page | Marks it no longer current without deleting it | S3:105 | high |
| Procedure | Open page → top-right `•••` → Select Archive | Page is archived | S3:107–113 | high |
| Banner | Archived page | Yellow banner shows your name and archive date | S3:115 | high |
| Unarchive | Banner → Unarchive | Page is restored from archive | S3:117 | high |
| Not deletion | Archived page | Still accessible; archiving differs from deleting | S3:121, S3:123 | high |
| Search | Archived page | Hidden from search by default | S3:125 | high |
| Search filter | Filter → Content status → All pages (including archived) | Archived pages re-included in search | S3:127 | high |
| Links | Existing links to archived page | Links still work | S3:129 | high |
| Parent cascade | Archive a parent page | All child pages are archived automatically | S3:131 | high |
| Database content | Archive database content | Filtered out of the database view | S3:133 | high |
| View archived | Database Settings → View archived pages | Archived pages become viewable | S3:135 | high |

### 12.5 Version history

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Version cadence | Active editing | New version every 10 minutes, plus another version 2 minutes after the last edit | S3:139 | high |
| Review | Open a version | Highlighted changes, author of each change, preview before restore | S3:141 | high |
| Enterprise detail | Enterprise plans | History of all changes including who and when | S3:143 | high |
| Retention | Plan tier | 7 days Free, 30 days Plus, 90 days Business, any number of days Enterprise | S3:145–153 | high |
| Access | Page permissions | Requires at least Can edit access | S3:159 | high |
| Open | `•••` at top of page → Version history | Lists past versions | S3:161, S3:163–167 | high |
| Change grouping | Version view | Can edit how changes are grouped | S3:169 | high |
| Change coverage | Version view | Text edits, blocks added/deleted, some non-text changes (images, to-dos, callouts, colors), some simple table/database changes | S3:171–179 | high |
| Limit | Version view | "Won't capture every single change" | S3:181 | high |
| Mobile detail | Mobile | Detailed version comparison unavailable | S3:183 | high |
| Restore | Open version → Restore | Restores the page to that version | S3:185, S3:189 | high |
| Partial restore | Open version → copy blocks | Paste blocks into the current page | S3:187 | high |
| Bookmark/name | Version view | Bookmark and name a version | S3:189 | high |
| Reversibility | After restore | Can always go back to a prior state | S3:191 | high |
| Share version | Version URL | Share a version of a page or database via URL | S3:191–193 | medium |
| Database restore | Restore a database version | Restores all pages and properties, not page contents | S3:193 | high |
| Inline database | Inline DB options | Choose the restore option for the database | S3:195 | medium |
| Mobile flow | `•••` at top of page on mobile → Version history | Full list organized by time; tap a version to view; copy/paste or Restore | S3:201–207 | high |

### 12.6 Database properties

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Delete property | Database Settings → Edit Properties → choose property → Delete property | Property is deleted | S3:211–219 | high |
| Recovery | Settings → Edit Properties → Deleted Properties | Deleted properties are viewable, restorable, or permanently deletable | S3:223, S3:225–229 | high |
| Restore | Arrow beside a deleted property | Property is restored | S3:231 | high |
| Permanent delete | Trash can beside a deleted property | Property is permanently deleted | S3:231 | high |

## 13. Collaborative editing

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| Mention notification | `@` + person | Mentioned person is notified | S2:293 | high |
| Comment | Highlight text, then 💬 or cmd/ctrl+shift+m | Creates a comment on the selection | S2:295–299 | medium |
| Suggest edits | Block action menu | Suggestion mode for edits | S2:63 | medium |

## 14. Mobile differences

| Interaction | Trigger | Documented result | Evidence | Confidence |
|---|---|---|---|---|
| No slash commands | Mobile editor | `/` commands are unavailable on mobile | S2:303 | high |
| No hover icons | Mobile editor | Hover icons are unavailable; use the toolbar above the keyboard | S2:303 | high |
| Select | Double-tap | Selects content | S2:305 | medium |
| Add block | Tap `+` | Inserts a block | S2:307 | medium |
| Mention | `@` tagging | Inserts a mention | S2:311 | medium |
| Comment | Comment action | Creates a comment | S2:313 | medium |
| Insert image | Media action | Adds an image | S2:315 | medium |
| Mobile toolbar | Editing | Delete, indent, color/highlight, delete/duplicate, copy link, `•••` | S2:317–327 | medium |
| Version history | `•••` at top of page → Version history | Full list by time; tap to view; copy/paste or Restore | S3:201–207 | high |

## 15. Open questions

- **Esc dismissal of the slash menu** — the help center documents Esc only for whole-block selection (S2:233), not for closing the `/` menu. Behavior unknown.
- **Mobile parity** — mobile has no slash commands and no hover icons (S2:303); desktop interactions in §2–§8 have no documented mobile equivalent.
- **Undocumented menu actions** — Suggest edits (S2:63) and Ask AI (S2:65) appear in the block menu but their mechanics are not documented.
- **Version grouping UI** — the exact grouping controls in version history are not specified (S3:169).
- **FAQ answers not transcribed** — S2 FAQ topics (full width default, center/right align, disabling the `/` menu, copying text from multiple blocks) and S3 FAQ topics (accidental permanent delete, emptying trash, restoring versions older than 30 days) are listed but their answers are not captured; see C open questions.

## Sources

- S2 — Intro to writing & editing in Notion: https://www.notion.com/help/writing-and-editing-basics (captured 2026-10-17T15:59:17.286Z)
- S3 — Delete & restore content in Notion: https://www.notion.com/help/duplicate-delete-and-restore-content (captured 2026-10-17T16:04:08.447Z)
