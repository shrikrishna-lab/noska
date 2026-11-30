#!/usr/bin/env python3
"""Reads tokens.json under the given dir and checks contrast pairs per mode.
Exit 0 = pass, 1 = fail. Last stdout line is JSON for the quality gate."""
import json, sys
from pathlib import Path


def _rgb(h: str):
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def _lum(h: str) -> float:
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = map(f, _rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a: str, b: str) -> float:
    hi, lo = sorted((_lum(a), _lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def main(root: str) -> int:
    files = list(Path(root).rglob("tokens.json"))
    if not files:
        print(json.dumps({"severity": "P1", "message": "no tokens.json found, contrast not checked"}))
        return 0
    failures = []
    for f in files:
        data = json.loads(f.read_text(encoding="utf-8"))
        for mode, colors in data.get("modes", {}).items():
            for fg, bg, minimum in data.get("pairs", []):
                if fg not in colors or bg not in colors:
                    failures.append(f"{f.name}[{mode}]: missing role {fg!r} or {bg!r}")
                    continue
                r = ratio(colors[fg], colors[bg])
                if r < minimum:
                    failures.append(f"{f.name}[{mode}]: {fg} on {bg} = {r:.2f} (need {minimum})")
    if failures:
        print("\n".join(failures))
        print(json.dumps({"severity": "P0", "message": "; ".join(failures)[:500]}))
        return 1
    print(json.dumps({"severity": "OK", "message": "all contrast pairs pass"}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "."))
