# Noska

## Custom themes

Noska supports Claude-Code-style visual themes (palette, gradient background, feathered margin SVG art, bubble/input chrome, and ANSI/ASCII fallback) via `/custom-theme` in AI Space or **Settings → Themes**.

### Built-in themes
- `halftone-dawn` — warm cream paper with terracotta halftone dots (`light`)
- `koi-mosaic` — aqua lagoon gradient with koi & lily-pad glyph mosaic (`light`)
- `honu-lagoon` — bright ocean sky with coral & gold sea-turtle mosaic (`light`)

### Commands (in AI Space)
- `/custom-theme list` — list available themes (`project > user > builtin`)
- `/custom-theme <slug>` — apply a theme to AI Space (creates one if missing)
- `/custom-theme new "<brief>"` — generate and apply a new theme from a prompt
- `/custom-theme preview <slug>` — preview temporarily (press `Esc` or wait 12s to revert)
- `/custom-theme remove <slug> --confirm` — remove a custom theme
- `/custom-theme reset` — restore the default Noska theme

### Authoring & sharing a theme
1. Create `.noska/themes/<slug>/theme.json` (project scope) or `~/.noska/themes/<slug>/theme.json` (user scope).
2. Generate SVG art in `art/` with `python .noska/skills/theme-studio/scripts/gen_art.py`.
3. Validate schema, mode luminance, SVG safety, and WCAG contrast:
   ```bash
   python .noska/skills/theme-studio/scripts/check_contrast.py .noska/themes/<slug>/theme.json
   ```
4. Share the `.noska/themes/<slug>/` folder in your repository so teammates inherit it automatically.


## Design-Skill

Noska AI includes a progressive **Design-Skill** (`.noska/skills/design-skill/SKILL.md`) that keeps only its frontmatter summary in context for non-UI tasks and loads the full workflow on demand for UI work.

### Triggers
- Any `/design <subcommand>` invocation
- UI design, redesign, polish, critique, or audit requests (e.g., *"make it look better"*, *"redesign this dashboard"*)
- Visual edits targeting UI files (`.tsx`, `.jsx`, `.vue`, `.svelte`, `.html`, `.css`, `.scss`)

### Commands
- `/design new "<brief>"` — full workflow (`Discover -> Direction -> Tokens -> Structure -> Build -> Critique -> Deliver`)
- `/design audit` / `/design critique` — **read-only** review (P0/P1/P2 findings, no file edits)
- `/design polish | normalize | distill | bolder | quieter | colorize | typeset | layout | animate | delight | adapt | harden | a11y | extract | system`
- `/design theme "<brief>"` — hands off palette & margin art to `theme-studio`

### Dials & Settings
Configured in `.noska/settings.json` (`design.enabled`, `design.dials`) and **Settings → Design**, or overridden inline:
```text
/design new "pricing page" variance=8 motion=2 density=3
```
- **Variance (1–10, default 6):** symmetric grid → editorial asymmetry
- **Motion (1–10, default 4):** static → choreographed (always honors `prefers-reduced-motion`)
- **Density (1–10, default 4):** airy gallery → cockpit data-dense

### Helper Scripts
- `python .noska/skills/design-skill/scripts/contrast.py <fg> <bg> | <tokens.json>`
- `python .noska/skills/design-skill/scripts/slop_scan.py <files...>`
- `python .noska/skills/design-skill/scripts/tokens_check.py <files...>`


## Noska Studio

Noska Studio is Noska AI's multi-studio routing, progressive skill-loading, and quality-gate system.

### Architecture
- **Protocol**: [protocol.md](.noska/studio/protocol.md) — injected as the base operating protocol.
- **Registry**: `.noska/studio/skills/<skill-id>/SKILL.md` (9 full skills + 167 catalog stubs across 20 studios), discovered dynamically in [noskaStudio.ts](src/lib/noskaStudio.ts).
- **Router**: Fast-path keyword scoring skips the LLM for clear single-studio requests; multi-domain requests use JSON-validated LLM routing with session caching for follow-ups. Trivial greetings skip routing.
- **Progressive Loader**: Keeps only the protocol + selected studio frontmatter index in context, loading full `SKILL.md` bodies only for the selected skills.
- **Runner & Quality Gate**: Topologically orders selected skills (`dependencies` as order hints only), resolves file conflicts by studio ownership (`design` > `coding` > `docs` > primary), and runs `.noska/studio/scripts/check_contrast.py` (`P0` blocks delivery, `P1`/`P2` report only).

### Commands & Settings
- `/studios` — list all studios with full/stub skill counts
- `/studio <id> <request>` — force a studio
- `/skill <id> <request>` — force a single skill
- `/route <request>` — dry-run router output as JSON
- `/reset-studio` — clear cached session routing
- Project defaults live in `.noska/studio.json` (`default`, `maxSecondary`, `maxSkills`, `confirmBeforeRun`).

### Extending Noska Studio
- **Add a studio**: Add a `SKILL.md` with `studio: <new-studio>` under `.noska/studio/skills/<skill-id>/SKILL.md` and add a keyword pattern in `STUDIO_PATTERNS` in `src/lib/noskaStudio.ts`.
- **Add a skill**: Create `.noska/studio/skills/<skill-id>/SKILL.md` with YAML frontmatter (`name`, `studio`, `description`, `inputs`, `outputs`, `dependencies`).
- **Promote a stub**: Replace `stub: true` and the stub body in `.noska/studio/skills/<skill-id>/SKILL.md` with the full `Process`, `Output`, and `Done when` sections.

### Settings Precedence & Security Model
- **Precedence**: `built-in defaults -> project .noska/studio.json -> user override (localStorage)`.
- **Key Storage**: Web mode supports WebCrypto `PBKDF2` + `AES-GCM` passphrase protection (random salt + random IV per key) or session-only in-memory storage. Native desktop OS keychain via Tauri is **not wired yet**.
- **Guard & Defenses**: Pattern-based prompt-injection detection is a warning signal only. The real defenses are `<data>` wrapping with tag escaping, scope-limited `BlockOps` validation, and user approval before applying writes.

### Known issues / to do at the end
- API key storage hardening (legacy plaintext config, keychain, iterations, auto-lock, forgot-passphrase). Must be done before any public release.
