import { describe, expect, it } from "vitest";

import {
  buildSponsorHref,
  isInternalSponsorHref,
  isSafeAssetUrl,
  isSafeSponsorUrl,
  resolveSponsor,
  sanitizeAssetUrl,
  sanitizeSponsorUrl,
  SPONSOR_LINK_REL,
} from "../src/core.js";

describe("sponsor attribution and safe links", () => {
  it("exports standard sponsored link rel attribute", () => {
    expect(SPONSOR_LINK_REL).toBe("noopener sponsored");
  });

  // Ported from gifs/apps/web/src/components/gifs/sponsor-link.test.ts
  it("identifies the site and placement without losing the destination", () => {
    const href = buildSponsorHref(
      "https://magicmeme.com/create?theme=cat#editor",
      {
        utmSource: "gifs.so",
        placement: "rail",
      }
    );
    expect(href).not.toBeNull();
    const result = new URL(href!);
    expect(result.origin).toBe("https://magicmeme.com");
    expect(result.pathname).toBe("/create");
    expect(result.hash).toBe("#editor");
    expect(Object.fromEntries(result.searchParams)).toEqual({
      theme: "cat",
      utm_campaign: "sponsorship",
      utm_content: "rail",
      utm_medium: "referral",
      utm_source: "gifs.so",
    });
  });

  // Ported from gifs/apps/web/src/components/gifs/sponsor-link.test.ts
  it("preserves advertiser attribution and avoids duplicate parameters", () => {
    const original =
      "https://example.com/?utm_source=partner&utm_content=creative&ref=abc";
    const result = buildSponsorHref(original, {
      ref: "flavors",
      utmSource: "gifs.so",
      placement: "grid",
    });
    expect(result).not.toBeNull();
    const params = new URL(result!).searchParams;
    expect(params.get("utm_source")).toBe("partner");
    expect(params.get("utm_content")).toBe("creative");
    expect(params.get("ref")).toBe("abc");
    expect(params.get("utm_medium")).toBe("referral");
    expect(params.get("utm_campaign")).toBe("sponsorship");
    expect(
      buildSponsorHref(result!, {
        ref: "flavors",
        utmSource: "gifs.so",
        placement: "grid",
      })
    ).toBe(result);
  });

  it("appends ?ref= via string shorthand or options without clobbering query/hash", () => {
    expect(buildSponsorHref("https://acme.dev/pricing?plan=pro#top", "flavors")).toBe(
      "https://acme.dev/pricing?plan=pro&ref=flavors#top"
    );
    expect(buildSponsorHref("https://acme.dev", { ref: "kitze" })).toBe(
      "https://acme.dev/?ref=kitze"
    );
    expect(buildSponsorHref("https://acme.dev/?ref=existing", "kitze")).toBe(
      "https://acme.dev/?ref=existing"
    );
  });

  it("accepts http and https by default and can enforce https only", () => {
    expect(buildSponsorHref("http://example.com/path", "site")).toBe(
      "http://example.com/path?ref=site"
    );
    expect(
      buildSponsorHref("http://example.com/path", {
        ref: "site",
        allowHttp: false,
      })
    ).toBeNull();
    expect(
      buildSponsorHref("https://example.com/path", {
        ref: "site",
        allowHttp: false,
      })
    ).toBe("https://example.com/path?ref=site");
  });

  it("rejects dangerous URL schemes, credentials, control characters, and malformed URLs", () => {
    const unsafe = [
      "javascript:alert(1)",
      "  JaVaScRiPt:alert(document.cookie)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "blob:https://example.com/uuid",
      "mailto:hello@example.com",
      "tel:+1234567890",
      "https://user:pass@example.com",
      "https://user@example.com",
      "https://example.com/\nfoo",
      "//evil.example.com/phish",
      "not a url",
      "",
      `https://example.com/${"a".repeat(2100)}`,
    ];

    for (const candidate of unsafe) {
      expect(isSafeSponsorUrl(candidate), candidate).toBe(false);
      expect(sanitizeSponsorUrl(candidate), candidate).toBeNull();
      expect(buildSponsorHref(candidate, "flavors"), candidate).toBeNull();
    }
  });

  it("handles safe root-relative paths only when allowRelative is enabled", () => {
    expect(buildSponsorHref("/advertise", "flavors")).toBeNull();
    expect(
      buildSponsorHref("/advertise", { ref: "flavors", allowRelative: true })
    ).toBe("/advertise");
    expect(
      buildSponsorHref("/advertise?slot=grid#pricing", { allowRelative: true })
    ).toBe("/advertise?slot=grid#pricing");
    expect(isInternalSponsorHref("/advertise")).toBe(true);
    expect(isInternalSponsorHref("https://example.com")).toBe(false);

    const unsafeRelative = [
      "//evil.com/advertise",
      "/../admin",
      "/./admin",
      "/%2e%2e/admin",
      "/%2fadmin",
      "/%5cadmin",
      "/advertise\\evil",
      "/advertise with spaces",
      "/advertise\r\nheader",
    ];
    for (const candidate of unsafeRelative) {
      expect(
        buildSponsorHref(candidate, { allowRelative: true }),
        candidate
      ).toBeNull();
      expect(isInternalSponsorHref(candidate), candidate).toBe(false);
    }
  });

  it("validates image/asset URLs safely and blocks CSRF query paths and unsafe schemes", () => {
    expect(isSafeAssetUrl("https://cdn.example.com/logo.webp")).toBe(true);
    expect(isSafeAssetUrl("http://localhost:3000/logo.png")).toBe(true);
    expect(isSafeAssetUrl("/logos/acme.svg")).toBe(true);
    expect(sanitizeAssetUrl("/logos/acme.svg", { allowRelative: false })).toBeNull();

    expect(isSafeAssetUrl("/logout?confirm=1")).toBe(false);
    expect(isSafeAssetUrl("/admin#action")).toBe(false);
    expect(isSafeAssetUrl("//cdn.evil.com/logo.png")).toBe(false);
    expect(isSafeAssetUrl("data:image/svg+xml,<svg onload=alert(1)>")).toBe(false);
    expect(isSafeAssetUrl("javascript:alert(1)")).toBe(false);
  });

  it("normalizes laravel-rust-sponsors SponsorView payloads and camelCase aliases", () => {
    const fromRust = resolveSponsor({
      id: "sp_123",
      name: "  Matte  ",
      tagline: "3D mockups and screen recordings",
      url: "https://matte.app",
      logo_url: "https://media.gifs.so/sponsors/matte.webp",
      badge: "Featured",
      placement: "spotlight",
      weight: 3,
      is_house: false,
    });

    expect(fromRust).toEqual({
      id: "sp_123",
      name: "Matte",
      tagline: "3D mockups and screen recordings",
      url: "https://matte.app",
      logoUrl: "https://media.gifs.so/sponsors/matte.webp",
      badge: "Featured",
      placement: "spotlight",
      weight: 3,
      isHouse: false,
      accent: null,
      accentFg: null,
    });

    const fromFrontend = resolveSponsor({
      id: "sp_456",
      name: "Postiz",
      description: "Agentic social scheduler",
      href: "https://postiz.com",
      imageUrl: "https://postiz.com/logo.png",
      accent: "#3b82f6",
      accentFg: "#ffffff",
      isHouse: true,
    });

    expect(fromFrontend).toEqual({
      id: "sp_456",
      name: "Postiz",
      tagline: "Agentic social scheduler",
      url: "https://postiz.com",
      logoUrl: "https://postiz.com/logo.png",
      badge: null,
      placement: null,
      weight: 1,
      isHouse: true,
      accent: "#3b82f6",
      accentFg: "#ffffff",
    });
  });
});
