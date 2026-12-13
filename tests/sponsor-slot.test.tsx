import type { MouseEvent } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SPONSOR_LINK_REL } from "../src/core.js";
import { SponsorSlot } from "../src/react.js";
import type { SponsorLinkComponentProps } from "../src/react.js";

function CustomRouterLink({
  href,
  children,
  ...rest
}: SponsorLinkComponentProps) {
  return (
    <a data-custom-router-link="true" href={href} {...rest}>
      {children}
    </a>
  );
}

describe("<SponsorSlot />", () => {
  it("renders a booked sponsor with auto-contrasted accent, stamp, logo, and safe attributed link", () => {
    const onSponsorClick = vi.fn();

    render(
      <SponsorSlot
        sponsor={{
          id: "sp_1",
          name: "Matte",
          tagline: "3D mockups and screen recordings",
          url: "https://matte.app/pricing",
          logo_url: "https://media.gifs.so/sponsors/matte.webp",
          badge: "New",
          accent: "#ffd12e",
        }}
        refTag="flavors"
        onSponsorClick={onSponsorClick}
      />
    );

    const link = screen.getByRole("link", { name: "Matte — Advertisement" });
    expect(link).toHaveAttribute("href", "https://matte.app/pricing?ref=flavors");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", SPONSOR_LINK_REL);
    expect(link).toHaveStyle({ background: "#ffd12e", color: "rgb(10, 10, 10)" });
    expect(screen.getByText("Advertisement")).toBeInTheDocument();
    expect(screen.getByText("Ad")).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText("Matte")).toBeInTheDocument();
    expect(
      screen.getByText("3D mockups and screen recordings")
    ).toBeInTheDocument();
    expect(screen.getByText("Visit")).toBeInTheDocument();

    const img = link.querySelector("img");
    expect(img).toHaveAttribute(
      "src",
      "https://media.gifs.so/sponsors/matte.webp"
    );

    fireEvent.click(link);
    expect(onSponsorClick).toHaveBeenCalledTimes(1);
    expect(onSponsorClick.mock.calls[0]?.[0]?.id).toBe("sp_1");
  });

  it("falls back to icon when logo fails to load or uses an unsafe URL", () => {
    const { rerender } = render(
      <SponsorSlot
        sponsor={{
          id: "sp_2",
          name: "BrokenLogo",
          tagline: "Testing fallback",
          url: "https://example.com",
          logo_url: "https://example.com/missing.png",
        }}
      />
    );

    const img = document.querySelector("img");
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(document.querySelector("img")).toBeNull();

    rerender(
      <SponsorSlot
        sponsor={{
          id: "sp_3",
          name: "UnsafeLogo",
          tagline: "Rejects data URLs",
          url: "https://example.com",
          logo_url: "data:image/svg+xml,<svg onload=alert(1)>",
        }}
      />
    );
    expect(document.querySelector("img")).toBeNull();
  });

  it("fails closed to a non-link element when sponsor URL is unsafe", () => {
    const { container } = render(
      <SponsorSlot
        sponsor={{
          id: "sp_xss",
          name: "Evil Corp",
          tagline: "Should never render an anchor",
          url: "javascript:alert(1)",
        }}
      />
    );

    expect(screen.queryByRole("link")).toBeNull();
    expect(
      container.querySelector('[data-sponsor-slot="booked"]')
    ).toBeInTheDocument();
    expect(screen.getByText("Evil Corp")).toBeInTheDocument();
  });

  it("renders non-interactive live-preview mode without links", () => {
    const { container } = render(
      <SponsorSlot
        preview
        sponsor={{
          id: "preview",
          name: "Postiz",
          tagline: "Social scheduler",
          href: "https://postiz.com",
          accent: "#6d28d9",
        }}
      />
    );

    expect(screen.queryByRole("link")).toBeNull();
    const previewEl = container.querySelector('[data-sponsor-preview="true"]');
    expect(previewEl).toHaveAttribute("aria-hidden", "true");
    expect(previewEl).toHaveStyle({
      background: "#6d28d9",
      color: "rgb(255, 255, 255)",
    });
  });

  it("renders open 'Your product here' slot with custom LinkComponent for internal advertiseHref", () => {
    const onAdvertiseClick = vi.fn((event: MouseEvent<HTMLElement>) => {
      event.preventDefault();
    });

    render(
      <SponsorSlot
        sponsor={null}
        slotIndex={0}
        advertiseHref="/advertise"
        LinkComponent={CustomRouterLink}
        onAdvertiseClick={onAdvertiseClick}
      />
    );

    const link = screen.getByRole("link", { name: "Sponsor this site" });
    expect(link).toHaveAttribute("data-custom-router-link", "true");
    expect(link).toHaveAttribute("href", "/advertise");
    expect(link).not.toHaveAttribute("target");
    expect(screen.getByText("Sponsor slot 01 · open")).toBeInTheDocument();
    expect(screen.getByText("Your product here")).toBeInTheDocument();
    expect(screen.getByText("Ad")).toBeInTheDocument();

    fireEvent.click(link);
    expect(onAdvertiseClick).toHaveBeenCalledTimes(1);
  });

  it("renders open slot as external anchor, button when only onAdvertiseClick is passed, or safe fallback", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <SponsorSlot
        sponsor={null}
        advertiseHref="https://kitze.io/sponsors"
        refTag="flavors"
      />
    );

    const extLink = screen.getByRole("link", { name: "Sponsor this site" });
    expect(extLink).toHaveAttribute(
      "href",
      "https://kitze.io/sponsors?ref=flavors"
    );
    expect(extLink).toHaveAttribute("target", "_blank");
    expect(extLink).toHaveAttribute("rel", "noopener noreferrer");

    rerender(<SponsorSlot sponsor={null} onAdvertiseClick={onClick} />);
    const button = screen.getByRole("button", { name: "Sponsor this site" });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <SponsorSlot sponsor={null} advertiseHref="javascript:alert(1)" />
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("renders internal house sponsor links through LinkComponent", () => {
    render(
      <SponsorSlot
        sponsor={{
          id: "house_1",
          name: "Sponsor Flavors",
          tagline: "Book a slot directly",
          url: "/advertise",
          is_house: true,
        }}
        LinkComponent={CustomRouterLink}
      />
    );

    const link = screen.getByRole("link", {
      name: "Sponsor Flavors — Advertisement",
    });
    expect(link).toHaveAttribute("data-custom-router-link", "true");
    expect(link).toHaveAttribute("href", "/advertise");
    expect(link).not.toHaveAttribute("target");
  });

  it("composes stripe and gradient layers on open slots and uses a solid footer text color", () => {
    const gradient = "linear-gradient(135deg, #1d4ed8, #7c3aed)";
    const { container } = render(
      <SponsorSlot
        sponsor={null}
        openAccent={gradient}
        advertiseHref="/advertise"
      />
    );

    const card = container.querySelector(
      '[data-sponsor-slot="open"]'
    ) as HTMLElement;
    const cta = container.querySelector(".ksr-slot__cta") as HTMLElement;

    expect(card).not.toBeNull();
    expect(cta).not.toBeNull();
    expect(card.style.backgroundImage).toContain("repeating-linear-gradient(");
    expect(card.style.backgroundImage).toContain(gradient);
    expect(cta.style.color).not.toContain("gradient(");
    expect(cta.style.color).toBe("rgb(10, 10, 10)");
  });
});
