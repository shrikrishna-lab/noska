import React, { useCallback, useEffect, useState } from "react";
import {
  CheckSquare,
  StickyNote,
  Calendar,
  Timer,
  Target,
  Sparkles,
  Plus,
  Pin,
  PinOff,
  Trash2,
  RotateCcw,
  EyeOff,
  Monitor,
  Power,
  AlertCircle,
} from "lucide-react";
import { isDesktop } from "../../platform";
import {
  SPACE_CATALOG,
  getSpacesLayout,
  openSpaceWidget,
  closeSpaceWidget,
  closeAllSpaceWidgets,
  restoreSpaceSession,
  updateSpaceWidgetOptions,
  type SpaceWidgetConfig,
  type SpaceWidgetType,
} from "./spacesClient";

const ICONS: Record<SpaceWidgetType, React.ComponentType<{ size?: number; className?: string }>> = {
  tasks: CheckSquare,
  notes: StickyNote,
  calendar: Calendar,
  focus: Timer,
  goals: Target,
  ai: Sparkles,
};

const MAX_RECOMMENDED_WIDGETS = 6;

export default function SpacesManager({
  onToast,
  compact = false,
}: {
  onToast?: (message: string) => void;
  compact?: boolean;
}) {
  const desktop = isDesktop();
  const [widgets, setWidgets] = useState<SpaceWidgetConfig[]>([]);
  const [deviceId, setDeviceId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [autostart, setAutostart] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const layout = await Promise.race([
        getSpacesLayout(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Layout timeout")), 5000)),
      ]);
      setWidgets(layout.widgets);
      setDeviceId(layout.deviceId);
      if (desktop) {
        const { invoke } = await import("@tauri-apps/api/core");
        const prefs = await invoke<{ autostart?: boolean }>("get_desktop_preferences").catch(() => null);
        if (prefs && typeof prefs.autostart === "boolean") setAutostart(prefs.autostart);
      }
    } catch {
      // ignore on web
    } finally {
      setLoading(false);
    }
  }, [desktop]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const activeCount = widgets.filter((w) => w.enabled).length;

  const handleLaunch = async (type: SpaceWidgetType, name: string) => {
    if (!desktop) {
      onToast?.("Floating desktop widgets are available in the Noska Desktop app.");
      return;
    }
    try {
      const created = await openSpaceWidget(type, `Noska ${name}`);
      setWidgets((prev) => {
        const idx = prev.findIndex((w) => w.id === created.id);
        return idx >= 0 ? prev.map((w) => (w.id === created.id ? created : w)) : [...prev, created];
      });
      onToast?.(`Opened ${name} floating widget`);
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : "Could not open widget");
    }
  };

  const handleToggleEnabled = async (w: SpaceWidgetConfig) => {
    try {
      if (w.enabled) {
        await closeSpaceWidget(w.widgetType, w.id, false);
        setWidgets((prev) => prev.map((x) => (x.id === w.id ? { ...x, enabled: false } : x)));
      } else {
        const updated = await openSpaceWidget(w.widgetType, w.title, w.id);
        setWidgets((prev) => prev.map((x) => (x.id === w.id ? updated : x)));
      }
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : "Failed to update widget");
    }
  };

  const handleRemove = async (w: SpaceWidgetConfig) => {
    try {
      await closeSpaceWidget(w.widgetType, w.id, true);
      setWidgets((prev) => prev.filter((x) => x.id !== w.id));
      onToast?.(`Removed ${w.title}`);
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : "Failed to remove widget");
    }
  };

  const handleUpdateOption = async (
    w: SpaceWidgetConfig,
    patch: { alwaysOnTop?: boolean; skipTaskbar?: boolean; opacity?: number; clickThrough?: boolean },
  ) => {
    try {
      const updated = await updateSpaceWidgetOptions(w.widgetType, w.id, patch);
      setWidgets((prev) => prev.map((x) => (x.id === w.id ? updated : x)));
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : "Failed to update widget options");
    }
  };

  const handleRestoreSession = async () => {
    try {
      const restored = await restoreSpaceSession();
      onToast?.(`Restored ${restored.length} floating widget${restored.length === 1 ? "" : "s"}`);
      void refresh();
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : "Restore failed");
    }
  };

  const handleCloseAll = async () => {
    try {
      await closeAllSpaceWidgets();
      onToast?.("Closed all floating widgets");
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : "Failed to close widgets");
    }
  };

  const handleToggleAutostart = async () => {
    if (!desktop) return;
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const next = !autostart;
      await invoke("update_desktop_preferences", { patch: { autostart: next } });
      setAutostart(next);
      onToast?.(next ? "Launch at startup enabled" : "Launch at startup disabled");
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : "Could not update startup preference");
    }
  };

  return (
    <div className={compact ? "space-y-6" : "flex-1 overflow-y-auto bg-white text-[#1c1b18] p-8 scrollbar-thin"}>
      <div className={compact ? "space-y-6" : "mx-auto max-w-5xl space-y-7"}>
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className={compact ? "text-xl font-normal font-serif text-[#1c1b18]" : "text-[28px] font-normal font-serif tracking-tight text-[#1c1b18]"}>
                Noska Spaces
              </h1>
              <span className="rounded-lg border border-[#e8e4db] bg-[#f8f6f0] px-2 py-0.5 text-[10px] font-semibold text-[#706c64]">
                Floating Desktop Widgets
              </span>
            </div>
            <p className="mt-1 text-xs text-[#706c64]">
              Pin independent floating widgets to your desktop. They stay alive even when the main window is minimized or closed.
            </p>
          </div>

          {desktop && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleAutostart}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                  autostart
                    ? "border-[#1c1b18] bg-[#1c1b18] text-white"
                    : "border-[#e8e4db] bg-[#f8f6f0] text-[#1c1b18] hover:bg-[#ede8df]"
                }`}
              >
                <Power size={13} />
                Launch at startup: {autostart ? "On" : "Off"}
              </button>
              <button
                type="button"
                onClick={handleRestoreSession}
                className="flex items-center gap-1.5 rounded-xl border border-[#e8e4db] bg-[#f8f6f0] px-3 py-2 text-xs font-medium text-[#1c1b18] hover:bg-[#ede8df] transition cursor-pointer"
              >
                <RotateCcw size={13} /> Restore session
              </button>
              <button
                type="button"
                onClick={handleCloseAll}
                className="flex items-center gap-1.5 rounded-xl border border-[#e8e4db] bg-white px-3 py-2 text-xs font-medium text-[#706c64] hover:bg-[#ede8df] hover:text-[#1c1b18] transition cursor-pointer"
              >
                <EyeOff size={13} /> Close all
              </button>
            </div>
          )}
        </div>

        {!desktop && (
          <div className="flex items-center gap-3 rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] p-4 text-xs text-[#706c64]">
            <Monitor size={16} className="shrink-0 text-[#1c1b18]" />
            <span>
              You&apos;re on the web preview. Open the <strong className="text-[#1c1b18]">Noska Desktop</strong> app (Windows/macOS) to launch floating OS windows.
            </span>
          </div>
        )}

        {activeCount >= MAX_RECOMMENDED_WIDGETS && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/5 px-4 py-2.5 text-xs text-amber-800">
            <AlertCircle size={14} className="shrink-0" />
            <span>{activeCount} floating widgets open — each window uses its own lightweight WebView. Consider closing unused ones to save RAM.</span>
          </div>
        )}

        {/* Widget Gallery */}
        <section className="space-y-3">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#8c887f]">Widget Gallery</h2>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {SPACE_CATALOG.map((item) => {
              const Icon = ICONS[item.type];
              return (
                <div
                  key={item.type}
                  className="flex flex-col justify-between rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] p-4 transition hover:border-[#d5cfc3]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#e8e4db] bg-white text-[#1c1b18]">
                        <Icon size={16} />
                      </div>
                      <span className="rounded-lg border border-[#e8e4db] bg-white px-2 py-0.5 font-mono text-[10px] text-[#706c64]">
                        {item.accentHint}
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-[#1c1b18]">{item.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#706c64]">{item.description}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#e8e4db] pt-3">
                    <span className="font-mono text-[10px] text-[#8c887f]">{item.defaultSize}</span>
                    <button
                      type="button"
                      onClick={() => handleLaunch(item.type, item.name)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#1c1b18] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#33312c] transition cursor-pointer"
                    >
                      <Plus size={12} /> Launch
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Active & Saved Layout */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#8c887f]">
              Your Desktop Layout ({widgets.length})
            </h2>
            {deviceId && (
              <span className="font-mono text-[10px] text-[#8c887f]">Device: {deviceId.slice(0, 8)}</span>
            )}
          </div>

          {loading ? (
            <div className="rounded-2xl border border-[#e8e4db] bg-[#f8f6f0] p-6 text-center text-xs text-[#8c887f]">
              Loading layout…
            </div>
          ) : widgets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#e8e4db] bg-[#f8f6f0]/60 p-8 text-center text-xs text-[#706c64]">
              No floating widgets created on this device yet. Click <strong>Launch</strong> above to pin one to your desktop.
            </div>
          ) : (
            <div className="divide-y divide-[#e8e4db] overflow-hidden rounded-2xl border border-[#e8e4db] bg-[#f8f6f0]">
              {widgets.map((w) => {
                const Icon = ICONS[w.widgetType] ?? Sparkles;
                return (
                  <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white/60">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[#e8e4db] bg-white text-[#1c1b18]">
                        <Icon size={14} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-[#1c1b18]">{w.title}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              w.enabled ? "bg-emerald-500/10 text-emerald-700" : "bg-[#ede8df] text-[#706c64]"
                            }`}
                          >
                            {w.enabled ? "Active" : "Hidden"}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-[#8c887f]">
                          {w.width}×{w.height} @ ({w.x}, {w.y})
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 text-[11px] text-[#706c64]">
                        <span>Opacity</span>
                        <input
                          type="range"
                          min={0.2}
                          max={1}
                          step={0.05}
                          value={w.opacity}
                          aria-label={`Opacity for ${w.title}`}
                          onChange={(e) => void handleUpdateOption(w, { opacity: Number(e.target.value) })}
                          className="w-20 accent-[#1c1b18] cursor-pointer"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => void handleUpdateOption(w, { clickThrough: !w.clickThrough })}
                        title={w.clickThrough ? "Disable click-through" : "Enable click-through"}
                        className={`rounded-xl border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          w.clickThrough
                            ? "border-[#1c1b18] bg-[#1c1b18] text-white"
                            : "border-[#e8e4db] bg-white text-[#706c64] hover:text-[#1c1b18]"
                        }`}
                      >
                        Click-through
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleUpdateOption(w, { alwaysOnTop: !w.alwaysOnTop })}
                        title={w.alwaysOnTop ? "Unpin from top" : "Always on top"}
                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          w.alwaysOnTop
                            ? "border-[#1c1b18] bg-[#1c1b18] text-white"
                            : "border-[#e8e4db] bg-white text-[#706c64] hover:text-[#1c1b18]"
                        }`}
                      >
                        {w.alwaysOnTop ? <Pin size={11} /> : <PinOff size={11} />}
                        On top
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleEnabled(w)}
                        className="rounded-xl border border-[#e8e4db] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1c1b18] hover:bg-[#ede8df] cursor-pointer"
                      >
                        {w.enabled ? "Hide" : "Show"}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleRemove(w)}
                        aria-label={`Remove ${w.title}`}
                        className="grid h-7 w-7 place-items-center rounded-xl border border-[#e8e4db] bg-white text-[#706c64] hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
