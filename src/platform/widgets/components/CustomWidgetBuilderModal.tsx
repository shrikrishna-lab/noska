/**
 * CustomWidgetBuilderModal — Declarative JSON widget builder.
 * Pick a real Noska data source -> pick a visualization -> configure -> live preview -> save.
 */
import React, { useMemo, useState } from "react";
import { Sparkles, Check, Layers, CheckCircle2, Database, Clock, Flame, Calendar } from "lucide-react";
import { Modal, ModalHeader } from "../../../components/ui";
import {
  CUSTOM_WIDGET_SOURCES,
  CUSTOM_WIDGET_VISUALIZATIONS,
  createUserWidget,
  type CustomWidgetRecord,
  type CustomWidgetSource,
  type CustomWidgetVisualization,
} from "../customWidgets";
import { upsertCustomWidgetInRegistry } from "../registry";
import { CustomWidgetRenderer } from "../widgets/CustomWidgetRenderer";
import type { WidgetRuntimeContext, WidgetSize } from "../types";

const SOURCE_META: Record<CustomWidgetSource, { label: string; hint: string; icon: typeof Layers }> = {
  tasks: { label: "Tasks", hint: "Open, completed & overdue todos", icon: CheckCircle2 },
  pages: { label: "Pages", hint: "Active workspace documents", icon: Layers },
  databases: { label: "Databases", hint: "Inline database row counts", icon: Database },
  focus: { label: "Focus", hint: "Pomodoro minutes today", icon: Clock },
  streaks: { label: "Streaks", hint: "Daily check-in streak", icon: Flame },
  calendar: { label: "Calendar", hint: "Upcoming scheduled tasks", icon: Calendar },
};

const VIZ_LABELS: Record<CustomWidgetVisualization, string> = {
  metric: "Metric Card",
  ring: "Progress Ring",
  chart: "Bar Chart",
  list: "Compact List",
  countdown: "Countdown",
};

const ACCENTS = ["#18181b", "#4f46e5", "#059669", "#d97706", "#e11d48"];

export function CustomWidgetBuilderModal({
  open,
  onClose,
  ctx,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  ctx: WidgetRuntimeContext;
  onCreated: (record: CustomWidgetRecord) => void;
}) {
  const [name, setName] = useState("My Tasks Progress");
  const [description, setDescription] = useState("");
  const [dataSource, setDataSource] = useState<CustomWidgetSource>("tasks");
  const [visualization, setVisualization] = useState<CustomWidgetVisualization>("metric");
  const [defaultSize, setDefaultSize] = useState<WidgetSize>("medium");
  const [accentColor, setAccentColor] = useState("#18181b");
  const [filterStatus, setFilterStatus] = useState<"all" | "open" | "done">("all");
  const [targetDate, setTargetDate] = useState("");
  const [goal, setGoal] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const previewRecord = useMemo<CustomWidgetRecord>(
    () => ({
      id: "preview",
      workspace_id: "personal",
      name: name.trim() || "Custom Widget",
      description: description.trim(),
      data_source: dataSource,
      visualization,
      default_size: defaultSize,
      config: {
        accentColor,
        filterStatus: dataSource === "tasks" ? filterStatus : undefined,
        targetDate: visualization === "countdown" && targetDate ? targetDate : undefined,
        goal: goal && Number(goal) > 0 ? Number(goal) : undefined,
      },
      version: 1,
    }),
    [name, description, dataSource, visualization, defaultSize, accentColor, filterStatus, targetDate, goal],
  );

  if (!open) return null;

  const handleSave = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const created = await createUserWidget({
        name: name.trim(),
        description: description.trim(),
        data_source: dataSource,
        visualization,
        default_size: defaultSize,
        config: previewRecord.config,
      });
      upsertCustomWidgetInRegistry(created);
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save custom widget.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <div className="w-[720px] max-w-[calc(100vw-32px)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--panel)] shadow-2xl font-sans">
        <ModalHeader icon={Sparkles} title="Create Custom Widget" onClose={onClose} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5 max-h-[75vh] overflow-y-auto">
          {/* Left: Configuration */}
          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                Widget Name
              </label>
              <input
                type="text"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Open Tasks, Focus Goal..."
                className="w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-neutral-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                1. Data Source (Live Noska Data)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {CUSTOM_WIDGET_SOURCES.map((src) => {
                  const meta = SOURCE_META[src];
                  const Icon = meta.icon;
                  const active = dataSource === src;
                  return (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setDataSource(src)}
                      className={`flex items-center gap-2 rounded-xl border p-2 text-left transition-all cursor-pointer ${
                        active
                          ? "border-neutral-900 dark:border-white bg-black/[0.04] dark:bg-white/[0.08]"
                          : "border-[var(--border)] hover:bg-black/[0.02] dark:hover:bg-white/[0.04]"
                      }`}
                    >
                      <Icon size={13} className="shrink-0 text-neutral-500" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{meta.label}</p>
                        <p className="text-[10px] text-neutral-400 truncate">{meta.hint}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
                2. Visualization
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CUSTOM_WIDGET_VISUALIZATIONS.map((viz) => (
                  <button
                    key={viz}
                    type="button"
                    onClick={() => setVisualization(viz)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                      visualization === viz
                        ? "bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-900 dark:border-white"
                        : "border-[var(--border)] text-neutral-600 dark:text-neutral-300"
                    }`}
                  >
                    {VIZ_LABELS[viz]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                  Size
                </label>
                <select
                  value={defaultSize}
                  onChange={(e) => setDefaultSize(e.target.value as WidgetSize)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs outline-none"
                >
                  <option value="small">Small</option>
                  <option value="medium">Medium</option>
                  <option value="large">Large</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                  Accent
                </label>
                <div className="flex items-center gap-1.5 pt-1">
                  {ACCENTS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAccentColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`size-5 rounded-full border cursor-pointer flex items-center justify-center ${
                        accentColor === hex ? "ring-2 ring-offset-2 ring-neutral-400" : "border-black/10"
                      }`}
                    >
                      {accentColor === hex && <Check size={10} className="text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {dataSource === "tasks" && (
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                  Task Filter
                </label>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as "all" | "open" | "done")}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1.5 text-xs outline-none"
                >
                  <option value="all">All tasks</option>
                  <option value="open">Open tasks only</option>
                  <option value="done">Completed tasks only</option>
                </select>
              </div>
            )}

            {visualization === "countdown" ? (
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                  Target Date (YYYY-MM-DD)
                </label>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-1.5 text-xs outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">
                  Optional Goal / Target
                </label>
                <input
                  type="number"
                  min={1}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Auto"
                  className="w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-1.5 text-xs outline-none"
                />
              </div>
            )}
          </div>

          {/* Right: Live Preview */}
          <div className="flex flex-col justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mb-2">
                Live Preview (Real Data)
              </p>
              <div className="h-52 rounded-2xl border border-[var(--border)] bg-black/[0.02] dark:bg-white/[0.02] p-3 flex flex-col">
                <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-200 mb-2 truncate">
                  {previewRecord.name}
                </p>
                <div className="flex-1 min-h-0">
                  <CustomWidgetRenderer
                    definition={previewRecord}
                    config={previewRecord.config as Record<string, unknown>}
                    size={defaultSize}
                    ctx={ctx}
                  />
                </div>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-3.5 py-2 text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || !name.trim()}
                onClick={handleSave}
                className="rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 px-4 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                {saving ? "Saving…" : "Save & Add Widget"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
