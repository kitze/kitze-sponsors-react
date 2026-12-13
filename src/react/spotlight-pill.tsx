import { useEffect, useState } from "react";
import type { CSSProperties, MouseEvent, MouseEventHandler, ReactNode } from "react";

import {
  accentTint,
  buildSponsorAccentStyle,
  DEFAULT_SPONSOR_ACCENT,
  resolveSolidAccentColor,
} from "../core/accent.js";
import {
  buildSponsorHref,
  isInternalSponsorHref,
  sanitizeAssetUrl,
  SPONSOR_LINK_REL,
} from "../core/link.js";
import { resolveSponsor } from "../core/types.js";
import type { Sponsor, SponsorPlacement } from "../core/types.js";
import { ExternalLinkIcon } from "./icons.js";
import { cx } from "./types.js";
import type { SponsorLinkComponent } from "./types.js";

export interface SpotlightPillProps {
  /** Active spotlight sponsor to display. */
  sponsor: Sponsor;
  /** Renders as a non-interactive live preview (`<div aria-hidden="true">`). */
  preview?: boolean;
  /** Custom icon node overriding the sponsor logo/initial tile. */
  icon?: ReactNode;
  /** Optional quiet prefix label (e.g. `"Sponsor"` or `"Featured"`). */
  label?: ReactNode;
  /** Optional trailing badge (overrides `sponsor.badge`). */
  badge?: ReactNode;
  /** Whether to render `badge` / `sponsor.badge` when present. Defaults to `true`. */
  showBadge?: boolean;
  /** Whether to render the trailing external link icon. Defaults to `true`. */
  showExternalIcon?: boolean;
  /** Visual surface tone. Defaults to `"dark"`. */
  appearance?: "dark" | "light";
  /** Fallback accent when `sponsor.accent` is omitted. Defaults to `"#ffd12e"`. */
  defaultAccent?: string;
  /** Referral tag appended as `?ref=<refTag>` on outbound URLs. */
  refTag?: string;
  /** Optional `utm_source` for outbound UTM attribution. */
  utmSource?: string;
  /** Optional `utm_medium` override. */
  utmMedium?: string;
  /** Optional `utm_campaign` override. */
  utmCampaign?: string;
  /** Optional `utm_content` override (defaults to `placement`). */
  utmContent?: string;
  /** Placement label used for attribution. Defaults to `"spotlight"`. */
  placement?: SponsorPlacement;
  /** Whether `http:` URLs are accepted alongside `https:`. Defaults to `true`. */
  allowHttp?: boolean;
  /** Custom router link component for internal house spotlight links. */
  LinkComponent?: SponsorLinkComponent;
  /** Click tracking callback invoked when the spotlight pill is clicked. */
  onSponsorClick?: (
    sponsor: Sponsor,
    event: MouseEvent<HTMLElement>
  ) => void;
  /** Custom accessible label (defaults to `"<name> (sponsored)"`). */
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
}

const SANS_FONT =
  'var(--ksr-font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)';
const MONO_FONT =
  'var(--ksr-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)';

/**
 * Quiet inline spotlight pill suited for navbars, floating headers, and compact banners.
 * Displays a tinted icon/initial tile, optional label/badge, truncated sponsor name,
 * and safe outbound link with click tracking support.
 */
export function SpotlightPill({
  sponsor,
  preview = false,
  icon,
  label,
  badge,
  showBadge = true,
  showExternalIcon = true,
  appearance = "dark",
  defaultAccent = DEFAULT_SPONSOR_ACCENT,
  refTag,
  utmSource,
  utmMedium,
  utmCampaign,
  utmContent,
  placement = "spotlight",
  allowHttp = true,
  LinkComponent,
  onSponsorClick,
  ariaLabel,
  className,
  style,
}: SpotlightPillProps) {
  const resolved = resolveSponsor(sponsor);
  const accentStyle = buildSponsorAccentStyle(
    resolved.accent,
    resolved.accentFg,
    { fallbackAccent: defaultAccent }
  );
  const resolvedAccent = accentStyle["--ksr-accent"];
  const pillAccentColor = resolveSolidAccentColor(
    resolvedAccent,
    defaultAccent
  );

  const safeLogoUrl = sanitizeAssetUrl(resolved.logoUrl);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [safeLogoUrl]);

  const safeHref = buildSponsorHref(resolved.url, {
    ref: refTag,
    placement: placement ?? resolved.placement ?? "spotlight",
    utmSource,
    utmMedium,
    utmCampaign,
    utmContent,
    allowHttp,
    allowRelative: resolved.isHouse,
  });

  const isInternal = isInternalSponsorHref(safeHref);
  const effectiveBadge = showBadge ? (badge ?? resolved.badge) : null;
  const initial = resolved.name.slice(0, 1).toUpperCase() || "S";

  const isLight = appearance === "light";

  const pillClassName = cx(
    "ksr-spotlight-pill",
    `ksr-spotlight-pill--${appearance}`,
    preview && "ksr-spotlight-pill--preview",
    className
  );

  const pillStyle: CSSProperties = {
    display: "inline-flex",
    height: "var(--ksr-pill-height, 36px)",
    maxWidth: "var(--ksr-pill-max-width, 280px)",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "0 12px",
    borderRadius: "9999px",
    boxSizing: "border-box",
    backgroundColor: isLight
      ? "var(--ksr-pill-bg, rgba(0, 0, 0, 0.04))"
      : "var(--ksr-pill-bg, rgba(255, 255, 255, 0.06))",
    color: isLight
      ? "var(--ksr-pill-fg, #18181b)"
      : "var(--ksr-pill-fg, #e4e4e7)",
    boxShadow: isLight
      ? "inset 0 0 0 1px var(--ksr-pill-border, rgba(0, 0, 0, 0.12))"
      : "inset 0 0 0 1px var(--ksr-pill-border, rgba(255, 255, 255, 0.12))",
    fontFamily: SANS_FONT,
    fontSize: "13px",
    fontWeight: 500,
    lineHeight: 1,
    textDecoration: "none",
    ...({
      "--ksr-accent": resolvedAccent,
      "--ksr-accent-tint": accentTint(pillAccentColor, 16),
      "--ksr-accent-ring": accentTint(pillAccentColor, 40),
    } as CSSProperties),
    ...style,
  };

  const mutedColor = isLight
    ? "var(--ksr-pill-muted, #71717a)"
    : "var(--ksr-pill-muted, #a1a1aa)";

  const body = (
    <>
      <span
        aria-hidden="true"
        className="ksr-spotlight-pill__icon"
        style={{
          display: "inline-flex",
          width: "20px",
          height: "20px",
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          borderRadius: "6px",
          fontSize: "10px",
          fontWeight: 700,
          backgroundColor: accentTint(pillAccentColor, 16),
          boxShadow: `inset 0 0 0 1px ${accentTint(pillAccentColor, 40)}`,
          color: pillAccentColor,
        }}
      >
        {icon !== undefined ? (
          icon
        ) : safeLogoUrl && !logoFailed ? (
          <img
            src={safeLogoUrl}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setLogoFailed(true)}
            style={{
              width: "14px",
              height: "14px",
              objectFit: "contain",
              borderRadius: "3px",
              display: "block",
            }}
          />
        ) : (
          initial
        )}
      </span>

      {label ? (
        <span
          className="ksr-spotlight-pill__label"
          style={{
            flexShrink: 0,
            fontFamily: MONO_FONT,
            fontSize: "10px",
            fontWeight: 600,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: mutedColor,
          }}
        >
          {label}
        </span>
      ) : null}

      <span
        className="ksr-spotlight-pill__name"
        style={{
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {resolved.name}
      </span>

      {effectiveBadge ? (
        <span
          className="ksr-spotlight-pill__badge"
          style={{
            flexShrink: 0,
            display: "inline-flex",
            alignItems: "center",
            height: "18px",
            padding: "0 6px",
            borderRadius: "9999px",
            backgroundColor: accentTint(pillAccentColor, 18),
            color: pillAccentColor,
            fontFamily: MONO_FONT,
            fontSize: "10px",
            fontWeight: 700,
            letterSpacing: "0.06em",
            lineHeight: 1,
          }}
        >
          {effectiveBadge}
        </span>
      ) : null}

      {showExternalIcon ? (
        <ExternalLinkIcon
          size={12}
          strokeWidth={2.25}
          className="ksr-spotlight-pill__external"
          style={{ flexShrink: 0, color: mutedColor }}
        />
      ) : null}
    </>
  );

  if (preview) {
    return (
      <div
        aria-hidden="true"
        data-sponsor-spotlight="true"
        data-sponsor-preview="true"
        className={pillClassName}
        style={pillStyle}
      >
        {body}
      </div>
    );
  }

  if (!safeHref) {
    return (
      <div
        data-sponsor-spotlight="true"
        className={pillClassName}
        style={pillStyle}
      >
        {body}
      </div>
    );
  }

  const computedAriaLabel = ariaLabel ?? `${resolved.name} (sponsored)`;
  const handleClick: MouseEventHandler<HTMLElement> | undefined =
    onSponsorClick ? (event) => onSponsorClick(sponsor, event) : undefined;

  if (isInternal && LinkComponent) {
    return (
      <LinkComponent
        href={safeHref}
        aria-label={computedAriaLabel}
        data-sponsor-spotlight="true"
        className={pillClassName}
        style={pillStyle}
        onClick={handleClick}
      >
        {body}
      </LinkComponent>
    );
  }

  return (
    <a
      href={safeHref}
      target={isInternal ? undefined : "_blank"}
      rel={isInternal ? undefined : SPONSOR_LINK_REL}
      aria-label={computedAriaLabel}
      data-sponsor-spotlight="true"
      className={pillClassName}
      style={pillStyle}
      onClick={handleClick}
    >
      {body}
    </a>
  );
}
