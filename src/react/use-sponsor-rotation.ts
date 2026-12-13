import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

import {
  getDeterministicStartIndex,
  getNextRotationIndex,
  getRotationIndex,
  selectRotatedSponsors,
} from "../core/rotation.js";

export const DEFAULT_ROTATION_INTERVAL_MS = 8000;

export interface UseSponsorRotationOptions {
  /**
   * Auto-rotation interval in milliseconds.
   * Set to `0`, `null`, or `false` (or set `autoRotate: false`) for purely deterministic/manual rotation.
   * Defaults to `8000`.
   */
  intervalMs?: number | null | false;
  /** Toggle automatic rotation without changing `intervalMs`. Defaults to `true`. */
  autoRotate?: boolean;
  /** Explicit initial index (takes precedence over `seed`). Defaults to `0`. */
  initialIndex?: number;
  /** Deterministic seed (e.g. `utc_day` or route path) for SSR-safe initial index selection. */
  seed?: string | number;
  /** Externally pause auto-rotation. Defaults to `false`. */
  paused?: boolean;
  /** Pause auto-rotation when the OS/browser prefers reduced motion. Defaults to `true`. */
  respectReducedMotion?: boolean;
  /** Pause auto-rotation while `document.hidden` is `true`. Defaults to `true`. */
  pauseWhenHidden?: boolean;
  /** Called whenever the active sponsor index changes. */
  onRotate?: (nextIndex: number) => void;
}

export interface SponsorRotationPauseHandlers {
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
}

export interface UseSponsorRotationResult<TSponsor> {
  /** Currently active sponsor, or `null` when `sponsors` is empty. */
  sponsor: TSponsor | null;
  /** Currently active index into `sponsors`, or `-1` when `sponsors` is empty. */
  index: number;
  /** All sponsors rotated so `ordered[0]` is the currently active sponsor. */
  ordered: TSponsor[];
  /** Number of sponsors in the rotation pool. */
  count: number;
  /** Whether auto-rotation is currently paused for any reason. */
  isPaused: boolean;
  /** Whether `prefers-reduced-motion: reduce` is currently matched. */
  prefersReducedMotion: boolean;
  /** Advance to the next sponsor. */
  next: () => void;
  /** Step back to the previous sponsor. */
  previous: () => void;
  /** Jump to a specific sponsor index (wrapped modulo length). */
  goTo: (targetIndex: number) => void;
  /** Imperatively pause auto-rotation. */
  pause: () => void;
  /** Imperatively resume auto-rotation. */
  resume: () => void;
  /** Ready-to-spread mouse/focus handlers to pause rotation during user interaction. */
  pauseHandlers: SponsorRotationPauseHandlers;
}

function computeInitialIndex(
  length: number,
  initialIndex: number | undefined,
  seed: string | number | undefined
): number {
  if (length <= 0) {
    return -1;
  }
  if (initialIndex !== undefined) {
    return getRotationIndex(length, initialIndex);
  }
  if (seed !== undefined) {
    return getDeterministicStartIndex(length, seed);
  }
  return 0;
}

/**
 * Rotates through a list of sponsors either automatically on an interval or deterministically
 * using a seed/index, with built-in pause, reduced-motion, and tab-visibility controls.
 */
export function useSponsorRotation<TSponsor>(
  sponsors: readonly TSponsor[],
  options: UseSponsorRotationOptions = {}
): UseSponsorRotationResult<TSponsor> {
  const {
    intervalMs = DEFAULT_ROTATION_INTERVAL_MS,
    autoRotate = true,
    initialIndex,
    seed,
    paused = false,
    respectReducedMotion = true,
    pauseWhenHidden = true,
    onRotate,
  } = options;

  const count = sponsors.length;

  const [rawIndex, setRawIndex] = useState<number | null>(() =>
    count > 0 ? computeInitialIndex(count, initialIndex, seed) : null
  );
  const [manualPaused, setManualPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const interactionPaused = hovered || focused;
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isDocumentHidden, setIsDocumentHidden] = useState(false);

  const index =
    count <= 0
      ? -1
      : rawIndex === null
        ? computeInitialIndex(count, initialIndex, seed)
        : getRotationIndex(count, rawIndex);

  const indexRef = useRef(index);
  const onRotateRef = useRef(onRotate);

  useIsomorphicLayoutEffect(() => {
    indexRef.current = index;
    onRotateRef.current = onRotate;
  }, [index, onRotate]);

  // Detect `prefers-reduced-motion: reduce`
  useEffect(() => {
    if (
      !respectReducedMotion ||
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      setPrefersReducedMotion(false);
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleChange);
      return () => mediaQuery.removeEventListener("change", handleChange);
    }

    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, [respectReducedMotion]);

  // Detect tab visibility changes
  useEffect(() => {
    if (!pauseWhenHidden || typeof document === "undefined") {
      setIsDocumentHidden(false);
      return;
    }

    setIsDocumentHidden(Boolean(document.hidden));

    const handleVisibilityChange = () => {
      setIsDocumentHidden(Boolean(document.hidden));
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [pauseWhenHidden]);

  const effectiveInterval =
    autoRotate &&
    typeof intervalMs === "number" &&
    Number.isFinite(intervalMs) &&
    intervalMs > 0
      ? intervalMs
      : null;

  const isPaused =
    paused ||
    manualPaused ||
    interactionPaused ||
    (respectReducedMotion && prefersReducedMotion) ||
    (pauseWhenHidden && isDocumentHidden) ||
    effectiveInterval === null;

  const commitIndex = useCallback(
    (nextIndex: number) => {
      if (count <= 0) {
        return;
      }
      const normalized = getRotationIndex(count, nextIndex);
      if (normalized !== indexRef.current) {
        indexRef.current = normalized;
        setRawIndex(normalized);
        onRotateRef.current?.(normalized);
      }
    },
    [count]
  );

  const next = useCallback(() => {
    if (count <= 0) {
      return;
    }
    const base = indexRef.current < 0 ? 0 : indexRef.current;
    commitIndex(getNextRotationIndex(base, count, 1));
  }, [count, commitIndex]);

  const previous = useCallback(() => {
    if (count <= 0) {
      return;
    }
    const base = indexRef.current < 0 ? 0 : indexRef.current;
    commitIndex(getNextRotationIndex(base, count, -1));
  }, [count, commitIndex]);

  const goTo = useCallback(
    (targetIndex: number) => {
      commitIndex(targetIndex);
    },
    [commitIndex]
  );

  const pause = useCallback(() => setManualPaused(true), []);
  const resume = useCallback(() => setManualPaused(false), []);

  const pauseHandlers = useMemo<SponsorRotationPauseHandlers>(
    () => ({
      onMouseEnter: () => setHovered(true),
      onMouseLeave: () => setHovered(false),
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    }),
    []
  );

  // Schedule auto-rotation timer when active
  useEffect(() => {
    if (
      isPaused ||
      effectiveInterval === null ||
      count <= 1 ||
      typeof window === "undefined"
    ) {
      return;
    }

    const timerId = window.setInterval(() => {
      const base = indexRef.current < 0 ? 0 : indexRef.current;
      const nextIdx = getNextRotationIndex(base, count, 1);
      indexRef.current = nextIdx;
      setRawIndex(nextIdx);
      onRotateRef.current?.(nextIdx);
    }, effectiveInterval);

    return () => window.clearInterval(timerId);
  }, [isPaused, effectiveInterval, count]);

  const ordered = useMemo(
    () =>
      count > 0 && index >= 0
        ? selectRotatedSponsors(sponsors, count, index)
        : [],
    [sponsors, count, index]
  );

  const sponsor = index >= 0 ? (sponsors[index] ?? null) : null;

  return {
    sponsor,
    index,
    ordered,
    count,
    isPaused,
    prefersReducedMotion,
    next,
    previous,
    goTo,
    pause,
    resume,
    pauseHandlers,
  };
}
