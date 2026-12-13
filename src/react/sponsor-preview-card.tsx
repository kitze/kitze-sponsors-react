import type { CSSProperties, ReactNode } from "react";

import {
  buildSponsorAccentStyle,
  contrastRatio,
  DEFAULT_SPONSOR_ACCENT,
} from "../core/accent.js";
import { resolveSponsor } from "../core/types.js";
import type { Sponsor } from "../core/types.js";
import { SponsorSlot } from "./sponsor-slot.js";
import { SpotlightPill } from "./spotlight-pill.js";
import { cx } from "./types.js";

export type SponsorPreviewPlacement = "grid" | "spotlight" | "rail";

export interface SponsorPreviewCardProps {
  /** Partial draft sponsor state from a booking or checkout form. */
  sponsor: Partial<Sponsor>;
  /** Target placement being previewed. Defaults to `"grid"`. */
  placement?: SponsorPreviewPlacement;
  /** Eyebrow label above the preview canvas (defaults to `"Preview"`, pass `null` to hide). */
  label?: ReactNode;
  /** Helper caption below the preview canvas (pass `null` to hide). */
  caption?: ReactNode;
  /** Fallback name when the user hasn't typed one yet. Defaults to `"Your product"`. */
  placeholderName?: string;
  /** Fallback tagline when the user hasn't typed one yet. */
  placeholderTagline?: string;
  /** Default accent when none is selected. Defaults to `"#ffd12e"`. */
  defaultAccent?: string;
  /** Surface tone of the preview canvas and spotlight pill. Defaults to `"dark"`. */
  appearance?: "dark" | "light";
  /** Show computed WCAG contrast ratio chip when using hex accent colors. Defaults to `false`. */
  showContrast?: boolean;
  /** Optional custom spotlight badge override. */
  badge?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

const MONO_FONT =
  'var(--ksr-font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)';
const SANS_FONT =
  'var(--ksr-font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)';

function defaultCaptionFor(placement: SponsorPreviewPlacement): string {
  switch (placement) {
    case "spotlight":
      return "Your spotlight pill appears in the header across the site.";
    case "rail":
      return "Your sponsor card rotates inside the sidebar rail.";
    case "grid":
    default:
      return "Your sponsor slot rotates directly inside the main grid.";
  }
}

/**
 * Live preview card for sponsorship booking & checkout flows.
 * Renders the exact `<SponsorSlot preview />` or `<SpotlightPill preview />` component
 * so what advertisers type is what ships.
 */
export function SponsorPreviewCard({
  sponsor,
  placement = "grid",
  label = "Preview",
  caption,
  placeholderName = "Your product",
  placeholderTagline = "One line about what your product does",
  defaultAccent = DEFAULT_SPONSOR_ACCENT,
  appearance = "dark",
  showContrast = false,
  badge,
  className,
  style,
}: SponsorPreviewCardProps) {
  const resolvedDraft = resolveSponsor({
    ...sponsor,
    id: sponsor.id ?? "preview",
    name: sponsor.name ?? "",
  });

  const accentStyle = buildSponsorAccentStyle(
    resolvedDraft.accent,
    resolvedDraft.accentFg,
    { fallbackAccent: defaultAccent }
  );

  const previewSponsor: Sponsor = {
    ...sponsor,
    id: resolvedDraft.id,
    name: resolvedDraft.name.length > 0 ? resolvedDraft.name : placeholderName,
    tagline:
      resolvedDraft.tagline.length > 0
        ? resolvedDraft.tagline
        : placeholderTagline,
    url: resolvedDraft.url ?? "https://example.com",
    accent: accentStyle["--ksr-accent"],
    accentFg: accentStyle["--ksr-accent-fg"],
    placement,
  };

  const ratio = showContrast
    ? contrastRatio(accentStyle["--ksr-accent-fg"], accentStyle["--ksr-accent"])
    : null;
  const contrastGrade =
    ratio === null ? null : ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : "Low";

  const isLight = appearance === "light";
  const resolvedCaption =
    caption === undefined ? defaultCaptionFor(placement) : caption;

  return (
    <div
      data-sponsor-preview-card={placement}
      className={cx(
        "ksr-preview-card",
        `ksr-preview-card--${placement}`,
        `ksr-preview-card--${appearance}`,
        className
      )}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        fontFamily: SANS_FONT,
        ...style,
      }}
    >
      {label !== null || ratio !== null ? (
        <div
          className="ksr-preview-card__header"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            fontFamily: MONO_FONT,
            fontSize: "10px",
            fontWeight: 600,
            letterSpacing: "0.2em",
            textTransform: "uppercase",
            color: isLight ? "#52525b" : "#71717a",
          }}
        >
          <span>{label}</span>
          {ratio !== null && contrastGrade ? (
            <span
              className="ksr-preview-card__contrast"
              style={{ letterSpacing: "0.08em" }}
            >
              {`${ratio.toFixed(1)}:1 · ${contrastGrade}`}
            </span>
          ) : null}
        </div>
      ) : null}

      <div
        className="ksr-preview-card__frame"
        style={{
          overflow: "hidden",
          borderRadius: "var(--ksr-radius, 12px)",
          backgroundColor: isLight
            ? "var(--ksr-preview-bg, #f4f4f5)"
            : "var(--ksr-preview-bg, #09090b)",
          boxShadow: isLight
            ? "inset 0 0 0 1px rgba(0, 0, 0, 0.1)"
            : "inset 0 0 0 1px rgba(255, 255, 255, 0.1)",
          ...(placement === "spotlight"
            ? {
                display: "flex",
                minHeight: "120px",
                alignItems: "center",
                justifyContent: "center",
                padding: "20px",
              }
            : {}),
        }}
      >
        {placement === "spotlight" ? (
          <SpotlightPill
            preview
            sponsor={previewSponsor}
            appearance={appearance}
            badge={badge}
          />
        ) : (
          <SponsorSlot
            preview
            sponsor={previewSponsor}
            compact={placement === "rail"}
          />
        )}
      </div>

      {resolvedCaption !== null ? (
        <p
          className="ksr-preview-card__caption"
          style={{
            margin: 0,
            fontSize: "12px",
            lineHeight: 1.4,
            color: isLight ? "#52525b" : "#71717a",
          }}
        >
          {resolvedCaption}
        </p>
      ) : null}
    </div>
  );
}
