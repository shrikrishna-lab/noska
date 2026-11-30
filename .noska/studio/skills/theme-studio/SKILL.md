---
name: theme-studio
studio: design
description: Create or customize app themes, palettes, and dark/light modes with checked contrast.
inputs: ["brand-color", "mood", "existing-theme", "framework"]
outputs: ["tokens.json", "theme.css"]
dependencies: ["design-skill"]
---
# Theme Studio

## Process
1. Read the design thesis from the HANDOFF. If none exists, write a 1-line thesis first.
2. Define semantic roles, not raw colors: bg, surface, surface-raised, border, text, muted,
   accent, accent-contrast, success, warning, danger.
3. Build light and dark modes unless told otherwise.
   Dark is NOT inverted light: use a dark gray (not pure #000), raise elevation by lightening
   surfaces, and slightly desaturate the accent.
4. Add states for interactive tokens: hover, active, focus ring, disabled.
5. Declare contrast pairs and check them.
6. Export CSS variables with :root, [data-theme="dark"], and a prefers-color-scheme fallback.

## tokens.json format (required so scripts/check_contrast.py can read it)
{
  "modes": {
    "light": {"bg": "#FAFAF7", "text": "#1B1B18", "muted": "#5C5C55", "accent": "#0B6E63", "accent-contrast": "#FFFFFF"},
    "dark":  {"bg": "#14161A", "text": "#ECECE8", "muted": "#A3A39B", "accent": "#4FD1BE", "accent-contrast": "#0B1412"}
  },
  "pairs": [["text","bg",4.5], ["muted","bg",4.5], ["accent-contrast","accent",4.5]]
}
Every text/background combination used in the UI must appear in "pairs".
Use 6-digit hex values so the validator can parse them.

## Validate
python scripts/check_contrast.py <output-dir>
(body text >= 4.5, large text and UI borders >= 3.0)

## Done when
- [ ] Both modes exist and all declared pairs pass.
- [ ] Focus ring is visible against both bg and surface (>= 3:1).
- [ ] Accent is used for one role family. No rainbow UI.
- [ ] HANDOFF states the token names so code-gen uses them exactly.
