import React from "react";
import { Eye, EyeOff } from "lucide-react";

export type CalendarFilterChipVariant = "icon-only" | "short-name" | "action-label";

export interface CalendarChipSource {
  id: string;
  summary: string;
  backgroundColor?: string | null;
}

export interface CalendarFilterChipProps {
  calendar: CalendarChipSource;
  visible: boolean;
  onToggle: () => void;
  variant?: CalendarFilterChipVariant;
}

/** Strips redundant trailing "Calendar" word for compact labels and tooltips. */
export function formatCalendarShortName(summary: string): string {
  const trimmed = (summary || "Calendar").trim();
  const stripped = trimmed.replace(/\s+calendar$/i, "").trim();
  return stripped || trimmed;
}

/**
 * View-visibility filter toggle for one connected Google Calendar.
 * Never disconnects or stops background sync; only filters UI visibility.
 */
export function CalendarFilterChip({
  calendar,
  visible,
  onToggle,
  variant = "icon-only",
}: CalendarFilterChipProps) {
  const shortName = formatCalendarShortName(calendar.summary);
  const color = calendar.backgroundColor || "#3b82f6";
  const tooltip = visible
    ? `Hide ${shortName} from view — stays synced`
    : `Show ${shortName} in view`;
  const ariaLabel = visible
    ? `Hide ${shortName} calendar from view`
    : `Show ${shortName} calendar in view`;

  const baseInteractive =
    "inline-flex h-7 items-center justify-center rounded-[10px] border text-[11px] font-medium transition-all duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text)]/45 focus-visible:ring-offset-1";

  const stateClasses = visible
    ? "border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)] hover:bg-[var(--hover)]"
    : "border-dashed border-[var(--border)] bg-transparent text-[var(--muted)] opacity-60 hover:opacity-90 hover:bg-[var(--surface-1)]/40";

  if (variant === "icon-only") {
    return (
      <button
        type="button"
        onClick={onToggle}
        title={tooltip}
        aria-label={ariaLabel}
        aria-pressed={visible}
        data-cal-id={calendar.id}
        data-cal-visible={visible ? "true" : "false"}
        data-chip-variant="icon-only"
        className={`${baseInteractive} gap-1.5 px-2 ${stateClasses}`}
      >
        <span
          className={`size-2 rounded-full shrink-0 transition-opacity ${
            visible ? "opacity-100" : "opacity-40"
          }`}
          style={{ backgroundColor: color }}
        />
        {visible ? (
          <Eye
            size={13.5}
            strokeWidth={1.85}
            className="shrink-0"
            style={{ color }}
          />
        ) : (
          <EyeOff
            size={13.5}
            strokeWidth={1.85}
            className="shrink-0 text-[var(--muted)]"
          />
        )}
      </button>
    );
  }

  if (variant === "short-name") {
    return (
      <button
        type="button"
        onClick={onToggle}
        title={tooltip}
        aria-label={ariaLabel}
        aria-pressed={visible}
        data-cal-id={calendar.id}
        data-cal-visible={visible ? "true" : "false"}
        data-chip-variant="short-name"
        className={`${baseInteractive} gap-1.5 px-2.5 ${stateClasses}`}
      >
        <span
          className={`size-2 rounded-full shrink-0 transition-opacity ${
            visible ? "opacity-100" : "opacity-40"
          }`}
          style={{ backgroundColor: color }}
        />
        <span className={visible ? "" : "line-through decoration-[var(--muted)]/50"}>
          {shortName}
        </span>
        {visible ? (
          <Eye size={12.5} strokeWidth={1.85} className="shrink-0 opacity-75" />
        ) : (
          <EyeOff size={12.5} strokeWidth={1.85} className="shrink-0 opacity-75" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      title={tooltip}
      aria-label={ariaLabel}
      aria-pressed={visible}
      data-cal-id={calendar.id}
      data-cal-visible={visible ? "true" : "false"}
      data-chip-variant="action-label"
      className={`${baseInteractive} gap-1.5 px-2.5 ${stateClasses}`}
    >
      <span
        className={`size-2 rounded-full shrink-0 transition-opacity ${
          visible ? "opacity-100" : "opacity-40"
        }`}
        style={{ backgroundColor: color }}
      />
      {visible ? (
        <Eye size={12.5} strokeWidth={1.85} className="shrink-0 opacity-80" />
      ) : (
        <EyeOff size={12.5} strokeWidth={1.85} className="shrink-0 opacity-80" />
      )}
      <span>{visible ? "Hide" : "Show"}</span>
    </button>
  );
}

export default CalendarFilterChip;
