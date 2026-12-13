import { buildSponsorHref } from "./link.js";
import type { Sponsor } from "./types.js";

export interface KitzeProduct {
  id: string;
  name: string;
  tagline: string;
  url: string;
  logoUrl: string;
  domain: string;
}

/**
 * Canonical catalog of Kitze's products for cross-app promotion across rails, grids,
 * and sponsor modals (Tinkerer Club, Sotto, Zero To Shipped, Glink, Supermac, Sizzy,
 * DMX, JustWrite, Kanso, HealthMaxx, Flavors, GIFs.so, pwn.watch, Passlock, Tubely,
 * Artisto, EveryIcon).
 */
export const KITZE_PRODUCTS: readonly KitzeProduct[] = [
  {
    id: "kitze-tinkerer-club",
    name: "Tinkerer Club",
    tagline: "Private community for builders, self-hosters & AI tinkerers.",
    url: "https://tinkerer.club",
    logoUrl: "https://www.kitze.io/images/projects/tinkerer-icon.png",
    domain: "tinkerer.club",
  },
  {
    id: "kitze-sotto",
    name: "Sotto",
    tagline: "Local AI voice-to-text for macOS. One-time purchase.",
    url: "https://sotto.to",
    logoUrl: "https://www.kitze.io/images/projects/sotto-icon.png",
    domain: "sotto.to",
  },
  {
    id: "kitze-zero-to-shipped",
    name: "Zero To Shipped",
    tagline: "Full-stack SaaS boilerplate with auth, billing & AI already wired.",
    url: "https://zerotoshipped.com",
    logoUrl: "https://www.kitze.io/images/projects/zero-to-shipped-icon.png",
    domain: "zerotoshipped.com",
  },
  {
    id: "kitze-glink",
    name: "Glink",
    tagline: "Smart links, portfolio pages & project hubs for indie makers.",
    url: "https://glink.so",
    logoUrl: "https://www.kitze.io/images/projects/glink.png",
    domain: "glink.so",
  },
  {
    id: "kitze-supermac",
    name: "Supermac",
    tagline: "A macOS command center for everyday workflows.",
    url: "https://supermac.io",
    logoUrl: "https://www.kitze.io/images/projects/supermac-icon.png",
    domain: "supermac.io",
  },
  {
    id: "kitze-sizzy",
    name: "Sizzy",
    tagline: "The browser for web developers. Preview every viewport at once.",
    url: "https://sizzy.co",
    logoUrl: "https://www.kitze.io/images/projects/sizzy-icon.png",
    domain: "sizzy.co",
  },
  {
    id: "kitze-dmx",
    name: "DMX",
    tagline: "A focused desktop client for X without the doomscroll.",
    url: "https://dmx.to",
    logoUrl: "https://www.kitze.io/images/projects/dmx.png",
    domain: "dmx.to",
  },
  {
    id: "kitze-justwrite",
    name: "JustWrite",
    tagline: "Distraction-free kiosk-mode writing app until you hit your goal.",
    url: "https://justwrite.ink",
    logoUrl: "https://www.kitze.io/images/projects/justwrite.png",
    domain: "justwrite.ink",
  },
  {
    id: "kitze-kanso",
    name: "Kanso",
    tagline: "Offline-first todos, habits, routines & planner with REST + MCP.",
    url: "https://kanso.so",
    logoUrl: "https://www.kitze.io/images/projects/kanso.png",
    domain: "kanso.so",
  },
  {
    id: "kitze-healthmaxx",
    name: "HealthMaxx",
    tagline: "All your health data, labs, sleep & wearables in one private dashboard.",
    url: "https://healthmaxx.app",
    logoUrl: "https://www.kitze.io/images/projects/healthmaxx.png",
    domain: "healthmaxx.app",
  },
  {
    id: "kitze-flavors",
    name: "Flavors",
    tagline: "Copy-pasteable design flavors & UI systems for AI agents.",
    url: "https://flavors.design",
    logoUrl: "https://www.kitze.io/images/projects/flavors.svg",
    domain: "flavors.design",
  },
  {
    id: "kitze-gifs",
    name: "GIFs.so",
    tagline: "Search, copy & download reaction GIFs + developer API.",
    url: "https://gifs.so",
    logoUrl: "https://www.kitze.io/images/projects/gifs.png",
    domain: "gifs.so",
  },
  {
    id: "kitze-pwn-watch",
    name: "pwn.watch",
    tagline: "Live security incidents: CVEs, patch status & advisories.",
    url: "https://pwn.watch",
    logoUrl: "https://www.kitze.io/images/projects/pwn-watch.svg",
    domain: "pwn.watch",
  },
  {
    id: "kitze-passlock",
    name: "Passlock",
    tagline: "Password manager with time delays & accountability gates.",
    url: "https://passlock.to",
    logoUrl: "https://www.kitze.io/images/projects/passlock.png",
    domain: "passlock.to",
  },
  {
    id: "kitze-tubely",
    name: "Tubely",
    tagline: "Native Mac app for YouTube — switch channels with Cmd+1-9.",
    url: "https://tubely.cc",
    logoUrl: "https://www.kitze.io/images/projects/tubely.png",
    domain: "tubely.cc",
  },
  {
    id: "kitze-artisto",
    name: "Artisto",
    tagline: "AI creative studio for artwork, variations & visual assets.",
    url: "https://artisto.so",
    logoUrl: "https://www.kitze.io/images/projects/artisto.png",
    domain: "artisto.so",
  },
  {
    id: "kitze-everyicon",
    name: "EveryIcon",
    tagline: "Draw any shape to find 69,000+ free SVG icons across 21 libraries.",
    url: "https://everyicon.dev",
    logoUrl: "https://everyicon.dev/icon-512.png",
    domain: "everyicon.dev",
  },
];

const SAFE_REF_TAG_RE = /^[A-Za-z0-9._-]{1,64}$/;

export function normalizeHost(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith("//")
      ? `https:${trimmed}`
      : `https://${trimmed}`;

  try {
    const parsed = new URL(withScheme);
    return parsed.hostname
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/\.+$/, "");
  } catch {
    return trimmed
      .toLowerCase()
      .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
      .replace(/[/?#].*$/, "")
      .replace(/^.*@/, "")
      .replace(/:\d+$/, "")
      .replace(/^www\./, "")
      .replace(/\.+$/, "");
  }
}

export function normalizeRefTag(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!SAFE_REF_TAG_RE.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export function getKitzeProducts(options?: {
  excludeDomain?: string;
  refTag?: string;
}): Sponsor[] {
  const skip = normalizeHost(options?.excludeDomain);
  const refTag = normalizeRefTag(options?.refTag);
  return KITZE_PRODUCTS.filter((p) => !skip || p.domain !== skip).map((p) => ({
    id: p.id,
    name: p.name,
    tagline: p.tagline,
    url: refTag ? (buildSponsorHref(p.url, { ref: refTag }) ?? p.url) : p.url,
    logoUrl: p.logoUrl,
    badge: "Kitze",
    isHouse: true,
  }));
}

export function mergeSponsorsWithKitzeProducts(
  sponsors: readonly Sponsor[],
  options?: { excludeDomain?: string; refTag?: string; everyN?: number }
): Sponsor[] {
  const products = getKitzeProducts(options);
  const seen = new Set(sponsors.map((s) => s.id));
  const extra = products.filter((p) => !seen.has(p.id));
  const requestedStride = options?.everyN ?? 2;
  const stride = Number.isFinite(requestedStride)
    ? Math.max(1, Math.floor(requestedStride))
    : 2;
  const out: Sponsor[] = [];
  let pi = 0;
  let hi = 0;
  while (pi < sponsors.length || hi < extra.length) {
    for (let k = 0; k < stride && pi < sponsors.length; k++) {
      out.push(sponsors[pi++]!);
    }
    if (hi < extra.length) {
      out.push(extra[hi++]!);
    }
  }
  return out;
}
