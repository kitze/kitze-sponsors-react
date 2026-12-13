import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SiteCheckoutResponse, SiteSponsorPlan } from "../src/core/types.js";
import { KitzeDownloadDialog } from "../src/react/download-dialog.js";
import { KitzeSponsorDialog } from "../src/react/sponsor-dialog.js";
import { KitzeSponsorSetup } from "../src/react/sponsor-setup.js";

const SAMPLE_SITE = {
  name: "EveryIcon",
  domain: "everyicon.dev",
  perks: ["Right rail placement", "Grid square tiles"],
};

const YEARLY_PLAN: SiteSponsorPlan = {
  interval: "yearly",
  priceCents: 82800,
  monthlyEquivCents: 6900,
  label: "$69/mo",
  subLabel: "Billed $828 yearly",
  savingsBadge: "Save 30%",
  enabled: true,
};

const MONTHLY_PLAN: SiteSponsorPlan = {
  interval: "monthly",
  priceCents: 9900,
  monthlyEquivCents: 9900,
  label: "$99/mo",
  subLabel: "Billed monthly",
  enabled: true,
};

describe("KitzeSponsorDialog", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.style.overflow = "";
  });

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

  it("submits monthly interval and highlights monthly card when only monthly plan is enabled", async () => {
    const user = userEvent.setup();
    const onStartCheckout = vi.fn().mockResolvedValue({
      checkoutUrl: "https://buy.polar.sh/checkout/chk_monthly",
      bookingId: "sp_m",
      setupUrl: "https://everyicon.dev/sponsors/setup",
    });

    render(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        plans={[{ ...YEARLY_PLAN, enabled: false }, MONTHLY_PLAN]}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
        onStartCheckout={onStartCheckout}
        initialStep="plan"
      />
    );

    expect(screen.queryByRole("button", { name: /yearly/i })).toBeNull();
    const monthlyBtn = screen.getByRole("button", { name: /monthly/i });
    expect(monthlyBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: /Continue to Polar Checkout \(\$99\/mo\)/i })
    ).toBeInTheDocument();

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

  it("updates active plan and default fetch interval when available plans change while mounted", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          checkoutUrl: "https://buy.polar.sh/checkout/chk_monthly_fetch",
          bookingId: "sp_mf",
          setupUrl: "https://everyicon.dev/sponsors/setup",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        plans={[YEARLY_PLAN, MONTHLY_PLAN]}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
        initialStep="plan"
      />
    );

    expect(screen.getByRole("button", { name: /yearly/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    // Dynamically disable yearly while mounted -> active plan and submitted interval become monthly
    rerender(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        plans={[{ ...YEARLY_PLAN, enabled: false }, MONTHLY_PLAN]}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
        initialStep="plan"
      />
    );

    expect(screen.queryByRole("button", { name: /yearly/i })).toBeNull();
    expect(screen.getByRole("button", { name: /monthly/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await user.click(
      screen.getByRole("button", { name: /Continue to Polar Checkout \(\$99\/mo\)/i })
    );
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const fetchBody = JSON.parse(
      String((fetchMock.mock.calls[0]?.[1] as RequestInit)?.body)
    );
    expect(fetchBody.interval).toBe("monthly");
  });

  it("renders unavailable state for empty or all-disabled plans and excludes disabled plans from minimum price", () => {
    const { rerender } = render(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        plans={[]}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
      />
    );

    expect(screen.queryByText(/From \$69\/mo/i)).toBeNull();
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Sponsor EveryIcon/i })
    ).toBeDisabled();

    rerender(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        plans={[
          { ...YEARLY_PLAN, enabled: false },
          { ...MONTHLY_PLAN, enabled: false },
        ]}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
        initialStep="plan"
      />
    );

    expect(
      screen.getByText(/No single-site sponsorship plans are currently available/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Single-site plans unavailable/i })
    ).toBeDisabled();
  });

  it("preserves fractional cents in advertised minimum price and ignores disabled lower-priced plans", () => {
    const { rerender } = render(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        plans={[
          { ...YEARLY_PLAN, monthlyEquivCents: 4900, enabled: false },
          { ...MONTHLY_PLAN, monthlyEquivCents: 6949, label: "$69.49/mo", enabled: true },
        ]}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
      />
    );
    expect(screen.getByText("From $69.49/mo")).toBeInTheDocument();

    rerender(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        plans={[
          { ...YEARLY_PLAN, monthlyEquivCents: 6999, label: "$69.99/mo", enabled: true },
        ]}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
      />
    );
    expect(screen.getByText("From $69.99/mo")).toBeInTheDocument();

    rerender(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        plans={[
          { ...YEARLY_PLAN, monthlyEquivCents: 6900, label: "$69/mo", enabled: true },
        ]}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
      />
    );
    expect(screen.getByText("From $69/mo")).toBeInTheDocument();
  });

  it("does not reset step or submitting state when onClose identity changes on parent rerender", async () => {
    const user = userEvent.setup();
    let resolveCheckout!: (value: SiteCheckoutResponse) => void;
    const onStartCheckout = vi.fn(
      () =>
        new Promise<SiteCheckoutResponse>((resolve) => {
          resolveCheckout = resolve;
        })
    );

    const { rerender } = render(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
        onStartCheckout={onStartCheckout}
      />
    );

    await user.click(screen.getByRole("button", { name: /Sponsor EveryIcon/i }));
    expect(screen.getByText("$69/mo")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Continue to Polar Checkout/i })
    );
    expect(screen.getByText("Opening Polar checkout...")).toBeInTheDocument();

    // Parent rerenders with a brand-new onClose closure
    rerender(
      <KitzeSponsorDialog
        open
        onClose={() => {}}
        site={SAMPLE_SITE}
        networkCheckoutUrl="https://www.kitze.io/sponsors"
        onStartCheckout={onStartCheckout}
      />
    );

    // Must remain on step 2 and still submitting
    expect(screen.getByText("$69/mo")).toBeInTheDocument();
    expect(screen.getByText("Opening Polar checkout...")).toBeInTheDocument();

    resolveCheckout({
      checkoutUrl: "https://buy.polar.sh/checkout/chk_after",
      bookingId: "sp_1",
      setupUrl: "https://everyicon.dev/sponsors/setup",
    });
  });

  it("does not navigate when closed before deferred checkout resolves and rejects unsafe checkout URLs", async () => {
    const user = userEvent.setup();
    const assignSpy = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, assign: assignSpy },
    });

    try {
      let resolveDeferred!: (value: SiteCheckoutResponse) => void;
      const deferredCheckout = vi.fn(
        () =>
          new Promise<SiteCheckoutResponse>((resolve) => {
            resolveDeferred = resolve;
          })
      );

      const { rerender } = render(
        <KitzeSponsorDialog
          open
          onClose={() => {}}
          site={SAMPLE_SITE}
          networkCheckoutUrl="https://www.kitze.io/sponsors"
          onStartCheckout={deferredCheckout}
          initialStep="plan"
        />
      );

      await user.click(
        screen.getByRole("button", { name: /Continue to Polar Checkout/i })
      );

      // Close dialog before checkout resolves
      rerender(
        <KitzeSponsorDialog
          open={false}
          onClose={() => {}}
          site={SAMPLE_SITE}
          networkCheckoutUrl="https://www.kitze.io/sponsors"
          onStartCheckout={deferredCheckout}
          initialStep="plan"
        />
      );

      resolveDeferred({
        checkoutUrl: "https://buy.polar.sh/checkout/chk_stale",
        bookingId: "sp_stale",
        setupUrl: "https://everyicon.dev/sponsors/setup",
      });
      await Promise.resolve();
      await Promise.resolve();
      expect(assignSpy).not.toHaveBeenCalled();

      // Reopen with unsafe javascript: checkout URL -> must block navigation and show error
      const unsafeCheckout = vi.fn().mockResolvedValue({
        checkoutUrl: "javascript:alert(1)",
        bookingId: "sp_xss",
        setupUrl: "https://everyicon.dev/sponsors/setup",
      });
      rerender(
        <KitzeSponsorDialog
          open
          onClose={() => {}}
          site={SAMPLE_SITE}
          networkCheckoutUrl="https://www.kitze.io/sponsors"
          onStartCheckout={unsafeCheckout}
          initialStep="plan"
        />
      );

      await user.click(
        screen.getByRole("button", { name: /Continue to Polar Checkout/i })
      );
      await waitFor(() => {
        expect(screen.getByRole("alert")).toHaveTextContent(/invalid Polar checkout URL/i);
      });
      expect(assignSpy).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: originalLocation,
      });
    }
  });

  it("manages initial focus, Tab containment, focus restoration, and topmost-only Escape", () => {
    const onCloseSponsor = vi.fn();
    const onCloseDownload = vi.fn();

    const { rerender } = render(
      <div>
        <button type="button">Trigger button</button>
        <KitzeSponsorDialog
          open={false}
          onClose={onCloseSponsor}
          site={SAMPLE_SITE}
          networkCheckoutUrl="https://www.kitze.io/sponsors"
        />
        <KitzeDownloadDialog
          open={false}
          onClose={onCloseDownload}
          appName="Spellbook"
          downloadUrl="https://releaseflow.net/kitze/spellbook"
          countdownSeconds={0}
        />
      </div>
    );

    const trigger = screen.getByRole("button", { name: "Trigger button" });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    // Open sponsor dialog -> focus moves inside dialog and body scroll locks
    rerender(
      <div>
        <button type="button">Trigger button</button>
        <KitzeSponsorDialog
          open
          onClose={onCloseSponsor}
          site={SAMPLE_SITE}
          networkCheckoutUrl="https://www.kitze.io/sponsors"
        />
        <KitzeDownloadDialog
          open={false}
          onClose={onCloseDownload}
          appName="Spellbook"
          downloadUrl="https://releaseflow.net/kitze/spellbook"
          countdownSeconds={0}
        />
      </div>
    );

    const sponsorDialog = screen.getByRole("dialog");
    expect(sponsorDialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");

    // Shift+Tab from first focusable wraps to last focusable inside sponsor dialog
    const focusables = sponsorDialog.querySelectorAll<HTMLElement>(
      "button:not([disabled]), a[href]"
    );
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    first.focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Tab from last focusable wraps back to first focusable
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(first);

    // Open second dialog on top -> Escape dismisses ONLY the topmost dialog
    rerender(
      <div>
        <button type="button">Trigger button</button>
        <KitzeSponsorDialog
          open
          onClose={onCloseSponsor}
          site={SAMPLE_SITE}
          networkCheckoutUrl="https://www.kitze.io/sponsors"
        />
        <KitzeDownloadDialog
          open
          onClose={onCloseDownload}
          appName="Spellbook"
          downloadUrl="https://releaseflow.net/kitze/spellbook"
          countdownSeconds={0}
        />
      </div>
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCloseDownload).toHaveBeenCalledTimes(1);
    expect(onCloseSponsor).not.toHaveBeenCalled();

    // Close both -> focus restores to trigger and body scroll unlocks
    rerender(
      <div>
        <button type="button">Trigger button</button>
        <KitzeSponsorDialog
          open={false}
          onClose={onCloseSponsor}
          site={SAMPLE_SITE}
          networkCheckoutUrl="https://www.kitze.io/sponsors"
        />
        <KitzeDownloadDialog
          open={false}
          onClose={onCloseDownload}
          appName="Spellbook"
          downloadUrl="https://releaseflow.net/kitze/spellbook"
          countdownSeconds={0}
        />
      </div>
    );

    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe("");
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
