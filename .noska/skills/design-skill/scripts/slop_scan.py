#!/usr/bin/env python3
"""Scan UI files for anti-slop blacklist violations (P0/P1)."""

from __future__ import annotations

import re
import sys
from pathlib import Path

BANNED_FILLER = re.compile(
    r"\b(Elevate|Seamless|Unleash|Supercharge|Revolutionize|Game-changer|Next-gen|Effortless|Delve|Tapestry)\b",
    re.IGNORECASE,
)
LOREM_RE = re.compile(r"\b(Lorem ipsum|John Doe|Acme Inc)\b", re.IGNORECASE)
TRANSITION_ALL_RE = re.compile(r"\btransition\s*:\s*all\b|transition-all\b")
OUTLINE_NONE_RE = re.compile(r"outline\s*:\s*none|outline-none")
PURE_BW_RE = re.compile(r"(#000000|#000\b|#ffffff|#fff\b)", re.IGNORECASE)
CLICKABLE_DIV_RE = re.compile(r"<div[^>]*\bonClick\s*=")
IMG_NO_ALT_RE = re.compile(r"<img(?![^>]*\balt=)[^>]*>")
EMOJI_ICON_RE = re.compile(r"[\U0001F300-\U0001FAFF]")


def scan_file(path: Path) -> tuple[list[str], list[str]]:
    p0: list[str] = []
    p1: list[str] = []
    lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()
    has_pure_black = False
    has_pure_white = False

    for idx, line in enumerate(lines, start=1):
        loc = f"{path}:{idx}"
        if LOREM_RE.search(line):
            p0.append(f"P0 {loc}: placeholder copy (Lorem ipsum / John Doe / Acme)")
        if TRANSITION_ALL_RE.search(line):
            p0.append(f"P0 {loc}: transition: all / transition-all is banned")
        if OUTLINE_NONE_RE.search(line) and "focus" not in line.lower() and "ring" not in line.lower():
            p0.append(f"P0 {loc}: outline: none without focus-visible replacement")
        if CLICKABLE_DIV_RE.search(line):
            p0.append(f"P0 {loc}: clickable <div> detected; use <button> or <a>")
        if IMG_NO_ALT_RE.search(line):
            p0.append(f"P0 {loc}: <img> missing alt attribute")
        if BANNED_FILLER.search(line):
            p1.append(f"P1 {loc}: banned marketing filler word")
        if EMOJI_ICON_RE.search(line):
            p1.append(f"P1 {loc}: emoji character found (avoid emojis as UI icons)")
        if re.search(r"#000000|#000\b", line, re.IGNORECASE):
            has_pure_black = True
        if re.search(r"#ffffff|#fff\b", line, re.IGNORECASE):
            has_pure_white = True

    if has_pure_black and has_pure_white:
        p1.append(f"P1 {path}:1: pure #000 and #fff both present in file")

    return p0, p1


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: slop_scan.py <file1> [<file2> ...]", file=sys.stderr)
        return 2

    all_p0: list[str] = []
    all_p1: list[str] = []
    for arg in sys.argv[1:]:
        path = Path(arg)
        if not path.is_file():
            continue
        p0, p1 = scan_file(path)
        all_p0.extend(p0)
        all_p1.extend(p1)

    for item in all_p0 + all_p1:
        print(item)

    if not all_p0 and not all_p1:
        print("PASS slop_scan: 0 issues")

    return 1 if all_p0 else 0


if __name__ == "__main__":
    raise SystemExit(main())
