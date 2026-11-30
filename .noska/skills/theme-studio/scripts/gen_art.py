#!/usr/bin/env python3
"""Stdlib-only SVG art generator for Noska Theme Studio."""

from __future__ import annotations

import argparse
import math
import os
import random
import xml.sax.saxutils as sax
from pathlib import Path


def _esc(val: str) -> str:
    return sax.escape(val, {'"': "&quot;", "'": "&apos;"})


def gen_halftone(
    width: int,
    height: int,
    color1: str,
    color2: str,
    angle: float,
    seed: int,
) -> str:
    rng = random.Random(seed)
    step = 14
    cx, cy = width * 0.55, height * 0.55
    max_r = math.hypot(width, height) * 0.52
    rad = math.radians(angle)
    cos_a, sin_a = math.cos(rad), math.sin(rad)

    circles: list[str] = []
    grid_range = range(-width, width * 2, step)
    for gx in grid_range:
        for gy in grid_range:
            dx = gx - cx
            dy = gy - cy
            rx = cx + dx * cos_a - dy * sin_a
            ry = cy + dx * sin_a + dy * cos_a
            if rx < -step or rx > width + step or ry < -step or ry > height + step:
                continue
            dist = math.hypot(rx - cx, ry - cy) / max_r
            if dist > 1.05:
                continue
            falloff = max(0.0, 1.0 - dist)
            radius = round((step * 0.42) * (falloff ** 1.15) + rng.uniform(-0.15, 0.15), 2)
            if radius < 0.7:
                continue
            fill = color1 if dist < 0.62 else color2
            opacity = round(max(0.18, min(0.92, 0.25 + falloff * 0.7)), 2)
            circles.append(
                f'<circle cx="{rx:.1f}" cy="{ry:.1f}" r="{radius}" fill="{_esc(fill)}" fill-opacity="{opacity}" />'
            )

    body = "\n  ".join(circles)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}" fill="none">\n  {body}\n</svg>\n'
    )


def gen_mosaic(
    width: int,
    height: int,
    mask_path: str | None,
    colors: dict[str, str],
    glyphs: str,
    seed: int,
) -> str:
    rng = random.Random(seed)
    if mask_path and os.path.exists(mask_path):
        lines = [line.rstrip("\r\n") for line in Path(mask_path).read_text(encoding="utf-8").splitlines()]
    else:
        lines = [
            "  ..oo..  ",
            " .oXXXXo. ",
            ".oXOOOOXo.",
            ".oXOOOOXo.",
            " .oXXXXo. ",
            "  ..oo..  ",
        ]

    rows = max(1, len(lines))
    cols = max(1, max((len(l) for l in lines), default=1))
    tile = min(width / cols, height / rows)
    ox = (width - cols * tile) / 2.0
    oy = (height - rows * tile) / 2.0
    gap = max(1.0, tile * 0.08)
    size = tile - gap
    radius = round(size * 0.14, 2)
    font_size = round(size * 0.56, 2)

    default_palette = [
        colors.get("primary", "#e8743b"),
        colors.get("secondary", "#ffffff"),
        colors.get("tertiary", "#2e9b57"),
        colors.get("dark", "#12302f"),
    ]
    char_map = {
        "X": colors.get("primary", default_palette[0]),
        "O": colors.get("secondary", default_palette[1]),
        "G": colors.get("tertiary", default_palette[2]),
        "D": colors.get("dark", default_palette[3]),
        "o": colors.get("tertiary", default_palette[2]),
        "+": colors.get("primary", default_palette[0]),
        "*": colors.get("secondary", default_palette[1]),
        "#": colors.get("dark", default_palette[3]),
    }

    items: list[str] = []
    for r, line in enumerate(lines):
        for c, ch in enumerate(line):
            if ch in (" ", "."):
                continue
            fill = char_map.get(ch, default_palette[(r + c) % len(default_palette)])
            x = ox + c * tile + gap / 2.0
            y = oy + r * tile + gap / 2.0
            glyph = rng.choice(glyphs)
            text_color = "#12302f" if fill.lower() in ("#ffffff", "#f4fbfa", "#fef3c7", "#fde68a") else "#ffffff"
            items.append(
                f'<rect x="{x:.1f}" y="{y:.1f}" width="{size:.1f}" height="{size:.1f}" '
                f'rx="{radius}" fill="{_esc(fill)}" fill-opacity="0.92" />'
            )
            items.append(
                f'<text x="{x + size / 2:.1f}" y="{y + size * 0.68:.1f}" '
                f'text-anchor="middle" font-family="ui-monospace, monospace" '
                f'font-size="{font_size}" fill="{text_color}" fill-opacity="0.65">{_esc(glyph)}</text>'
            )

    body = "\n  ".join(items)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}">\n  {body}\n</svg>\n'
    )


def gen_flecks(width: int, height: int, color1: str, color2: str, seed: int) -> str:
    rng = random.Random(seed)
    items: list[str] = []
    for _ in range(38):
        x = rng.uniform(width * 0.08, width * 0.92)
        y = rng.uniform(height * 0.08, height * 0.92)
        r = rng.uniform(1.2, 4.2)
        fill = color1 if rng.random() < 0.65 else color2
        op = round(rng.uniform(0.22, 0.72), 2)
        items.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{_esc(fill)}" fill-opacity="{op}" />')
    body = "\n  ".join(items)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}" fill="none">\n  {body}\n</svg>\n'
    )


def gen_glow(width: int, height: int, color1: str, color2: str) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}">\n'
        f'  <defs>\n'
        f'    <radialGradient id="g1" cx="50%" cy="50%" r="50%">\n'
        f'      <stop offset="0%" stop-color="{_esc(color1)}" stop-opacity="0.72" />\n'
        f'      <stop offset="55%" stop-color="{_esc(color2)}" stop-opacity="0.28" />\n'
        f'      <stop offset="100%" stop-color="{_esc(color2)}" stop-opacity="0" />\n'
        f'    </radialGradient>\n'
        f'  </defs>\n'
        f'  <circle cx="{width / 2:.1f}" cy="{height / 2:.1f}" r="{min(width, height) * 0.46:.1f}" fill="url(#g1)" />\n'
        f'</svg>\n'
    )


def gen_ascii(width: int, height: int, color1: str, lines_text: str) -> str:
    lines = lines_text.split("\\n")
    line_h = 18
    start_y = max(24.0, (height - len(lines) * line_h) / 2.0 + 14)
    nodes = [
        f'<text x="16" y="{start_y + i * line_h:.1f}" font-family="ui-monospace, monospace" '
        f'font-size="14" fill="{_esc(color1)}" fill-opacity="0.82">{_esc(line)}</text>'
        for i, line in enumerate(lines)
    ]
    body = "\n  ".join(nodes)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
        f'width="{width}" height="{height}">\n  {body}\n</svg>\n'
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate SVG art layers for Noska Theme Studio.")
    parser.add_argument("style", choices=["halftone", "mosaic", "flecks", "glow", "ascii"])
    parser.add_argument("--out", required=True, help="Output SVG file path")
    parser.add_argument("--width", type=int, default=320)
    parser.add_argument("--height", type=int, default=320)
    parser.add_argument("--color1", default="#e8743b")
    parser.add_argument("--color2", default="#1d6f8a")
    parser.add_argument("--color3", default="#2e9b57")
    parser.add_argument("--dark", default="#12302f")
    parser.add_argument("--angle", type=float, default=22.0)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--mask", help="Optional ASCII mask file for mosaic style")
    parser.add_argument("--glyphs", default="$%X;:+t")
    parser.add_argument("--text", default="  ><(((o>  \\n  ~ ~ ~ ~  ")
    args = parser.parse_args()

    if args.style == "halftone":
        svg = gen_halftone(args.width, args.height, args.color1, args.color2, args.angle, args.seed)
    elif args.style == "mosaic":
        svg = gen_mosaic(
            args.width,
            args.height,
            args.mask,
            {
                "primary": args.color1,
                "secondary": args.color2,
                "tertiary": args.color3,
                "dark": args.dark,
            },
            args.glyphs,
            args.seed,
        )
    elif args.style == "flecks":
        svg = gen_flecks(args.width, args.height, args.color1, args.color2, args.seed)
    elif args.style == "glow":
        svg = gen_glow(args.width, args.height, args.color1, args.color2)
    else:
        svg = gen_ascii(args.width, args.height, args.color1, args.text)

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(svg, encoding="utf-8")
    print(f"Generated {args.style} SVG -> {out_path} ({len(svg.encode('utf-8'))} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
