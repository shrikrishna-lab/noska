import React, { useId } from "react";
import type { MeetingFolderColor } from "../../lib/meetingStore";

export const FOLDER_COLORS: Array<{
  id: MeetingFolderColor;
  label: string;
  swatch: string;
  backTop: string;
  backBottom: string;
  frontTop: string;
  frontBottom: string;
}> = [
  {
    id: "charcoal",
    label: "Charcoal",
    swatch: "#262626",
    backTop: "#27272A",
    backBottom: "#18181B",
    frontTop: "rgba(63,63,70,0.68)",
    frontBottom: "rgba(24,24,27,0.88)",
  },
  {
    id: "indigo",
    label: "Indigo",
    swatch: "#4F46E5",
    backTop: "#4338CA",
    backBottom: "#312E81",
    frontTop: "rgba(99,102,241,0.65)",
    frontBottom: "rgba(49,46,129,0.88)",
  },
  {
    id: "sky",
    label: "Sky",
    swatch: "#0284C7",
    backTop: "#0369A1",
    backBottom: "#0C4A6E",
    frontTop: "rgba(56,189,248,0.62)",
    frontBottom: "rgba(12,74,110,0.86)",
  },
  {
    id: "emerald",
    label: "Emerald",
    swatch: "#059669",
    backTop: "#047857",
    backBottom: "#064E3B",
    frontTop: "rgba(52,211,153,0.62)",
    frontBottom: "rgba(6,78,59,0.86)",
  },
  {
    id: "amber",
    label: "Amber",
    swatch: "#D97706",
    backTop: "#B45309",
    backBottom: "#78350F",
    frontTop: "rgba(251,191,36,0.65)",
    frontBottom: "rgba(120,53,15,0.86)",
  },
  {
    id: "rose",
    label: "Rose",
    swatch: "#E11D48",
    backTop: "#BE123C",
    backBottom: "#881337",
    frontTop: "rgba(251,113,133,0.65)",
    frontBottom: "rgba(136,19,55,0.86)",
  },
  {
    id: "violet",
    label: "Violet",
    swatch: "#7C3AED",
    backTop: "#6D28D9",
    backBottom: "#4C1D95",
    frontTop: "rgba(167,139,250,0.65)",
    frontBottom: "rgba(76,29,149,0.88)",
  },
];

export function getFolderColorTheme(color?: MeetingFolderColor) {
  return FOLDER_COLORS.find((c) => c.id === color) ?? FOLDER_COLORS[0];
}

export function FolderGlyph({
  color = "charcoal",
  size = 44,
}: {
  color?: MeetingFolderColor;
  size?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const theme = getFolderColorTheme(color);
  const height = Math.round((size * 56) / 64);

  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 64 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.14)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`back-${uid}`} x1="32" y1="4" x2="32" y2="52" gradientUnits="userSpaceOnUse">
          <stop stopColor={theme.backTop} />
          <stop offset="1" stopColor={theme.backBottom} />
        </linearGradient>
        <linearGradient id={`front-${uid}`} x1="32" y1="16" x2="32" y2="52" gradientUnits="userSpaceOnUse">
          <stop stopColor={theme.frontTop} />
          <stop offset="1" stopColor={theme.frontBottom} />
        </linearGradient>
      </defs>

      {/* Back plate */}
      <rect x="4" y="6" width="56" height="44" rx="7" fill={`url(#back-${uid})`} />

      {/* Peeking white document sheets */}
      <g transform="rotate(6 44 26)">
        <rect x="28" y="12" width="24" height="28" rx="3" fill="#F4F4F5" stroke="rgba(0,0,0,0.06)" />
        <rect x="32" y="16" width="14" height="2" rx="1" fill="#D4D4D8" />
        <rect x="32" y="21" width="16" height="1.5" rx="0.75" fill="#E4E4E7" />
      </g>
      <rect x="20" y="9" width="25" height="30" rx="3" fill="#FAFAFA" stroke="rgba(0,0,0,0.06)" />
      <rect x="24" y="13.5" width="15" height="2" rx="1" fill="#D4D4D8" />
      <rect x="24" y="18" width="17" height="1.5" rx="0.75" fill="#E4E4E7" />

      <g transform="rotate(-7 20 26)">
        <rect x="10" y="9" width="26" height="31" rx="3.2" fill="#FFFFFF" stroke="rgba(0,0,0,0.07)" />
        <rect x="14" y="13.5" width="16" height="2.2" rx="1.1" fill="#D4D4D8" />
        <rect x="14" y="18.5" width="10" height="1.5" rx="0.75" fill="#E4E4E7" />
        <rect x="14" y="22" width="14" height="1.5" rx="0.75" fill="#E4E4E7" />
      </g>

      {/* Frosted glass front flap */}
      <path
        d="M3 20.5C3 17.7386 5.23858 15.5 8 15.5H27.8C29.4 15.5 30.9 16.25 31.85 17.55L33.35 19.6C34.3 20.9 35.8 21.65 37.4 21.65H56C58.7614 21.65 61 23.8886 61 26.65V45C61 48.3137 58.3137 51 55 51H9C5.68629 51 3 48.3137 3 45V20.5Z"
        fill={`url(#front-${uid})`}
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="0.9"
      />
      {/* Top glass edge highlight */}
      <path
        d="M5 18.5C5.7 17.1 7 16.3 8.6 16.3H27.5C28.9 16.3 30.2 16.95 31 18.05"
        stroke="rgba(255,255,255,0.42)"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
