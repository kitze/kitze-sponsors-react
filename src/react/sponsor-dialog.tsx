import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { DEFAULT_CREATOR_AVATAR_URL } from "../core/creator-avatar.js";
import {
  sanitizeAssetUrl,
  sanitizeSponsorUrl,
  SPONSOR_LINK_REL,
} from "../core/link.js";
import type {
  SiteCheckoutResponse,
  SiteSponsorInfo,
  SiteSponsorPlan,
  SponsorInterval,
} from "../core/types.js";
import { ArrowUpRightIcon } from "./icons.js";
import { useModalDialog } from "./use-modal-dialog.js";

export interface KitzeSponsorDialogProps {
  /** Controls modal visibility. */
  open: boolean;
  /** Called when the user closes the dialog (backdrop click, Escape key, or close button). */
  onClose: () => void;
  /** Host site metadata (name, domain, perks, checkoutApi). */
  site: SiteSponsorInfo;
  /** Available single-site plans (e.g. yearly $69/mo + monthly $99/mo). */
  plans?: readonly SiteSponsorPlan[];
  /** Whether instant single-site Polar checkout is wired and enabled on the backend. */
  siteCheckoutReady?: boolean;
  /** Outbound URL for sponsoring Kitze across all sites (kitze.io/sponsors?ref=...). */
  networkCheckoutUrl: string;
  /** Creator avatar URL. Defaults to Kitze's X avatar. */
  creatorAvatarUrl?: string;
  /** Creator name. Defaults to "Kitze". */
  creatorName?: string;
  /** Optional custom list of other sites shown on the network card. */
  networkSites?: readonly string[];
  /** Custom checkout handler (defaults to POSTing site.checkoutApi and redirecting). */
  onStartCheckout?: (input: {
    interval: SponsorInterval;
    email?: string;
  }) => Promise<SiteCheckoutResponse>;
  /** Initial step when opened. Defaults to "choose". */
  initialStep?: "choose" | "plan";
}

const STYLE_ELEMENT_ID = "ksr-sponsor-dialog-styles";

const DIALOG_CSS = `
@keyframes ksr-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes ksr-pop-in {
  0% { opacity: 0; transform: translateY(14px) scale(0.96); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes ksr-wave {
  0%, 100% { transform: rotate(0deg); }
  15% { transform: rotate(16deg); }
  30% { transform: rotate(-10deg); }
  45% { transform: rotate(14deg); }
  60% { transform: rotate(-6deg); }
  75% { transform: rotate(8deg); }
}
@keyframes ksr-slide-up {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
.ksr-dialog-backdrop {
  animation: ksr-fade-in 180ms ease-out forwards;
}
.ksr-dialog-panel {
  animation: ksr-pop-in 240ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ksr-wave-hand {
  display: inline-block;
  transform-origin: 70% 70%;
  animation: ksr-wave 1.6s ease-in-out 180ms 2;
}
.ksr-step-in {
  animation: ksr-slide-up 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ksr-choice-card {
  transition: transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease, background-color 160ms ease;
}
.ksr-choice-card:hover {
  transform: translateY(-2px);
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

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const parts = document.cookie.split("; ");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx > 0 && part.slice(0, idx) === name) {
      return decodeURIComponent(part.slice(idx + 1));
    }
  }
  return null;
}

function detectDarkMode(): boolean {
  if (typeof document === "undefined") return true;
  if (document.documentElement.classList.contains("dark")) return true;
  if (document.documentElement.classList.contains("light")) return false;
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

function resolveSafeAvatarUrl(url?: string): string {
  if (!url || url === DEFAULT_CREATOR_AVATAR_URL) {
    return DEFAULT_CREATOR_AVATAR_URL;
  }
  return sanitizeAssetUrl(url) ?? DEFAULT_CREATOR_AVATAR_URL;
}

const DEFAULT_PLANS: SiteSponsorPlan[] = [
  {
    interval: "yearly",
    priceCents: 82800,
    monthlyEquivCents: 6900,
    label: "$69/mo",
    subLabel: "Billed $828 yearly",
    savingsBadge: "Save 30%",
    enabled: true,
  },
  {
    interval: "monthly",
    priceCents: 9900,
    monthlyEquivCents: 9900,
    label: "$99/mo",
    subLabel: "Billed monthly · cancel anytime",
    enabled: true,
  },
];

const DEFAULT_NETWORK_SITES = [
  "kitze.io",
  "everyicon.dev",
  "gifs.so",
  "flavors.design",
  "tinkerer.club",
  "sotto.to",
  "zerotoshipped.com",
  "glink.so",
  "supermac.io",
  "sizzy.co",
  "dmx.to",
  "justwrite.ink",
  "kanso.so",
  "healthmaxx.app",
  "pwn.watch",
  "passlock.to",
  "tubely.cc",
  "artisto.so",
  "GitHub READMEs",
];

/**
 * Animated two-step sponsorship modal:
 * 1) Personal intro ("Hi, I'm Kitze and I made {siteName}") with two clean choices:
 *    - Sponsor this website only ($69/mo yearly or $99/mo monthly)
 *    - Sponsor Kitze across all sites & GitHub READMEs (kitze.io/sponsors)
 * 2) Monthly/yearly plan selector + perks -> 1-click Polar checkout redirect -> post-checkout ad setup.
 */
export function KitzeSponsorDialog({
  open,
  onClose,
  site,
  plans,
  siteCheckoutReady = true,
  networkCheckoutUrl,
  creatorAvatarUrl = DEFAULT_CREATOR_AVATAR_URL,
  creatorName = "Kitze",
  networkSites = DEFAULT_NETWORK_SITES,
  onStartCheckout,
  initialStep = "choose",
}: KitzeSponsorDialogProps) {
  const titleId = useId();
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const checkoutGenRef = useRef(0);
  const checkoutAbortRef = useRef<AbortController | null>(null);

  const [step, setStep] = useState<"choose" | "plan">(initialStep);
  const [selectedInterval, setSelectedInterval] =
    useState<SponsorInterval>("yearly");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(true);

  const effectivePlans = useMemo(
    () => (plans ?? DEFAULT_PLANS).filter((plan) => plan.enabled),
    [plans]
  );

  const hasEnabledPlans = effectivePlans.length > 0;

  const lowestMonthlyLabel = useMemo(() => {
    const mins = effectivePlans
      .map((p) => p.monthlyEquivCents)
      .filter((v) => Number.isFinite(v) && v > 0);
    if (mins.length === 0) return null;
    const cents = Math.min(...mins);
    const amount = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(cents / 100);
    return `${amount}/mo`;
  }, [effectivePlans]);

  const activePlan = useMemo(
    () =>
      effectivePlans.find((p) => p.interval === selectedInterval) ??
      effectivePlans[0],
    [effectivePlans, selectedInterval]
  );

  const safeNetworkHref =
    sanitizeSponsorUrl(networkCheckoutUrl) ?? "https://www.kitze.io/sponsors";
  const safeAvatarUrl = resolveSafeAvatarUrl(creatorAvatarUrl);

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
    if (!open) {
      checkoutGenRef.current += 1;
      checkoutAbortRef.current?.abort();
      checkoutAbortRef.current = null;
      return;
    }
    setStep(initialStep);
    setError(null);
    setSubmitting(false);
    setIsDark(detectDarkMode());
  }, [open, initialStep]);

  useEffect(() => {
    return () => {
      checkoutGenRef.current += 1;
      checkoutAbortRef.current?.abort();
      checkoutAbortRef.current = null;
    };
  }, []);

  if (!open) {
    return null;
  }

  const palette = isDark
    ? {
        bg: "#0c0c10",
        surface: "#14141b",
        surfaceHover: "#1a1a24",
        border: "rgba(255,255,255,0.11)",
        borderStrong: "rgba(99,102,241,0.55)",
        fg: "#fafafa",
        muted: "#a1a1aa",
        subtle: "rgba(255,255,255,0.06)",
        primaryBg: "#4f46e5",
        primaryFg: "#ffffff",
        goldBg: "rgba(255,209,46,0.11)",
        goldBorder: "rgba(255,209,46,0.45)",
        goldText: "#ffd12e",
      }
    : {
        bg: "#ffffff",
        surface: "#f8fafc",
        surfaceHover: "#f1f5f9",
        border: "rgba(15,23,42,0.12)",
        borderStrong: "rgba(79,70,229,0.55)",
        fg: "#09090b",
        muted: "#52525b",
        subtle: "rgba(15,23,42,0.05)",
        primaryBg: "#4f46e5",
        primaryFg: "#ffffff",
        goldBg: "rgba(255,209,46,0.18)",
        goldBorder: "rgba(202,138,4,0.45)",
        goldText: "#92400e",
      };

  const handleCheckout = async () => {
    setError(null);
    if (!siteCheckoutReady && !onStartCheckout) {
      window.open(safeNetworkHref, "_blank", "noopener,noreferrer");
      return;
    }

    if (!activePlan) {
      setError("No single-site sponsorship plans are currently available.");
      return;
    }

    const requestGen = ++checkoutGenRef.current;
    checkoutAbortRef.current?.abort();
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    checkoutAbortRef.current = controller;

    setSubmitting(true);
    try {
      let result: SiteCheckoutResponse;
      if (onStartCheckout) {
        result = await onStartCheckout({
          interval: activePlan.interval,
          email: email.trim() || undefined,
        });
      } else {
        const endpoint = site.checkoutApi || "/api/sponsors/checkout";
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Accept: "application/json",
        };
        const xsrf = readCookie("XSRF-TOKEN");
        if (xsrf) {
          headers["X-XSRF-TOKEN"] = xsrf;
        }
        const res = await fetch(endpoint, {
          method: "POST",
          credentials: "same-origin",
          headers,
          signal: controller?.signal,
          body: JSON.stringify({
            interval: activePlan.interval,
            email: email.trim() || undefined,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Partial<
          SiteCheckoutResponse & { message?: string; error?: string }
        >;
        if (!res.ok || !data.checkoutUrl) {
          throw new Error(
            data.message || data.error || "Could not start Polar checkout."
          );
        }
        result = data as SiteCheckoutResponse;
      }

      if (requestGen !== checkoutGenRef.current) {
        return;
      }

      const safeCheckoutUrl = sanitizeSponsorUrl(result.checkoutUrl);
      if (!safeCheckoutUrl) {
        throw new Error("Received an invalid Polar checkout URL.");
      }

      window.location.assign(safeCheckoutUrl);
    } catch (err) {
      if (requestGen !== checkoutGenRef.current) {
        return;
      }
      setError(
        err instanceof Error ? err.message : "Could not start Polar checkout."
      );
      setSubmitting(false);
    } finally {
      if (checkoutAbortRef.current === controller) {
        checkoutAbortRef.current = null;
      }
    }
  };

  const backdropStyle: CSSProperties = {
    position: "fixed",
    inset: 0,
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "16px",
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    backdropFilter: "blur(8px)",
    WebkitBackdropFilter: "blur(8px)",
  };

  const panelStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    maxWidth: "560px",
    maxHeight: "90vh",
    overflowY: "auto",
    borderRadius: "20px",
    border: `1px solid ${palette.border}`,
    backgroundColor: palette.bg,
    color: palette.fg,
    boxShadow: "0 28px 80px rgba(0, 0, 0, 0.55)",
    padding: "24px",
    fontFamily:
      'var(--ksr-font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)',
  };

  const perks =
    site.perks && site.perks.length > 0
      ? site.perks
      : [
          `Featured in the Sponsors rail across ${site.name}`,
          "Native square tiles woven into search results on desktop & mobile",
          "Instant self-serve title, tagline, URL & icon setup right after checkout",
          "Live immediately once paid · cancel anytime",
        ];

  return (
    <div
      ref={backdropRef}
      role="presentation"
      className="ksr-dialog-backdrop"
      style={backdropStyle}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="ksr-dialog-panel"
        style={{ ...panelStyle, outline: "none" }}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sponsor dialog"
          style={{
            position: "absolute",
            top: "16px",
            right: "16px",
            width: "32px",
            height: "32px",
            borderRadius: "999px",
            border: `1px solid ${palette.border}`,
            backgroundColor: palette.subtle,
            color: palette.muted,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            fontSize: "16px",
            lineHeight: 1,
          }}
        >
          ✕
        </button>

        {/* Animated Creator Intro Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            paddingRight: "36px",
            marginBottom: "20px",
          }}
        >
          <img
            src={safeAvatarUrl}
            alt={creatorName}
            width={56}
            height={56}
            onError={(event) => {
              const img = event.currentTarget;
              if (img.src !== DEFAULT_CREATOR_AVATAR_URL) {
                img.src = DEFAULT_CREATOR_AVATAR_URL;
              }
            }}
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "999px",
              objectFit: "cover",
              display: "block",
              flexShrink: 0,
              backgroundColor: palette.surface,
              border: `2px solid ${palette.bg}`,
              boxShadow: isDark
                ? "0 0 0 1px rgba(255,255,255,0.14), 0 8px 20px rgba(0,0,0,0.45)"
                : "0 0 0 1px rgba(15,23,42,0.10), 0 8px 20px rgba(15,23,42,0.12)",
            }}
          />

          <div style={{ minWidth: 0 }}>
            <h2
              id={titleId}
              style={{
                margin: 0,
                fontSize: "19px",
                fontWeight: 700,
                letterSpacing: "-0.02em",
                lineHeight: 1.25,
                display: "flex",
                alignItems: "center",
                gap: "7px",
                flexWrap: "wrap",
              }}
            >
              <span className="ksr-wave-hand" aria-hidden="true">
                👋
              </span>
              <span>
                Hi, I&apos;m {creatorName} and I made {site.name}
              </span>
            </h2>
            <p
              style={{
                margin: "4px 0 0",
                fontSize: "13px",
                color: palette.muted,
                lineHeight: 1.4,
              }}
            >
              Put your product in front of builders &amp; designers — zero calls,
              live in 60 seconds.
            </p>
          </div>
        </div>

        {/* STEP 1: TWO SIMPLE CHOICES */}
        {step === "choose" && (
          <div
            key="step-choose"
            className="ksr-step-in"
            style={{ display: "grid", gap: "12px" }}
          >
            {/* Choice 1: Sponsor THIS website only */}
            <button
              type="button"
              className="ksr-choice-card"
              disabled={!hasEnabledPlans}
              onClick={() => setStep("plan")}
              style={{
                width: "100%",
                textAlign: "left",
                borderRadius: "16px",
                border: `1.5px solid ${hasEnabledPlans ? palette.borderStrong : palette.border}`,
                backgroundColor: palette.surface,
                color: palette.fg,
                padding: "18px",
                cursor: hasEnabledPlans ? "pointer" : "not-allowed",
                opacity: hasEnabledPlans ? 1 : 0.65,
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <span
                  style={{
                    fontSize: "16px",
                    fontWeight: 700,
                    letterSpacing: "-0.01em",
                  }}
                >
                  Sponsor {site.name}
                </span>
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: "999px",
                    backgroundColor: hasEnabledPlans
                      ? "rgba(79,70,229,0.16)"
                      : palette.subtle,
                    color: hasEnabledPlans
                      ? isDark
                        ? "#a5b4fc"
                        : "#4338ca"
                      : palette.muted,
                    fontSize: "12px",
                    fontWeight: 700,
                    fontFamily: "ui-monospace, SFMono-Regular, monospace",
                    whiteSpace: "nowrap",
                  }}
                >
                  {lowestMonthlyLabel ? `From ${lowestMonthlyLabel}` : "Unavailable"}
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "13px",
                  color: palette.muted,
                  lineHeight: 1.45,
                }}
              >
                {hasEnabledPlans ? (
                  <>
                    Feature your product in the sidebar rail &amp; results grid on{" "}
                    <strong style={{ color: palette.fg }}>{site.domain}</strong>.
                    Pick monthly or yearly, pay via Polar, and configure your ad
                    immediately.
                  </>
                ) : (
                  <>
                    Single-site sponsorship plans for{" "}
                    <strong style={{ color: palette.fg }}>{site.domain}</strong>{" "}
                    are currently unavailable.
                  </>
                )}
              </p>
              <span
                style={{
                  marginTop: "2px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: hasEnabledPlans
                    ? isDark
                      ? "#818cf8"
                      : "#4f46e5"
                    : palette.muted,
                }}
              >
                {hasEnabledPlans
                  ? "Choose monthly or yearly →"
                  : "Currently unavailable"}
              </span>
            </button>

            {/* Choice 2: Sponsor Kitze across all sites */}
            <a
              href={safeNetworkHref}
              target="_blank"
              rel={SPONSOR_LINK_REL}
              className="ksr-choice-card"
              style={{
                width: "100%",
                textDecoration: "none",
                borderRadius: "16px",
                border: `1.5px dashed ${palette.goldBorder}`,
                backgroundColor: palette.goldBg,
                color: palette.fg,
                padding: "18px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <span
                  style={{
                    fontSize: "16px",
                    fontWeight: 700,
                    letterSpacing: "-0.01em",
                  }}
                >
                  Sponsor {creatorName} across all websites
                </span>
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: "999px",
                    backgroundColor: "#ffd12e",
                    color: "#09090b",
                    fontSize: "12px",
                    fontWeight: 700,
                    fontFamily: "ui-monospace, SFMono-Regular, monospace",
                    whiteSpace: "nowrap",
                  }}
                >
                  $149/mo · $999/yr
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "13px",
                  color: palette.muted,
                  lineHeight: 1.45,
                }}
              >
                One sponsorship distributed automatically across{" "}
                <strong style={{ color: palette.fg }}>
                  {networkSites.join(", ")}
                </strong>{" "}
                &amp; every new project {creatorName} ships.
              </p>
              <span
                style={{
                  marginTop: "2px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: palette.goldText,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <span>Open kitze.io/sponsors</span>
                <ArrowUpRightIcon size={13} />
              </span>
            </a>
          </div>
        )}

        {/* STEP 2: MONTHLY / YEARLY + PERKS -> POLAR CHECKOUT */}
        {step === "plan" && (
          <div
            key="step-plan"
            className="ksr-step-in"
            style={{ display: "flex", flexDirection: "column", gap: "16px" }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setStep("choose");
                  setError(null);
                }}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  color: palette.muted,
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                ← Back
              </button>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: palette.muted,
                  fontFamily: "ui-monospace, SFMono-Regular, monospace",
                }}
              >
                {site.domain}
              </span>
            </div>

            {/* Plan Cards */}
            {hasEnabledPlans ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: "10px",
                }}
              >
                {effectivePlans.map((plan) => {
                  const selected = plan.interval === activePlan?.interval;
                  return (
                    <button
                      key={plan.interval}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedInterval(plan.interval)}
                      style={{
                        textAlign: "left",
                        borderRadius: "14px",
                        padding: "14px",
                        cursor: "pointer",
                        border: selected
                          ? "2px solid #6366f1"
                          : `1px solid ${palette.border}`,
                        backgroundColor: selected
                          ? isDark
                            ? "rgba(79,70,229,0.16)"
                            : "rgba(79,70,229,0.07)"
                          : palette.surface,
                        color: palette.fg,
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                        transition:
                          "border-color 140ms ease, background-color 140ms ease",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "6px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: 600,
                            textTransform: "capitalize",
                            color: palette.muted,
                          }}
                        >
                          {plan.interval}
                        </span>
                        {plan.savingsBadge && (
                          <span
                            style={{
                              padding: "2px 7px",
                              borderRadius: "999px",
                              backgroundColor: "#10b981",
                              color: "#052e16",
                              fontSize: "10px",
                              fontWeight: 700,
                            }}
                          >
                            {plan.savingsBadge}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: "22px",
                          fontWeight: 800,
                          letterSpacing: "-0.03em",
                          marginTop: "2px",
                        }}
                      >
                        {plan.label}
                      </div>
                      <div style={{ fontSize: "11px", color: palette.muted }}>
                        {plan.subLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                role="status"
                style={{
                  borderRadius: "14px",
                  border: `1px solid ${palette.border}`,
                  backgroundColor: palette.surface,
                  padding: "16px",
                  fontSize: "13px",
                  color: palette.muted,
                  lineHeight: 1.45,
                }}
              >
                No single-site sponsorship plans are currently available.
              </div>
            )}

            {/* Perks */}
            <div
              style={{
                borderRadius: "14px",
                border: `1px solid ${palette.border}`,
                backgroundColor: palette.surface,
                padding: "14px 16px",
              }}
            >
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color: palette.muted,
                  marginBottom: "8px",
                }}
              >
                What you get
              </div>
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "grid",
                  gap: "7px",
                }}
              >
                {perks.map((perk) => (
                  <li
                    key={perk}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "8px",
                      fontSize: "13px",
                      lineHeight: 1.4,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        color: "#22c55e",
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      ✓
                    </span>
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Optional Email Input */}
            <label
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "5px",
                fontSize: "12px",
                color: palette.muted,
              }}
            >
              <span>Email (optional — prefills Polar checkout)</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                style={{
                  height: "38px",
                  borderRadius: "10px",
                  border: `1px solid ${palette.border}`,
                  backgroundColor: palette.surface,
                  color: palette.fg,
                  padding: "0 12px",
                  fontSize: "13px",
                  outline: "none",
                }}
              />
            </label>

            {error && (
              <div
                role="alert"
                style={{
                  borderRadius: "10px",
                  border: "1px solid rgba(239,68,68,0.45)",
                  backgroundColor: "rgba(239,68,68,0.12)",
                  color: isDark ? "#fca5a5" : "#b91c1c",
                  padding: "10px 12px",
                  fontSize: "12px",
                }}
              >
                {error}
              </div>
            )}

            {/* Primary 1-Click Polar Checkout CTA */}
            <button
              type="button"
              onClick={handleCheckout}
              disabled={
                submitting ||
                ((siteCheckoutReady || Boolean(onStartCheckout)) && !activePlan)
              }
              style={{
                height: "46px",
                width: "100%",
                borderRadius: "12px",
                border: "none",
                background: "linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 700,
                cursor: submitting
                  ? "wait"
                  : (siteCheckoutReady || Boolean(onStartCheckout)) && !activePlan
                    ? "not-allowed"
                    : "pointer",
                opacity:
                  submitting ||
                  ((siteCheckoutReady || Boolean(onStartCheckout)) && !activePlan)
                    ? 0.6
                    : 1,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                boxShadow: "0 8px 24px rgba(79,70,229,0.35)",
              }}
            >
              {submitting
                ? "Opening Polar checkout..."
                : siteCheckoutReady || onStartCheckout
                  ? activePlan
                    ? `Continue to Polar Checkout (${activePlan.label}) →`
                    : "Single-site plans unavailable"
                  : "Continue on kitze.io/sponsors →"}
            </button>

            <div
              style={{
                textAlign: "center",
                fontSize: "11px",
                color: palette.muted,
              }}
            >
              Right after payment, you&apos;ll land on a 1-step form to add your
              title, tagline, URL &amp; icon.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
