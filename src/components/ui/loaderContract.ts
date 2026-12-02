import { useEffect, useState } from "react";

/**
 * Single source of truth for Noska's loading UX decisions:
 * - Content with a known shape & wait >= 400ms -> layout-matched monochrome skeleton
 * - Content with a known shape & wait < 400ms -> render directly (no skeleton flash)
 * - Short indeterminate action with no shape -> small inline monochrome spinner
 * - App boot with no content shape -> short brand splash (<= 1s, never fake %)
 * - Any network-backed loader -> bounded timeout + error state + retry
 * - prefers-reduced-motion -> static grey blocks, no shimmer/spin animation
 */
export type LoaderKind = "skeleton" | "spinner" | "brand-splash" | "direct";

export const LOADER_THRESHOLD_MS = 400;
export const DEFAULT_NETWORK_TIMEOUT_MS = 5000;
export const BRAND_SPLASH_MAX_MS = 950;

export interface LoaderDecisionInput {
  hasKnownShape: boolean;
  expectedWaitMs: number;
  isAppBoot?: boolean;
  isIndeterminateAction?: boolean;
}

export function chooseLoaderKind(input: LoaderDecisionInput): LoaderKind {
  if (input.isAppBoot && !input.hasKnownShape) {
    return "brand-splash";
  }
  if (input.hasKnownShape) {
    return input.expectedWaitMs >= LOADER_THRESHOLD_MS ? "skeleton" : "direct";
  }
  if (input.isIndeterminateAction) {
    return "spinner";
  }
  return "spinner";
}

export function withLoaderTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = DEFAULT_NETWORK_TIMEOUT_MS,
  label = "Request",
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms. Please retry.`));
    }, timeoutMs);

    promise.then(
      (value) => {
        globalThis.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        globalThis.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => prefersReducedMotion());

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  return reduced;
}
