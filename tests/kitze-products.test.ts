import { describe, expect, it } from "vitest";

import {
  getKitzeProducts,
  KITZE_PRODUCTS,
  mergeSponsorsWithKitzeProducts,
} from "../src/core.js";

describe("kitze-products catalog helpers", () => {
  it.each([
    "glink.so",
    "www.glink.so",
    "https://glink.so",
    "https://www.glink.so:8443/changelog",
    "https://user:pass@www.glink.so:443/path?a=1#top",
    "user:pass@glink.so:3000?foo=bar#hash",
    "glink.so?foo=bar",
    "glink.so#section",
    "//www.GLINK.SO:8080/page",
  ])("excludes matching domain when excludeDomain is %s", (excludeDomain) => {
    const products = getKitzeProducts({ excludeDomain });
    expect(products).toHaveLength(KITZE_PRODUCTS.length - 1);
    expect(products.some((p) => p.id === "kitze-glink")).toBe(false);
  });

  it("appends validated refTag via buildSponsorHref and drops invalid refTag values", () => {
    const valid = getKitzeProducts({ refTag: "sotto.app_v1-beta" });
    expect(valid[0]?.url).toBe("https://tinkerer.club/?ref=sotto.app_v1-beta");

    for (const invalidRef of [
      "foo&bar=baz",
      "foo?x=1",
      "../evil",
      "bad space",
      "<script>",
      "a".repeat(65),
    ]) {
      const products = getKitzeProducts({ refTag: invalidRef });
      expect(products[0]?.url, `should ignore invalid refTag ${invalidRef}`).toBe(
        "https://tinkerer.club",
      );
    }
  });

  it("merges paid sponsors with house Kitze products cleanly", () => {
    const merged = mergeSponsorsWithKitzeProducts(
      [
        {
          id: "paid-1",
          name: "Paid",
          tagline: "Paid sponsor",
          url: "https://paid.example",
        },
      ],
      { excludeDomain: "https://user@glink.so:443?x=1", refTag: "glink" },
    );
    expect(merged[0]?.id).toBe("paid-1");
    expect(merged.some((s) => s.id === "kitze-glink")).toBe(false);
    expect(merged[1]?.url).toContain("?ref=glink");
  });

  it.each([
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    0,
    -3,
    0.5,
    2.9,
  ])(
    "terminates and preserves every original sponsor once when everyN is %s",
    (everyN) => {
      const paid = [
        { id: "p1", name: "Paid 1", url: "https://p1.example" },
        { id: "p2", name: "Paid 2", url: "https://p2.example" },
        { id: "p3", name: "Paid 3", url: "https://p3.example" },
      ];
      const merged = mergeSponsorsWithKitzeProducts(paid, { everyN });
      const paidIds = merged.filter((s) => s.id.startsWith("p")).map((s) => s.id);
      expect(paidIds).toEqual(["p1", "p2", "p3"]);
      expect(merged.length).toBe(paid.length + KITZE_PRODUCTS.length);
    }
  );
});
