#!/usr/bin/env python3
"""Validate theme.json schema, WCAG contrast, mode honesty, and SVG safety."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
KEBAB_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
PALETTE_KEYS = ["bg0", "bg1", "surface", "text", "muted", "accent", "link", "add", "remove"]
ANSI_KEYS = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"]
ANCHORS = {
    "top-left",
    "top",
    "top-right",
    "left-middle",
    "right-middle",
    "bottom-left",
    "bottom",
    "bottom-right",
}
ALLOWED_EXTS = {".svg", ".png", ".webp"}
MAX_ART_BYTES = 500 * 1024


def hex_to_rgb(hex_color: str) -> tuple[float, float, float]:
    h = hex_color.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore[return-value]


def relative_luminance(hex_color: str) -> float:
    def lin(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = hex_to_rgb(hex_color)
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def contrast_ratio(c1: str, c2: str) -> float:
    l1 = relative_luminance(c1)
    l2 = relative_luminance(c2)
    lighter, darker = max(l1, l2), min(l1, l2)
    return (lighter + 0.05) / (darker + 0.05)


def validate_svg_safe(svg_text: str, rel_file: str, errors: list[str]) -> None:
    lower = svg_text.lower()
    if "<script" in lower:
        errors.append(f"{rel_file}: SVG contains forbidden <script> tag")
    if re.search(r"\bon[a-z]+\s*=", lower):
        errors.append(f"{rel_file}: SVG contains forbidden inline event handler")
    if "javascript:" in lower:
        errors.append(f"{rel_file}: SVG contains forbidden javascript: URI")


def validate_theme(theme_path: Path) -> list[str]:
    errors: list[str] = []
    try:
        data = json.loads(theme_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [f"Failed to parse JSON: {exc}"]

    slug = data.get("slug", "")
    if not isinstance(slug, str) or not KEBAB_RE.match(slug):
        errors.append("slug must be non-empty kebab-case")
    elif slug != theme_path.parent.name:
        errors.append(f"slug '{slug}' must match folder name '{theme_path.parent.name}'")

    mode = data.get("mode")
    if mode not in ("light", "dark"):
        errors.append("mode must be 'light' or 'dark'")

    palette = data.get("palette")
    if not isinstance(palette, dict):
        errors.append("palette must be an object")
        return errors

    for key in PALETTE_KEYS:
        val = palette.get(key)
        if not isinstance(val, str) or not HEX_RE.match(val):
            errors.append(f"palette.{key} must be a #rrggbb hex color")

    if errors:
        return errors

    # Mode honesty check (bg0 luminance threshold 0.35)
    bg0_lum = relative_luminance(palette["bg0"])
    if mode == "light" and bg0_lum <= 0.35:
        errors.append(f"mode is 'light' but bg0 luminance is {bg0_lum:.3f} (must be > 0.35)")
    if mode == "dark" and bg0_lum > 0.35:
        errors.append(f"mode is 'dark' but bg0 luminance is {bg0_lum:.3f} (must be <= 0.35)")

    # Contrast checks
    checks = [
        ("text on bg0", palette["text"], palette["bg0"], 4.5),
        ("text on bg1", palette["text"], palette["bg1"], 4.5),
        ("text on surface", palette["text"], palette["surface"], 4.5),
        ("muted on surface", palette["muted"], palette["surface"], 3.0),
        ("add on surface", palette["add"], palette["surface"], 3.0),
        ("remove on surface", palette["remove"], palette["surface"], 3.0),
    ]
    for label, fg, bg, minimum in checks:
        ratio = contrast_ratio(fg, bg)
        if ratio < minimum:
            errors.append(f"Contrast {label} is {ratio:.2f}:1 (minimum {minimum:.1f}:1)")

    # Art layers
    art = data.get("art", [])
    if not isinstance(art, list) or len(art) > 4:
        errors.append("art must be a list of at most 4 layers")
    else:
        for idx, layer in enumerate(art):
            anchor = layer.get("anchor")
            if anchor not in ANCHORS:
                errors.append(f"art[{idx}].anchor '{anchor}' is invalid")
            rel_file = layer.get("file", "")
            art_file = (theme_path.parent / rel_file).resolve()
            if not art_file.exists():
                errors.append(f"art[{idx}].file '{rel_file}' does not exist")
                continue
            if art_file.suffix.lower() not in ALLOWED_EXTS:
                errors.append(f"art[{idx}].file '{rel_file}' must be SVG, PNG, or WebP")
            if art_file.stat().st_size > MAX_ART_BYTES:
                errors.append(f"art[{idx}].file '{rel_file}' exceeds 500 KB")
            if art_file.suffix.lower() == ".svg":
                validate_svg_safe(art_file.read_text(encoding="utf-8"), rel_file, errors)

    # ANSI + ASCII banner
    ansi = data.get("ansi")
    if not isinstance(ansi, dict) or any(k not in ansi for k in ANSI_KEYS):
        errors.append("ansi must include all 8 base colors")
    banner = data.get("ascii_banner")
    if not isinstance(banner, list) or not banner:
        errors.append("ascii_banner must be a non-empty list of strings")

    return errors


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: check_contrast.py <theme.json> [<theme.json> ...]", file=sys.stderr)
        return 2

    failed = False
    for arg in sys.argv[1:]:
        path = Path(arg)
        errs = validate_theme(path)
        if errs:
            failed = True
            print(f"FAIL {path}:")
            for err in errs:
                print(f"  - {err}")
        else:
            print(f"PASS {path}")

    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
