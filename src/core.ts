export {
  getSponsorLogoUrl,
  getSponsorTagline,
  getSponsorUrl,
  isHouseSponsor,
  resolveSponsor,
  type ActiveSponsorsPayload,
  type PublicSiteSponsorsPayload,
  type ResolvedSponsor,
  type SiteCheckoutResponse,
  type SiteSponsorInfo,
  type SiteSponsorPlan,
  type Sponsor,
  type SponsorCreativeInput,
  type SponsorDuration,
  type SponsorInterval,
  type SponsorPlacement,
  type SponsorSetupState,
  type SponsorStatus,
  type SponsorTheme,
} from "./core/types.js";

export {
  buildSponsorHref,
  isInternalSponsorHref,
  isSafeAssetUrl,
  isSafeRootRelativePath,
  isSafeSponsorUrl,
  MAX_SPONSOR_URL_LENGTH,
  sanitizeAssetUrl,
  sanitizeSponsorUrl,
  SPONSOR_LINK_REL,
  type BuildSponsorHrefOptions,
  type SponsorUrlValidationOptions,
} from "./core/link.js";

export {
  accentTint,
  buildSponsorAccentStyle,
  contrastRatio,
  DEFAULT_DARK_FOREGROUND,
  DEFAULT_LIGHT_FOREGROUND,
  DEFAULT_SPONSOR_ACCENT,
  hexToRgb,
  meetsContrastAA,
  normalizeHex,
  pickReadableForeground,
  relativeLuminance,
  SPONSOR_ACCENT_PRESETS,
  type PickReadableForegroundOptions,
  type RgbColor,
  type SponsorAccentStyle,
  type SponsorAccentStyleOptions,
} from "./core/accent.js";

export {
  getDeterministicStartIndex,
  getNextRotationIndex,
  getRotationIndex,
  selectRotatedSponsors,
  type SelectRotatedSponsorsOptions,
} from "./core/rotation.js";

export {
  getKitzeProducts,
  KITZE_PRODUCTS,
  mergeSponsorsWithKitzeProducts,
  type KitzeProduct,
} from "./core/kitze-products.js";

export { DEFAULT_CREATOR_AVATAR_URL } from "./core/creator-avatar.js";
