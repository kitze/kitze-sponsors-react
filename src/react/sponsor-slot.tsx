import { useEffect, useState } from "react";
import type { CSSProperties, MouseEvent, MouseEventHandler, ReactNode } from "react";

import {
  buildSponsorAccentStyle,
  DEFAULT_DARK_FOREGROUND,
  DEFAULT_SPONSOR_ACCENT,
  isGradientCssValue,
  pickReadableForeground,
} from "../core/accent.js";
import {
  buildSponsorHref,
  isInternalSponsorHref,
  sanitizeAssetUrl,
  SPONSOR_LINK_REL,
} from "../core/link.js";
import { resolveSponsor } from "../core/types.js";
import type { Sponsor, SponsorPlacement, SponsorTheme } from "../core/types.js";
import { ArrowUpRightIcon, MegaphoneIcon } from "./icons.js";
import { cx } from "./types.js";
import type { SponsorLinkComponent } from "./types.js";

export interface SponsorStampProps {
  /** Uses light background with dark ink (for colored booked slots) vs dark background with accent ink. */
  inverted?: boolean;
  /** Override stamp text (defaults to `"Ad"`). */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** High-contrast disclosure stamp so sponsor slots are never mistaken for organic content. */
export function SponsorStamp({
  inverted = false,
  children = "Ad",
  className,
  style,
}: SponsorStampProps) {
  const baseStyle: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    height: "20px",
    padding: "0 6px",
    borderRadius: "var(--ksr-stamp-radius, 2px)",
    fontFamily:
      'var(--ksr-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)',
    fontSize: "10px",
    fontWeight: 700,
    letterSpacing: "0.2em",
    lineHeight: 1,
    textTransform: "uppercase",
    backgroundColor: inverted
      ? "var(--ksr-stamp-inverted-bg, #ffffff)"
      : "var(--ksr-stamp-bg, #0a0a0a)",
    color: inverted
      ? "var(--ksr-stamp-inverted-fg, #0a0a0a)"
      : "var(--ksr-stamp-fg, #ffd12e)",
  };

  return (
    <span
      className={cx("ksr-stamp", inverted && "ksr-stamp--inverted", className)}
      style={{ ...baseStyle, ...style }}
    >
      {children}
    </span>
  );
}

export interface SponsorSlotProps {
  /** Active sponsor to display. Pass `null` or `undefined` to render the open `"Your product here"` slot. */
  sponsor?: Sponsor | null;
  /** Renders as a non-interactive live preview (`<div aria-hidden="true">`). */
  preview?: boolean;
  /** Optional compact layout for narrower rails or sidebars. */
  compact?: boolean;
  /** Optional zero-based slot index shown on open slots (`Sponsor slot 01 · open`). */
  slotIndex?: number;
  /** Optional theme/color overrides. */
  theme?: SponsorTheme;
  /** Default accent used when a booked sponsor doesn't define one. Defaults to `"#ffd12e"`. */
  defaultAccent?: string;
  /** Accent background for the open-slot CTA card. Defaults to `"#ffd12e"`. */
  openAccent?: string;
  /** Referral tag appended as `?ref=<refTag>` to outbound sponsor URLs. */
  refTag?: string;
  /** Optional `utm_source` for outbound UTM attribution. */
  utmSource?: string;
  /** Optional `utm_medium` override. */
  utmMedium?: string;
  /** Optional `utm_campaign` override. */
  utmCampaign?: string;
  /** Optional `utm_content` override (defaults to `placement`). */
  utmContent?: string;
  /** Placement label used for attribution (defaults to `sponsor.placement ?? "grid"`). */
  placement?: SponsorPlacement;
  /** Whether `http:` URLs are accepted alongside `https:`. Defaults to `true`. */
  allowHttp?: boolean;
  /** Disclosure text shown in the top-left of booked slots. Defaults to `"Advertisement"`. */
  adLabel?: string;
  /** Stamp text (defaults to `"Ad"`). */
  stampLabel?: ReactNode;
  /** Hide or show the disclosure `Ad` stamp. Defaults to `true`. */
  showStamp?: boolean;
  /** Footer CTA text for booked slots. Defaults to `"Visit"`. */
  ctaLabel?: string;
  /** Destination link for the open `"Your product here"` slot (internal `/advertise` or external `https://...`). */
  advertiseHref?: string;
  /** Custom router link component used for internal links (falls back to `<a>`). */
  LinkComponent?: SponsorLinkComponent;
  /** Click callback for open-slot advertise CTA. */
  onAdvertiseClick?: MouseEventHandler<HTMLElement>;
  /** Click tracking callback for booked sponsor links. */
  onSponsorClick?: (
    sponsor: Sponsor,
    event: MouseEvent<HTMLElement>
  ) => void;
  /** Top-left eyebrow label for open slots. */
  openLabel?: string;
  /** Main headline for open slots. Defaults to `"Your product here"`. */
  openTitle?: string;
  /** Supporting copy for open slots. */
  openDescription?: string;
  /** Footer CTA label for open slots. Defaults to `"Sponsor this site"`. */
  advertiseLabel?: string;
  className?: string;
  style?: CSSProperties;
}

const MONO_FONT =
  'var(--ksr-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)';
const SANS_FONT =
  'var(--ksr-font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)';

function SlotLogo({
  logoUrl,
  compact,
}: {
  logoUrl: string | null;
  compact: boolean;
}) {
  const safeLogoUrl = sanitizeAssetUrl(logoUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeLogoUrl]);

  const boxSize = compact ? 36 : 44;

  return (
    <span
      aria-hidden="true"
      className="ksr-slot__icon"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: `${boxSize}px`,
        height: `${boxSize}px`,
        flexShrink: 0,
        overflow: "hidden",
        borderRadius: "var(--ksr-icon-radius, 8px)",
        backgroundColor: "rgba(0, 0, 0, 0.12)",
        padding: "6px",
        boxSizing: "border-box",
      }}
    >
      {safeLogoUrl && !failed ? (
        <img
          src={safeLogoUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="ksr-slot__logo"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            borderRadius: "4px",
            display: "block",
          }}
        />
      ) : (
        <MegaphoneIcon size={compact ? 18 : 20} strokeWidth={2.25} />
      )}
    </span>
  );
}

/**
 * Full sponsor card supporting booked sponsors (with live-preview mode, dashed disclosure
 * frame, `Ad` stamp, and auto-contrasted accent colors) as well as the `"Your product here"`
 * open-slot variant with customizable `advertiseHref`, `LinkComponent`, and `onAdvertiseClick`.
 */
export function SponsorSlot({
  sponsor,
  preview = false,
  compact = false,
  slotIndex,
  theme,
  defaultAccent = DEFAULT_SPONSOR_ACCENT,
  openAccent,
  refTag,
  utmSource,
  utmMedium,
  utmCampaign,
  utmContent,
  placement,
  allowHttp = true,
  adLabel = "Advertisement",
  stampLabel = "Ad",
  showStamp = true,
  ctaLabel = "Visit",
  advertiseHref,
  LinkComponent,
  onAdvertiseClick,
  onSponsorClick,
  openLabel,
  openTitle = "Your product here",
  openDescription = "Reach builders and visitors directly in this slot.",
  advertiseLabel = "Sponsor this site",
  className,
  style,
}: SponsorSlotProps) {
  if (sponsor) {
    const resolved = resolveSponsor(sponsor);
    const accentStyle = buildSponsorAccentStyle(
      theme?.accent ?? resolved.accent,
      theme?.accentFg ?? resolved.accentFg,
      { fallbackAccent: defaultAccent }
    );

    const safeHref = buildSponsorHref(resolved.url, {
      ref: refTag,
      placement: placement ?? resolved.placement ?? "grid",
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
      allowHttp,
      allowRelative: resolved.isHouse,
    });

    const isInternal = isInternalSponsorHref(safeHref);

    const cardClassName = cx(
      "ksr-slot",
      "ksr-slot--booked",
      compact && "ksr-slot--compact",
      preview && "ksr-slot--preview",
      className
    );

    const cardStyle: CSSProperties = {
      ...(accentStyle as CSSProperties),
      position: "relative",
      display: "flex",
      flexDirection: "column",
      width: "100%",
      height: "100%",
      minHeight: compact ? "148px" : "188px",
      overflow: "hidden",
      boxSizing: "border-box",
      borderWidth: "var(--ksr-slot-border-width, 4px)",
      borderStyle: "dashed",
      borderColor: theme?.borderColor ?? "var(--ksr-slot-border-color, currentColor)",
      borderRadius: "var(--ksr-radius, 12px)",
      textDecoration: "none",
      textAlign: "left",
      fontFamily: SANS_FONT,
      ...style,
    };

    const bodyPadding = compact ? "12px" : "16px";
    const footerPadding = compact ? "0 12px" : "0 16px";

    const content = (
      <>
        <span
          className="ksr-slot__body"
          style={{
            display: "flex",
            flex: "1 1 auto",
            minHeight: 0,
            flexDirection: "column",
            justifyContent: "space-between",
            gap: compact ? "8px" : "12px",
            padding: bodyPadding,
          }}
        >
          <span
            className="ksr-slot__header"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              fontFamily: MONO_FONT,
              fontSize: "10px",
              fontWeight: 700,
              letterSpacing: "0.2em",
              textTransform: "uppercase",
              opacity: 0.88,
            }}
          >
            <span
              className="ksr-slot__eyebrow"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                minWidth: 0,
              }}
            >
              <MegaphoneIcon size={13} strokeWidth={2.5} />
              <span>{adLabel}</span>
            </span>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                flexShrink: 0,
              }}
            >
              {resolved.badge ? (
                <span
                  className="ksr-slot__badge"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    height: "20px",
                    padding: "0 6px",
                    borderRadius: "2px",
                    border: "1px solid currentColor",
                    fontSize: "10px",
                    fontWeight: 700,
                    letterSpacing: "0.12em",
                    lineHeight: 1,
                  }}
                >
                  {resolved.badge}
                </span>
              ) : null}
              {showStamp ? (
                <SponsorStamp inverted>{stampLabel}</SponsorStamp>
              ) : null}
            </span>
          </span>

          <span
            className="ksr-slot__brand"
            style={{
              display: "flex",
              alignItems: "center",
              gap: compact ? "10px" : "12px",
              minWidth: 0,
            }}
          >
            <SlotLogo logoUrl={resolved.logoUrl} compact={compact} />
            <span
              className="ksr-slot__name"
              style={{
                minWidth: 0,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontSize: compact ? "16px" : "20px",
                fontWeight: 700,
                letterSpacing: "-0.02em",
                lineHeight: 1.2,
              }}
            >
              {resolved.name}
            </span>
          </span>

          {resolved.tagline ? (
            <span
              className="ksr-slot__tagline"
              style={{
                fontSize: compact ? "12px" : "14px",
                lineHeight: 1.4,
                opacity: 0.88,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {resolved.tagline}
            </span>
          ) : null}
        </span>

        <span
          className="ksr-slot__footer"
          style={{
            display: "flex",
            height: compact ? "34px" : "40px",
            flexShrink: 0,
            alignItems: "center",
            gap: "4px",
            padding: footerPadding,
            borderTop: "1px solid currentColor",
            fontSize: "12px",
            fontWeight: 600,
          }}
        >
          <span>{ctaLabel}</span>
          <ArrowUpRightIcon size={14} />
        </span>
      </>
    );

    if (preview) {
      return (
        <div
          aria-hidden="true"
          data-sponsor-slot="booked"
          data-sponsor-preview="true"
          className={cardClassName}
          style={cardStyle}
        >
          {content}
        </div>
      );
    }

    if (!safeHref) {
      return (
        <div
          data-sponsor-slot="booked"
          className={cardClassName}
          style={cardStyle}
        >
          {content}
        </div>
      );
    }

    const ariaLabel = `${resolved.name} — ${adLabel}`;
    const handleClick: MouseEventHandler<HTMLElement> | undefined =
      onSponsorClick ? (event) => onSponsorClick(sponsor, event) : undefined;

    if (isInternal && LinkComponent) {
      return (
        <LinkComponent
          href={safeHref}
          aria-label={ariaLabel}
          data-sponsor-slot="booked"
          className={cardClassName}
          style={cardStyle}
          onClick={handleClick}
        >
          {content}
        </LinkComponent>
      );
    }

    return (
      <a
        href={safeHref}
        target={isInternal ? undefined : "_blank"}
        rel={isInternal ? undefined : SPONSOR_LINK_REL}
        aria-label={ariaLabel}
        data-sponsor-slot="booked"
        className={cardClassName}
        style={cardStyle}
        onClick={handleClick}
      >
        {content}
      </a>
    );
  }

  // Open-slot ("Your product here") variant
  const resolvedOpenAccent =
    openAccent ?? theme?.accent ?? DEFAULT_SPONSOR_ACCENT;
  const openStyle = buildSponsorAccentStyle(
    resolvedOpenAccent,
    theme?.accentFg,
    { fallbackAccent: DEFAULT_SPONSOR_ACCENT }
  );

  const safeAdvertiseHref = buildSponsorHref(advertiseHref, {
    ref: refTag,
    allowHttp,
    allowRelative: true,
  });
  const isInternalAdvertise = isInternalSponsorHref(safeAdvertiseHref);

  const computedOpenLabel =
    openLabel ??
    (slotIndex !== undefined
      ? `Sponsor slot ${String(slotIndex + 1).padStart(2, "0")} · open`
      : "Sponsor slot · open");

  const openClassName = cx(
    "ksr-slot",
    "ksr-slot--open",
    compact && "ksr-slot--compact",
    preview && "ksr-slot--preview",
    className
  );

  const stripeOverlay =
    "repeating-linear-gradient(135deg, rgba(0, 0, 0, 0.06) 0 10px, transparent 10px 20px)";
  const { background: openBackground, ...openStyleWithoutBackground } =
    openStyle;
  const openUsesGradient = isGradientCssValue(openBackground);

  const openCardStyle: CSSProperties = {
    ...(openStyleWithoutBackground as CSSProperties),
    ...(openUsesGradient
      ? { backgroundImage: `${stripeOverlay}, ${openBackground}` }
      : {
          backgroundColor: openBackground,
          backgroundImage: stripeOverlay,
        }),
    position: "relative",
    display: "flex",
    flexDirection: "column",
    width: "100%",
    height: "100%",
    minHeight: compact ? "148px" : "188px",
    overflow: "hidden",
    boxSizing: "border-box",
    borderRadius: "var(--ksr-radius, 12px)",
    border: "none",
    padding: 0,
    textDecoration: "none",
    textAlign: "left",
    fontFamily: SANS_FONT,
    cursor:
      !preview && (safeAdvertiseHref || onAdvertiseClick)
        ? "pointer"
        : "default",
    ...style,
  };

  const footerBg = openStyle["--ksr-accent-fg"] ?? DEFAULT_DARK_FOREGROUND;
  const footerFg = openUsesGradient
    ? pickReadableForeground(footerBg)
    : openBackground || DEFAULT_SPONSOR_ACCENT;

  const openContent = (
    <>
      <span
        className="ksr-slot__body"
        style={{
          position: "relative",
          display: "flex",
          flex: "1 1 auto",
          minHeight: 0,
          flexDirection: "column",
          justifyContent: "space-between",
          gap: compact ? "10px" : "14px",
          padding: compact ? "14px" : "18px",
        }}
      >
        <span
          aria-hidden="true"
          className="ksr-slot__frame"
          style={{
            pointerEvents: "none",
            position: "absolute",
            top: "10px",
            left: "10px",
            right: "10px",
            bottom: 0,
            borderTop: "2px dashed currentColor",
            borderLeft: "2px dashed currentColor",
            borderRight: "2px dashed currentColor",
            opacity: 0.6,
          }}
        />
        <span
          className="ksr-slot__header"
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            fontFamily: MONO_FONT,
            fontSize: "10px",
            fontWeight: 700,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
          }}
        >
          <span>{computedOpenLabel}</span>
          {showStamp ? <SponsorStamp>{stampLabel}</SponsorStamp> : null}
        </span>

        <span
          className="ksr-slot__copy"
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
            padding: "0 2px",
          }}
        >
          <span
            className="ksr-slot__title"
            style={{
              fontSize: compact ? "18px" : "24px",
              fontWeight: 800,
              letterSpacing: "-0.025em",
              lineHeight: 1.1,
            }}
          >
            {openTitle}
          </span>
          {openDescription ? (
            <span
              className="ksr-slot__description"
              style={{
                fontSize: compact ? "12px" : "14px",
                lineHeight: 1.4,
                opacity: 0.78,
              }}
            >
              {openDescription}
            </span>
          ) : null}
        </span>
      </span>

      <span
        className="ksr-slot__cta"
        style={{
          position: "relative",
          display: "flex",
          height: compact ? "38px" : "44px",
          flexShrink: 0,
          alignItems: "center",
          gap: "6px",
          padding: compact ? "0 14px" : "0 18px",
          backgroundColor: footerBg,
          color: footerFg,
          fontSize: "12px",
          fontWeight: 700,
        }}
      >
        <span>{advertiseLabel}</span>
        <ArrowUpRightIcon size={14} />
      </span>
    </>
  );

  if (preview) {
    return (
      <div
        aria-hidden="true"
        data-sponsor-slot="open"
        data-sponsor-preview="true"
        className={openClassName}
        style={openCardStyle}
      >
        {openContent}
      </div>
    );
  }

  if (safeAdvertiseHref) {
    if (isInternalAdvertise && LinkComponent) {
      return (
        <LinkComponent
          href={safeAdvertiseHref}
          aria-label={advertiseLabel}
          data-sponsor-slot="open"
          className={openClassName}
          style={openCardStyle}
          onClick={onAdvertiseClick}
        >
          {openContent}
        </LinkComponent>
      );
    }

    return (
      <a
        href={safeAdvertiseHref}
        target={isInternalAdvertise ? undefined : "_blank"}
        rel={isInternalAdvertise ? undefined : "noopener noreferrer"}
        aria-label={advertiseLabel}
        data-sponsor-slot="open"
        className={openClassName}
        style={openCardStyle}
        onClick={onAdvertiseClick}
      >
        {openContent}
      </a>
    );
  }

  if (onAdvertiseClick) {
    return (
      <button
        type="button"
        aria-label={advertiseLabel}
        data-sponsor-slot="open"
        className={openClassName}
        style={openCardStyle}
        onClick={onAdvertiseClick}
      >
        {openContent}
      </button>
    );
  }

  return (
    <div
      data-sponsor-slot="open"
      className={openClassName}
      style={openCardStyle}
    >
      {openContent}
    </div>
  );
}
