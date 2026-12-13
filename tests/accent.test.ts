import { describe, expect, it } from "vitest";

import {
  accentTint,
  buildSponsorAccentStyle,
  contrastRatio,
  DEFAULT_DARK_FOREGROUND,
  DEFAULT_LIGHT_FOREGROUND,
  DEFAULT_SPONSOR_ACCENT,
  hexToRgb,
  meetsContrastAA,
  normalizeHex,
  pickReadableForeground,
  relativeLuminance,
  SPONSOR_ACCENT_PRESETS,
} from "../src/core.js";

describe("sponsor contrast and color helpers", () => {
  it("normalizes 3-digit and 6-digit hex colors", () => {
    expect(normalizeHex("#fff")).toBe("#ffffff");
    expect(normalizeHex("0a0")).toBe("#00aa00");
    expect(normalizeHex("  #FFD12E  ")).toBe("#ffd12e");
    expect(normalizeHex("3B82F6")).toBe("#3b82f6");

    expect(normalizeHex("")).toBeNull();
    expect(normalizeHex("#12")).toBeNull();
    expect(normalizeHex("#1234567")).toBeNull();
    expect(normalizeHex("#zzzzzz")).toBeNull();
    expect(normalizeHex("rgb(0, 0, 0)")).toBeNull();
    expect(normalizeHex(null)).toBeNull();
  });

  it("parses RGB channels and computes WCAG relative luminance", () => {
    expect(hexToRgb("#ffd12e")).toEqual({ r: 255, g: 209, b: 46 });
    expect(hexToRgb("invalid")).toBeNull();

    expect(relativeLuminance("#000000")).toBeCloseTo(0, 5);
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5);
    expect(relativeLuminance("not-a-hex")).toBeNull();
  });

  it("computes accurate WCAG contrast ratios and AA checks", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#3b82f6", "#3b82f6")).toBeCloseTo(1, 5);
    expect(contrastRatio("not-a-color", "#ffffff")).toBeNull();

    expect(meetsContrastAA("#0a0a0a", "#ffd12e")).toBe(true);
    expect(meetsContrastAA("#ffffff", "#ffd12e")).toBe(false);
    expect(meetsContrastAA("#767676", "#ffffff")).toBe(true);
    expect(meetsContrastAA("#949494", "#ffffff", false)).toBe(false);
    expect(meetsContrastAA("#949494", "#ffffff", true)).toBe(true);
  });

  it("picks the higher-contrast readable foreground across all presets", () => {
    expect(pickReadableForeground("#ffd12e")).toBe(DEFAULT_DARK_FOREGROUND);
    expect(pickReadableForeground("#fafafa")).toBe(DEFAULT_DARK_FOREGROUND);
    expect(pickReadableForeground("#22d3ee")).toBe(DEFAULT_DARK_FOREGROUND);
    expect(pickReadableForeground("#34d399")).toBe(DEFAULT_DARK_FOREGROUND);
    expect(pickReadableForeground("#a855f7")).toBe(DEFAULT_DARK_FOREGROUND);
    expect(pickReadableForeground("#111111")).toBe(DEFAULT_LIGHT_FOREGROUND);
    expect(pickReadableForeground("#6d28d9")).toBe(DEFAULT_LIGHT_FOREGROUND);

    // Every curated preset should achieve WCAG AA with its picked foreground
    for (const preset of SPONSOR_ACCENT_PRESETS) {
      const fg = pickReadableForeground(preset);
      expect(meetsContrastAA(fg, preset), `${preset} -> ${fg}`).toBe(true);
    }

    // Non-hex / gradient falls back to light foreground
    expect(
      pickReadableForeground("linear-gradient(135deg, #000, #333)")
    ).toBe(DEFAULT_LIGHT_FOREGROUND);
    expect(
      pickReadableForeground("#000000", { dark: "#111111", light: "#fefefe" })
    ).toBe("#fefefe");
  });

  it("builds translucent accent tints with rgba for hex and color-mix for CSS tokens", () => {
    expect(accentTint("#ffd12e", 16)).toBe("rgba(255, 209, 46, 0.16)");
    expect(accentTint("#fff", 150)).toBe("rgba(255, 255, 255, 1)");
    expect(accentTint("#000", -10)).toBe("rgba(0, 0, 0, 0)");
    expect(accentTint("var(--brand-accent)", 20)).toBe(
      "color-mix(in srgb, var(--brand-accent) 20%, transparent)"
    );
  });

  it("builds accent styles with auto-contrast, custom vars, gradient support, and injection protection", () => {
    const yellow = buildSponsorAccentStyle("#FFD12E");
    expect(yellow.background).toBe("#ffd12e");
    expect(yellow.color).toBe("#0a0a0a");
    expect(yellow["--ksr-accent"]).toBe("#ffd12e");
    expect(yellow["--ksr-accent-fg"]).toBe("#0a0a0a");
    expect(yellow["--ksr-accent-tint"]).toBe("rgba(255, 209, 46, 0.16)");

    const explicit = buildSponsorAccentStyle("#111827", "#facc15");
    expect(explicit.background).toBe("#111827");
    expect(explicit.color).toBe("#facc15");

    const gradient = buildSponsorAccentStyle(
      "linear-gradient(135deg, #1d4ed8, #7c3aed)"
    );
    expect(gradient.background).toBe(
      "linear-gradient(135deg, #1d4ed8, #7c3aed)"
    );
    expect(gradient.color).toBe("#ffffff");

    const fallback = buildSponsorAccentStyle(undefined, undefined);
    expect(fallback.background).toBe(DEFAULT_SPONSOR_ACCENT);
    expect(fallback.color).toBe(DEFAULT_DARK_FOREGROUND);

    const sanitized = buildSponsorAccentStyle(
      "red; background-image: url(https://evil.example/x)",
      "black; color: red"
    );
    expect(sanitized.background).toBe(DEFAULT_SPONSOR_ACCENT);
    expect(sanitized.color).toBe(DEFAULT_DARK_FOREGROUND);

    const gradientFgRejected = buildSponsorAccentStyle(
      "#111827",
      "linear-gradient(90deg, #fff, #000)"
    );
    expect(gradientFgRejected.color).toBe(DEFAULT_LIGHT_FOREGROUND);
  });
});
