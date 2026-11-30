#!/usr/bin/env python3
"""Flag hardcoded hex colors and magic pixel spacing values in UI components."""

from __future__ import annotations

import re
import sys
from pathlib import Path

HEX_RE = re.compile(r"#[0-9a-fA-F]{3,8}\b")
MAGIC_PX_RE = re.compile(r"(?:padding|margin|gap|top|left|right|bottom)\s*:\s*['\"]?\d+px")


def check_file(path: Path) -> list[str]:
    findings: list[str] = []
    lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()
    for idx, line in enumerate(lines, start=1):
        stripped = line.strip()
        if stripped.startswith("//") or stripped.startswith("/*"):
            continue
        if HEX_RE.search(line) and "var(--" not in line:
            findings.append(f"{path}:{idx}: hardcoded hex color ({HEX_RE.search(line).group(0)})")
        if MAGIC_PX_RE.search(line):
            findings.append(f"{path}:{idx}: magic pixel spacing ({MAGIC_PX_RE.search(line).group(0)})")
    return findings


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: tokens_check.py <file1> [<file2> ...]", file=sys.stderr)
        return 2

    all_findings: list[str] = []
    for arg in sys.argv[1:]:
        p = Path(arg)
        if p.is_file():
            all_findings.extend(check_file(p))

    for f in all_findings:
        print(f)
    if not all_findings:
        print("PASS tokens_check: 0 hardcoded tokens")
    return 1 if all_findings else 0


if __name__ == "__main__":
    raise SystemExit(main())
