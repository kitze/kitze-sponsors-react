/**
 * Computes a safely wrapped rotation index in `[0, length)` for any integer `step` and `offset`.
 * Returns `-1` when `length <= 0` or not finite.
 */
export function getRotationIndex(
  length: number,
  step: number,
  offset = 0
): number {
  if (!Number.isFinite(length) || length <= 0) {
    return -1;
  }

  const count = Math.floor(length);
  if (count <= 0) {
    return -1;
  }

  const safeStep = Number.isFinite(step) ? Math.trunc(step) : 0;
  const safeOffset = Number.isFinite(offset) ? Math.trunc(offset) : 0;
  const raw = (safeStep + safeOffset) % count;

  return raw < 0 ? raw + count : raw;
}

/**
 * Returns the next wrapped rotation index by advancing `currentIndex` by `delta` (default `1`).
 * Returns `-1` when `length <= 0`.
 */
export function getNextRotationIndex(
  currentIndex: number,
  length: number,
  delta = 1
): number {
  return getRotationIndex(length, currentIndex, delta);
}

/**
 * Hashes an arbitrary string or numeric seed (such as a `utc_day` or route pathname)
 * via FNV-1a 32-bit into a deterministic starting index in `[0, length)`.
 * Guarantees identical initial selection during SSR and client hydration.
 */
export function getDeterministicStartIndex(
  length: number,
  seed: string | number
): number {
  if (!Number.isFinite(length) || length <= 0) {
    return -1;
  }

  const count = Math.floor(length);
  if (count <= 0) {
    return -1;
  }

  const input = String(seed);
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0) % count;
}

export interface SelectRotatedSponsorsOptions {
  /**
   * When `true`, cycles through `sponsors` so all `count` slots are populated even
   * when `count > sponsors.length`. Defaults to `false` (returns at most `sponsors.length`
   * unique items in rotated order).
   */
  repeat?: boolean;
}

/**
 * Selects up to `count` items from `sponsors` starting at `startIndex` (wrapped modulo length).
 */
export function selectRotatedSponsors<T>(
  sponsors: readonly T[],
  count: number,
  startIndex = 0,
  options: SelectRotatedSponsorsOptions = {}
): T[] {
  const { repeat = false } = options;
  if (sponsors.length === 0 || !Number.isFinite(count) || count <= 0) {
    return [];
  }

  const targetCount = repeat
    ? Math.floor(count)
    : Math.min(Math.floor(count), sponsors.length);
  const start = getRotationIndex(sponsors.length, startIndex);
  if (start < 0) {
    return [];
  }

  const result: T[] = [];
  for (let i = 0; i < targetCount; i += 1) {
    const idx = (start + i) % sponsors.length;
    const item = sponsors[idx];
    if (item !== undefined) {
      result.push(item);
    }
  }

  return result;
}
