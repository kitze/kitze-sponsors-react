import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { KitzeDownloadDialog } from "../src/react/download-dialog.js";

describe("KitzeDownloadDialog", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the download CTA visible during countdown and unlocks it at 0", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();

    render(
      <KitzeDownloadDialog
        open
        onClose={onClose}
        appName="Spellbook"
        platformLabel="macOS"
        version="v1.0.6"
        downloadUrl="https://releaseflow.net/kitze/spellbook"
        countdownSeconds={3}
        excludeDomain="spellbook.to"
        refTag="spellbook"
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Download Spellbook")).toBeInTheDocument();
    expect(screen.getByText("macOS · v1.0.6")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Download in 3s/i })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    const link = screen.getByRole("link", { name: /Download now/i });
    expect(link).toHaveAttribute("href", "https://releaseflow.net/kitze/spellbook");
  });

  it("renders curated active Kitze products with icons and excludes deprecated apps", () => {
    render(
      <KitzeDownloadDialog
        open
        onClose={() => {}}
        appName="Spellbook"
        downloadUrl="https://releaseflow.net/kitze/spellbook"
        countdownSeconds={0}
        excludeDomain="gifs.so"
        refTag="spellbook"
      />
    );

    expect(screen.getByText("Tinkerer Club")).toBeInTheDocument();
    expect(screen.getByText("Sotto")).toBeInTheDocument();
    expect(screen.getByText("Supermac")).toBeInTheDocument();
    expect(screen.queryByText("GIFs.so")).not.toBeInTheDocument();

    // Deprecated / removed products must never appear
    for (const forbidden of ["Benji", "kitze.io", "Popcorner", "Mindy", "Labz"]) {
      expect(screen.queryByText(forbidden)).not.toBeInTheDocument();
    }

    // Icons rendered for products
    const imgs = document.querySelectorAll("img");
    expect(imgs.length).toBeGreaterThan(10);

    // Outbound links carry ref tag
    const sottoLink = screen.getByText("Sotto").closest("a");
    expect(sottoLink?.getAttribute("href")).toContain("ref=spellbook");
  });

  it("closes on Escape key and close button click", () => {
    const onClose = vi.fn();
    render(
      <KitzeDownloadDialog
        open
        onClose={onClose}
        appName="Spellbook"
        downloadUrl="https://releaseflow.net/kitze/spellbook"
        countdownSeconds={0}
      />
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Close download dialog" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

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
    "glink.so.",
  ])(
    "uses canonical host normalization to exclude matching product for %s",
    (excludeDomain) => {
      render(
        <KitzeDownloadDialog
          open
          onClose={() => {}}
          appName="Glink"
          downloadUrl="https://releaseflow.net/kitze/glink"
          countdownSeconds={0}
          excludeDomain={excludeDomain}
        />
      );
      expect(screen.queryByText("Glink")).not.toBeInTheDocument();
    }
  );

  it("handles non-finite countdownSeconds safely and does not reset countdown on theme changes", () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <KitzeDownloadDialog
        open
        onClose={() => {}}
        appName="Spellbook"
        downloadUrl="https://releaseflow.net/kitze/spellbook"
        countdownSeconds={Number.NaN}
        theme="light"
      />
    );

    expect(screen.getByRole("button", { name: /Download in 5s/i })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByRole("button", { name: /Download in 3s/i })).toBeDisabled();

    // Changing theme halfway through must NOT reset the countdown
    rerender(
      <KitzeDownloadDialog
        open
        onClose={() => {}}
        appName="Spellbook"
        downloadUrl="https://releaseflow.net/kitze/spellbook"
        countdownSeconds={Number.NaN}
        theme="dark"
      />
    );
    expect(screen.getByRole("button", { name: /Download in 3s/i })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByRole("link", { name: /Download now/i })).toBeInTheDocument();

    // Infinity also falls back to finite 5s
    rerender(
      <KitzeDownloadDialog
        open
        onClose={() => {}}
        appName="Spellbook"
        downloadUrl="https://releaseflow.net/kitze/spellbook"
        countdownSeconds={Number.POSITIVE_INFINITY}
        theme="dark"
      />
    );
    expect(screen.getByRole("link", { name: /Download now/i })).toBeInTheDocument();
  });

  it("recovers failed product logos and creator avatar when their URLs change", () => {
    const productA = {
      id: "custom-1",
      name: "CustomApp",
      tagline: "Cool app",
      url: "https://custom.example",
      logoUrl: "https://custom.example/broken.png",
      domain: "custom.example",
    };

    const { rerender } = render(
      <KitzeDownloadDialog
        open
        onClose={() => {}}
        appName="Spellbook"
        downloadUrl="https://releaseflow.net/kitze/spellbook"
        countdownSeconds={0}
        creatorAvatarUrl="https://custom.example/broken-avatar.png"
        products={[productA]}
      />
    );

    const avatarImg = screen.getByAltText("Kitze");
    const productImg = document.querySelector(
      'img[src="https://custom.example/broken.png"]'
    ) as HTMLImageElement;
    expect(productImg).not.toBeNull();

    fireEvent.error(avatarImg);
    fireEvent.error(productImg);
    expect(screen.queryByAltText("Kitze")).toBeNull();
    expect(
      document.querySelector('img[src="https://custom.example/broken.png"]')
    ).toBeNull();

    // Rerender with fixed URLs under the same product key
    rerender(
      <KitzeDownloadDialog
        open
        onClose={() => {}}
        appName="Spellbook"
        downloadUrl="https://releaseflow.net/kitze/spellbook"
        countdownSeconds={0}
        creatorAvatarUrl="https://custom.example/fixed-avatar.png"
        products={[{ ...productA, logoUrl: "https://custom.example/fixed.png" }]}
      />
    );

    expect(screen.getByAltText("Kitze")).toHaveAttribute(
      "src",
      "https://custom.example/fixed-avatar.png"
    );
    expect(
      document.querySelector('img[src="https://custom.example/fixed.png"]')
    ).not.toBeNull();
  });

  it("fails closed on unsafe downloadUrl and unsafe custom product URLs", () => {
    render(
      <KitzeDownloadDialog
        open
        onClose={() => {}}
        appName="Spellbook"
        downloadUrl="javascript:alert(1)"
        countdownSeconds={0}
        products={[
          {
            id: "evil-prod",
            name: "EvilProduct",
            tagline: "Should not link",
            url: "javascript:alert(2)",
            logoUrl: "data:image/svg+xml,<svg onload=alert(3)>",
            domain: "evil.example",
          },
        ]}
      />
    );

    expect(screen.queryByRole("link", { name: /Download now/i })).toBeNull();
    expect(
      screen.getByRole("button", { name: /Download unavailable/i })
    ).toBeDisabled();
    expect(screen.getByText("EvilProduct").closest("a")).toBeNull();
    expect(document.querySelector('img[src^="data:image/svg"]')).toBeNull();
  });

  it("locks body scroll, moves focus inside dialog, traps Tab, and restores focus on close", () => {
    const { rerender } = render(
      <div>
        <button type="button">Open Download</button>
        <KitzeDownloadDialog
          open={false}
          onClose={() => {}}
          appName="Spellbook"
          downloadUrl="https://releaseflow.net/kitze/spellbook"
          countdownSeconds={0}
          products={[]}
        />
      </div>
    );

    const trigger = screen.getByRole("button", { name: "Open Download" });
    trigger.focus();

    rerender(
      <div>
        <button type="button">Open Download</button>
        <KitzeDownloadDialog
          open
          onClose={() => {}}
          appName="Spellbook"
          downloadUrl="https://releaseflow.net/kitze/spellbook"
          countdownSeconds={0}
          products={[]}
        />
      </div>
    );

    const dialog = screen.getByRole("dialog");
    expect(document.body.style.overflow).toBe("hidden");
    expect(dialog.contains(document.activeElement)).toBe(true);

    const downloadLink = screen.getByRole("link", { name: /Download now/i });
    const closeBtn = screen.getByRole("button", { name: "Close download dialog" });
    closeBtn.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(downloadLink);

    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(closeBtn);

    rerender(
      <div>
        <button type="button">Open Download</button>
        <KitzeDownloadDialog
          open={false}
          onClose={() => {}}
          appName="Spellbook"
          downloadUrl="https://releaseflow.net/kitze/spellbook"
          countdownSeconds={0}
          products={[]}
        />
      </div>
    );

    expect(document.body.style.overflow).toBe("");
    expect(document.activeElement).toBe(trigger);
  });
});
