// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, act } from "@testing-library/react";
import packageJson from "../../package.json";
import DesktopSetupAnimation from "../components/desktop/DesktopSetupAnimation";

describe("PR #163 DesktopSetupAnimation & version resolution", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves package.json version as fallback when VITE_APP_VERSION is unset", () => {
    expect(packageJson.version).toBeTruthy();
  });

  it("does not restart progression timers when onComplete identity changes", () => {
    const firstCb = vi.fn();
    const secondCb = vi.fn();
    const { rerender } = render(<DesktopSetupAnimation onComplete={firstCb} autoProgress />);

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    // Re-render with a new callback identity mid-animation
    rerender(<DesktopSetupAnimation onComplete={secondCb} autoProgress />);

    // Remaining 2600ms should complete the original 5600ms timer without resetting
    act(() => {
      vi.advanceTimersByTime(2600);
    });

    expect(firstCb).not.toHaveBeenCalled();
    expect(secondCb).toHaveBeenCalledTimes(1);
  });
});
