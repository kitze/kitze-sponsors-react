import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SponsorSetupState } from "../src/core/types.js";
import { KitzeSponsorSetup } from "../src/react/sponsor-setup.js";

function makeState(
  overrides: Partial<SponsorSetupState> = {}
): SponsorSetupState {
  return {
    bookingId: "sp_1",
    status: "active",
    paid: true,
    configured: true,
    duration: "year",
    siteName: "EveryIcon",
    siteDomain: "everyicon.dev",
    name: "Alpha Tool",
    tagline: "Alpha tagline",
    url: "https://alpha.example",
    logoUrl: "https://alpha.example/logo.png",
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("KitzeSponsorSetup regressions", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("resets all state and form fields when navigating between different bookings", () => {
    const bookingA = makeState({
      bookingId: "sp_a",
      status: "active",
      paid: true,
      configured: true,
      name: "Booking Alpha",
      tagline: "Alpha description",
      url: "https://alpha.example",
      logoUrl: "https://alpha.example/icon.png",
    });
    const bookingB = makeState({
      bookingId: "sp_b",
      status: "active",
      paid: true,
      configured: false,
      name: "",
      tagline: "",
      url: "",
      logoUrl: "",
    });

    const { rerender } = render(
      <KitzeSponsorSetup bookingId="sp_a" token="tok_a" initialState={bookingA} />
    );

    expect(screen.getByPlaceholderText("Acme Dev")).toHaveValue("Booking Alpha");
    expect(screen.getByText("Paid & Active ✓")).toBeInTheDocument();

    rerender(
      <KitzeSponsorSetup bookingId="sp_b" token="tok_b" initialState={bookingB} />
    );

    expect(screen.getByPlaceholderText("Acme Dev")).toHaveValue("");
    expect(screen.getByPlaceholderText(/Fast, developer-first/i)).toHaveValue("");
    expect(screen.getByPlaceholderText("https://acme.dev")).toHaveValue("");
    expect(screen.getByPlaceholderText("https://acme.dev/icon-512.png")).toHaveValue("");
    expect(screen.getByText("Paid · Setup needed")).toBeInTheDocument();
  });

  it("rejects malformed or incomplete HTTP 200 responses on load and save", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    // 1) Invalid JSON on HTTP 200 load
    fetchMock.mockResolvedValueOnce(
      new Response("<html>fallback</html>", { status: 200 })
    );
    const { rerender } = render(
      <KitzeSponsorSetup bookingId="sp_bad_json" token="tok" />
    );
    await waitFor(() => {
      expect(screen.getByText(/Setup link unavailable/i)).toBeInTheDocument();
    });

    // 2) Empty body on HTTP 200 load
    fetchMock.mockResolvedValueOnce(new Response("", { status: 200 }));
    rerender(<KitzeSponsorSetup bookingId="sp_empty" token="tok" />);
    await waitFor(() => {
      expect(screen.getByText(/Setup link unavailable/i)).toBeInTheDocument();
    });

    // 3) Incomplete JSON object on HTTP 200 load
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ bookingId: "sp_incomplete", paid: true })
    );
    rerender(<KitzeSponsorSetup bookingId="sp_incomplete" token="tok" />);
    await waitFor(() => {
      expect(screen.getByText(/incomplete sponsor setup response/i)).toBeInTheDocument();
    });

    // 4) Valid load followed by malformed HTTP 200 save -> must NOT show false success
    const validState = makeState({
      bookingId: "sp_valid",
      configured: false,
      name: "",
      tagline: "",
      url: "",
      logoUrl: "",
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(validState));
    rerender(<KitzeSponsorSetup bookingId="sp_valid" token="tok" />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText("Acme Dev")).toBeInTheDocument();
    });

    await user.type(screen.getByPlaceholderText("Acme Dev"), "Shipped");
    await user.type(
      screen.getByPlaceholderText(/Fast, developer-first/i),
      "Ship faster."
    );
    await user.type(
      screen.getByPlaceholderText("https://acme.dev"),
      "https://shipped.example"
    );

    fetchMock.mockResolvedValueOnce(new Response("not-json", { status: 200 }));
    await user.click(screen.getByRole("button", { name: /Publish Sponsor Ad/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/invalid response/i);
    });
    expect(screen.queryByText(/Published live!/i)).toBeNull();
  });

  it("ignores stale polling responses that resolve after a newer save", async () => {
    const user = userEvent.setup();
    let resolvePoll!: (res: Response) => void;

    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve(
          jsonResponse(
            makeState({
              bookingId: "sp_race",
              status: "active",
              paid: true,
              configured: true,
              name: "Fresh Saved Ad",
              tagline: "Fresh tagline",
              url: "https://fresh.example",
            })
          )
        );
      }
      return new Promise<Response>((resolve) => {
        resolvePoll = resolve;
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <KitzeSponsorSetup
        bookingId="sp_race"
        token="tok"
        initialState={makeState({
          bookingId: "sp_race",
          status: "pending",
          paid: false,
          configured: false,
          name: "Draft",
          tagline: "Draft tagline",
          url: "https://draft.example",
        })}
      />
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    // Save completes while the initial GET poll is still pending
    await user.click(screen.getByRole("button", { name: /Publish Sponsor Ad/i }));
    await waitFor(() => {
      expect(screen.getByText("Published live!")).toBeInTheDocument();
      expect(screen.getByText("Paid & Active ✓")).toBeInTheDocument();
    });

    // Now resolve the older poll with stale unpaid/unconfigured data
    await act(async () => {
      resolvePoll(
        jsonResponse(
          makeState({
            bookingId: "sp_race",
            status: "pending",
            paid: false,
            configured: false,
            name: "Old Poll Name",
          })
        )
      );
      await Promise.resolve();
    });

    // Newer saved state must remain intact
    expect(screen.getByText("Paid & Active ✓")).toBeInTheDocument();
    expect(screen.getByText("Published live!")).toBeInTheDocument();
  });

  it("does not restore fields intentionally cleared by the user during payment polling", async () => {
    vi.useFakeTimers();
    const unpaid = makeState({
      bookingId: "sp_clear",
      status: "pending",
      paid: false,
      configured: false,
      logoUrl: "https://old.example/logo.png",
    });

    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(jsonResponse(unpaid))
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<KitzeSponsorSetup bookingId="sp_clear" token="tok" />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const logoInput = screen.getByPlaceholderText("https://acme.dev/icon-512.png");
    expect(logoInput).toHaveValue("https://old.example/logo.png");

    // User intentionally clears the logo URL
    fireEvent.change(logoInput, { target: { value: "" } });
    expect(logoInput).toHaveValue("");

    // Advance polling timer so another poll completes with the old server logoUrl
    await act(async () => {
      vi.advanceTimersByTime(2500);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(logoInput).toHaveValue("");
  });

  it("shows pending state with manual retry after payment polling exhausts", async () => {
    vi.useFakeTimers();
    const unpaid = makeState({
      bookingId: "sp_poll",
      status: "pending",
      paid: false,
      configured: true,
    });
    const paid = makeState({
      bookingId: "sp_poll",
      status: "active",
      paid: true,
      configured: true,
    });

    let calls = 0;
    const fetchMock = vi.fn().mockImplementation(() => {
      calls += 1;
      // Initial request + 6 scheduled retries = 7 unpaid responses, 8th (manual retry) is paid
      return Promise.resolve(jsonResponse(calls <= 7 ? unpaid : paid));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<KitzeSponsorSetup bookingId="sp_poll" token="tok" />);

    // Drain initial fetch + 6 scheduled polls
    for (let i = 0; i < 7; i += 1) {
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      if (i < 6) {
        await act(async () => {
          vi.advanceTimersByTime(2500);
        });
      }
    }

    expect(fetchMock).toHaveBeenCalledTimes(7);
    expect(screen.getByText("Payment pending")).toBeInTheDocument();
    const retryBtn = screen.getByRole("button", { name: /Check payment status/i });

    // Click manual retry -> receives paid booking
    await act(async () => {
      fireEvent.click(retryBtn);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(8);
    expect(screen.getByText("Paid & Active ✓")).toBeInTheDocument();
  });

  it("distinguishes paid-unconfigured, pending, expired, and canceled lifecycle states and sanitizes homeHref", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <KitzeSponsorSetup
        bookingId="sp_life_1"
        token="tok"
        homeHref="javascript:alert(1)"
        initialState={makeState({
          bookingId: "sp_life_1",
          paid: true,
          configured: false,
          status: "active",
        })}
      />
    );
    expect(screen.getByText("Paid · Setup needed")).toBeInTheDocument();
    expect(screen.queryByText("Paid & Active ✓")).toBeNull();

    rerender(
      <KitzeSponsorSetup
        bookingId="sp_life_2"
        token="tok"
        initialState={makeState({
          bookingId: "sp_life_2",
          paid: true,
          configured: true,
          status: "expired",
        })}
      />
    );
    expect(screen.getByText("Expired")).toBeInTheDocument();
    expect(screen.queryByText("Paid & Active ✓")).toBeNull();

    const onSaveCanceled = vi.fn().mockResolvedValue(
      makeState({
        bookingId: "sp_life_3",
        paid: true,
        configured: true,
        status: "canceled",
      })
    );
    rerender(
      <KitzeSponsorSetup
        bookingId="sp_life_3"
        token="tok"
        homeHref="javascript:alert(1)"
        initialState={makeState({
          bookingId: "sp_life_3",
          paid: true,
          configured: true,
          status: "canceled",
        })}
        onSave={onSaveCanceled}
      />
    );
    expect(screen.getByText("Canceled")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Update Ad/i }));
    await waitFor(() => {
      expect(screen.getByText(/canceled and is not live/i)).toBeInTheDocument();
    });
    expect(screen.queryByText("Published live!")).toBeNull();
    expect(screen.getByRole("link", { name: /View site/i })).toHaveAttribute(
      "href",
      "/"
    );
  });
});
