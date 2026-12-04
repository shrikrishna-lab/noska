import React from "react";

export interface CustomIconProps {
  size?: number;
  className?: string;
  strokeWidth?: number;
}

/** 1. Canvas — easel with paintbrush & swirl */
export function CanvasEaselIcon({ size = 14, className = "", strokeWidth = 1.75 }: CustomIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Top easel clamp */}
      <path d="M12 2.5v2" />
      <rect x="9.5" y="4.5" width="5" height="2" rx="1" />
      {/* Board */}
      <rect x="4" y="6.5" width="16" height="11" rx="1.5" />
      {/* Bottom tray & easel legs */}
      <path d="M7 17.5h10v1.5a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-1.5Z" />
      <path d="M8.5 20l-1.5 2.5" />
      <path d="M12 20v2.5" />
      <path d="M15.5 20l1.5 2.5" />
      {/* Paint swirl */}
      <path d="M11 10.5c-1.8 0-3 1.2-3 2.7 0 1.4 1.2 2.3 2.6 2.3 1.3 0 2.2-.8 2.9-1.7" />
      {/* Paintbrush */}
      <path d="M18.8 7.5 14.5 13.2" />
      <path d="M14.5 13.2c-.8.4-1.2 1.1-1.1 1.7.7.1 1.5-.3 1.9-1.1l3.5-6.3Z" />
    </svg>
  );
}

/** 2. Share — solid send arrow */
export function ShareSendIcon({ size = 14, className = "" }: CustomIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M21.426 2.574a1.5 1.5 0 0 0-1.55-.356L3.29 8.05a1.5 1.5 0 0 0-.15 2.74l6.37 3.185 4.49-4.49a.9.9 0 1 1 1.273 1.272l-4.49 4.49 3.186 6.37a1.5 1.5 0 0 0 2.74-.15l5.83-16.586a1.5 1.5 0 0 0-.113-1.307Z" />
    </svg>
  );
}

/** 3. Favorite — list document with heart (only the heart turns smooth pink when favorited) */
export function FavoriteCardHeartIcon({
  size = 15,
  className = "",
  strokeWidth = 1.85,
  isFavorited = false,
}: CustomIconProps & { isFavorited?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Document frame */}
      <path d="M12.5 5H6.5A2.5 2.5 0 0 0 4 7.5v10A2.5 2.5 0 0 0 6.5 20h9a2.5 2.5 0 0 0 2.5-2.5V12" />
      {/* List bullets + lines */}
      <circle cx="8" cy="10" r="0.6" fill="currentColor" />
      <path d="M10.5 10H13" />
      <circle cx="8" cy="13" r="0.6" fill="currentColor" />
      <path d="M10.5 13H14" />
      <circle cx="8" cy="16" r="0.6" fill="currentColor" />
      <path d="M10.5 16H14" />
      {/* Heart badge */}
      <path
        d="M18.2 9.2c-1.4-1-3-2.3-3-3.8a1.7 1.7 0 0 1 3-.9 1.7 1.7 0 0 1 3 .9c0 1.5-1.6 2.8-3 3.8Z"
        className="transition-all duration-300 ease-out"
        style={
          isFavorited
            ? { fill: "#E86A92", stroke: "#E86A92" }
            : { fill: "transparent", stroke: "currentColor" }
        }
      />
    </svg>
  );
}

/** 4. Copy link — chain link with click rays & cursor */
export function CopyLinkClickIcon({ size = 15, className = "", strokeWidth = 1.85 }: CustomIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Sparkle click rays */}
      <path d="M6.5 3.5v2" />
      <path d="M3.5 6.5h2" />
      <path d="M4.3 4.3l1.4 1.4" />
      {/* Diagonal link */}
      <path d="M9.5 14.5l-1.3 1.3a2.6 2.6 0 0 1-3.7-3.7l2.5-2.5a2.6 2.6 0 0 1 3.7 0" />
      <path d="M10.5 7.5l1.3-1.3a2.6 2.6 0 0 1 3.7 3.7l-1.3 1.3" />
      <path d="M9.2 12.8l3.6-3.6" />
      {/* Cursor arrow */}
      <path d="M13.5 13.5l2.2 6.8 1.5-2.3 2.5 1.8 1.2-1.2-1.8-2.5 2.3-1.5-7.9-1.1Z" />
    </svg>
  );
}

/** 5. Reading mode — solid open book */
export function ReadingBookIcon({ size = 15, className = "" }: CustomIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      {/* Left inner page */}
      <path d="M11.2 5.4C9.5 4.2 7.2 3.8 5.2 4.1a1.2 1.2 0 0 0-1 1.2v10.2a1.2 1.2 0 0 0 1.4 1.2c2-.3 4 .1 5.6 1.4V5.4Z" />
      {/* Right inner page */}
      <path d="M12.8 5.4c1.7-1.2 4-1.6 6-1.3a1.2 1.2 0 0 1 1 1.2v10.2a1.2 1.2 0 0 1-1.4 1.2c-2-.3-4 .1-5.6 1.4V5.4Z" />
      {/* Outer book cover base */}
      <path d="M2.5 7.2v10.6a1.4 1.4 0 0 0 1.7 1.4c2.4-.5 4.9-.1 7 1.3v-1.6c-2-1.2-4.3-1.6-6.7-1.2a.8.8 0 0 1-.9-.8V7.2h-1.1Zm19 0h-1.1v9.7a.8.8 0 0 1-.9.8c-2.4-.4-4.7 0-6.7 1.2v1.6c2.1-1.4 4.6-1.8 7-1.3a1.4 1.4 0 0 0 1.7-1.4V7.2Z" />
    </svg>
  );
}

/** 6. Invite — clean pentagon envelope */
export function InviteEnvelopeIcon({ size = 15, className = "", strokeWidth = 1.9 }: CustomIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 9.2a2 2 0 0 1 .9-1.66l6-4a2 2 0 0 1 2.2 0l6 4A2 2 0 0 1 20 9.2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9.2Z" />
      <path d="M7.5 10.5 12 13.5l4.5-3" />
    </svg>
  );
}

/** 7. Collab — solid three-person group */
export function CollabGroupIcon({ size = 14, className = "" }: CustomIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      {/* Center person */}
      <circle cx="12" cy="8.2" r="3" />
      <path d="M7.2 18.8c0-2.5 2.15-4.3 4.8-4.3s4.8 1.8 4.8 4.3a1.2 1.2 0 0 1-1.2 1.2H8.4a1.2 1.2 0 0 1-1.2-1.2Z" />
      {/* Left person */}
      <circle cx="6.2" cy="9.5" r="2.2" />
      <path d="M2.5 17.6c0-1.9 1.55-3.3 3.6-3.3.85 0 1.6.24 2.2.65a5.6 5.6 0 0 0-1.95 3.95H3.7a1.2 1.2 0 0 1-1.2-1.3Z" />
      {/* Right person */}
      <circle cx="17.8" cy="9.5" r="2.2" />
      <path d="M21.5 17.6a1.2 1.2 0 0 1-1.2 1.3h-2.65a5.6 5.6 0 0 0-1.95-3.95c.6-.41 1.35-.65 2.2-.65 2.05 0 3.6 1.4 3.6 3.3Z" />
    </svg>
  );
}

/** 8. Noska AI — calligraphic N-wave stroke with a subtle twinkling accent */
export function NoskaAITwinkleIcon({ size = 14, className = "" }: CustomIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Signature N-wave calligraphic stroke */}
      <path
        d="M4.2 16.8 L9.2 6.8 C10.1 5 12 5.4 11.6 7.5 L10.1 14.6 C9.7 16.5 11.4 17 12.6 15.2 L16 9.8 C16.9 8.4 18.4 9 17.9 10.8 L16.7 15.4 C16.3 16.9 17.7 17.4 19 16"
        strokeWidth="2.4"
        className="transition-transform duration-300 ease-out origin-center group-hover/ai:scale-105"
      />
      {/* Subtle twinkling star accent */}
      <path
        d="M19.5 3.2v2.6M18.2 4.5h2.6"
        strokeWidth="1.7"
        className="origin-[19.5px_4.5px] opacity-80 transition-all duration-300 ease-out group-hover/ai:scale-125 group-hover/ai:rotate-45 group-hover/ai:opacity-100"
      />
    </svg>
  );
}

/** 9. Time Finder — clock face with magnifying glass */
export function TimeFinderIcon({ size = 14, className = "", strokeWidth = 1.8 }: CustomIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Clock circle */}
      <circle cx="11" cy="11" r="7.5" />
      {/* Clock hands */}
      <path d="M11 7.5v3.5l2.2 1.3" />
      {/* Magnifying glass handle */}
      <path d="m16.5 16.5 4 4" />
    </svg>
  );
}
