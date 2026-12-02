import React, { createContext, useContext, useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  type AiThemeSpec,
  applyAiThemeToDom,
  loadAiTheme,
  readLocalAiTheme,
  saveAiTheme,
} from "../lib/aiTheme";
import {
  type ThemeJson,
  findThemeBySlug,
  loadActiveStudioSlug,
  mapThemeToNkTokens,
  saveActiveStudioSlug,
} from "../lib/themeStudio";
import { AiThemeCanvas } from "../components/AiThemeCanvas";
import { ThemeStudioLayers } from "../components/ThemeStudioLayers";

interface ThemeFxConfig {
  variant: string;
  start: string;
  blur: boolean;
  gifType: string;
  gifUrl: string;
}

interface ThemeState {
  theme: string;
  themeFx: ThemeFxConfig;
  aiTheme: AiThemeSpec | null;
  studioTheme: ThemeJson | null;
  studioPreview: boolean;
}

interface ThemeActions {
  setTheme: React.Dispatch<React.SetStateAction<string>>;
  setThemeFx: React.Dispatch<React.SetStateAction<ThemeFxConfig>>;
  setThemeWithTransition: (t: string) => void;
  applyAiTheme: (spec: AiThemeSpec) => Promise<void>;
  resetAiTheme: () => Promise<void>;
  applyStudioTheme: (spec: ThemeJson, options?: { preview?: boolean }) => void;
  resetStudioTheme: () => void;
}

type ThemeContextType = [ThemeState, ThemeActions];

const defaultThemeFx: ThemeFxConfig = {
  variant: "rectangle",
  start: "bottom-up",
  blur: false,
  gifType: "1",
  gifUrl: "https://media.giphy.com/media/KBbr4hHl9DSahKvInO/giphy.gif?cid=790b76112m5eeeydoe7et0cr3j3ekb1erunxozyshuhxx2vl&ep=v1_stickers_search&rid=giphy.gif&ct=s"
};

const globalForTheme = globalThis as { __noskaThemeContext?: React.Context<ThemeContextType | null> };
const ThemeContext = (globalForTheme.__noskaThemeContext ??= createContext<ThemeContextType | null>(null));

const VALID_THEMES = ["light", "dark", "system"];

export function resolveThemeMode(setting: string, prefersDark: boolean): "light" | "dark" {
  if (setting === "dark") return "dark";
  if (setting === "system") return prefersDark ? "dark" : "light";
  return "light";
}

export function applyDomTheme(setting: string): "light" | "dark" {
  const prefersDark =
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-color-scheme: dark)")?.matches);
  const resolved = resolveThemeMode(setting, prefersDark);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.classList.toggle("light", resolved === "light");
    root.setAttribute("data-theme", resolved);
    root.style.colorScheme = resolved;
  }
  return resolved;
}

function readStoredTheme(): string {
  try {
    const raw = localStorage.getItem("theme");
    if (!raw) return "light";
    let value: string = raw;
    try {
      value = JSON.parse(raw);
    } catch {
      /* raw value (legacy) */
    }
    return VALID_THEMES.includes(value) ? value : "light";
  } catch {
    return "light";
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<string>(readStoredTheme);
  const [themeFx, setThemeFx] = useState<ThemeFxConfig>(() => {
    try {
      const saved = localStorage.getItem("themeFx");
      return saved ? JSON.parse(saved) : defaultThemeFx;
    } catch {
      return defaultThemeFx;
    }
  });

  const [aiTheme, setAiTheme] = useState<AiThemeSpec | null>(() => readLocalAiTheme());

  const [studioTheme, setStudioTheme] = useState<ThemeJson | null>(() => {
    const slug = loadActiveStudioSlug();
    return slug ? findThemeBySlug(slug)?.theme ?? null : null;
  });
  const [studioPreview, setStudioPreview] = useState(false);
  const previousStudioRef = useRef<ThemeJson | null>(null);
  const previewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    applyAiThemeToDom(aiTheme);
  }, [aiTheme]);

  useEffect(() => {
    const root = document.documentElement;
    const tokenKeys = [
      "--nk-bg0", "--nk-bg1", "--nk-surface", "--nk-text", "--nk-muted",
      "--nk-accent", "--nk-link", "--nk-add", "--nk-remove", "--nk-gradient",
      "--nk-bubble-bg", "--nk-bubble-radius", "--nk-bubble-border", "--nk-bubble-shadow",
      "--nk-input-bg", "--nk-input-radius", "--nk-input-border",
      "--nk-window-radius", "--nk-font-ui", "--nk-font-mono",
    ];
    if (studioTheme && studioTheme.scope === "workspace") {
      root.setAttribute("data-studio-theme", studioTheme.slug);
      const tokens = mapThemeToNkTokens(studioTheme);
      for (const [k, v] of Object.entries(tokens)) {
        root.style.setProperty(k, v);
      }
    } else {
      root.removeAttribute("data-studio-theme");
      for (const k of tokenKeys) {
        root.style.removeProperty(k);
      }
    }
  }, [studioTheme]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "noska_studio_theme_active") {
        const slug = loadActiveStudioSlug();
        setStudioTheme(slug ? findThemeBySlug(slug)?.theme ?? null : null);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!studioPreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (previewTimerRef.current) window.clearTimeout(previewTimerRef.current);
        setStudioPreview(false);
        setStudioTheme(previousStudioRef.current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [studioPreview]);

  useEffect(() => {
    let cancelled = false;
    loadAiTheme().then((remote) => {
      if (!cancelled && remote) {
        setAiTheme(remote);
      }
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const applyAiTheme = useCallback(async (spec: AiThemeSpec) => {
    setAiTheme(spec);
    applyAiThemeToDom(spec);
    await saveAiTheme(spec);
  }, []);

  const resetAiTheme = useCallback(async () => {
    setAiTheme(null);
    applyAiThemeToDom(null);
    await saveAiTheme(null);
  }, []);

  const applyStudioTheme = useCallback((spec: ThemeJson, options?: { preview?: boolean }) => {
    if (previewTimerRef.current) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (options?.preview) {
      previousStudioRef.current = studioTheme;
      setStudioPreview(true);
      setStudioTheme(spec);
      previewTimerRef.current = window.setTimeout(() => {
        setStudioPreview(false);
        setStudioTheme(previousStudioRef.current);
      }, 12000);
      return;
    }
    setStudioPreview(false);
    setStudioTheme(spec);
    saveActiveStudioSlug(spec.slug);
  }, [studioTheme]);

  const resetStudioTheme = useCallback(() => {
    if (previewTimerRef.current) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    setStudioPreview(false);
    setStudioTheme(null);
    saveActiveStudioSlug(null);
  }, []);

  const setThemeWithTransition = useCallback((t: string) => {
    const next = VALID_THEMES.includes(t) ? t : "light";
    document.documentElement.style.transition = "background-color .2s, color .2s";
    setTheme(next);
    try {
      localStorage.setItem("theme", JSON.stringify(next));
    } catch {}
    applyDomTheme(next);
    setTimeout(() => document.documentElement.style.transition = "", 250);
  }, []);

  useEffect(() => {
    const normalized = VALID_THEMES.includes(theme) ? theme : "light";
    try {
      localStorage.setItem("theme", JSON.stringify(normalized));
    } catch {}
    applyDomTheme(normalized);
    if (normalized !== "system" || typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      applyDomTheme("system");
    };
    mq.addEventListener?.("change", onChange);
    return () => {
      mq.removeEventListener?.("change", onChange);
    };
  }, [theme]);

  const state: ThemeState = useMemo(
    () => ({ theme, themeFx, aiTheme, studioTheme, studioPreview }),
    [theme, themeFx, aiTheme, studioTheme, studioPreview],
  );
  const actions: ThemeActions = useMemo(
    () => ({
      setTheme,
      setThemeFx,
      setThemeWithTransition,
      applyAiTheme,
      resetAiTheme,
      applyStudioTheme,
      resetStudioTheme,
    }),
    [setThemeWithTransition, applyAiTheme, resetAiTheme, applyStudioTheme, resetStudioTheme],
  );

  return (
    <ThemeContext.Provider value={[state, actions]}>
      {aiTheme?.scope === "workspace" && <AiThemeCanvas theme={aiTheme} />}
      {studioTheme?.scope === "workspace" && <ThemeStudioLayers theme={studioTheme} contained={false} />}
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeState() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useThemeState must be used within ThemeProvider");
  return ctx[0];
}

export function useThemeActions() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useThemeActions must be used within ThemeProvider");
  return ctx[1];
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
