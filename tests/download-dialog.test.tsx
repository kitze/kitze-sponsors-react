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
});
