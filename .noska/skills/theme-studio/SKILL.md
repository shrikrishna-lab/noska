---
name: theme-studio
description: Design, generate art for, and validate Claude-Code-style custom themes for Noska (`/custom-theme`).
---

# Noska Theme Studio Skill

Create calm, readable, visually expressive themes for Noska's AI Space (and optionally workspace-wide) with `theme.json`, `--nk-*` tokens, and decorative SVG art in the margins.

## Design Principles
1. **Calm UI, bold art in the margins**: Keep the central 60% reading column unobstructed (art opacity <= 0.15 if intersecting the reading column, or pushed outward to the margins).
2. **Mode honesty**: `mode: "light"` must have `bg0` relative luminance > 0.35; `mode: "dark"` must have `bg0` relative luminance <= 0.35.
3. **WCAG Contrast**:
   - `text` on `bg0`, `bg1`, and `surface`: >= 4.5:1
   - `muted` on `surface`: >= 3.0:1
   - `add` and `remove` on `surface`: >= 3.0:1
4. **Safe SVG Art**: Max 4 layers in `art[]`, each <= 500 KB, SVG/PNG/WebP only. Never include `<script>`, `on*=` attributes, or `javascript:` URIs.

## Scripts
- `python .noska/skills/theme-studio/scripts/gen_art.py <style> --out <path> [options]`
  - Styles: `halftone`, `mosaic`, `ascii`, `glow`, `flecks`
  - Supports `--mask <mask.txt>` for `mosaic` to turn an ASCII mask into colored glyph tiles.
- `python .noska/skills/theme-studio/scripts/check_contrast.py <path/to/theme.json>`
  - Validates schema, mode luminance, SVG sanitization, file size, and WCAG contrast.

## Output Layout
Themes live in `.noska/themes/<slug>/theme.json` (project scope) or `~/.noska/themes/<slug>/theme.json` (user scope), with art assets in `art/`.
