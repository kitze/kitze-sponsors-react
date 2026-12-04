import type { MouseEvent } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SponsorRail } from "../src/react.js";
import type { Sponsor, SponsorLinkComponentProps } from "../src/react.js";

const SPONSORS: Sponsor[] = [
  {
    id: "sp_1",
    name: "Matte",
    tagline: "3D mockups",
    url: "https://matte.app",
    accent: "#ffd12e",
  },
  {
    id: "sp_2",
    name: "Postiz",
    tagline: "Social scheduler",
    url: "https://postiz.com",
    accent: "#3b82f6",
  },
  {
    id: "sp_3",
    name: "ScreenshotOne",
    tagline: "Screenshot API",
    url: "https://screenshotone.com",
    accent: "#22d3ee",
  },
];

function CustomLink({ href, children, ...rest }: SponsorLinkComponentProps) {
  return (
    <a data-router="custom" href={href} {...rest}>
      {children}
    </a>
  );
}

describe("<SponsorRail />", () => {
  it("renders vertical and horizontal rails with offset, maxSlots, and open-slot CTA", () => {
    const onAdvertiseClick = vi.fn((event: MouseEvent<HTMLElement>) => {
      event.preventDefault();
    });
    const { rerender } = render(
      <SponsorRail
        sponsors={SPONSORS.slice(0, 2)}
        orientation="vertical"
        maxSlots={3}
        refTag="gifs"
        advertiseHref="/advertise"
        LinkComponent={CustomLink}
        onAdvertiseClick={onAdvertiseClick}
      />
    );

    const rail = screen.getByRole("complementary", { name: "Sponsors" });
    expect(rail).toHaveAttribute("data-sponsor-rail", "vertical");
    expect(screen.getByText("Matte")).toBeInTheDocument();
    expect(screen.getByText("Postiz")).toBeInTheDocument();

    const advertiseLink = screen.getByRole("link", {
      name: "Sponsor this site",
    });
    expect(advertiseLink).toHaveAttribute("data-router", "custom");
    expect(advertiseLink).toHaveAttribute("href", "/advertise");
    fireEvent.click(advertiseLink);
    expect(onAdvertiseClick).toHaveBeenCalledTimes(1);

    rerender(
      <SponsorRail
        sponsors={SPONSORS}
        orientation="horizontal"
        offset={1}
        maxSlots={2}
      />
    );

    const hRail = screen.getByRole("complementary", { name: "Sponsors" });
    expect(hRail).toHaveAttribute("data-sponsor-rail", "horizontal");
    expect(screen.queryByText("Matte")).toBeNull();
    expect(screen.getByText("Postiz")).toBeInTheDocument();
    expect(screen.getByText("ScreenshotOne")).toBeInTheDocument();
  });

  it("fills remaining slots with open-slot CTAs when fillEmptySlots is enabled", () => {
    render(
      <SponsorRail
        sponsors={[SPONSORS[0]!]}
        maxSlots={3}
        fillEmptySlots
        advertiseHref="/advertise"
      />
    );

    expect(screen.getByText("Matte")).toBeInTheDocument();
    expect(screen.getAllByText("Your product here")).toHaveLength(2);
  });

  it("supports sparse sponsor arrays with null entries and custom renderers", () => {
    render(
      <SponsorRail
        sponsors={[SPONSORS[0]!, null]}
        showOpenSlot
        renderSponsor={(sponsor) => <div>Custom: {sponsor.name}</div>}
        renderOpenSlot={(idx) => <div>Open #{idx}</div>}
      />
    );

    expect(screen.getByText("Custom: Matte")).toBeInTheDocument();
    expect(screen.getByText("Open #1")).toBeInTheDocument();
  });

  it("returns null when there are no sponsors and no open-slot CTA", () => {
    const { container } = render(<SponsorRail sponsors={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
