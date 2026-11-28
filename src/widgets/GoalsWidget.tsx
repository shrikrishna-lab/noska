import React from "react";
import { Minus, Plus, Target } from "lucide-react";
import {
  createOpId,
  type SpaceGoalsState,
  type SpacesMutationPayload,
} from "../features/spaces/spacesSync";

interface GoalsWidgetProps {
  goals?: SpaceGoalsState;
  onMutate: (mutation: SpacesMutationPayload) => Promise<void>;
}

function ProgressRow({
  label,
  done,
  target,
  onDecTarget,
  onIncTarget,
}: {
  label: string;
  done: number;
  target: number;
  onDecTarget: () => void;
  onIncTarget: () => void;
}) {
  const pct = Math.min(100, Math.round((done / Math.max(1, target)) * 100));
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[var(--text)]">{label}</span>
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
          <span className="tabular-nums font-semibold text-[var(--text)]">
            {done}/{target}
          </span>
          <button
            type="button"
            aria-label={`Decrease ${label} target`}
            onClick={onDecTarget}
            className="grid h-4 w-4 place-items-center rounded border border-[var(--border)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Minus size={9} />
          </button>
          <button
            type="button"
            aria-label={`Increase ${label} target`}
            onClick={onIncTarget}
            className="grid h-4 w-4 place-items-center rounded border border-[var(--border)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Plus size={9} />
          </button>
        </div>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
        <div
          className="h-full rounded-full bg-emerald-600 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function GoalsWidget({ goals, onMutate }: GoalsWidgetProps) {
  const g: SpaceGoalsState = goals ?? {
    dailyTaskTarget: 5,
    weeklyTaskTarget: 20,
    dailyFocusTarget: 4,
    dailyTasksDone: 0,
    weeklyTasksDone: 0,
    dailyFocusDone: 0,
    bonusProgress: 0,
  };

  return (
    <div className="flex h-full flex-col justify-between gap-2.5">
      <div className="space-y-2 overflow-y-auto pr-0.5">
        <ProgressRow
          label="Daily Tasks"
          done={g.dailyTasksDone + g.bonusProgress}
          target={g.dailyTaskTarget}
          onDecTarget={() =>
            void onMutate({
              opId: createOpId(),
              type: "update-goals",
              dailyTaskTarget: Math.max(1, g.dailyTaskTarget - 1),
            })
          }
          onIncTarget={() =>
            void onMutate({
              opId: createOpId(),
              type: "update-goals",
              dailyTaskTarget: g.dailyTaskTarget + 1,
            })
          }
        />

        <ProgressRow
          label="Weekly Tasks"
          done={g.weeklyTasksDone + g.bonusProgress}
          target={g.weeklyTaskTarget}
          onDecTarget={() =>
            void onMutate({
              opId: createOpId(),
              type: "update-goals",
              weeklyTaskTarget: Math.max(1, g.weeklyTaskTarget - 1),
            })
          }
          onIncTarget={() =>
            void onMutate({
              opId: createOpId(),
              type: "update-goals",
              weeklyTaskTarget: g.weeklyTaskTarget + 1,
            })
          }
        />

        <ProgressRow
          label="Daily Focus"
          done={g.dailyFocusDone}
          target={g.dailyFocusTarget}
          onDecTarget={() =>
            void onMutate({
              opId: createOpId(),
              type: "update-goals",
              dailyFocusTarget: Math.max(1, g.dailyFocusTarget - 1),
            })
          }
          onIncTarget={() =>
            void onMutate({
              opId: createOpId(),
              type: "update-goals",
              dailyFocusTarget: g.dailyFocusTarget + 1,
            })
          }
        />
      </div>

      <button
        type="button"
        onClick={() =>
          void onMutate({
            opId: createOpId(),
            type: "update-goals",
            bonusDelta: 1,
          })
        }
        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 px-3 py-1.5 text-[11px] font-medium text-[var(--text)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
      >
        <Target size={12} />
        <span>Log Goal Milestone (+1)</span>
      </button>
    </div>
  );
}
