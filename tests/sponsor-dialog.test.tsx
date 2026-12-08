import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { KitzeSponsorDialog } from "../src/react/sponsor-dialog.js";
import { KitzeSponsorSetup } from "../src/react/sponsor-setup.js";

describe("KitzeSponsorDialog", () => {
  it("renders Kitze intro with two choices and transitions immediately to monthly/yearly checkout", async () => {
    const user = userEvent.setup();
    const onStartCheckout = vi.fn().mockResolvedValue({
      checkoutUrl: "https://buy.polar.sh/checkout/chk_123",
      bookingId: "sp_abc",
      setupUrl: "https://everyicon.dev/sponsors/setup?booking=sp_abc&token=tok",
    });

    render(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={{
          name: "EveryIcon",
          domain: "everyicon.dev",
          perks: ["Right rail placement", "Grid square tiles"],
        }}
        networkCheckoutUrl="https://www.kitze.io/sponsors?ref=everyicon.dev"
        onStartCheckout={onStartCheckout}
      />
    );

    expect(
      screen.getByText(/Hi, I'm Kitze and I made EveryIcon/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Sponsor EveryIcon/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Sponsor Kitze across all websites/i)
    ).toBeInTheDocument();

    // Proceed immediately to Step 2
    await user.click(screen.getByRole("button", { name: /Sponsor EveryIcon/i }));

    expect(screen.getByText("$69/mo")).toBeInTheDocument();
    expect(screen.getByText("$99/mo")).toBeInTheDocument();
    expect(screen.getByText("Right rail placement")).toBeInTheDocument();

    // Switch to monthly and click Polar checkout
    await user.click(screen.getByRole("button", { name: /monthly/i }));
    await user.click(
      screen.getByRole("button", { name: /Continue to Polar Checkout/i })
    );

    await waitFor(() => {
      expect(onStartCheckout).toHaveBeenCalledWith({
        interval: "monthly",
        email: undefined,
      });
    });
  });
});

describe("KitzeSponsorSetup", () => {
  it("submits sponsor ad creative and updates preview", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({
      bookingId: "sp_abc",
      status: "active",
      paid: true,
      configured: true,
      duration: "year",
      siteName: "EveryIcon",
      siteDomain: "everyicon.dev",
      name: "Acme Dev",
      tagline: "Instant Postgres branches.",
      url: "https://acme.dev",
      logoUrl: "https://acme.dev/logo.png",
    });

    render(
      <KitzeSponsorSetup
        bookingId="sp_abc"
        token="tok123"
        initialState={{
          bookingId: "sp_abc",
          status: "active",
          paid: true,
          configured: false,
          duration: "year",
          siteName: "EveryIcon",
          siteDomain: "everyicon.dev",
          name: "",
          tagline: "",
          url: "",
        }}
        onSave={onSave}
      />
    );

    await user.type(screen.getByPlaceholderText("Acme Dev"), "Acme Dev");
    await user.type(
      screen.getByPlaceholderText(/Fast, developer-first/i),
      "Instant Postgres branches."
    );
    await user.type(
      screen.getByPlaceholderText("https://acme.dev"),
      "https://acme.dev"
    );
    await user.click(
      screen.getByRole("button", { name: /Publish Sponsor Ad/i })
    );

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        token: "tok123",
        name: "Acme Dev",
        tagline: "Instant Postgres branches.",
        url: "https://acme.dev",
        logoUrl: undefined,
      });
    });
    expect(screen.getByText(/Published live!/i)).toBeInTheDocument();
  });
});
