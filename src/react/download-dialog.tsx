import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { accentTint, resolveSolidAccentColor } from "../core/accent.js";
import { DEFAULT_CREATOR_AVATAR_URL } from "../core/creator-avatar.js";
import {
  KITZE_PRODUCTS,
  normalizeHost,
  normalizeRefTag,
} from "../core/kitze-products.js";
import type { KitzeProduct } from "../core/kitze-products.js";
import {
  buildSponsorHref,
  sanitizeAssetUrl,
  sanitizeSponsorUrl,
  SPONSOR_LINK_REL,
} from "../core/link.js";
import { ArrowUpRightIcon } from "./icons.js";
import { useModalDialog } from "./use-modal-dialog.js";

export interface KitzeDownloadDialogProps {
  /** Controls modal visibility. */
  open: boolean;
  /** Called when the user closes the dialog (backdrop click, Escape key, or close button). */
  onClose: () => void;
  /** Name of the app being downloaded (e.g. "Spellbook"). */
  appName: string;
  /** Target URL for the download CTA. */
  downloadUrl: string;
  /** Primary button label once unlocked. Defaults to "Download now". */
  downloadLabel?: string;
  /** Optional platform / version badge shown beside the title (e.g. "macOS · v1.0.6"). */
  platformLabel?: string;
  /** Optional version string shown beside platformLabel when provided separately. */
  version?: string;
  /** Countdown in seconds before the download button unlocks. Defaults to 5 (set 0 for instant). */
  countdownSeconds?: number;
  /** Domain of the host site so it is excluded from the cross-promo list (e.g. "spellbook.to"). */
  excludeDomain?: string;
  /** Optional referral tag appended as ?ref=<refTag> on outbound product links. */
  refTag?: string;
  /** Override the promoted products list. Defaults to the curated KITZE_PRODUCTS catalog. */
  products?: readonly KitzeProduct[];
  /** Creator name shown in the maker strip. Defaults to "Kitze". */
  creatorName?: string;
  /** Creator avatar URL. Defaults to Kitze's X avatar. */
  creatorAvatarUrl?: string;
  /** Primary accent color for the download CTA and progress bar. Defaults to "#4f46e5". */
  accentColor?: string;
  /** Color theme override. Defaults to "auto" (reads html.dark / html.light / prefers-color-scheme). */
  theme?: "auto" | "light" | "dark";
  /** Optional callback invoked when the user clicks the download button. */
  onDownloadClick?: () => void;
}

const STYLE_ELEMENT_ID = "ksr-download-dialog-styles";

const DIALOG_CSS = `
@keyframes ksr-dl-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes ksr-dl-pop-in {
  0% { opacity: 0; transform: translateY(12px) scale(0.97); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
.ksr-dl-backdrop {
  animation: ksr-dl-fade-in 160ms ease-out forwards;
}
.ksr-dl-panel {
  animation: ksr-dl-pop-in 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ksr-dl-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 600px) {
  .ksr-dl-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.ksr-dl-card {
  transition: transform 150ms ease, border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease;
}
.ksr-dl-card:hover {
  transform: translateY(-1px);
}
.ksr-dl-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ksr-dl-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
`;

function ensureDialogStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ELEMENT_ID;
  style.textContent = DIALOG_CSS;
  document.head.appendChild(style);
}

function detectDarkMode(): boolean {
  if (typeof document === "undefined") return false;
  if (document.documentElement.classList.contains("dark")) return true;
  if (document.documentElement.classList.contains("light")) return false;
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

function DownloadArrowIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

function ProductMark({
  name,
  logoUrl,
  isDark,
}: {
  name: string;
  logoUrl: string;
  isDark: boolean;
}) {
  const safeLogoUrl = sanitizeAssetUrl(logoUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeLogoUrl]);

  if (!safeLogoUrl || failed) {
    return (
      <span
        aria-hidden="true"
        style={{
          width: 38,
          height: 38,
          borderRadius: 9,
          flexShrink: 0,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 15,
          fontWeight: 700,
          background: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)",
          color: isDark ? "#e4e4e7" : "#334155",
        }}
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={safeLogoUrl}
      alt=""
      width={38}
      height={38}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={{
        width: 38,
        height: 38,
        borderRadius: 9,
        flexShrink: 0,
        objectFit: "cover",
        display: "block",
      }}
    />
  );
}

/**
 * Reusable download dialog for free Kitze apps & websites.
 *
 * Keeps the download CTA and countdown pinned at the top of the modal so it is
 * always visible, with a clean, scrollable grid of curated Kitze products
 * (with app icons) underneath.
 */
export function KitzeDownloadDialog({
  open,
  onClose,
  appName,
  downloadUrl,
  downloadLabel = "Download now",
  platformLabel,
  version,
  countdownSeconds = 5,
  excludeDomain,
  refTag,
  products,
  creatorName = "Kitze",
  creatorAvatarUrl = DEFAULT_CREATOR_AVATAR_URL,
  accentColor = "#4f46e5",
  theme = "auto",
  onDownloadClick,
}: KitzeDownloadDialogProps) {
  const titleId = useId();
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const safeDuration = Number.isFinite(countdownSeconds)
    ? Math.max(0, Math.floor(countdownSeconds))
    : 5;
  const [remaining, setRemaining] = useState(safeDuration);
  const [isDark, setIsDark] = useState(
    theme === "dark" ? true : theme === "light" ? false : false
  );
  const [avatarFailed, setAvatarFailed] = useState(false);

  const safeAvatarUrl = useMemo(() => {
    if (!creatorAvatarUrl) return null;
    if (creatorAvatarUrl === DEFAULT_CREATOR_AVATAR_URL) {
      return DEFAULT_CREATOR_AVATAR_URL;
    }
    return sanitizeAssetUrl(creatorAvatarUrl);
  }, [creatorAvatarUrl]);

  const safeAccentColor = useMemo(
    () => resolveSolidAccentColor(accentColor, "#4f46e5"),
    [accentColor]
  );

  useModalDialog({
    open,
    onClose,
    panelRef,
    backdropRef,
  });

  useEffect(() => {
    ensureDialogStyles();
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [safeAvatarUrl]);

  useEffect(() => {
    if (!open) return;
    setRemaining(safeDuration);
  }, [open, safeDuration]);

  useEffect(() => {
    if (!open) return;
    if (theme === "auto") {
      setIsDark(detectDarkMode());
    } else {
      setIsDark(theme === "dark");
    }
  }, [open, theme]);

  const isReady = remaining <= 0;

  useEffect(() => {
    if (!open || isReady) return;
    const timer = window.setInterval(() => {
      setRemaining((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, isReady]);

  const items = useMemo(() => {
    const source = products ?? KITZE_PRODUCTS;
    const skip = normalizeHost(excludeDomain);
    const validRef = normalizeRefTag(refTag);
    return source
      .filter((p) => !skip || normalizeHost(p.domain) !== skip)
      .map((p) => ({
        ...p,
        href: validRef
          ? buildSponsorHref(p.url, { ref: validRef })
          : sanitizeSponsorUrl(p.url),
      }));
  }, [products, excludeDomain, refTag]);

  const safeDownloadHref = useMemo(
    () => sanitizeSponsorUrl(downloadUrl, { allowRelative: true }),
    [downloadUrl]
  );

  if (!open) return null;

  const progressPct =
    safeDuration <= 0
      ? 100
      : Math.min(100, Math.max(0, ((safeDuration - remaining) / safeDuration) * 100));

  const badgeParts = [platformLabel?.trim(), version?.trim()].filter(Boolean);
  const badgeText = badgeParts.join(" · ");

  const palette = isDark
    ? {
        backdrop: "rgba(9, 9, 11, 0.72)",
        panelBg: "#11131a",
        panelBorder: "rgba(255, 255, 255, 0.1)",
        headerBg: "#161923",
        divider: "rgba(255, 255, 255, 0.08)",
        text: "#f4f4f5",
        muted: "#a1a1aa",
        subtle: "#71717a",
        cardBg: "rgba(255, 255, 255, 0.035)",
        cardBorder: "rgba(255, 255, 255, 0.08)",
        pillBg: "rgba(255, 255, 255, 0.08)",
        disabledBtnBg: "rgba(255, 255, 255, 0.09)",
        disabledBtnText: "#d4d4d8",
        closeHoverBg: "rgba(255, 255, 255, 0.08)",
      }
    : {
        backdrop: "rgba(15, 23, 42, 0.56)",
        panelBg: "#ffffff",
        panelBorder: "rgba(15, 23, 42, 0.1)",
        headerBg: "#f8fafc",
        divider: "rgba(15, 23, 42, 0.08)",
        text: "#0f172a",
        muted: "#475569",
        subtle: "#64748b",
        cardBg: "#f8fafc",
        cardBorder: "rgba(15, 23, 42, 0.08)",
        pillBg: "rgba(15, 23, 42, 0.06)",
        disabledBtnBg: "#e2e8f0",
        disabledBtnText: "#334155",
        closeHoverBg: "rgba(15, 23, 42, 0.06)",
      };

  const overlayStyle: CSSProperties = {
    position: "fixed",
    inset: 0,
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    background: palette.backdrop,
    backdropFilter: "blur(6px)",
    WebkitBackdropFilter: "blur(6px)",
  };

  const panelStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    maxWidth: 780,
    maxHeight: "min(86vh, 720px)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: 18,
    background: palette.panelBg,
    border: `1px solid ${palette.panelBorder}`,
    boxShadow: isDark
      ? "0 24px 70px rgba(0, 0, 0, 0.65)"
      : "0 24px 60px rgba(15, 23, 42, 0.22)",
    color: palette.text,
    textAlign: "left",
    fontFamily:
      'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  };

  return (
    <div
      ref={backdropRef}
      className="ksr-dl-backdrop"
      style={overlayStyle}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="ksr-dl-panel"
        style={{ ...panelStyle, outline: "none" }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        {/* Pinned Download Header — ALWAYS visible */}
        <div
          style={{
            flexShrink: 0,
            background: palette.headerBg,
            borderBottom: `1px solid ${palette.divider}`,
            position: "relative",
            padding: "18px 22px",
          }}
        >
          <div className="ksr-dl-header-row">
            <div style={{ minWidth: 0, flex: "1 1 240px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <h2
                  id={titleId}
                  style={{
                    margin: 0,
                    fontSize: 18,
                    fontWeight: 700,
                    letterSpacing: "-0.015em",
                    color: palette.text,
                  }}
                >
                  Download {appName}
                </h2>
                {badgeText && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      padding: "2px 8px",
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 600,
                      background: palette.pillBg,
                      color: palette.muted,
                    }}
                  >
                    {badgeText}
                  </span>
                )}
              </div>
              <p
                style={{
                  margin: "4px 0 0",
                  fontSize: 13,
                  color: palette.muted,
                }}
              >
                {isReady
                  ? "Your download is ready."
                  : `Download unlocks in ${remaining}s`}
              </p>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                flexShrink: 0,
              }}
            >
              {isReady ? (
                safeDownloadHref ? (
                  <a
                    href={safeDownloadHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onDownloadClick?.()}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "10px 18px",
                      borderRadius: 10,
                      background: safeAccentColor,
                      color: "#ffffff",
                      fontSize: 14,
                      fontWeight: 600,
                      textDecoration: "none",
                      boxShadow: `0 6px 18px ${accentTint(safeAccentColor, 25)}`,
                      whiteSpace: "nowrap",
                    }}
                  >
                    <DownloadArrowIcon size={15} />
                    <span>{downloadLabel}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "10px 18px",
                      borderRadius: 10,
                      border: "none",
                      background: palette.disabledBtnBg,
                      color: palette.disabledBtnText,
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: "not-allowed",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <DownloadArrowIcon size={15} />
                    <span>Download unavailable</span>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  disabled
                  aria-live="polite"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "10px 18px",
                    borderRadius: 10,
                    border: "none",
                    background: palette.disabledBtnBg,
                    color: palette.disabledBtnText,
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "not-allowed",
                    whiteSpace: "nowrap",
                  }}
                >
                  <DownloadArrowIcon size={15} />
                  <span>Download in {remaining}s</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close download dialog"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 9,
                  border: "none",
                  background: "transparent",
                  color: palette.muted,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  fontSize: 16,
                }}
              >
                ✕
              </button>
            </div>
          </div>

          {/* Countdown progress bar */}
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: 2,
              background: "transparent",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${progressPct}%`,
                background: safeAccentColor,
                transition: "width 950ms linear",
              }}
            />
          </div>
        </div>

        {/* Scrollable Other Projects Grid */}
        <div
          style={{
            flex: "1 1 auto",
            minHeight: 0,
            overflowY: "auto",
            padding: "16px 22px 22px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 12,
              fontSize: 13,
              color: palette.muted,
            }}
          >
            {safeAvatarUrl && !avatarFailed ? (
              <img
                src={safeAvatarUrl}
                alt={creatorName}
                width={22}
                height={22}
                onError={() => setAvatarFailed(true)}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  objectFit: "cover",
                  flexShrink: 0,
                }}
              />
            ) : null}
            <span>
              Made by <strong style={{ color: palette.text, fontWeight: 600 }}>{creatorName}</strong> · More apps while you wait
            </span>
          </div>

          <div className="ksr-dl-grid">
            {items.map((product) => {
              const cardStyle: CSSProperties = {
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                padding: 12,
                borderRadius: 12,
                border: `1px solid ${palette.cardBorder}`,
                background: palette.cardBg,
                textDecoration: "none",
                color: "inherit",
                minWidth: 0,
              };
              const cardInner = (
                <>
                  <ProductMark
                    name={product.name}
                    logoUrl={product.logoUrl}
                    isDark={isDark}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: palette.text,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {product.name}
                      </span>
                      {product.href ? (
                        <span
                          style={{
                            color: palette.subtle,
                            flexShrink: 0,
                            display: "inline-flex",
                          }}
                        >
                          <ArrowUpRightIcon size={13} />
                        </span>
                      ) : null}
                    </div>
                    <p
                      className="ksr-dl-clamp-2"
                      style={{
                        margin: "3px 0 0",
                        fontSize: 12,
                        lineHeight: 1.45,
                        color: palette.muted,
                      }}
                    >
                      {product.tagline}
                    </p>
                  </div>
                </>
              );

              if (!product.href) {
                return (
                  <div
                    key={product.id}
                    className="ksr-dl-card"
                    style={cardStyle}
                  >
                    {cardInner}
                  </div>
                );
              }

              return (
                <a
                  key={product.id}
                  href={product.href}
                  target="_blank"
                  rel={SPONSOR_LINK_REL}
                  className="ksr-dl-card"
                  style={cardStyle}
                >
                  {cardInner}
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
