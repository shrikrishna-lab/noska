#!/usr/bin/env python3
"""Check WCAG contrast ratios for hex pairs or a W3C tokens.json file."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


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
    return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)


def extract_color(node: object) -> str | None:
    if isinstance(node, str) and HEX_RE.match(node):
        return node
    if isinstance(node, dict):
        val = node.get("$value") or node.get("value")
        if isinstance(val, str) and HEX_RE.match(val):
            return val
    return None


def check_pair(label: str, fg: str, bg: str) -> bool:
    ratio = contrast_ratio(fg, bg)
    body_pass = ratio >= 4.5
    ui_pass = ratio >= 3.0
    status = "PASS" if body_pass else ("PASS (large/UI only)" if ui_pass else "FAIL")
    print(f"{status:20s} {label}: {fg} on {bg} -> {ratio:.2f}:1")
    return body_pass


def main() -> int:
    args = sys.argv[1:]
    if len(args) == 2 and HEX_RE.match(args[0]) and HEX_RE.match(args[1]):
        ok = check_pair("pair", args[0], args[1])
        return 0 if ok else 1

    if len(args) == 1:
        path = Path(args[0])
        data = json.loads(path.read_text(encoding="utf-8"))
        colors = data.get("color", data)
        bg = extract_color(colors.get("bg"))
        surface = extract_color(colors.get("surface")) or bg
        text = extract_color(colors.get("text"))
        muted = extract_color(colors.get("muted"))
        accent = extract_color(colors.get("accent"))

        if not bg or not text:
            print("tokens.json must define color.bg and color.text as #rrggbb", file=sys.stderr)
            return 2

        ok = True
        ok = check_pair("text on bg", text, bg) and ok
        if surface and surface != bg:
            ok = check_pair("text on surface", text, surface) and ok
        if muted:
            ratio = contrast_ratio(muted, surface or bg)
            status = "PASS" if ratio >= 3.0 else "FAIL"
            print(f"{status:20s} muted on surface: {muted} on {surface or bg} -> {ratio:.2f}:1")
            if ratio < 3.0:
                ok = False
        if accent:
            ratio = contrast_ratio(accent, surface or bg)
            status = "PASS" if ratio >= 3.0 else "FAIL"
            print(f"{status:20s} accent on surface: {accent} on {surface or bg} -> {ratio:.2f}:1")
            if ratio < 3.0:
                ok = False
        return 0 if ok else 1

    print("Usage: contrast.py <fg_hex> <bg_hex> | <tokens.json>", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
