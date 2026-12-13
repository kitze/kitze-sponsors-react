import { describe, expect, it } from "vitest";

import {
  getDeterministicStartIndex,
  getNextRotationIndex,
  getRotationIndex,
  selectRotatedSponsors,
} from "../src/core.js";

describe("sponsor rotation helpers", () => {
  it("wraps positive and negative rotation indices safely", () => {
    expect(getRotationIndex(0, 0)).toBe(-1);
    expect(getRotationIndex(-3, 1)).toBe(-1);
    expect(getRotationIndex(Number.NaN, 0)).toBe(-1);

    expect(getRotationIndex(4, 0)).toBe(0);
    expect(getRotationIndex(4, 5)).toBe(1);
    expect(getRotationIndex(4, -1)).toBe(3);
    expect(getRotationIndex(4, 2, 3)).toBe(1);
    expect(getRotationIndex(4, 0, -5)).toBe(3);
  });

  it("advances and rewinds indices cleanly", () => {
    expect(getNextRotationIndex(0, 3)).toBe(1);
    expect(getNextRotationIndex(2, 3)).toBe(0);
    expect(getNextRotationIndex(0, 3, -1)).toBe(2);
    expect(getNextRotationIndex(0, 0)).toBe(-1);
  });

  it("produces deterministic start indices for numeric and string seeds", () => {
    expect(getDeterministicStartIndex(0, "2026-12-04")).toBe(-1);

    const a = getDeterministicStartIndex(7, 20425);
    const b = getDeterministicStartIndex(7, 20425);
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(7);

    const routeA = getDeterministicStartIndex(5, "/gallery");
    const routeB = getDeterministicStartIndex(5, "/gallery");
    expect(routeA).toBe(routeB);
    expect(routeA).toBeGreaterThanOrEqual(0);
    expect(routeA).toBeLessThan(5);
  });

  it("selects rotated sponsor slices with optional repeating", () => {
    const items = ["a", "b", "c"];
    expect(selectRotatedSponsors([], 3)).toEqual([]);
    expect(selectRotatedSponsors(items, 0)).toEqual([]);
    expect(selectRotatedSponsors(items, 2, 1)).toEqual(["b", "c"]);
    expect(selectRotatedSponsors(items, 3, 2)).toEqual(["c", "a", "b"]);
    expect(selectRotatedSponsors(items, 5, 1)).toEqual(["b", "c", "a"]);
    expect(selectRotatedSponsors(items, 5, 1, { repeat: true })).toEqual([
      "b",
      "c",
      "a",
      "b",
      "c",
    ]);
  });

  it("preserves explicit undefined entries in generic arrays including repeated selections", () => {
    const sparse: (string | undefined)[] = ["A", undefined, "B"];
    expect(selectRotatedSponsors(sparse, 3, 0)).toEqual(["A", undefined, "B"]);
    expect(selectRotatedSponsors(sparse, 3, 1)).toEqual([undefined, "B", "A"]);
    expect(selectRotatedSponsors(sparse, 5, 1, { repeat: true })).toEqual([
      undefined,
      "B",
      "A",
      undefined,
      "B",
    ]);
  });
});
