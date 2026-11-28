import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import {
  DEFAULT_FOCUS_DURATIONS,
  computeFocusRemainingSec,
  createInitialFocusState,
  createOpId,
  type FocusMode,
  type SpaceFocusState,
  type SpacesMutationPayload,
} from "../features/spaces/spacesSync";

interface FocusWidgetProps {
  focus?: SpaceFocusState;
  onMutate: (mutation: SpacesMutationPayload) => Promise<void>;
}

const MODE_LABELS: Record<FocusMode, string> = {
  focus: "Focus",
  "short-break": "Short Break",
  "long-break": "Long Break",
};

function formatTime(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function FocusWidget({ focus, onMutate }: FocusWidgetProps) {
  const state = focus ?? createInitialFocusState();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const notifiedRef = useRef<number | null>(null);

  useEffect(() => {
    if (state.status !== "running") return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [state.status, state.startedAtMs]);

  const remainingSec = computeFocusRemainingSec(state, nowMs);
  const progress = state.durationSec > 0 ? 1 - remainingSec / state.durationSec : 0;

  // Fire completion + native notification once per startedAtMs when timer hits 0
  useEffect(() => {
    if (
      state.status === "running" &&
      state.startedAtMs !== null &&
      remainingSec === 0 &&
      notifiedRef.current !== state.startedAtMs
    ) {
      notifiedRef.current = state.startedAtMs;
      void onMutate({
        opId: createOpId(),
        type: "focus-complete",
        startedAtMs: state.startedAtMs,
      });

      void (async () => {
        try {
          const { isPermissionGranted, requestPermission, sendNotification } = await import(
            "@tauri-apps/plugin-notification"
          );
          let granted = await isPermissionGranted();
          if (!granted) {
            granted = (await requestPermission()) === "granted";
          }
          if (granted) {
            sendNotification({
              title: "Noska Focus",
              body: `${MODE_LABELS[state.mode]} session complete!`,
            });
          }
        } catch {
          // ignore outside Tauri or if notification permission denied
        }
      })();
    }
  }, [state.status, state.startedAtMs, state.mode, remainingSec, onMutate]);

  return (
    <div className="flex h-full flex-col justify-between gap-3">
      <div className="flex items-center justify-center gap-1 rounded-lg bg-[var(--surface-2)] p-0.5 text-[11px]">
        {(["focus", "short-break", "long-break"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() =>
              void onMutate({
                opId: createOpId(),
                type: "focus-reset",
                mode,
                durationSec: DEFAULT_FOCUS_DURATIONS[mode],
              })
            }
            className={`flex-1 rounded-md px-2 py-1 font-medium transition cursor-pointer ${
              state.mode === mode
                ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                : "text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            {MODE_LABELS[mode]}
          </button>
        ))}
      </div>

      <div className="flex flex-col items-center justify-center gap-2 py-1">
        <div className="text-4xl font-semibold tracking-tight tabular-nums text-[var(--text)]">
          {formatTime(remainingSec)}
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div
            className="h-full rounded-full bg-[var(--text)] transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, Math.round(progress * 100)))}%` }}
          />
        </div>
        {state.mode === "focus" && state.status === "idle" && (
          <div className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
            {[15, 25, 45].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() =>
                  void onMutate({
                    opId: createOpId(),
                    type: "focus-reset",
                    mode: "focus",
                    durationSec: mins * 60,
                  })
                }
                className={`rounded px-1.5 py-0.5 cursor-pointer ${
                  state.durationSec === mins * 60
                    ? "bg-[var(--accent)]/50 font-medium text-[var(--text)]"
                    : "hover:bg-black/5 dark:hover:bg-white/10"
                }`}
              >
                {mins}m
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-2">
        {state.status === "running" ? (
          <button
            type="button"
            onClick={() => void onMutate({ opId: createOpId(), type: "focus-pause" })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] px-4 py-2 text-xs font-medium text-[var(--surface)] cursor-pointer"
          >
            <Pause size={13} />
            <span>Pause</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              void onMutate({
                opId: createOpId(),
                type: "focus-start",
                mode: state.mode,
                durationSec: state.durationSec,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text)] px-4 py-2 text-xs font-medium text-[var(--surface)] cursor-pointer"
          >
            <Play size={13} />
            <span>{state.status === "paused" ? "Resume" : "Start"}</span>
          </button>
        )}
        <button
          type="button"
          aria-label="Reset timer"
          onClick={() =>
            void onMutate({
              opId: createOpId(),
              type: "focus-reset",
              mode: state.mode,
              durationSec: state.durationSec,
            })
          }
          className="grid h-8 w-8 place-items-center rounded-xl border border-[var(--border)] text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <RotateCcw size={13} />
        </button>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
        <span>Today: <strong className="text-[var(--text)]">{state.completedToday}</strong> sessions</span>
        <span>Total: <strong className="text-[var(--text)]">{state.completedTotal}</strong></span>
      </div>
    </div>
  );
}
