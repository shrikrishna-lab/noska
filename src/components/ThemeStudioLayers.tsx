import React from "react";
import {
  clampArtLayerToSafeZone,
  mapThemeToNkTokens,
  sanitizeSvgMarkup,
  type ThemeJson,
} from "@/lib/themeStudio";

interface ThemeStudioLayersProps {
  theme: ThemeJson;
  contained?: boolean;
  compact?: boolean;
}

const ASCII_SPRITE_STYLES = `
@keyframes nk-swim-float {
  0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
  50% { transform: translate3d(4px, -10px, 0) rotate(1.2deg); }
}
@keyframes nk-swim-drift {
  0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
  50% { transform: translate3d(-5px, 8px, 0) rotate(-1.5deg); }
}
@keyframes nk-sway {
  0%, 100% { transform: rotate(0deg) translate3d(0, 0, 0); }
  50% { transform: rotate(2.2deg) translate3d(2px, -3px, 0); }
}
@keyframes nk-rain-fall {
  0% { transform: translate3d(0, -18px, 0); opacity: 0; }
  20% { opacity: 0.55; }
  85% { opacity: 0.45; }
  100% { transform: translate3d(0, 34px, 0); opacity: 0; }
}
@keyframes nk-bubble-rise {
  0% { transform: translate3d(0, 12px, 0) scale(0.85); opacity: 0; }
  30% { opacity: 0.7; }
  100% { transform: translate3d(-3px, -28px, 0) scale(1.05); opacity: 0; }
}
`;

/**
 * Renders a crisp pixel-ASCII sprite from a compact string grid.
 * Legend characters map to cell background + subtle ASCII glyph.
 */
function AsciiSprite({
  rows,
  palette,
  cellSize = 11,
  className = "",
  style,
}: {
  rows: string[];
  palette: Record<string, { bg: string; fg?: string; ch?: string }>;
  cellSize?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={`inline-flex flex-col select-none pointer-events-none ${className}`}
      style={style}
    >
      {rows.map((row, rIdx) => (
        <div key={rIdx} className="flex">
          {row.split("").map((key, cIdx) => {
            const cell = palette[key];
            if (!cell) {
              return (
                <span
                  key={cIdx}
                  style={{ width: cellSize, height: cellSize }}
                  className="inline-block"
                />
              );
            }
            return (
              <span
                key={cIdx}
                style={{
                  width: cellSize,
                  height: cellSize,
                  backgroundColor: cell.bg,
                  color: cell.fg ?? "rgba(255,255,255,0.68)",
                  fontSize: Math.max(6, Math.round(cellSize * 0.68)),
                  lineHeight: `${cellSize}px`,
                }}
                className="inline-flex items-center justify-center font-mono font-semibold rounded-[1.5px] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.22)]"
              >
                {cell.ch ?? key}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

const KOI_RIGHT_ROWS = [
  "....tt....",
  "...tOOt...",
  "..tOWWOt..",
  ".tOWOOOWt.",
  "..sOOOOOt.",
  ".sO$OO$Os.",
  "..tOWWOt..",
  "...tWWt...",
  "..sWttWs..",
  ".sW....Ws.",
];

const KOI_LEFT_ROWS = [
  "..tt......",
  ".tWWt.....",
  ".tWRWt....",
  "..sWKWt...",
  "..sWWWWt..",
  "...sWKKWt.",
  "....tWWt..",
  "...sWttWs.",
];

const LOTUS_PAD_ROWS = [
  ".gggg.",
  "gGppGg",
  "gGpPGg",
  "gGGGGg",
  ".gggg.",
];

const HONU_TURTLE_ROWS = [
  "...yy.....",
  "..yCCy....",
  ".yCCSCy...",
  "yCCSSCCy..",
  ".yCCSCyy..",
  "..yCCy..y.",
  ".y.yy..y..",
];

const REEF_FISH_ROWS = [
  "..ss...",
  ".sSSs..",
  "sSSSSs.",
  ".sSSs..",
  "..ss...",
];

function AnimatedThemeMarginArt({
  preset,
  compact = false,
  isDark = false,
}: {
  preset: NonNullable<ThemeJson["animation"]>;
  compact?: boolean;
  isDark?: boolean;
}) {
  const cell = compact ? 5 : 11;

  if (preset === "koi-mosaic" || preset === "midnight-koi") {
    const koiPalette = {
      t: { bg: isDark ? "rgba(240,247,246,0.75)" : "rgba(255,255,255,0.88)", fg: "#3a5a58", ch: "t" },
      W: { bg: isDark ? "#dce8e7" : "#ffffff", fg: "#6c8c89", ch: "s" },
      s: { bg: isDark ? "rgba(220,232,231,0.7)" : "rgba(255,255,255,0.82)", fg: "#537270", ch: ";" },
      O: { bg: "#e67038", fg: "#ffd4bd", ch: "s" },
      $: { bg: "#d45922", fg: "#ffcab0", ch: "$" },
      R: { bg: "#df5f4b", fg: "#ffd2cb", ch: "S" },
      K: { bg: isDark ? "#23353b" : "#384647", fg: "#9fb5b3", ch: "t" },
    };
    const lotusPalette = {
      g: { bg: isDark ? "#286b4e" : "#429660", fg: "#9ee2b5", ch: ":" },
      G: { bg: isDark ? "#1f5940" : "#2f7d4b", fg: "#8bd4a5", ch: "t" },
      p: { bg: "#e89ec1", fg: "#fff0f7", ch: "o" },
      P: { bg: "#f4c2da", fg: "#d86b9e", ch: "*" },
    };

    return (
      <>
        {/* Mosaic Tile Grid */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: isDark ? 0.14 : 0.22,
            backgroundImage: isDark
              ? "linear-gradient(to right, rgba(130,220,214,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(130,220,214,0.22) 1px, transparent 1px)"
              : "linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)",
            backgroundSize: compact ? "8px 8px" : "14px 14px",
          }}
        />
        {/* Right Margin Koi + Lotus */}
        <div
          className="absolute right-[3%] top-[20%] pointer-events-none"
          style={{ animation: "nk-swim-float 7.5s ease-in-out infinite" }}
        >
          <AsciiSprite rows={KOI_RIGHT_ROWS} palette={koiPalette} cellSize={cell} />
        </div>
        <div
          className="absolute right-[2%] top-[36%] pointer-events-none opacity-90"
          style={{ animation: "nk-swim-drift 9s ease-in-out infinite" }}
        >
          <AsciiSprite rows={LOTUS_PAD_ROWS} palette={lotusPalette} cellSize={Math.max(4, cell - 1)} />
        </div>
        {/* Left Margin Koi + Lotus */}
        <div
          className="absolute left-[2.5%] bottom-[10%] pointer-events-none"
          style={{ animation: "nk-swim-drift 8.2s ease-in-out infinite" }}
        >
          <AsciiSprite rows={KOI_LEFT_ROWS} palette={koiPalette} cellSize={cell} />
        </div>
        <div
          className="absolute left-[2%] bottom-[30%] pointer-events-none opacity-85"
          style={{ animation: "nk-swim-float 10s ease-in-out infinite" }}
        >
          <AsciiSprite rows={LOTUS_PAD_ROWS} palette={lotusPalette} cellSize={Math.max(4, cell - 1)} />
        </div>
      </>
    );
  }

  if (preset === "honu-lagoon") {
    const turtlePalette = {
      C: { bg: "#e25d7b", fg: "#ffd4df", ch: "S" },
      S: { bg: "#c94664", fg: "#ffc2d1", ch: "$" },
      y: { bg: "#ebd265", fg: "#755b14", ch: "t" },
    };
    const fishPalette = {
      s: { bg: "#e25d7b", fg: "#ffd5e0", ch: ";" },
      S: { bg: "#f0859f", fg: "#ffffff", ch: "S" },
    };
    const coralPalette = {
      y: { bg: "#ebd265", fg: "#7a5e10", ch: "X" },
      Y: { bg: "#f4e18b", fg: "#8f6f18", ch: "t" },
    };

    return (
      <>
        <div
          className="absolute right-[3%] top-[34%] pointer-events-none"
          style={{ animation: "nk-swim-float 7.8s ease-in-out infinite" }}
        >
          <AsciiSprite rows={HONU_TURTLE_ROWS} palette={turtlePalette} cellSize={cell} />
        </div>
        <div
          className="absolute right-[6%] top-[12%] pointer-events-none opacity-90"
          style={{ animation: "nk-swim-drift 9.5s ease-in-out infinite" }}
        >
          <AsciiSprite
            rows={["..yYy.", ".yYYy.", "..yY.."]}
            palette={coralPalette}
            cellSize={Math.max(4, cell - 1)}
          />
        </div>
        <div
          className="absolute left-[3%] top-[42%] pointer-events-none"
          style={{ animation: "nk-swim-drift 6.8s ease-in-out infinite" }}
        >
          <AsciiSprite rows={REEF_FISH_ROWS} palette={fishPalette} cellSize={cell} />
        </div>
        {/* Rising ocean bubbles */}
        {!compact && (
          <>
            <span
              className="absolute right-[9%] bottom-[26%] w-1.5 h-1.5 rounded-full bg-white/75"
              style={{ animation: "nk-bubble-rise 4.8s ease-in-out infinite" }}
            />
            <span
              className="absolute left-[8%] top-[34%] w-1.5 h-1.5 rounded-full bg-white/70"
              style={{ animation: "nk-bubble-rise 5.6s ease-in-out 1.2s infinite" }}
            />
          </>
        )}
      </>
    );
  }

  if (preset === "paper-garden") {
    return (
      <>
        {/* Left Botanical Leaves */}
        <svg
          viewBox="0 0 120 220"
          className="absolute left-0 bottom-0 h-[55%] w-auto opacity-85 pointer-events-none"
          style={{ animation: "nk-sway 9s ease-in-out infinite", transformOrigin: "bottom left" }}
        >
          <path d="M12 220 C24 150, 32 90, 48 25" stroke="#85a67f" strokeWidth="2.5" fill="none" />
          <ellipse cx="28" cy="165" rx="18" ry="8" transform="rotate(-28 28 165)" fill="#c9d7bf" />
          <ellipse cx="48" cy="145" rx="17" ry="8" transform="rotate(24 48 145)" fill="#b7cab0" />
          <ellipse cx="32" cy="112" rx="18" ry="8" transform="rotate(-24 32 112)" fill="#d4e0cb" />
          <ellipse cx="52" cy="92" rx="16" ry="7.5" transform="rotate(26 52 92)" fill="#bfd1b7" />
          <ellipse cx="42" cy="58" rx="15" ry="7" transform="rotate(-18 42 58)" fill="#cddbc5" />
        </svg>

        {/* Right Botanical Branch + Coral Rose */}
        <svg
          viewBox="0 0 140 260"
          className="absolute right-0 bottom-0 h-[62%] w-auto opacity-90 pointer-events-none"
          style={{ animation: "nk-sway 8.4s ease-in-out 0.6s infinite", transformOrigin: "bottom right" }}
        >
          <path d="M126 250 C105 190, 96 125, 82 40" stroke="#769971" strokeWidth="2.4" fill="none" />
          <circle cx="94" cy="70" r="10" fill="#77a06d" />
          <circle cx="114" cy="95" r="12" fill="#92b587" />
          <circle cx="76" cy="108" r="11" fill="#6b9463" />
          <circle cx="102" cy="135" r="13" fill="#b4cca9" />
          {/* Coral paper rose */}
          <g transform="translate(88, 205)">
            <circle cx="0" cy="0" r="20" fill="#e26b5b" />
            <circle cx="0" cy="0" r="13" fill="#ea8475" />
            <circle cx="0" cy="0" r="6" fill="#c94f41" />
          </g>
        </svg>
      </>
    );
  }

  if (preset === "emerald-pinboard") {
    return (
      <>
        {/* Architectural Paper Grid */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: 0.45,
            backgroundImage:
              "linear-gradient(to right, rgba(15,104,72,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,104,72,0.08) 1px, transparent 1px)",
            backgroundSize: compact ? "12px 12px" : "28px 28px",
          }}
        />
        {/* Margin Pinboard Sticky Notes */}
        <div
          className="absolute left-[3%] top-[22%] pointer-events-none rounded-md bg-[#f5dc5f] border border-black/10 shadow-sm"
          style={{
            width: compact ? 16 : 34,
            height: compact ? 16 : 34,
            transform: "rotate(-6deg)",
            animation: "nk-swim-float 8.5s ease-in-out infinite",
          }}
        />
        <div
          className="absolute right-[3.5%] top-[28%] pointer-events-none rounded-md bg-[#0f6848] border border-white/25 shadow-sm"
          style={{
            width: compact ? 14 : 28,
            height: compact ? 14 : 28,
            transform: "rotate(7deg)",
            animation: "nk-swim-drift 9.2s ease-in-out infinite",
          }}
        />
        <div
          className="absolute right-[4%] bottom-[18%] pointer-events-none rounded-md bg-[#f2a8d1] border border-black/10 shadow-sm"
          style={{
            width: compact ? 15 : 30,
            height: compact ? 12 : 24,
            transform: "rotate(-4deg)",
            animation: "nk-swim-float 7.6s ease-in-out 0.8s infinite",
          }}
        />
      </>
    );
  }

  if (preset === "tokyo-rain") {
    const drops = compact
      ? [
          { left: "6%", top: "14%", delay: "0s", ch: "│" },
          { left: "11%", top: "48%", delay: "1.1s", ch: "┆" },
          { left: "89%", top: "20%", delay: "0.5s", ch: "│" },
          { left: "93%", top: "56%", delay: "1.6s", ch: "·" },
        ]
      : [
          { left: "4%", top: "10%", delay: "0s", ch: "│" },
          { left: "7%", top: "38%", delay: "0.9s", ch: "┆" },
          { left: "5%", top: "68%", delay: "1.8s", ch: "│" },
          { left: "92%", top: "15%", delay: "0.4s", ch: "│" },
          { left: "95%", top: "45%", delay: "1.3s", ch: "┆" },
          { left: "91%", top: "74%", delay: "2.1s", ch: "│" },
        ];
    return (
      <>
        <div
          className="absolute right-[4%] top-[10%] rounded-full blur-2xl pointer-events-none"
          style={{
            width: compact ? 42 : 130,
            height: compact ? 42 : 130,
            background: "radial-gradient(circle, rgba(227,155,86,0.22) 0%, transparent 70%)",
          }}
        />
        {drops.map((d, i) => (
          <span
            key={i}
            className="absolute font-mono text-[#9ec4ea]/65 pointer-events-none select-none"
            style={{
              left: d.left,
              top: d.top,
              fontSize: compact ? 9 : 13,
              animation: `nk-rain-fall 2.8s linear ${d.delay} infinite`,
            }}
          >
            {d.ch}
          </span>
        ))}
      </>
    );
  }

  return null;
}

let keyframesInjected = false;
function ensureThemeStudioKeyframes() {
  if (keyframesInjected || typeof document === "undefined") return;
  if (document.getElementById("nk-theme-studio-keyframes")) {
    keyframesInjected = true;
    return;
  }
  const styleEl = document.createElement("style");
  styleEl.id = "nk-theme-studio-keyframes";
  styleEl.textContent = ASCII_SPRITE_STYLES;
  document.head.appendChild(styleEl);
  keyframesInjected = true;
}

export function ThemeStudioLayers({ theme, contained = true, compact = false }: ThemeStudioLayersProps) {
  React.useEffect(() => {
    ensureThemeStudioKeyframes();
  }, []);
  const tokens = mapThemeToNkTokens(theme);
  const grainOpacity = theme.background.grain ?? 0;
  const preset = theme.animation;

  return (
    <div
      aria-hidden="true"
      data-theme-studio-layers="true"
      data-theme-slug={theme.slug}
      className={`${contained ? "absolute" : "fixed"} inset-0 overflow-hidden pointer-events-none select-none z-0`}
      style={{
        background: tokens["--nk-gradient"],
      }}
    >

      {grainOpacity > 0 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: grainOpacity,
            backgroundImage:
              "radial-gradient(rgba(0,0,0,0.45) 0.6px, transparent 0.6px)",
            backgroundSize: "6px 6px",
          }}
        />
      )}

      {preset && (
        <AnimatedThemeMarginArt
          preset={preset}
          compact={compact}
          isDark={theme.mode === "dark"}
        />
      )}

      {theme.art.map((layer) => {
        if (!layer.svg) return null;
        const safe = sanitizeSvgMarkup(layer.svg);
        if (!safe.ok) return null;
        const layout = clampArtLayerToSafeZone(layer);
        const fadePx = `${layer.fade ?? 16}px`;
        const mask = `radial-gradient(closest-side, #000 calc(100% - ${fadePx}), transparent 100%)`;

        return (
          <div
            key={layer.id}
            data-art-layer={layer.id}
            className="nk-art absolute pointer-events-none"
            style={{
              left: `${layout.leftPct}%`,
              top: `${layout.topPct}%`,
              width: `${layout.widthPct}%`,
              opacity: layout.opacity,
              mixBlendMode: (layer.blend as React.CSSProperties["mixBlendMode"]) ?? "normal",
              WebkitMaskImage: mask,
              maskImage: mask,
            }}
            dangerouslySetInnerHTML={{ __html: safe.sanitized }}
          />
        );
      })}
    </div>
  );
}
