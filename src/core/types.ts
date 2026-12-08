/**
 * Supported sponsor placement identifiers.
 * Aligns with `laravel-rust-sponsors` (`"spotlight" | "grid"`) while remaining
 * extensible for rails, pickers, or custom app-defined placements.
 */
export type SponsorPlacement =
  | "spotlight"
  | "grid"
  | "rail"
  | "picker"
  | (string & {});

/**
 * Duration tier matching `laravel-rust-sponsors`'s `SponsorDuration`.
 */
export type SponsorDuration =
  | "day"
  | "week"
  | "month"
  | "quarter"
  | "half_year"
  | "year"
  | "lifetime"
  | "custom";

/**
 * Lifecycle state matching `laravel-rust-sponsors`'s `SponsorStatus`.
 */
export type SponsorStatus =
  | "pending"
  | "active"
  | "expired"
  | "canceled"
  | "rejected"
  | "refund_required";

/**
 * Optional visual theme overrides for sponsor components.
 */
export interface SponsorTheme {
  /** Primary accent background color (hex, CSS color, or CSS gradient). */
  accent?: string;
  /** Foreground color rendered on top of `accent`. Auto-contrasted when omitted. */
  accentFg?: string;
  /** Surface background color for subtle / pill variants. */
  surface?: string;
  /** Foreground color for subtle / pill variants. */
  surfaceFg?: string;
  /** Optional border color override. */
  borderColor?: string;
}

/**
 * Framework-agnostic sponsor data contract.
 *
 * Designed to accept raw `laravel-rust-sponsors` `SponsorView` JSON/Inertia payloads
 * directly (`tagline`, `url`, `logo_url`, `badge`, `placement`, `weight`, `is_house`)
 * as well as camelCase frontend aliases (`description`, `href`, `logoUrl`, `imageUrl`,
 * `isHouse`, `accent`, `accentFg`).
 */
export interface Sponsor {
  id: string;
  name: string;
  /** Short sponsor copy (canonical field from `laravel-rust-sponsors`). */
  tagline?: string | null;
  /** Alias for `tagline` used by remote feeds or card schemas. */
  description?: string | null;
  /** Destination URL (canonical field from `laravel-rust-sponsors`). */
  url?: string | null;
  /** Alias for `url`. */
  href?: string | null;
  /** Logo / artwork URL (`laravel-rust-sponsors` snake_case). */
  logo_url?: string | null;
  /** CamelCase alias for `logo_url`. */
  logoUrl?: string | null;
  /** Alias for `logo_url`. */
  imageUrl?: string | null;
  /** Optional short badge (e.g. `"Featured"`, `"New"`). */
  badge?: string | null;
  /** Target inventory placement. */
  placement?: SponsorPlacement | null;
  /** Relative rotation weight (default `1`). */
  weight?: number;
  /** `true` for server-defined house fallback ads (`laravel-rust-sponsors`). */
  is_house?: boolean;
  /** CamelCase alias for `is_house`. */
  isHouse?: boolean;
  /** Optional brand accent background (hex, CSS color, or gradient). */
  accent?: string | null;
  /** Optional explicit foreground color on top of `accent`. */
  accentFg?: string | null;
  /** Snake-case alias for `accentFg`. */
  accent_fg?: string | null;
}

/**
 * Resolved live sponsor inventory payload matching `laravel-rust-sponsors`'s `ActiveSponsors`.
 */
export interface ActiveSponsorsPayload<TSponsor extends Sponsor = Sponsor> {
  spotlight: TSponsor | null;
  grid: TSponsor[];
  /** UTC day number (`Math.floor(unixSecs / 86400)`) used to seed daily shuffles. */
  utc_day?: number;
  /** CamelCase alias for `utc_day`. */
  utcDay?: number;
}

/**
 * Normalized sponsor representation with aliases resolved to canonical camelCase fields.
 */
export interface ResolvedSponsor {
  id: string;
  name: string;
  tagline: string;
  url: string | null;
  logoUrl: string | null;
  badge: string | null;
  placement: SponsorPlacement | null;
  weight: number;
  isHouse: boolean;
  accent: string | null;
  accentFg: string | null;
}

function firstNonEmptyString(
  ...values: readonly (string | null | undefined)[]
): string | null {
  for (const value of values) {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) {
        return trimmed;
      }
    }
  }
  return null;
}

/** Returns the best available destination URL from a `Sponsor` object (`url` or `href`). */
export function getSponsorUrl(sponsor: Sponsor): string | null {
  return firstNonEmptyString(sponsor.url, sponsor.href);
}

/** Returns the best available tagline copy from a `Sponsor` object (`tagline` or `description`). */
export function getSponsorTagline(sponsor: Sponsor): string {
  return firstNonEmptyString(sponsor.tagline, sponsor.description) ?? "";
}

/** Returns the best available logo/image URL (`logo_url`, `logoUrl`, or `imageUrl`). */
export function getSponsorLogoUrl(sponsor: Sponsor): string | null {
  return firstNonEmptyString(
    sponsor.logo_url,
    sponsor.logoUrl,
    sponsor.imageUrl
  );
}

/** Returns whether a sponsor entry is a server-defined house ad. */
export function isHouseSponsor(sponsor: Sponsor): boolean {
  return Boolean(sponsor.is_house ?? sponsor.isHouse ?? false);
}

/**
 * Normalizes a `Sponsor` (from `laravel-rust-sponsors`, remote JSON feeds, or custom frontend types)
 * into a consistent `ResolvedSponsor` shape.
 */
export function resolveSponsor(sponsor: Sponsor): ResolvedSponsor {
  const weight =
    typeof sponsor.weight === "number" &&
    Number.isFinite(sponsor.weight) &&
    sponsor.weight > 0
      ? sponsor.weight
      : 1;

  return {
    id: sponsor.id,
    name: sponsor.name.trim(),
    tagline: getSponsorTagline(sponsor),
    url: getSponsorUrl(sponsor),
    logoUrl: getSponsorLogoUrl(sponsor),
    badge: firstNonEmptyString(sponsor.badge),
    placement: sponsor.placement ?? null,
    weight,
    isHouse: isHouseSponsor(sponsor),
    accent: firstNonEmptyString(sponsor.accent),
    accentFg: firstNonEmptyString(sponsor.accentFg, sponsor.accent_fg),
  };
}

export type SponsorInterval = "monthly" | "yearly";

export interface SiteSponsorPlan {
  interval: SponsorInterval;
  priceCents: number;
  monthlyEquivCents: number;
  label: string;
  subLabel: string;
  savingsBadge?: string;
  enabled: boolean;
}

export interface SiteSponsorInfo {
  name: string;
  domain: string;
  perks: string[];
  setupPath?: string;
  checkoutApi?: string;
  setupApi?: string;
}

export interface PublicSiteSponsorsPayload<TSponsor extends Sponsor = Sponsor> {
  items: TSponsor[];
  checkoutUrl: string;
  networkCheckoutUrl?: string;
  site?: SiteSponsorInfo;
  plans?: SiteSponsorPlan[];
  siteCheckoutReady?: boolean;
  activeCount?: number;
  maxSlots?: number;
}

export interface SiteCheckoutResponse {
  checkoutUrl: string;
  bookingId: string;
  setupUrl: string;
}

export interface SponsorSetupState {
  bookingId: string;
  status: string;
  paid: boolean;
  configured: boolean;
  duration: string;
  siteName: string;
  siteDomain: string;
  name: string;
  tagline: string;
  url: string;
  logoUrl?: string | null;
  badge?: string | null;
}

export interface SponsorCreativeInput {
  token?: string;
  name: string;
  tagline: string;
  url: string;
  logoUrl?: string;
  badge?: string;
}
