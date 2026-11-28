/**
 * spacesDebounce.ts
 *
 * Lightweight debounce utilities for Noska Spaces.
 * No external dependencies — safe to import in widget bundles.
 */

/**
 * Returns a debounced version of `fn` that delays invocation by `ms`
 * milliseconds after the last call. Trailing-edge only.
 *
 * Usage:
 *   const debouncedSave = debounce(save, 600);
 *   input.addEventListener("input", debouncedSave);
 */
export function debounce<Args extends unknown[]>(
  fn: (...args: Args) => void,
  ms: number,
): (...args: Args) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const debounced = (...args: Args): void => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, ms);
  };

  return debounced;
}

/**
 * Returns a debounced version of `fn` that also exposes a `cancel()` method
 * and a `flush()` method (call immediately with last args, cancel timer).
 *
 * Usage:
 *   const d = debounceWithControls(reportBounds, 300);
 *   d(x, y, w, h);   // schedules
 *   d.flush();        // immediate call with last args (e.g. on window close)
 *   d.cancel();       // discard pending call
 */
export function debounceWithControls<Args extends unknown[]>(
  fn: (...args: Args) => void,
  ms: number,
): ((...args: Args) => void) & { cancel(): void; flush(): void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: Args | null = null;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flush = () => {
    cancel();
    if (lastArgs !== null) {
      fn(...lastArgs);
      lastArgs = null;
    }
  };

  const debounced = (...args: Args): void => {
    lastArgs = args;
    cancel();
    timer = setTimeout(() => {
      timer = null;
      if (lastArgs !== null) {
        fn(...lastArgs);
        lastArgs = null;
      }
    }, ms);
  };

  debounced.cancel = cancel;
  debounced.flush = flush;

  return debounced;
}

/**
 * Convenience: 300ms trailing debounce for drag/resize position reporting.
 * Pass to `spaces_report_bounds` calls so each drag doesn't hammer Rust IPC.
 */
export function debouncedReportBounds<Args extends unknown[]>(
  fn: (...args: Args) => void,
): (...args: Args) => void {
  return debounce(fn, 300);
}
