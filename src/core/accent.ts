/** Eight curated sponsor accents that read cleanly on dark and light surfaces. */
export const SPONSOR_ACCENT_PRESETS = [
  "#ffd12e",
  "#ff6a3d",
  "#f43f5e",
  "#a855f7",
  "#3b82f6",
  "#22d3ee",
  "#34d399",
  "#fafafa",
] as const;

export const DEFAULT_SPONSOR_ACCENT = "#ffd12e" as const;
export const DEFAULT_DARK_FOREGROUND = "#0a0a0a" as const;
export const DEFAULT_LIGHT_FOREGROUND = "#ffffff" as const;

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface PickReadableForegroundOptions {
  /** Dark text candidate (default `"#0a0a0a"`). */
  dark?: string;
  /** Light text candidate (default `"#ffffff"`). */
  light?: string;
}

export interface SponsorAccentStyleOptions extends PickReadableForegroundOptions {
  /** Accent used when none is provided or invalid (default `"#ffd12e"`). */
  fallbackAccent?: string;
}

export interface SponsorAccentStyle {
  background: string;
  color: string;
  "--ksr-accent": string;
  "--ksr-accent-fg": string;
  "--ksr-accent-tint": string;
  "--ksr-accent-ring": string;
  [key: string]: string;
}

/**
 * Normalizes a 3-digit or 6-digit hex color string into canonical lowercase `#rrggbb`.
 * Returns `null` if the input is not a valid hex color.
 */
export function normalizeHex(input: string | null | undefined): string | null {
  if (typeof input !== "string") {
    return null;
  }

  const trimmed = input.trim();
  const raw = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;

  if (/^[\da-f]{3}$/iu.test(raw)) {
    const expanded = [...raw].map((ch) => `${ch}${ch}`).join("");
    return `#${expanded.toLowerCase()}`;
  }

  if (/^[\da-f]{6}$/iu.test(raw)) {
    return `#${raw.toLowerCase()}`;
  }

  return null;
}

/**
 * Parses a valid 3- or 6-digit hex color into 8-bit RGB channels `[0..255]`.
 */
export function hexToRgb(input: string | null | undefined): RgbColor | null {
  const hex = normalizeHex(input);
  if (!hex) {
    return null;
  }

  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

function linearizeChannel(channel8Bit: number): number {
  const srgb = channel8Bit / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

/**
 * Computes WCAG 2.1 relative luminance in `[0, 1]` for a hex color, or `null` if invalid.
 */
export function relativeLuminance(
  input: string | null | undefined
): number | null {
  const rgb = hexToRgb(input);
  if (!rgb) {
    return null;
  }

  const r = linearizeChannel(rgb.r);
  const g = linearizeChannel(rgb.g);
  const b = linearizeChannel(rgb.b);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes the WCAG 2.1 contrast ratio in `[1, 21]` between two hex colors,
 * or `null` when either color is not a valid hex value.
 */
export function contrastRatio(
  foreground: string | null | undefined,
  background: string | null | undefined
): number | null {
  const lumA = relativeLuminance(foreground);
  const lumB = relativeLuminance(background);

  if (lumA === null || lumB === null) {
    return null;
  }

  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Returns `true` if two hex colors satisfy WCAG 2.1 AA contrast (`>= 4.5` for normal text,
 * `>= 3.0` for large text).
 */
export function meetsContrastAA(
  foreground: string | null | undefined,
  background: string | null | undefined,
  largeText = false
): boolean {
  const ratio = contrastRatio(foreground, background);
  if (ratio === null) {
    return false;
  }
  return ratio >= (largeText ? 3 : 4.5);
}

/**
 * Picks the higher-contrast readable foreground color (`dark` vs `light`) for a given
 * hex accent color using WCAG 2.1 contrast ratio. Falls back to `light` when `accent`
 * is not a valid hex color (such as a CSS gradient or custom property).
 */
export function pickReadableForeground(
  accent: string | null | undefined,
  options: PickReadableForegroundOptions = {}
): string {
  const dark = options.dark ?? DEFAULT_DARK_FOREGROUND;
  const light = options.light ?? DEFAULT_LIGHT_FOREGROUND;

  const darkContrast = contrastRatio(dark, accent);
  const lightContrast = contrastRatio(light, accent);

  if (darkContrast === null || lightContrast === null) {
    return light;
  }

  return darkContrast >= lightContrast ? dark : light;
}

/**
 * Creates a translucent tint of `accent` at the given opacity percentage (`0..100`).
 * Emits universal `rgba(...)` for hex inputs and `color-mix(in srgb, ...)` for CSS
 * variables or non-hex color functions.
 */
export function accentTint(accent: string, percent = 18): string {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 18));
  const rgb = hexToRgb(accent);

  if (rgb) {
    const alpha = Number((clamped / 100).toFixed(4));
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
  }

  return `color-mix(in srgb, ${accent.trim()} ${clamped}%, transparent)`;
}

const CSS_GRADIENT_RE = /gradient\s*\(/iu;
const FIRST_HEX_COLOR_RE = /#(?:[\da-f]{6}|[\da-f]{3})(?![\da-f])/iu;

export function isGradientCssValue(value: string): boolean {
  return CSS_GRADIENT_RE.test(value);
}

export function resolveSolidAccentColor(
  accent: string,
  fallback: string = DEFAULT_SPONSOR_ACCENT
): string {
  const safeFallback = normalizeHex(fallback) ?? DEFAULT_SPONSOR_ACCENT;
  const normalized = normalizeHex(accent);
  if (normalized) {
    return normalized;
  }

  const trimmed = accent.trim();
  if (!isSafeCssColorValue(trimmed)) {
    return safeFallback;
  }

  if (isGradientCssValue(trimmed)) {
    const hexMatch = trimmed.match(FIRST_HEX_COLOR_RE);
    if (hexMatch) {
      return normalizeHex(hexMatch[0]) ?? safeFallback;
    }
    return safeFallback;
  }

  return trimmed;
}

function isSafeCssColorValue(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 256) {
    return false;
  }
  // Block CSS injection tokens (semicolons, braces, comments, url(), quotes, control chars)
  if (/[;{}'"\\\u0000-\u001f\u007f]|\/\*|url\s*\(|expression\s*\(/iu.test(trimmed)) {
    return false;
  }
  return true;
}

/**
 * Builds inline styles and CSS custom properties for a sponsor surface,
 * automatically choosing a readable foreground color when `accentFg` is omitted.
 */
export function buildSponsorAccentStyle(
  accent?: string | null,
  accentFg?: string | null,
  options: SponsorAccentStyleOptions = {}
): SponsorAccentStyle {
  const fallbackAccent = options.fallbackAccent ?? DEFAULT_SPONSOR_ACCENT;
  const normalizedHex = normalizeHex(accent);

  let resolvedAccent: string;
  if (normalizedHex) {
    resolvedAccent = normalizedHex;
  } else if (typeof accent === "string" && isSafeCssColorValue(accent)) {
    resolvedAccent = accent.trim();
  } else {
    resolvedAccent = normalizeHex(fallbackAccent) ?? fallbackAccent;
  }

  const normalizedFgHex = normalizeHex(accentFg);
  let resolvedFg: string;
  if (normalizedFgHex) {
    resolvedFg = normalizedFgHex;
  } else if (
    typeof accentFg === "string" &&
    isSafeCssColorValue(accentFg) &&
    !isGradientCssValue(accentFg)
  ) {
    resolvedFg = accentFg.trim();
  } else {
    resolvedFg = pickReadableForeground(resolvedAccent, options);
  }

  const tintBase = isGradientCssValue(resolvedAccent)
    ? resolvedFg
    : resolvedAccent;

  return {
    background: resolvedAccent,
    color: resolvedFg,
    "--ksr-accent": resolvedAccent,
    "--ksr-accent-fg": resolvedFg,
    "--ksr-accent-tint": accentTint(tintBase, 16),
    "--ksr-accent-ring": accentTint(tintBase, 40),
  };
}
