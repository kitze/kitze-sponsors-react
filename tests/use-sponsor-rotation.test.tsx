import { Suspense, startTransition } from "react";
import { act, render, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getDeterministicStartIndex } from "../src/core.js";
import { useSponsorRotation } from "../src/react.js";

const SPONSORS = [
  { id: "1", name: "Alpha" },
  { id: "2", name: "Beta" },
  { id: "3", name: "Gamma" },
];

function mockMatchMedia(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();

  const mediaQueryList = {
    get matches() {
      return matches;
    },
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addEventListener: vi.fn((_event: string, listener: (e: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    }),
    removeEventListener: vi.fn((_event: string, listener: (e: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn(() => mediaQueryList),
  });

  return {
    setMatches(next: boolean) {
      matches = next;
      const event = { matches: next } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    },
  };
}

describe("useSponsorRotation", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
  });

  it("auto-rotates through sponsors on an interval and fires onRotate", () => {
    vi.useFakeTimers();
    mockMatchMedia(false);
    const onRotate = vi.fn();

    const { result } = renderHook(() =>
      useSponsorRotation(SPONSORS, { intervalMs: 1000, onRotate })
    );

    expect(result.current.index).toBe(0);
    expect(result.current.sponsor?.name).toBe("Alpha");
    expect(result.current.ordered.map((s) => s.name)).toEqual([
      "Alpha",
      "Beta",
      "Gamma",
    ]);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.index).toBe(1);
    expect(result.current.sponsor?.name).toBe("Beta");
    expect(result.current.ordered.map((s) => s.name)).toEqual([
      "Beta",
      "Gamma",
      "Alpha",
    ]);
    expect(onRotate).toHaveBeenCalledWith(1);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.index).toBe(0);
    expect(onRotate).toHaveBeenLastCalledWith(0);
  });

  it("supports deterministic seeded mode with auto-rotation disabled", () => {
    vi.useFakeTimers();
    mockMatchMedia(false);
    const expected = getDeterministicStartIndex(SPONSORS.length, "utc-20425");

    const { result } = renderHook(() =>
      useSponsorRotation(SPONSORS, { seed: "utc-20425", intervalMs: 0 })
    );

    expect(result.current.index).toBe(expected);
    expect(result.current.isPaused).toBe(true);

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(result.current.index).toBe(expected);
  });

  it("handles empty arrays and seeds properly when sponsors load asynchronously", () => {
    mockMatchMedia(false);
    const expected = getDeterministicStartIndex(SPONSORS.length, "route-home");

    const { result, rerender } = renderHook(
      ({ list }) =>
        useSponsorRotation(list, { seed: "route-home", autoRotate: false }),
      { initialProps: { list: [] as typeof SPONSORS } }
    );

    expect(result.current.index).toBe(-1);
    expect(result.current.sponsor).toBeNull();
    expect(result.current.ordered).toEqual([]);

    rerender({ list: SPONSORS });
    expect(result.current.index).toBe(expected);
    expect(result.current.sponsor).toEqual(SPONSORS[expected]);
  });

  it("supports next, previous, goTo, pause, resume, and interaction pauseHandlers", () => {
    vi.useFakeTimers();
    mockMatchMedia(false);

    const { result } = renderHook(() =>
      useSponsorRotation(SPONSORS, { intervalMs: 1000 })
    );

    act(() => result.current.next());
    expect(result.current.index).toBe(1);

    act(() => result.current.previous());
    expect(result.current.index).toBe(0);

    act(() => result.current.goTo(2));
    expect(result.current.index).toBe(2);

    // Imperative pause stops auto-rotation
    act(() => result.current.pause());
    expect(result.current.isPaused).toBe(true);
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.index).toBe(2);

    // Resume re-enables auto-rotation
    act(() => result.current.resume());
    expect(result.current.isPaused).toBe(false);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.index).toBe(0);

    // Hover pauses and mouse leave resumes
    act(() => result.current.pauseHandlers.onMouseEnter());
    expect(result.current.isPaused).toBe(true);
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current.index).toBe(0);

    act(() => result.current.pauseHandlers.onMouseLeave());
    expect(result.current.isPaused).toBe(false);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.index).toBe(1);
  });

  it("respects prefers-reduced-motion and dynamically responds to media changes", () => {
    vi.useFakeTimers();
    const media = mockMatchMedia(true);

    const { result } = renderHook(() =>
      useSponsorRotation(SPONSORS, { intervalMs: 1000 })
    );

    expect(result.current.prefersReducedMotion).toBe(true);
    expect(result.current.isPaused).toBe(true);

    act(() => vi.advanceTimersByTime(5000));
    expect(result.current.index).toBe(0);

    // Turning off reduced motion resumes rotation
    act(() => media.setMatches(false));
    expect(result.current.prefersReducedMotion).toBe(false);
    expect(result.current.isPaused).toBe(false);

    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.index).toBe(1);
  });

  it("pauses when the tab becomes hidden and resumes when visible", () => {
    vi.useFakeTimers();
    mockMatchMedia(false);

    const { result } = renderHook(() =>
      useSponsorRotation(SPONSORS, { intervalMs: 1000 })
    );

    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.isPaused).toBe(true);

    act(() => vi.advanceTimersByTime(3000));
    expect(result.current.index).toBe(0);

    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.isPaused).toBe(false);

    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.index).toBe(1);
  });

  it("tracks hover and focus independently so one clearing does not cancel the other", () => {
    vi.useFakeTimers();
    mockMatchMedia(false);

    const { result } = renderHook(() =>
      useSponsorRotation(SPONSORS, { intervalMs: 1000 })
    );

    // Order 1: hover -> focus -> mouseLeave -> must remain paused until blur
    act(() => result.current.pauseHandlers.onMouseEnter());
    act(() => result.current.pauseHandlers.onFocus());
    act(() => result.current.pauseHandlers.onMouseLeave());
    expect(result.current.isPaused).toBe(true);
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current.index).toBe(0);

    act(() => result.current.pauseHandlers.onBlur());
    expect(result.current.isPaused).toBe(false);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.index).toBe(1);

    // Order 2: focus -> hover -> blur -> must remain paused until mouseLeave
    act(() => result.current.pauseHandlers.onFocus());
    act(() => result.current.pauseHandlers.onMouseEnter());
    act(() => result.current.pauseHandlers.onBlur());
    expect(result.current.isPaused).toBe(true);
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current.index).toBe(1);

    act(() => result.current.pauseHandlers.onMouseLeave());
    expect(result.current.isPaused).toBe(false);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current.index).toBe(2);
  });

  it("does not expose uncommitted concurrent-render callbacks to active timers", () => {
    vi.useFakeTimers();
    mockMatchMedia(false);

    const committedOnRotate = vi.fn();
    const uncommittedOnRotate = vi.fn();
    let resolveSuspense!: () => void;
    const pendingPromise = new Promise<void>((resolve) => {
      resolveSuspense = resolve;
    });

    function SuspendableChild({ shouldSuspend }: { shouldSuspend: boolean }) {
      if (shouldSuspend) {
        throw pendingPromise;
      }
      return null;
    }

    function Harness({
      shouldSuspend,
      onRotate,
    }: {
      shouldSuspend: boolean;
      onRotate: (nextIndex: number) => void;
    }) {
      const { index } = useSponsorRotation(SPONSORS, {
        intervalMs: 1000,
        onRotate,
      });
      return (
        <div>
          <span data-testid="idx">{index}</span>
          <SuspendableChild shouldSuspend={shouldSuspend} />
        </div>
      );
    }

    const { rerender } = render(
      <Suspense fallback={<div>loading</div>}>
        <Harness shouldSuspend={false} onRotate={committedOnRotate} />
      </Suspense>
    );

    // Start a concurrent transition that renders Harness with uncommittedOnRotate and then suspends
    act(() => {
      startTransition(() => {
        rerender(
          <Suspense fallback={<div>loading</div>}>
            <Harness shouldSuspend={true} onRotate={uncommittedOnRotate} />
          </Suspense>
        );
      });
    });

    // While the transition is still suspended, the committed interval ticks
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(committedOnRotate).toHaveBeenCalledWith(1);
    expect(uncommittedOnRotate).not.toHaveBeenCalled();

    resolveSuspense();
  });
});
