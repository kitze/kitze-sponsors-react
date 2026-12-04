import type { SponsorPlacement } from "./types.js";

/** Standard `rel` attribute for outbound paid sponsor links. */
export const SPONSOR_LINK_REL = "noopener sponsored" as const;

/** Hard upper bound matching `laravel-rust-sponsors` URL safety limits. */
export const MAX_SPONSOR_URL_LENGTH = 2048;

export interface SponsorUrlValidationOptions {
  /** Allow `http:` in addition to `https:`. Defaults to `true`. */
  allowHttp?: boolean;
  /** Allow safe root-relative paths (e.g. `"/advertise"`). Defaults to `false`. */
  allowRelative?: boolean;
}

export interface BuildSponsorHrefOptions extends SponsorUrlValidationOptions {
  /** Referral tag appended as `?ref=<ref>` when `ref` is not already present. */
  ref?: string;
  /** Optional placement name (also used as default `utm_content` when UTM attribution is active). */
  placement?: SponsorPlacement;
  /** When set, appends non-clobbering UTM attribution (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`). */
  utmSource?: string;
  /** Override `utm_medium` (defaults to `"referral"` when `utmSource` is set). */
  utmMedium?: string;
  /** Override `utm_campaign` (defaults to `"sponsorship"` when `utmSource` is set). */
  utmCampaign?: string;
  /** Override `utm_content` (defaults to `placement` when `utmSource` is set). */
  utmContent?: string;
  /** Additional non-clobbering query parameters to attach. */
  params?: Record<string, string | undefined>;
}

const ASCII_CONTROL_RE = /[\u0000-\u001f\u007f]/;
const ASCII_WHITESPACE_RE = /\s/;

/**
 * Checks whether `raw` is a safe root-relative path starting with a single `/`
 * (rejecting `//...` protocol-relative URLs, backslashes, control chars, whitespace,
 * dot-traversal segments `.`/`..`, and percent-encoded dot/slash sequences).
 */
export function isSafeRootRelativePath(
  raw: string,
  options: { allowQueryOrFragment?: boolean } = {}
): boolean {
  const { allowQueryOrFragment = true } = options;

  if (typeof raw !== "string") {
    return false;
  }

  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_SPONSOR_URL_LENGTH ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//")
  ) {
    return false;
  }

  if (
    ASCII_CONTROL_RE.test(trimmed) ||
    ASCII_WHITESPACE_RE.test(trimmed) ||
    trimmed.includes("\\")
  ) {
    return false;
  }

  if (!allowQueryOrFragment && (trimmed.includes("?") || trimmed.includes("#"))) {
    return false;
  }

  const pathPart = trimmed.split(/[?#]/, 1)[0] ?? trimmed;
  const lower = pathPart.toLowerCase();
  if (
    lower.includes("%2e") ||
    lower.includes("%2f") ||
    lower.includes("%5c")
  ) {
    return false;
  }

  const segments = pathPart.split("/");
  for (const segment of segments) {
    if (segment === "." || segment === "..") {
      return false;
    }
  }

  return true;
}

/**
 * Returns `true` when `rawUrl` is a safe root-relative internal link (such as `"/advertise"`).
 */
export function isInternalSponsorHref(
  rawUrl: string | null | undefined
): boolean {
  if (typeof rawUrl !== "string") {
    return false;
  }
  return isSafeRootRelativePath(rawUrl, { allowQueryOrFragment: true });
}

function parseSafeHttpUrl(
  rawUrl: string,
  allowHttp: boolean
): URL | null {
  const trimmed = rawUrl.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_SPONSOR_URL_LENGTH ||
    ASCII_CONTROL_RE.test(trimmed)
  ) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const allowedProtocol =
    parsed.protocol === "https:" || (allowHttp && parsed.protocol === "http:");
  if (!allowedProtocol) {
    return null;
  }

  if (!parsed.hostname) {
    return null;
  }

  // Reject embedded credentials (e.g. https://user:pass@example.com)
  if (parsed.username !== "" || parsed.password !== "") {
    return null;
  }

  return parsed;
}

/**
 * Validates whether a sponsor URL is safe to render in an anchor `href`.
 * Rejects `javascript:`, `data:`, `vbscript:`, `file:`, `blob:`, `mailto:`,
 * embedded credentials, control characters, and malformed URLs.
 */
export function isSafeSponsorUrl(
  rawUrl: string | null | undefined,
  options: SponsorUrlValidationOptions = {}
): boolean {
  return sanitizeSponsorUrl(rawUrl, options) !== null;
}

/**
 * Returns a normalized safe URL string, or `null` if the URL is invalid or uses a blocked scheme.
 */
export function sanitizeSponsorUrl(
  rawUrl: string | null | undefined,
  options: SponsorUrlValidationOptions = {}
): string | null {
  if (typeof rawUrl !== "string") {
    return null;
  }

  const { allowHttp = true, allowRelative = false } = options;
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.startsWith("/")) {
    if (!allowRelative) {
      return null;
    }
    return isSafeRootRelativePath(trimmed, { allowQueryOrFragment: true })
      ? trimmed
      : null;
  }

  const parsed = parseSafeHttpUrl(trimmed, allowHttp);
  return parsed ? parsed.toString() : null;
}

/**
 * Validates and sanitizes an image/logo asset URL for safe rendering in `<img src>`.
 * Permits `https:` (and `http:` by default) plus safe root-relative asset paths without
 * query strings or fragments (mitigating same-origin GET CSRF). Strictly rejects
 * `javascript:`, `data:`, `vbscript:`, `//...`, and path traversal segments.
 */
export function sanitizeAssetUrl(
  rawUrl: string | null | undefined,
  options: SponsorUrlValidationOptions = {}
): string | null {
  if (typeof rawUrl !== "string") {
    return null;
  }

  const { allowHttp = true, allowRelative = true } = options;
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.startsWith("/")) {
    if (!allowRelative) {
      return null;
    }
    return isSafeRootRelativePath(trimmed, { allowQueryOrFragment: false })
      ? trimmed
      : null;
  }

  const parsed = parseSafeHttpUrl(trimmed, allowHttp);
  return parsed ? parsed.toString() : null;
}

/**
 * Returns `true` when `rawUrl` is safe to render in `<img src>`.
 */
export function isSafeAssetUrl(
  rawUrl: string | null | undefined,
  options: SponsorUrlValidationOptions = {}
): boolean {
  return sanitizeAssetUrl(rawUrl, options) !== null;
}

function setIfMissing(url: URL, key: string, value: string | undefined): void {
  if (typeof value !== "string") {
    return;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return;
  }
  if (!url.searchParams.has(key)) {
    url.searchParams.set(key, trimmed);
  }
}

/**
 * Safely validates a sponsor URL and appends non-clobbering referral (`?ref=...`)
 * and/or UTM attribution parameters while preserving existing query strings and hashes.
 *
 * Returns `null` for unsafe or malformed URLs (such as `javascript:`, `data:`, `vbscript:`,
 * embedded credentials, or invalid strings) so callers fail closed instead of rendering
 * dangerous links.
 */
export function buildSponsorHref(
  rawUrl: string | null | undefined,
  options?: string | BuildSponsorHrefOptions
): string | null {
  if (typeof rawUrl !== "string") {
    return null;
  }

  const normalizedOptions: BuildSponsorHrefOptions =
    typeof options === "string" ? { ref: options } : (options ?? {});

  const {
    allowHttp = true,
    allowRelative = false,
    ref,
    placement,
    utmSource,
    utmMedium,
    utmCampaign,
    utmContent,
    params,
  } = normalizedOptions;

  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.startsWith("/")) {
    if (!allowRelative) {
      return null;
    }
    return isSafeRootRelativePath(trimmed, { allowQueryOrFragment: true })
      ? trimmed
      : null;
  }

  const parsed = parseSafeHttpUrl(trimmed, allowHttp);
  if (!parsed) {
    return null;
  }

  setIfMissing(parsed, "ref", ref);

  const trimmedUtmSource = utmSource?.trim();
  if (trimmedUtmSource && trimmedUtmSource.length > 0) {
    setIfMissing(parsed, "utm_campaign", utmCampaign ?? "sponsorship");
    setIfMissing(parsed, "utm_content", utmContent ?? placement);
    setIfMissing(parsed, "utm_medium", utmMedium ?? "referral");
    setIfMissing(parsed, "utm_source", trimmedUtmSource);
  } else {
    setIfMissing(parsed, "utm_campaign", utmCampaign);
    setIfMissing(parsed, "utm_content", utmContent);
    setIfMissing(parsed, "utm_medium", utmMedium);
  }

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (key.trim().length > 0) {
        setIfMissing(parsed, key.trim(), value);
      }
    }
  }

  return parsed.toString();
}
