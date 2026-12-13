import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";

import { sanitizeAssetUrl, sanitizeSponsorUrl } from "../core/link.js";
import type {
  SponsorCreativeInput,
  SponsorSetupState,
} from "../core/types.js";
import { ArrowUpRightIcon } from "./icons.js";

export interface KitzeSponsorSetupProps {
  /** Booking external ID (`sp_...`). */
  bookingId: string;
  /** Signed HMAC setup token from query string. */
  token: string;
  /** Optional Polar checkout ID from redirect query string. */
  checkoutId?: string;
  /** Optional SSR-preloaded booking state. */
  initialState?: SponsorSetupState | null;
  /** Base API path (defaults to "/api/sponsors/setup"). */
  apiBase?: string;
  /** Back-to-site URL shown after publishing (defaults to "/"). */
  homeHref?: string;
  /** Optional custom submit callback. */
  onSave?: (input: SponsorCreativeInput) => Promise<SponsorSetupState>;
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

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "";
  const second = parts[1] ?? "";
  if (!first) return "SP";
  if (!second) return first.slice(0, 2).toUpperCase();
  return ((first[0] ?? "") + (second[0] ?? "")).toUpperCase();
}

const TERMINAL_STATUSES = new Set([
  "expired",
  "canceled",
  "rejected",
  "refund_required",
]);

function isNullableOptionalString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === "string";
}

function isValidSponsorSetupState(
  value: unknown,
  expectedBookingId: string
): value is SponsorSetupState {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const v = value as Record<string, unknown>;
  return (
    typeof v.bookingId === "string" &&
    v.bookingId === expectedBookingId &&
    typeof v.status === "string" &&
    typeof v.paid === "boolean" &&
    typeof v.configured === "boolean" &&
    typeof v.duration === "string" &&
    typeof v.siteName === "string" &&
    typeof v.siteDomain === "string" &&
    typeof v.name === "string" &&
    typeof v.tagline === "string" &&
    typeof v.url === "string" &&
    isNullableOptionalString(v.logoUrl) &&
    isNullableOptionalString(v.badge)
  );
}

async function readErrorMessage(
  res: Response,
  fallback: string
): Promise<string> {
  const body = (await res.json().catch(() => null)) as {
    message?: unknown;
    error?: unknown;
  } | null;
  if (body && typeof body.message === "string" && body.message.trim()) {
    return body.message;
  }
  if (body && typeof body.error === "string" && body.error.trim()) {
    return body.error;
  }
  return fallback;
}

/**
 * Reusable post-checkout ad configuration page/form:
 * lets buyers enter their project title, tagline, destination URL, and icon URL
 * with live side-by-side Rail & Grid Square previews, then publishes live immediately.
 */
export function KitzeSponsorSetup(props: KitzeSponsorSetupProps) {
  return <SponsorSetupForm key={props.bookingId} {...props} />;
}

function SponsorSetupForm({
  bookingId,
  token,
  checkoutId,
  initialState = null,
  apiBase = "/api/sponsors/setup",
  homeHref = "/",
  onSave,
}: KitzeSponsorSetupProps) {
  const [state, setState] = useState<SponsorSetupState | null>(initialState);
  const [loading, setLoading] = useState(!initialState);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pollExhausted, setPollExhausted] = useState(false);
  const [pollTrigger, setPollTrigger] = useState(0);

  const [name, setName] = useState(initialState?.name ?? "");
  const [tagline, setTagline] = useState(initialState?.tagline ?? "");
  const [url, setUrl] = useState(initialState?.url ?? "");
  const [logoUrl, setLogoUrl] = useState(initialState?.logoUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const mountedRef = useRef(true);
  const requestGenRef = useRef(0);
  const pollTimerRef = useRef<number | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const hydratedFieldsRef = useRef(Boolean(initialState));
  const dirtyFieldsRef = useRef({
    name: false,
    tagline: false,
    url: false,
    logoUrl: false,
  });
  const prevInitialStateRef = useRef(initialState);
  const delayNextPollRef = useRef(false);

  const clearPendingPoll = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    pollAbortRef.current?.abort();
    pollAbortRef.current = null;
  }, []);

  const hydrateFieldsFromServer = useCallback((data: SponsorSetupState) => {
    if (hydratedFieldsRef.current) return;
    hydratedFieldsRef.current = true;
    if (!dirtyFieldsRef.current.name) setName(data.name || "");
    if (!dirtyFieldsRef.current.tagline) setTagline(data.tagline || "");
    if (!dirtyFieldsRef.current.url) setUrl(data.url || "");
    if (!dirtyFieldsRef.current.logoUrl) setLogoUrl(data.logoUrl || "");
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestGenRef.current += 1;
      clearPendingPoll();
    };
  }, [clearPendingPoll]);

  useEffect(() => {
    setLogoFailed(false);
  }, [logoUrl]);

  // Synchronize updated initialState for the same booking without overwriting dirty fields
  useEffect(() => {
    if (initialState === prevInitialStateRef.current) {
      return;
    }
    prevInitialStateRef.current = initialState;
    if (!initialState) {
      return;
    }
    setState(initialState);
    setLoading(false);
    setLoadError(null);
    if (initialState.paid || TERMINAL_STATUSES.has(initialState.status)) {
      setPollExhausted(false);
      clearPendingPoll();
    }
    hydrateFieldsFromServer(initialState);
  }, [initialState, clearPendingPoll, hydrateFieldsFromServer]);

  useEffect(() => {
    if (
      pollTrigger === 0 &&
      initialState &&
      (initialState.paid || TERMINAL_STATUSES.has(initialState.status))
    ) {
      return;
    }

    let cancelled = false;
    let attempts = 0;
    const shouldDelayStart = delayNextPollRef.current;
    delayNextPollRef.current = false;

    setPollExhausted(false);

    const fetchState = async () => {
      const reqGen = ++requestGenRef.current;
      clearPendingPoll();
      const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      pollAbortRef.current = controller;

      try {
        const qs = new URLSearchParams({ token });
        if (checkoutId) qs.set("checkout_id", checkoutId);
        const res = await fetch(
          `${apiBase}/${encodeURIComponent(bookingId)}?${qs.toString()}`,
          {
            credentials: "same-origin",
            headers: { Accept: "application/json" },
            signal: controller?.signal,
          }
        );
        if (!res.ok) {
          throw new Error(
            await readErrorMessage(res, "Could not load sponsor setup link.")
          );
        }
        let raw: unknown;
        try {
          raw = await res.json();
        } catch {
          throw new Error(
            "Received an invalid response from the sponsor setup API."
          );
        }
        if (!isValidSponsorSetupState(raw, bookingId)) {
          throw new Error("Received an incomplete sponsor setup response.");
        }
        const data = raw;
        if (cancelled || !mountedRef.current || reqGen !== requestGenRef.current) {
          return;
        }
        setState(data);
        setLoading(false);
        setLoadError(null);
        hydrateFieldsFromServer(data);

        if (data.paid || TERMINAL_STATUSES.has(data.status)) {
          setPollExhausted(false);
        } else if (attempts < 6) {
          attempts += 1;
          pollTimerRef.current = window.setTimeout(() => {
            pollTimerRef.current = null;
            void fetchState();
          }, 2500);
        } else {
          setPollExhausted(true);
        }
      } catch (err) {
        if (cancelled || !mountedRef.current || reqGen !== requestGenRef.current) {
          return;
        }
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setLoadError(
          err instanceof Error ? err.message : "Invalid sponsor setup link."
        );
        setLoading(false);
      } finally {
        if (pollAbortRef.current === controller) {
          pollAbortRef.current = null;
        }
      }
    };

    if (shouldDelayStart) {
      pollTimerRef.current = window.setTimeout(() => {
        pollTimerRef.current = null;
        void fetchState();
      }, 2500);
    } else {
      void fetchState();
    }

    return () => {
      cancelled = true;
      clearPendingPoll();
    };
  }, [
    apiBase,
    bookingId,
    token,
    checkoutId,
    initialState,
    pollTrigger,
    clearPendingPoll,
    hydrateFieldsFromServer,
  ]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSavedSuccess(false);

    const payload: SponsorCreativeInput = {
      token,
      name: name.trim(),
      tagline: tagline.trim(),
      url: url.trim(),
      logoUrl: logoUrl.trim() || undefined,
    };

    const saveGen = ++requestGenRef.current;
    clearPendingPoll();
    setSaving(true);
    try {
      let updated: SponsorSetupState;
      if (onSave) {
        updated = await onSave(payload);
      } else {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Accept: "application/json",
        };
        const xsrf = readCookie("XSRF-TOKEN");
        if (xsrf) headers["X-XSRF-TOKEN"] = xsrf;
        const res = await fetch(
          `${apiBase}/${encodeURIComponent(bookingId)}?token=${encodeURIComponent(token)}`,
          {
            method: "POST",
            credentials: "same-origin",
            headers,
            body: JSON.stringify(payload),
          }
        );
        if (!res.ok) {
          throw new Error(
            await readErrorMessage(res, "Could not save sponsor ad.")
          );
        }
        let raw: unknown;
        try {
          raw = await res.json();
        } catch {
          throw new Error(
            "Received an invalid response while saving sponsor ad."
          );
        }
        if (!isValidSponsorSetupState(raw, bookingId)) {
          throw new Error("Received an incomplete save response.");
        }
        updated = raw;
      }

      if (!mountedRef.current || saveGen !== requestGenRef.current) {
        return;
      }

      setState(updated);
      setSavedSuccess(true);

      if (updated.paid || TERMINAL_STATUSES.has(updated.status)) {
        setPollExhausted(false);
      } else {
        delayNextPollRef.current = true;
        setPollTrigger((n) => n + 1);
      }
    } catch (err) {
      if (!mountedRef.current || saveGen !== requestGenRef.current) {
        return;
      }
      setSaveError(
        err instanceof Error ? err.message : "Could not save sponsor ad."
      );
    } finally {
      if (mountedRef.current && saveGen === requestGenRef.current) {
        setSaving(false);
      }
    }
  };

  const handleRetryPaymentCheck = () => {
    delayNextPollRef.current = false;
    setPollTrigger((n) => n + 1);
  };

  const safeHomeHref = sanitizeSponsorUrl(homeHref, { allowRelative: true }) ?? "/";
  const safeLogo = !logoFailed ? sanitizeAssetUrl(logoUrl) : null;
  const previewName = name.trim() || "Your Product";
  const previewTagline =
    tagline.trim() || "Short punchy description shown to builders.";

  const status = state?.status;
  const isPublished = Boolean(
    state?.paid && state.configured && status === "active"
  );
  const isTerminal = Boolean(status && TERMINAL_STATUSES.has(status));

  const statusBadge: {
    label: string;
    bg: string;
    color: string;
    showRetry: boolean;
  } = (() => {
    if (isPublished) {
      return {
        label: "Paid & Active ✓",
        bg: "rgba(16,185,129,0.16)",
        color: "#10b981",
        showRetry: false,
      };
    }
    if (status === "expired") {
      return {
        label: "Expired",
        bg: "rgba(239,68,68,0.16)",
        color: "#ef4444",
        showRetry: false,
      };
    }
    if (status === "canceled") {
      return {
        label: "Canceled",
        bg: "rgba(239,68,68,0.16)",
        color: "#ef4444",
        showRetry: false,
      };
    }
    if (status === "rejected") {
      return {
        label: "Rejected",
        bg: "rgba(239,68,68,0.16)",
        color: "#ef4444",
        showRetry: false,
      };
    }
    if (status === "refund_required") {
      return {
        label: "Refund required",
        bg: "rgba(239,68,68,0.16)",
        color: "#ef4444",
        showRetry: false,
      };
    }
    if (state?.paid && !state.configured) {
      return {
        label: "Paid · Setup needed",
        bg: "rgba(79,70,229,0.16)",
        color: "#6366f1",
        showRetry: false,
      };
    }
    if (state?.paid && status !== "active") {
      return {
        label: "Paid · Pending activation",
        bg: "rgba(245,158,11,0.16)",
        color: "#f59e0b",
        showRetry: false,
      };
    }
    if (pollExhausted) {
      return {
        label: "Payment pending",
        bg: "rgba(245,158,11,0.16)",
        color: "#f59e0b",
        showRetry: true,
      };
    }
    return {
      label: "Confirming Polar payment...",
      bg: "rgba(245,158,11,0.16)",
      color: "#f59e0b",
      showRetry: false,
    };
  })();

  const cardStyle: CSSProperties = {
    borderRadius: "16px",
    border: "1px solid var(--border, rgba(128,128,128,0.22))",
    backgroundColor: "var(--card, rgba(20,20,26,0.75))",
    padding: "20px",
  };

  const inputStyle: CSSProperties = {
    width: "100%",
    height: "40px",
    borderRadius: "10px",
    border: "1px solid var(--border, rgba(128,128,128,0.28))",
    backgroundColor: "var(--background, transparent)",
    color: "inherit",
    padding: "0 12px",
    fontSize: "14px",
    outline: "none",
    boxSizing: "border-box",
  };

  if (loading) {
    return (
      <div style={{ padding: "48px 16px", textAlign: "center", opacity: 0.75 }}>
        Loading sponsor configuration...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        style={{
          maxWidth: "520px",
          margin: "48px auto",
          padding: "24px",
          borderRadius: "16px",
          border: "1px solid rgba(239,68,68,0.4)",
          backgroundColor: "rgba(239,68,68,0.08)",
        }}
      >
        <h2 style={{ margin: "0 0 8px", fontSize: "18px", fontWeight: 700 }}>
          Setup link unavailable
        </h2>
        <p style={{ margin: "0 0 16px", fontSize: "14px", opacity: 0.85 }}>
          {loadError}
        </p>
        <a href={safeHomeHref} style={{ fontSize: "13px", fontWeight: 600 }}>
          ← Return home
        </a>
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: "880px",
        margin: "0 auto",
        padding: "32px 16px 64px",
        display: "grid",
        gap: "24px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: "24px",
              fontWeight: 800,
              letterSpacing: "-0.02em",
            }}
          >
            Configure your {state?.siteName || "Site"} sponsor ad
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: "13px", opacity: 0.7 }}>
            Bookmark this link to update your title, tagline, URL, or icon at
            any time.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span
            style={{
              padding: "6px 12px",
              borderRadius: "999px",
              fontSize: "12px",
              fontWeight: 700,
              backgroundColor: statusBadge.bg,
              color: statusBadge.color,
            }}
          >
            {statusBadge.label}
          </span>
          {statusBadge.showRetry && (
            <button
              type="button"
              onClick={handleRetryPaymentCheck}
              style={{
                padding: "5px 10px",
                borderRadius: "999px",
                border: "1px solid var(--border, rgba(128,128,128,0.35))",
                backgroundColor: "transparent",
                color: "inherit",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Check payment status
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "20px",
          alignItems: "start",
        }}
      >
        {/* Creative Form */}
        <form
          onSubmit={handleSubmit}
          style={{ ...cardStyle, display: "grid", gap: "14px" }}
        >
          <label style={{ display: "grid", gap: "5px", fontSize: "12px" }}>
            <span style={{ fontWeight: 600 }}>Product / Brand Name *</span>
            <input
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => {
                dirtyFieldsRef.current.name = true;
                setName(e.target.value);
              }}
              placeholder="Acme Dev"
              style={inputStyle}
            />
          </label>

          <label style={{ display: "grid", gap: "5px", fontSize: "12px" }}>
            <span
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontWeight: 600,
              }}
            >
              <span>Short Tagline *</span>
              <span style={{ opacity: 0.6 }}>{tagline.length}/160</span>
            </span>
            <textarea
              required
              maxLength={160}
              rows={3}
              value={tagline}
              onChange={(e) => {
                dirtyFieldsRef.current.tagline = true;
                setTagline(e.target.value);
              }}
              placeholder="Fast, developer-first tool that saves hours every week."
              style={{
                ...inputStyle,
                height: "auto",
                padding: "10px 12px",
                resize: "vertical",
              }}
            />
          </label>

          <label style={{ display: "grid", gap: "5px", fontSize: "12px" }}>
            <span style={{ fontWeight: 600 }}>Website URL (https://) *</span>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => {
                dirtyFieldsRef.current.url = true;
                setUrl(e.target.value);
              }}
              placeholder="https://acme.dev"
              style={inputStyle}
            />
          </label>

          <label style={{ display: "grid", gap: "5px", fontSize: "12px" }}>
            <span style={{ fontWeight: 600 }}>
              Square Logo / Icon URL (https://)
            </span>
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => {
                dirtyFieldsRef.current.logoUrl = true;
                setLogoUrl(e.target.value);
              }}
              placeholder="https://acme.dev/icon-512.png"
              style={inputStyle}
            />
          </label>

          {saveError && (
            <div
              role="alert"
              style={{
                padding: "10px 12px",
                borderRadius: "10px",
                backgroundColor: "rgba(239,68,68,0.12)",
                border: "1px solid rgba(239,68,68,0.4)",
                color: "#ef4444",
                fontSize: "12px",
              }}
            >
              {saveError}
            </div>
          )}

          {savedSuccess && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "10px",
                backgroundColor: "rgba(16,185,129,0.14)",
                border: "1px solid rgba(16,185,129,0.4)",
                color: "#10b981",
                fontSize: "12px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span>
                {isPublished
                  ? "Published live!"
                  : isTerminal
                    ? `Saved! This booking is ${status} and is not live.`
                    : state?.paid
                      ? "Saved! Your ad will go live once this booking is active."
                      : "Saved! Will publish automatically once payment settles."}
              </span>
              <a
                href={safeHomeHref}
                style={{ fontWeight: 700, color: "inherit", textDecoration: "underline" }}
              >
                View site →
              </a>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            style={{
              height: "44px",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)",
              color: "#ffffff",
              fontSize: "14px",
              fontWeight: 700,
              cursor: saving ? "wait" : "pointer",
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving
              ? "Saving..."
              : isPublished
                ? "Update Live Ad"
                : state?.configured
                  ? "Update Ad"
                  : "Publish Sponsor Ad"}
          </button>
        </form>

        {/* Live Previews (Rail + Grid Square) */}
        <div style={{ ...cardStyle, display: "grid", gap: "18px" }}>
          <div
            style={{
              fontSize: "11px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              opacity: 0.65,
            }}
          >
            Live Preview
          </div>

          {/* Rail Preview */}
          <div style={{ display: "grid", gap: "6px" }}>
            <span style={{ fontSize: "11px", opacity: 0.6 }}>Sidebar Rail</span>
            <div
              style={{
                maxWidth: "240px",
                display: "flex",
                alignItems: "flex-start",
                gap: "10px",
                borderRadius: "12px",
                border: "1px solid var(--border, rgba(128,128,128,0.25))",
                padding: "10px",
              }}
            >
              <span
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "6px",
                  overflow: "hidden",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: safeLogo ? "#ffffff" : "#4f46e5",
                  color: "#ffffff",
                  fontSize: "10px",
                  fontWeight: 700,
                  flexShrink: 0,
                  padding: safeLogo ? "2px" : 0,
                }}
              >
                {safeLogo ? (
                  <img
                    src={safeLogo}
                    alt={previewName}
                    onError={() => setLogoFailed(true)}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                    }}
                  />
                ) : (
                  initialsOf(previewName)
                )}
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "4px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "12px",
                      fontWeight: 600,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {previewName}
                  </span>
                  <ArrowUpRightIcon size={12} />
                </div>
                <div
                  style={{
                    fontSize: "11px",
                    opacity: 0.72,
                    marginTop: "2px",
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {previewTagline}
                </div>
              </div>
            </div>
          </div>

          {/* Grid Square Preview */}
          <div style={{ display: "grid", gap: "6px" }}>
            <span style={{ fontSize: "11px", opacity: 0.6 }}>
              Results Grid Square
            </span>
            <div
              style={{
                position: "relative",
                width: "136px",
                borderRadius: "12px",
                border: "1px solid rgba(245,158,11,0.4)",
                padding: "24px 8px 10px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
                textAlign: "center",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: "6px",
                  left: "6px",
                  fontSize: "8px",
                  fontWeight: 700,
                  fontFamily: "ui-monospace, SFMono-Regular, monospace",
                  textTransform: "uppercase",
                  padding: "2px 4px",
                  borderRadius: "4px",
                  backgroundColor: "rgba(245,158,11,0.16)",
                  color: "#f59e0b",
                }}
              >
                Ad
              </span>
              <span
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "8px",
                  overflow: "hidden",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: safeLogo ? "#ffffff" : "#4f46e5",
                  color: "#ffffff",
                  fontSize: "12px",
                  fontWeight: 700,
                  padding: safeLogo ? "4px" : 0,
                }}
              >
                {safeLogo ? (
                  <img
                    src={safeLogo}
                    alt={previewName}
                    onError={() => setLogoFailed(true)}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                    }}
                  />
                ) : (
                  initialsOf(previewName)
                )}
              </span>
              <div style={{ width: "100%" }}>
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {previewName}
                </div>
                <div
                  style={{
                    fontSize: "9px",
                    opacity: 0.7,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {previewTagline}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
