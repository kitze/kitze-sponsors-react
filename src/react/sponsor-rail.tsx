import type { CSSProperties, MouseEvent, MouseEventHandler, ReactNode } from "react";

import { getRotationIndex } from "../core/rotation.js";
import type { Sponsor, SponsorPlacement, SponsorTheme } from "../core/types.js";
import { SponsorSlot } from "./sponsor-slot.js";
import { cx } from "./types.js";
import type { SponsorLinkComponent } from "./types.js";

export type SponsorRailOrientation = "vertical" | "horizontal";

export interface SponsorRailProps {
  /** Sponsors to render in the rail. `null` / `undefined` entries render as open slots when enabled. */
  sponsors: readonly (Sponsor | null | undefined)[];
  /** Rail layout direction. Defaults to `"vertical"`. */
  orientation?: SponsorRailOrientation;
  /** Maximum number of slots to display. */
  maxSlots?: number;
  /** Starting rotation offset into `sponsors`. Defaults to `0`. */
  offset?: number;
  /**
   * Show an open `"Your product here"` CTA slot when space is available.
   * Defaults to `true` when `advertiseHref` or `onAdvertiseClick` is supplied.
   */
  showOpenSlot?: boolean;
  /**
   * When `true` and `maxSlots` is set, fills every empty slot up to `maxSlots`
   * with open-slot CTAs instead of appending only a single CTA slot. Defaults to `false`.
   */
  fillEmptySlots?: boolean;
  /** Render compact cards inside the rail. Defaults to `true`. */
  compact?: boolean;
  /** Gap between rail items (`number` in px or CSS length). Defaults to `12`. */
  gap?: number | string;
  /** Referral tag appended as `?ref=<refTag>` to outbound sponsor URLs. */
  refTag?: string;
  /** Optional `utm_source` for outbound UTM attribution. */
  utmSource?: string;
  /** Optional `utm_medium` override. */
  utmMedium?: string;
  /** Optional `utm_campaign` override. */
  utmCampaign?: string;
  /** Optional `utm_content` override. */
  utmContent?: string;
  /** Placement identifier for outbound attribution. Defaults to `"rail"`. */
  placement?: SponsorPlacement;
  /** Whether `http:` URLs are accepted alongside `https:`. Defaults to `true`. */
  allowHttp?: boolean;
  /** Optional theme overrides forwarded to default `<SponsorSlot />` cards. */
  theme?: SponsorTheme;
  /** Destination link for open-slot CTA cards. */
  advertiseHref?: string;
  /** CTA label on open-slot cards. */
  advertiseLabel?: string;
  /** Headline on open-slot cards. */
  openTitle?: string;
  /** Description on open-slot cards. */
  openDescription?: string;
  /** Accent color on open-slot cards. */
  openAccent?: string;
  /** Custom router link component for internal advertise/house links. */
  LinkComponent?: SponsorLinkComponent;
  /** Click callback for booked sponsor cards. */
  onSponsorClick?: (
    sponsor: Sponsor,
    event: MouseEvent<HTMLElement>
  ) => void;
  /** Click callback for open-slot CTA cards. */
  onAdvertiseClick?: MouseEventHandler<HTMLElement>;
  /** Optional custom renderer for booked sponsor slots. */
  renderSponsor?: (sponsor: Sponsor, index: number) => ReactNode;
  /** Optional custom renderer for open slots. */
  renderOpenSlot?: (index: number) => ReactNode;
  /** Accessible landmark label. Defaults to `"Sponsors"`. */
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
  slotClassName?: string;
  slotStyle?: CSSProperties;
}

/**
 * Horizontal or vertical rail of sponsor slots with optional rotation offset,
 * capacity controls, and `"Your product here"` open-slot CTA cards.
 */
export function SponsorRail({
  sponsors,
  orientation = "vertical",
  maxSlots,
  offset = 0,
  showOpenSlot,
  fillEmptySlots = false,
  compact = true,
  gap = 12,
  refTag,
  utmSource,
  utmMedium,
  utmCampaign,
  utmContent,
  placement = "rail",
  allowHttp = true,
  theme,
  advertiseHref,
  advertiseLabel,
  openTitle,
  openDescription,
  openAccent,
  LinkComponent,
  onSponsorClick,
  onAdvertiseClick,
  renderSponsor,
  renderOpenSlot,
  ariaLabel = "Sponsors",
  className,
  style,
  slotClassName,
  slotStyle,
}: SponsorRailProps) {
  const includeOpenSlot =
    showOpenSlot ?? Boolean(advertiseHref || onAdvertiseClick || renderOpenSlot);

  const slots: (Sponsor | null)[] = [];

  if (sponsors.length > 0) {
    const start = getRotationIndex(sponsors.length, offset);
    const takeCount =
      maxSlots !== undefined && Number.isFinite(maxSlots) && maxSlots >= 0
        ? Math.min(Math.floor(maxSlots), sponsors.length)
        : sponsors.length;

    for (let i = 0; i < takeCount; i += 1) {
      const idx = (start + i) % sponsors.length;
      const entry = sponsors[idx] ?? null;
      if (entry !== null || includeOpenSlot) {
        slots.push(entry);
      }
    }
  }

  if (includeOpenSlot) {
    const hasOpenAlready = slots.some((item) => item === null);
    if (
      fillEmptySlots &&
      maxSlots !== undefined &&
      Number.isFinite(maxSlots) &&
      maxSlots > slots.length
    ) {
      const target = Math.floor(maxSlots);
      while (slots.length < target) {
        slots.push(null);
      }
    } else if (
      !hasOpenAlready &&
      (maxSlots === undefined || slots.length < Math.floor(maxSlots))
    ) {
      slots.push(null);
    }
  }

  if (slots.length === 0) {
    return null;
  }

  const gapValue = typeof gap === "number" ? `${gap}px` : gap;

  const containerStyle: CSSProperties = {
    display: "grid",
    gap: gapValue,
    alignItems: "stretch",
    gridTemplateColumns:
      orientation === "horizontal"
        ? "var(--ksr-rail-columns, repeat(auto-fit, minmax(220px, 1fr)))"
        : "minmax(0, 1fr)",
    ...style,
  };

  return (
    <aside
      aria-label={ariaLabel}
      data-sponsor-rail={orientation}
      className={cx("ksr-rail", `ksr-rail--${orientation}`, className)}
      style={containerStyle}
    >
      {slots.map((sponsor, index) => {
        if (sponsor) {
          if (renderSponsor) {
            return (
              <div key={`${sponsor.id}-${index}`} className="ksr-rail__item">
                {renderSponsor(sponsor, index)}
              </div>
            );
          }

          return (
            <SponsorSlot
              key={`${sponsor.id}-${index}`}
              sponsor={sponsor}
              compact={compact}
              theme={theme}
              refTag={refTag}
              utmSource={utmSource}
              utmMedium={utmMedium}
              utmCampaign={utmCampaign}
              utmContent={utmContent}
              placement={placement}
              allowHttp={allowHttp}
              LinkComponent={LinkComponent}
              onSponsorClick={onSponsorClick}
              className={slotClassName}
              style={slotStyle}
            />
          );
        }

        if (renderOpenSlot) {
          return (
            <div key={`open-${index}`} className="ksr-rail__item">
              {renderOpenSlot(index)}
            </div>
          );
        }

        return (
          <SponsorSlot
            key={`open-${index}`}
            sponsor={null}
            slotIndex={index}
            compact={compact}
            theme={theme}
            openAccent={openAccent}
            refTag={refTag}
            allowHttp={allowHttp}
            advertiseHref={advertiseHref}
            advertiseLabel={advertiseLabel}
            openTitle={openTitle}
            openDescription={openDescription}
            LinkComponent={LinkComponent}
            onAdvertiseClick={onAdvertiseClick}
            className={slotClassName}
            style={slotStyle}
          />
        );
      })}
    </aside>
  );
}
