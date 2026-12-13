import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SponsorPreviewCard } from "../src/react.js";

describe("<SponsorPreviewCard />", () => {
  it("renders grid live preview with placeholder defaults when fields are blank", () => {
    const { container } = render(
      <SponsorPreviewCard
        sponsor={{ name: "   ", tagline: "", accent: "#ffd12e" }}
        placement="grid"
        showContrast
      />
    );

    expect(screen.getByText("Preview")).toBeInTheDocument();
    expect(screen.getByText("Your product")).toBeInTheDocument();
    expect(
      screen.getByText("One line about what your product does")
    ).toBeInTheDocument();
    expect(screen.getByText(/AAA/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    expect(
      container.querySelector('[data-sponsor-preview-card="grid"]')
    ).toBeInTheDocument();
  });

  it("renders spotlight live preview and reflects live draft values", () => {
    const { container } = render(
      <SponsorPreviewCard
        sponsor={{
          name: "Shipper",
          tagline: "Changelog and roadmap",
          accent: "#3b82f6",
        }}
        placement="spotlight"
        badge="New"
        caption="Header placement preview"
      />
    );

    expect(
      container.querySelector('[data-sponsor-preview-card="spotlight"]')
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-sponsor-spotlight="true"]')
    ).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Shipper")).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText("Header placement preview")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("supports hiding header label and caption", () => {
    render(
      <SponsorPreviewCard
        sponsor={{ name: "Kanso", description: "Keyboard-first workspace" }}
        placement="rail"
        label={null}
        caption={null}
      />
    );

    expect(screen.queryByText("Preview")).toBeNull();
    expect(screen.getByText("Kanso")).toBeInTheDocument();
    expect(screen.getByText("Keyboard-first workspace")).toBeInTheDocument();
  });

  it("matches canonical alias resolution when canonical fields are empty or whitespace", () => {
    const { container } = render(
      <SponsorPreviewCard
        sponsor={{
          name: "AliasCo",
          tagline: "",
          description: "Fallback description from alias",
          accent: "#111827",
          accentFg: "   ",
          accent_fg: "#facc15",
        }}
        placement="grid"
      />
    );

    expect(
      screen.getByText("Fallback description from alias")
    ).toBeInTheDocument();
    const slot = container.querySelector(
      '[data-sponsor-slot="booked"]'
    ) as HTMLElement;
    expect(slot).toHaveStyle({ color: "rgb(250, 204, 21)" });
  });
});
