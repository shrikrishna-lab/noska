import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Palette, RotateCcw, Trash2, X } from "lucide-react";
import { useTheme } from "../../contexts/ThemeContext";
import { ThemeStudioLayers } from "../ThemeStudioLayers";
import { FloatingPortal } from "../ui/FloatingPortal";
import {
  checkModeCompatibility,
  removeStoredTheme,
  resolveThemeList,
} from "../../lib/themeStudio";

interface ThemesModalProps {
  open: boolean;
  onClose: () => void;
}

type ThemeFilter = "all" | "light" | "dark";

export const MINI_AGENTS_STORAGE_KEY = "noska_mini_agents_enabled_v1";

export function loadMiniAgentsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(MINI_AGENTS_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

export default function ThemesModal({ open, onClose }: ThemesModalProps) {
  const [{ theme: appTheme, studioTheme }, { applyStudioTheme, resetStudioTheme }] = useTheme();
  const [filter, setFilter] = useState<ThemeFilter>("all");
  const [miniAgentsOn, setMiniAgentsOn] = useState<boolean>(() => loadMiniAgentsEnabled());
  const [refreshTick, setRefreshTick] = useState(0);
  const [statusMsg, setStatusMsg] = useState("");
  const windowMode: "light" | "dark" = appTheme === "dark" ? "dark" : "light";

  const toggleMiniAgents = () => {
    const next = !miniAgentsOn;
    setMiniAgentsOn(next);
    try {
      window.localStorage.setItem(MINI_AGENTS_STORAGE_KEY, String(next));
      window.dispatchEvent(new CustomEvent("noska:mini-agents-change", { detail: next }));
    } catch {}
    notify(next ? "Mini agents turned on" : "Mini agents turned off");
  };

  const themes = useMemo(() => resolveThemeList(), [refreshTick, open]);
  const filteredThemes = useMemo(
    () => (filter === "all" ? themes : themes.filter(({ theme: t }) => t.mode === filter)),
    [themes, filter]
  );

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 3000);
  };

  if (!open) return null;

  return (
    <FloatingPortal open={open} onClose={onClose}>
      <AnimatePresence>
        <div
          className="fixed inset-0 z-[9999] pointer-events-auto flex items-center justify-center p-4 bg-[#1c1b18]/35 backdrop-blur-sm select-none"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[680px] max-h-[85vh] rounded-3xl bg-white dark:bg-[#18181b] border border-[#e8e4db] dark:border-white/10 shadow-[0_30px_70px_-15px_rgba(28,27,24,0.22)] p-6 text-[#1c1b18] dark:text-[#f4f3ef] overflow-hidden flex flex-col"
          >
            {/* Header Bar matching Activity popup */}
            <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-[#e8e4db] dark:border-white/10 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#f8f6f0] dark:bg-white/10 border border-[#e8e4db] dark:border-white/10 flex items-center justify-center shrink-0">
                    <Palette className="w-4 h-4 text-[#1c1b18] dark:text-[#f4f3ef]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-[#1c1b18] dark:text-[#f4f3ef] truncate">
                      Themes
                    </h2>
                    <p className="text-[11px] text-[#706c64] dark:text-[#a09c94] truncate">
                      {statusMsg || "AI Space only · Animated themes chosen by you"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={miniAgentsOn}
                  onClick={toggleMiniAgents}
                  title="Toggle animated ASCII mini agents in AI Space"
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-medium border transition-colors cursor-pointer ${
                    miniAgentsOn
                      ? "bg-emerald-500/[0.10] border-emerald-500/25 text-emerald-800 dark:text-emerald-200"
                      : "bg-[#f8f6f0] dark:bg-white/5 border-[#e8e4db] dark:border-white/10 text-[#706c64] dark:text-[#a09c94]"
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${miniAgentsOn ? "bg-emerald-500" : "bg-[#a09c94]"}`} />
                  <span>Mini agents: {miniAgentsOn ? "On" : "Off"}</span>
                </button>

                <div className="flex items-center gap-0.5 bg-[#f8f6f0] dark:bg-white/5 border border-[#e8e4db] dark:border-white/10 p-0.5 rounded-xl text-[11px] font-medium text-[#706c64] dark:text-[#a09c94]">
                  {(["all", "light", "dark"] as ThemeFilter[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFilter(mode)}
                      className={`px-2.5 py-1 rounded-lg transition-colors capitalize cursor-pointer ${
                        filter === mode
                          ? "bg-white dark:bg-[#232328] text-[#1c1b18] dark:text-[#f4f3ef] font-semibold border border-[#e8e4db] dark:border-white/15"
                          : "hover:text-[#1c1b18] dark:hover:text-white"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                {studioTheme && (
                  <button
                    type="button"
                    onClick={() => {
                      resetStudioTheme();
                      notify("Restored default Noska theme");
                    }}
                    title="Reset to Default"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium bg-[#f8f6f0] dark:bg-white/5 border border-[#e8e4db] dark:border-white/10 text-[#1c1b18] dark:text-[#f4f3ef] hover:bg-[#ede8df] dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close themes"
                  className="w-8 h-8 flex items-center justify-center rounded-full text-[#706c64] dark:text-[#a09c94] hover:bg-[#ede8df] dark:hover:bg-white/10 hover:text-[#1c1b18] dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="overflow-y-auto overflow-x-hidden min-h-0 flex-1 pr-1 space-y-5 overscroll-contain [scrollbar-gutter:stable]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredThemes.map(({ theme: item, source }) => {
                  const isActive = studioTheme?.slug === item.slug;
                  const compat = checkModeCompatibility(item, windowMode);
                  return (
                    <div
                      key={item.slug}
                      className={`rounded-2xl border overflow-hidden transition-colors [contain:content] transform-gpu ${
                        isActive
                          ? "border-[#1c1b18] dark:border-white ring-2 ring-black/10 dark:ring-white/15"
                          : "border-[#e6e1d7] dark:border-white/10"
                      }`}
                    >
                      <div className="relative h-40 w-full overflow-hidden">
                        <ThemeStudioLayers theme={item} contained compact />
                        <div className="relative z-10 h-full p-3 flex flex-col justify-between pointer-events-none">
                          {/* Top badges */}
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                              style={{
                                backgroundColor: item.chrome.bubble.bg,
                                color: item.palette.text,
                                border: `1px solid ${item.chrome.bubble.border}`,
                              }}
                            >
                              {item.mode} · {source === "builtin" ? "AI Space" : source}
                            </span>
                            {isActive && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#1c1b18] text-white dark:bg-white dark:text-black shadow-xs">
                                Active
                              </span>
                            )}
                          </div>

                          {/* Mini AI Space Chat Preview */}
                          <div className="mx-auto w-[76%] space-y-1.5 my-auto">
                            <div
                              className="ml-auto w-fit max-w-[85%] px-2.5 py-1 text-[10px] font-medium truncate"
                              style={{
                                backgroundColor: item.chrome.bubble.bg,
                                color: item.palette.text,
                                borderRadius: `${Math.min(12, item.chrome.bubble.radius)}px`,
                                border: `1px solid ${item.chrome.bubble.border}`,
                                boxShadow: item.chrome.bubble.shadow,
                              }}
                            >
                              polish my workspace brief
                            </div>
                            <div
                              className="text-[10px] leading-snug font-medium px-1 truncate"
                              style={{ color: item.palette.text }}
                            >
                              Done — calm layout &amp; crisp spacing.
                            </div>
                          </div>

                          {/* Mini AI Space Prompt Bar */}
                          <div
                            className="mx-auto w-[82%] px-2.5 py-1 flex items-center justify-between text-[9.5px]"
                            style={{
                              backgroundColor: item.chrome.input.bg,
                              color: item.palette.muted,
                              borderRadius: `${Math.min(12, item.chrome.input.radius)}px`,
                              border: `1px solid ${item.chrome.input.border}`,
                            }}
                          >
                            <span>+ Type / for commands</span>
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: item.palette.accent }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-3 bg-white dark:bg-[#1c1c20] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#1c1b18] dark:text-white truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[#6f6b63] dark:text-white/60 truncate">
                            {compat.matches ? item.slug : compat.message}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (!compat.matches) {
                                notify(compat.message || "Mode mismatch");
                                return;
                              }
                              applyStudioTheme({ ...item, scope: "ai_space" }, { preview: true });
                              notify(`Previewing ${item.name} (Esc to revert)`);
                            }}
                            className="px-2 py-1 rounded-lg text-[11px] font-medium border border-[#e2ddd2] dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!compat.matches) {
                                notify(compat.message || "Mode mismatch");
                                return;
                              }
                              applyStudioTheme({ ...item, scope: "ai_space" });
                              notify(`Applied ${item.name}`);
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#1c1b18] text-white dark:bg-white dark:text-black hover:opacity-90 transition cursor-pointer"
                          >
                            Apply
                          </button>
                          {source !== "builtin" && (
                            <button
                              type="button"
                              onClick={() => {
                                removeStoredTheme(item.slug, source);
                                if (isActive) resetStudioTheme();
                                setRefreshTick((t) => t + 1);
                                notify(`Removed ${item.name}`);
                              }}
                              className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                              title="Remove theme"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </AnimatePresence>
    </FloatingPortal>
  );
}
