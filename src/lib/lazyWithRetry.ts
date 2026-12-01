import React, { type ComponentType } from "react";

/**
 * Wraps React.lazy with one automatic retry on transient chunk/CSS fetch
 * failures so brief network or cache hiccups recover without hitting the
 * top-level ErrorBoundary.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  delayMs = 350,
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      return await loader();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return loader();
    }
  });
}
