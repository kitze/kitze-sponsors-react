import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SPONSOR_LINK_REL } from "../src/core.js";
import { SpotlightPill } from "../src/react.js";
import type { SponsorLinkComponentProps } from "../src/react.js";

function CustomLink({ href, children, ...rest }: SponsorLinkComponentProps) {
  return (
    <a data-custom-link="true" href={href} {...rest}>
      {children}
    </a>
  );
}

describe("<SpotlightPill />", () => {
  it("renders a quiet spotlight pill with tinted initial, optional label/badge, and click callback", () => {
    const onSponsorClick = vi.fn();

    render(
      <SpotlightPill
        sponsor={{
          id: "spot_1",
          name: "ScreenshotOne",
          url: "https://screenshotone.com",
          accent: "#22d3ee",
          badge: "API",
        }}
        label="Sponsor"
        refTag="flavors"
        onSponsorClick={onSponsorClick}
      />
    );

    const link = screen.getByRole("link", {
      name: "ScreenshotOne (sponsored)",
    });
    expect(link).toHaveAttribute(
      "href",
      "https://screenshotone.com/?ref=flavors"
    );
    expect(link).toHaveAttribute("rel", SPONSOR_LINK_REL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByText("S")).toBeInTheDocument();
    expect(screen.getByText("Sponsor")).toBeInTheDocument();
    expect(screen.getByText("ScreenshotOne")).toBeInTheDocument();
    expect(screen.getByText("API")).toBeInTheDocument();

    fireEvent.click(link);
    expect(onSponsorClick).toHaveBeenCalledTimes(1);
    expect(onSponsorClick.mock.calls[0]?.[0]?.name).toBe("ScreenshotOne");
  });

  it("renders logo image and hides badge when showBadge is false", () => {
    render(
      <SpotlightPill
        sponsor={{
          id: "spot_2",
          name: "Matte",
          url: "https://matte.app",
          logo_url: "https://matte.app/logo.png",
          badge: "Pro",
        }}
        showBadge={false}
        appearance="light"
      />
    );

    const link = screen.getByRole("link", { name: "Matte (sponsored)" });
    expect(link).toHaveClass("ksr-spotlight-pill--light");
    expect(link.querySelector("img")).toHaveAttribute(
      "src",
      "https://matte.app/logo.png"
    );
    expect(screen.queryByText("Pro")).toBeNull();
  });

  it("renders non-interactive preview mode and fails closed on unsafe URLs", () => {
    const { container, rerender } = render(
      <SpotlightPill
        preview
        sponsor={{
          id: "spot_prev",
          name: "Acme",
          url: "https://acme.dev",
        }}
      />
    );

    expect(screen.queryByRole("link")).toBeNull();
    expect(
      container.querySelector('[data-sponsor-preview="true"]')
    ).toHaveAttribute("aria-hidden", "true");

    rerender(
      <SpotlightPill
        sponsor={{
          id: "spot_xss",
          name: "Blocked",
          url: "javascript:alert(1)",
        }}
      />
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Blocked")).toBeInTheDocument();
  });

  it("uses LinkComponent for internal house spotlight links", () => {
    render(
      <SpotlightPill
        sponsor={{
          id: "house_spot",
          name: "Advertise here",
          url: "/advertise",
          is_house: true,
        }}
        LinkComponent={CustomLink}
      />
    );

    const link = screen.getByRole("link", {
      name: "Advertise here (sponsored)",
    });
    expect(link).toHaveAttribute("data-custom-link", "true");
    expect(link).toHaveAttribute("href", "/advertise");
  });

  it("derives valid solid icon and badge colors for gradient accents and blocks CSS injection", () => {
    const { container, rerender } = render(
      <SpotlightPill
        sponsor={{
          id: "spot_grad",
          name: "GradientCo",
          url: "https://gradient.example",
          accent: "linear-gradient(135deg, #f97316, #ec4899)",
          badge: "Pro",
        }}
      />
    );

    const icon = container.querySelector(
      ".ksr-spotlight-pill__icon"
    ) as HTMLElement;
    const badge = container.querySelector(
      ".ksr-spotlight-pill__badge"
    ) as HTMLElement;

    expect(icon).not.toBeNull();
    expect(badge).not.toBeNull();
    expect(icon.style.color).not.toContain("gradient(");
    expect(icon.style.backgroundColor).not.toContain("gradient(");
    expect(badge.style.color).not.toContain("gradient(");
    expect(badge.style.backgroundColor).not.toContain("gradient(");
    expect(icon.style.color).toBe("rgb(249, 115, 22)");
    expect(badge.style.color).toBe("rgb(249, 115, 22)");

    rerender(
      <SpotlightPill
        sponsor={{
          id: "spot_inject",
          name: "InjectCo",
          url: "https://inject.example",
          accent: "red; background-image: url(https://evil.example/x)",
          badge: "Ad",
        }}
      />
    );
    const sanitizedIcon = container.querySelector(
      ".ksr-spotlight-pill__icon"
    ) as HTMLElement;
    expect(sanitizedIcon.style.color).toBe("rgb(255, 209, 46)");
  });
});
