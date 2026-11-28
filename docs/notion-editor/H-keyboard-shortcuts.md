# H — Keyboard Shortcuts Reference

Status: drafted
Source: S1 — `https://www.notion.com/help/keyboard-shortcuts` (Notion Help Center, "Notion keyboard shortcuts | Notion Help")
Captured: 2026-10-17T15:47:58.962Z (12,589 chars; normalized copy: 384 lines)
Method: full-page text capture (headless browser), normalized to plain text; all rows below transcribed from the captured page in its published order.
Confidence legend: verified / strongly supported / inferred / unknown. Every row in sections 1–9 is *strongly supported* (verbatim from the single official source S1); exceptions are noted per row. Rows marked `[v]` are ambiguous and queued for live verification in Notion (section 10).

## Notation and scope

- `cmd/ctrl` = command on Mac, control on Windows and Linux — S1:41, captured verbatim: "You'll see cmd/ctrl used a lot below. This indicates command on Mac and control on Windows and Linux. These instructions are for English/QWERTY keyboards, but internationalization is on the roadmap!"
- Scope of this document: English/QWERTY keyboards only; internationalization is explicitly out of scope for Notion today (S1:41) and for Noska until the i18n roadmap lands.
- Modifier order is written as captured (e.g. `option + shift + click`), not alphabetized.
- No emoji glyphs are used in this document; emoji examples are written as shortcodes (`:apple`, `:clapping`).

## 1. Most popular

| Shortcut | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| cmd/ctrl + F | Any page | Search inside a page | — | S1:47 |
| cmd/ctrl + P or cmd/ctrl + K | Global | Open search or jump to a recently viewed page | Both bindings listed as equivalent | S1:49 |
| cmd/ctrl + L | Any page | Copy a page's URL | — | S1:51 |
| cmd/ctrl + [ | Navigation | Go back a page | — | S1:53 |
| cmd/ctrl + ] | Navigation | Go forward a page | — | S1:55 |
| ctrl + shift + K (Mac) or ctrl + K (Windows) | Database peek view | Go to previous database page | Binding differs per OS; "while in database peek view" | S1:57 |
| ctrl + shift + J (Mac) or ctrl + J (Windows) | Database peek view | Go to next database page | Binding differs per OS | S1:59 |
| cmd/ctrl + shift + L | Global | Toggle dark/light mode | — | S1:61 |

## 2. Desktop app only

| Shortcut | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| cmd/ctrl + N | Desktop app | Create a new page | Desktop app only | S1:65 |
| cmd/ctrl + shift + N | Desktop app | Open a new Notion window | Desktop app only | S1:67 |
| option + shift + click | Desktop app | Open a page as a new window | Mouse combination, not a key chord; captured verbatim as "option + shift + click" | S1:69 |
| cmd/ctrl + click | Desktop app | Open a link as a new Notion tab | Desktop app only | S1:71 |
| cmd/ctrl + T | Desktop app | Create a new Notion tab | Desktop app only | S1:73 |

## 3. Emoji

| Shortcut | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| `:` + emoji name | Text editing | Insert emoji by shortcode (captured examples: `:apple`, `:clapping`) | — | S1:75 |
| ctrl + cmd + space (Mac); windows key + . or windows key + ; (Windows) | Text editing | Open the emoji picker | Binding differs per OS; Windows offers two alternatives | S1:77 |

## 4. Markdown style

Inline, while typing:

| Shortcut | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| `**` | While typing | Bold | — | S1:81 |
| `*` | While typing | Italic | — | S1:83 |
| `` ` `` | While typing | Inline code | Captured note: "That's the symbol to the left of your 1 key." | S1:85 |
| `~` | While typing | Strikethrough | — | S1:87 |

At the beginning of any new line or existing block of content (S1:91, captured verbatim: "At the beginning of any new line or existing block of content, try these:"):

| Shortcut | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| `*`, `-`, or `+` + space | Line start | Bulleted list | Three interchangeable prefixes | S1:93 |
| `[]` + space | Line start | To-do checkbox | Captured note: "There's no space in between." | S1:95 |
| `1.`, `a.`, or `i.` + space | Line start | Numbered list | Three interchangeable prefixes | S1:97 |
| `#` + space | Line start | Heading 1 | — | S1:99 |
| `##` + space | Line start | Heading 2 | — | S1:101 |
| `###` + space | Line start | Heading 3 | — | S1:103 |
| `>` + space | Line start | Toggle list | — | S1:105 |
| `"` + space | Line start | Quote | — | S1:107 |

## 5. Create and style your content

| Shortcut | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| enter | Text editing | Insert a text line | — | S1:111 |
| shift + enter | Text editing | Line break within a block | — | S1:113 |
| cmd/ctrl + shift + M | Text selected / anywhere | Create a comment | — | S1:115 |
| `---` | Line start | Divider | — | S1:117 |
| cmd/ctrl + B | With text selected | Bold | — | S1:119 |
| cmd/ctrl + I | With text selected | Italic | — | S1:121 |
| cmd/ctrl + U | With text selected | Underline | — | S1:123 |
| cmd/ctrl + strike | With text selected | Strikethrough | Captured as "strike" | S1:125 |
| cmd/ctrl + K | With text selected | Link | Pasting a URL over a selection with cmd/ctrl + V also creates a link | S1:127 |
| cmd/ctrl + E | With text selected | Inline code | — | S1:129 |
| tab | With block selected | Nest (indent) a block | Captured: "Whenever you indent, you're nesting that block inside the block above it. If you select the parent, everything nested under it will also be selected." | S1:131 |
| shift + tab | With block selected | Un-nest (outdent) a block | — | S1:133 |
| `/turn` | Line start | Turn into | — | S1:135 |
| `/color` | Line start | Text/background color (also `/default`) | Captured example: "/blue, /blue background" | S1:137 |

Color shortcuts use OS-dependent chords — S1:139, captured verbatim: "cmd + option is the combination for Mac, and ctrl + shift is the combination for Windows and Linux". Captured caveat S1:141: "Windows machines might have ctrl + shift bound already by another function".

| Shortcut | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| cmd/ctrl + option (Mac) / cmd/ctrl + shift (Windows, Linux) + 0 | Line start | Plain text | digit key form captured as `cmd/ctrl + option/shift + 0` | S1:143 |
| … + 1 | Line start | Heading 1 | | S1:145 |
| … + 2 | Line start | Heading 2 | | S1:147 |
| … + 3 | Line start | Heading 3 | | S1:149 |
| … + 4 | Line start | To-do | | S1:151 |
| … + 5 | Line start | Bulleted list | | S1:153 |
| … + 6 | Line start | Numbered list | | S1:155 |
| … + 7 | Line start | Toggle | | S1:157 |
| … + 8 | Line start | Code | | S1:159 |
| … + 9 | Line start | New page — "or turn whatever you have on a line into a page" | | S1:161 |

View and manipulation basics:

| Shortcut | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| cmd/ctrl + + | Global | Zoom in | | S1:163 |
| cmd/ctrl + - | Global | Zoom out | | S1:165 |
| cmd/ctrl + shift + U | Page with parent | Go up one level | | S1:167 |
| cmd/ctrl + R or cmd/ctrl + D | Table, multiple cells selected | Fill cells right or down (respectively) | Captured: "when you have multiple cells selected" | S1:169 |
| option/alt + drag | Block | Duplicate the block by dragging | Mouse interaction | S1:171 |

## 6. Edit and move blocks

Framing quote — S1:175, captured verbatim: "Everything in Notion is a block — … These shortcuts let you edit whole blocks once they're selected."

| Shortcut | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| esc | Block selected / menu open | Select the current block; clear menus | | S1:177 |
| cmd/ctrl + A once | Page | Select the current block (a single press; pressing again selects more) | | S1:179 |
| space | Block selected | Open full-screen, or exit full-screen | Nuance recorded; see section 10 | S1:181 |
| arrow keys | Block selected | Move selection to the block in the arrow's direction | | S1:183 |
| shift + up / shift + down | Block selected | Expand selection up/down | | S1:185 |
| cmd + shift + click (Mac) / alt + shift + click (Windows, Linux) | Page | Select or de-select an entire block | Captured verbatim: "Use cmd + shift + click on Mac, and alt + shift + click on Windows/Linux to select or de-select an entire block." | S1:187 |
| shift + click | Page | Select a range of blocks | | S1:189 |
| — (indicator) | Selection menu | Shows word count and character count for selected blocks | Cross-ref S2:67, S2:243 | S1:191 |
| backspace / delete | Page, blocks selected | Delete selected blocks | | S1:193 |
| cmd/ctrl + D | Block selected | Duplicate the block | | S1:195 |
| enter | Block selected | Edit text — or open a page-in-a-page | | S1:197 |
| cmd/ctrl + / | Block selected | Edit/change blocks — menu with a "text box at the top of the menu" | | S1:199, S1:201 |
| cmd/ctrl + / | Database | Bulk edit selected rows | | S1:203 |
| cmd/ctrl + shift + arrow keys | Block selected | Move the block | | S1:205 |
| cmd/ctrl + option/alt + T | Page | Expand or close all toggle lists | | S1:207 |
| cmd/ctrl + shift + H | Text selected | Apply the last-used color | | S1:209 |

cmd/ctrl + enter — S1:211–219, captured verbatim: "modify the current block you're in. Modify means:" followed by the captured enumeration:

1. Open a page
2. Check or uncheck a to-do checkbox
3. Open or close a toggle list item
4. Make embeds or images full-screen

| cmd/ctrl + enter | Block selected | Modify the current block (see the four behaviors above) | `[v]` — the exact set of blocks each behavior applies to is not fully enumerated; see section 10 | S1:211–219 |

## 7. @ commands

| Trigger | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| @ + person | Text editing | Mention a person; they are notified; works in comments/discussions | | S1:223 |
| @ + page | Text editing | Inline link to a page; the mention auto-renames if the page is renamed | | S1:225 |
| @ + date | Text editing | Insert a date; natural wording accepted (captured examples: 'yesterday,' 'today,' 'tomorrow,' 'next Wednesday') | | S1:227 |
| @remind | Text editing | "Type @remind followed by a date in any format"; adjust date/time; a notification is sent | | S1:229 |
| esc | @-menu open | Dismiss the menu — "if you simply want to type @" | | S1:231 |

## 8. `[[` and `+` commands

| Trigger | Context | Expected behavior | Exceptions | Evidence |
|---|---|---|---|---|
| `[[` | Line start | Link to a page | | S1:235 |
| `[[` | Line start | Create a sub-page ("+ Add new sub-page") | | S1:237 |
| `[[` | Line start | Create a page elsewhere ("↗ Add new page in…") | | S1:239 |
| `+` | Line start | Create a sub-page | | S1:243 |
| `+` | Line start | Create a page elsewhere | | S1:245 |
| `+` | Line start | Link to a page | | S1:247 |

Captured tip — S1:249: "When you use [[, the dropdown menu will show page linking options first. When you use +, the dropdown menu will show page creation options first." Both menus offer all three actions; only the ordering differs.

## 9. Slash commands

S1:253, captured verbatim: "Pressing / in Notion brings up a full menu of content blocks…"

### Basic

| Command | Expected behavior | Evidence |
|---|---|---|
| /text, /plain | Plain text | S1:257 |
| /page | New page; opens on enter | S1:259 |
| /bullet | Bulleted list | S1:261 |
| /num | Numbered list | S1:263 |
| /todo | To-do | S1:265 |
| /toggle | Toggle | S1:267 |
| /div | Divider — captured: "light gray divider" | S1:269 |
| /quote | Quote — captured: "larger text" | S1:271 |
| /h1, /# | Heading 1 | S1:273 |
| /h2, /## | Heading 2 | S1:275 |
| /h3, /### | Heading 3 | S1:277 |
| /link | Link | S1:279 |

S1:281: "esc clears the / menu…"

### Inline

| Command | Expected behavior | Evidence |
|---|---|---|
| /mention | Mention a person or page | S1:285 |
| /date, /reminder | Date or reminder | S1:287 |
| /equation | TeX formula in line with your text | S1:289 |
| /emoji | Emoji | S1:291 |

### Media

| Command | Expected behavior | Evidence |
|---|---|---|
| /image | Image — upload or embed | S1:295 |
| /pdf | PDF | S1:297 |
| /book | Web bookmark | S1:299 |
| /video | Video — upload or embed from YouTube/Vimeo | S1:301 |
| /audio | Audio — upload or embed from SoundCloud/Spotify | S1:303 |
| /code | Code block | S1:305 |
| /file | File — upload | S1:307 |
| /embed | Embed — captured: "500+ embeds" | S1:309 |

### Advanced

| Command | Expected behavior | Evidence |
|---|---|---|
| /duplicate | Exact copy of the current block | S1:313 |
| /moveto | Move the block to a different page | S1:315 |
| /delete | Delete the block | S1:317 |
| /toc | Table of contents | S1:319 |
| /button, /template | Template button — duplicates a defined combination of blocks | S1:321 |
| /bread | Breadcrumb menu | S1:323 |
| /math, /latex | TeX equations | S1:325 |

## 10. Coverage and live-verification backlog

Coverage: this document transcribes 100% of the shortcut rows published on S1 (lines 41–325 of the normalized capture), in the page's own section order (S1:327–340 lists the same section set as the table of contents).

| # | Item | Why it is queued | Source refs |
|---|---|---|---|
| 1 | cmd/ctrl + enter modify-block semantics | Captured as an enumeration ("Modify means: …") without stating which block types each behavior covers; verify in live Notion | S1:211–219 |
| 2 | /link behavior | Listed but described only as "Link" | S1:279 |
| 3 | /math, /latex vs /equation | Same feature family, two entries; confirm whether they alias | S1:289, S1:325 |

Resolved during transcription (no live check needed): `option + shift + click` is verbatim in S1 (S1:69); the space full-screen nuance is captured as-is (S1:181); word/character count in the selection menu agrees across sources (S1:191 = S2:67 = S2:243).
