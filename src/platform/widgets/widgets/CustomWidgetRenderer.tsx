/**
 * Declarative Custom Widget Renderer — renders user-defined JSON widgets
 * strictly through Noska's existing primitives and live workspace data.
 * No code execution, no raw HTML, no eval.
 */
import React, { useMemo } from "react";
import { Layers, CheckCircle2, Database, Flame, Calendar, Clock } from "lucide-react";
import { ChartPrimitive } from "../primitives/ChartPrimitive";
import { MetricPrimitive } from "../primitives/MetricPrimitive";
import { WidgetEmpty } from "../components/WidgetFrame";
import { collectProjects, collectTasks } from "../shared";
import type { CustomWidgetConfig, CustomWidgetRecord, CustomWidgetSource, CustomWidgetVisualization } from "../customWidgets";
import type { WidgetProps } from "../types";

interface ResolvedSourceData {
  primaryValue: number;
  secondaryValue: number;
  unitLabel: string;
  items: Array<{ id: string; title: string; subtitle?: string; pageId?: string }>;
  chartData: Array<{ label: string; value: number }>;
}

const SOURCE_ICON: Record<CustomWidgetSource, typeof Layers> = {
  pages: Layers,
  tasks: CheckCircle2,
  databases: Database,
  focus: Clock,
  streaks: Flame,
  calendar: Calendar,
};

function resolveSourceData(
  source: CustomWidgetSource,
  config: CustomWidgetConfig,
  ctx: WidgetProps["ctx"],
): ResolvedSourceData {
  const limit = config.limit ?? 5;
  const activePages = ctx.pages.filter((p) => !p.trashed);

  if (source === "tasks") {
    const all = collectTasks(ctx.pages);
    const filtered = config.filterStatus === "open"
      ? all.filter((t) => !t.checked)
      : config.filterStatus === "done"
        ? all.filter((t) => t.checked)
        : all;
    const doneCount = all.filter((t) => t.checked).length;
    return {
      primaryValue: config.filterStatus === "open" ? filtered.length : doneCount,
      secondaryValue: config.goal ?? all.length,
      unitLabel: config.filterStatus === "open" ? "open tasks" : "completed tasks",
      items: filtered.slice(0, limit).map((t) => ({
        id: t.key,
        title: t.text,
        subtitle: t.pageTitle,
        pageId: t.pageId,
      })),
      chartData: [
        { label: "Open", value: all.length - doneCount },
        { label: "Done", value: doneCount },
      ],
    };
  }

  if (source === "databases") {
    const projects = collectProjects(ctx.pages);
    const totalRows = projects.reduce((sum, p) => sum + p.total, 0);
    const doneRows = projects.reduce((sum, p) => sum + p.done, 0);
    return {
      primaryValue: totalRows,
      secondaryValue: config.goal ?? Math.max(totalRows, 1),
      unitLabel: `${projects.length} databases (${doneRows} done)`,
      items: projects.slice(0, limit).map((p) => ({
        id: p.pageId,
        title: p.pageTitle,
        subtitle: `${p.done}/${p.total} complete`,
        pageId: p.pageId,
      })),
      chartData: projects.slice(0, 6).map((p) => ({
        label: p.pageTitle.slice(0, 10),
        value: p.total,
      })),
    };
  }

  if (source === "streaks") {
    let streak = 0;
    try {
      streak = Math.max(0, Number(localStorage.getItem("noska_streak_days") || 0) || 0);
    } catch {
      streak = 0;
    }
    const goal = config.goal ?? 7;
    return {
      primaryValue: streak,
      secondaryValue: goal,
      unitLabel: "day streak",
      items: [{ id: "streak", title: `${streak} day streak`, subtitle: `Goal: ${goal} days` }],
      chartData: [
        { label: "Current", value: streak },
        { label: "Goal", value: goal },
      ],
    };
  }

  if (source === "focus") {
    let mins = 0;
    try {
      mins = Math.max(0, Number(localStorage.getItem("noska_focus_minutes_today") || 0) || 0);
    } catch {
      mins = 0;
    }
    const goal = config.goal ?? 120;
    return {
      primaryValue: mins,
      secondaryValue: goal,
      unitLabel: "focus mins today",
      items: [{ id: "focus", title: `${mins} min focused today`, subtitle: `Target: ${goal} min` }],
      chartData: [
        { label: "Focused", value: mins },
        { label: "Remaining", value: Math.max(0, goal - mins) },
      ],
    };
  }

  if (source === "calendar") {
    const upcoming = collectTasks(ctx.pages)
      .filter((t) => !t.checked && t.due)
      .sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!));
    return {
      primaryValue: upcoming.length,
      secondaryValue: config.goal ?? Math.max(upcoming.length, 1),
      unitLabel: "scheduled items",
      items: upcoming.slice(0, limit).map((t) => ({
        id: t.key,
        title: t.text,
        subtitle: t.due ? new Date(t.due).toLocaleDateString() : undefined,
        pageId: t.pageId,
      })),
      chartData: upcoming.slice(0, 5).map((t, i) => ({
        label: t.due ? new Date(t.due).toLocaleDateString(undefined, { weekday: "short" }) : `#${i + 1}`,
        value: 1,
      })),
    };
  }

  // Default: "pages"
  const sorted = [...activePages].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  return {
    primaryValue: activePages.length,
    secondaryValue: config.goal ?? Math.max(activePages.length, 1),
    unitLabel: "active pages",
    items: sorted.slice(0, limit).map((p) => ({
      id: p.id,
      title: p.title || "Untitled",
      subtitle: (p as { section?: string }).section || "Page",
      pageId: p.id,
    })),
    chartData: sorted.slice(0, 5).map((p) => ({
      label: (p.title || "Page").slice(0, 8),
      value: (p.blocks ?? []).length,
    })),
  };
}

export interface CustomWidgetRendererProps extends WidgetProps {
  definition: CustomWidgetRecord;
}

export function CustomWidgetRenderer({ definition, size, ctx, onExplain }: CustomWidgetRendererProps) {
  const config = definition.config ?? {};
  const accent = config.accentColor || "#18181b";
  const Icon = SOURCE_ICON[definition.data_source] ?? Layers;

  const resolved = useMemo(
    () => resolveSourceData(definition.data_source, config, ctx),
    [definition.data_source, config, ctx],
  );

  const viz: CustomWidgetVisualization = definition.visualization;

  if (viz === "metric") {
    const percent = resolved.secondaryValue > 0
      ? Math.min(100, Math.round((resolved.primaryValue / resolved.secondaryValue) * 100))
      : 0;
    return (
      <MetricPrimitive
        label={config.label || definition.name}
        value={resolved.primaryValue}
        secondaryValue={resolved.secondaryValue}
        progressPercent={percent}
        icon={Icon}
        accentColor={accent}
        size={size}
        statusText={resolved.unitLabel}
        onExplain={onExplain}
      />
    );
  }

  if (viz === "ring") {
    const pct = resolved.secondaryValue > 0
      ? Math.min(100, Math.round((resolved.primaryValue / resolved.secondaryValue) * 100))
      : 0;
    const r = 30;
    const c = 2 * Math.PI * r;
    return (
      <div className="flex h-full items-center justify-between gap-3 p-2 select-none">
        <svg width={76} height={76} className="-rotate-90 shrink-0">
          <circle cx={38} cy={38} r={r} fill="none" stroke="currentColor" strokeWidth={7} className="text-black/[0.08] dark:text-white/[0.08]" />
          <circle
            cx={38}
            cy={38}
            r={r}
            fill="none"
            stroke={accent}
            strokeWidth={7}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct / 100)}
          />
        </svg>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-2xl font-bold text-neutral-900 dark:text-white">{pct}%</p>
          <p className="truncate text-xs font-medium text-neutral-600 dark:text-neutral-300">
            {resolved.primaryValue} / {resolved.secondaryValue}
          </p>
          <p className="truncate text-[10.5px] text-neutral-400">{resolved.unitLabel}</p>
        </div>
      </div>
    );
  }

  if (viz === "chart") {
    if (resolved.chartData.length === 0) {
      return <WidgetEmpty title="No data yet" hint={`Add ${definition.data_source} to see this chart.`} />;
    }
    return (
      <ChartPrimitive
        title={config.label || definition.name}
        type="bar"
        size={size}
        accentColor={accent}
        data={resolved.chartData}
      />
    );
  }

  if (viz === "countdown") {
    const ts = config.targetDate ? Date.parse(config.targetDate) : NaN;
    if (!Number.isFinite(ts)) {
      return <WidgetEmpty title="Set a target date" hint="Configure targetDate (YYYY-MM-DD) in widget settings." />;
    }
    const diffDays = Math.ceil((ts - Date.now()) / 86_400_000);
    return (
      <div className="flex h-full flex-col justify-center p-2 select-none">
        <p className="font-mono text-2xl font-bold text-neutral-900 dark:text-white">
          {diffDays >= 0 ? `${diffDays}d left` : `${Math.abs(diffDays)}d ago`}
        </p>
        <p className="truncate text-xs text-neutral-500">{config.label || definition.name}</p>
      </div>
    );
  }

  // viz === "list"
  if (resolved.items.length === 0) {
    return <WidgetEmpty title={`No ${definition.data_source} yet`} hint="Data from your workspace will appear here." />;
  }

  return (
    <div className="h-full space-y-1.5 overflow-y-auto p-1 scrollbar-thin select-none">
      {resolved.items.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={!item.pageId}
          onClick={() => item.pageId && ctx.actions.onSelect(item.pageId)}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-black/[0.05] dark:border-white/[0.06] bg-black/[0.02] dark:bg-white/[0.03] px-2.5 py-1.5 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:cursor-default"
        >
          <span className="truncate text-xs font-medium text-neutral-800 dark:text-neutral-200">{item.title}</span>
          {item.subtitle && <span className="shrink-0 text-[10px] text-neutral-400">{item.subtitle}</span>}
        </button>
      ))}
    </div>
  );
}
