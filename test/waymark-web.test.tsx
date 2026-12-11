// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { createApp, memoryRepositories, roles } from "../src/app";
import { listen } from "../src/listen";
import { LOCAL } from "../src/settings";
import { ApiCallout, Frame } from "../src/web/App";
import type { Viewer } from "../src/web/pages";
import type { Session } from "../src/web/session";

// UI tests for Waymark's public anonymous mode, role badges, withheld private
// feedback details, OpenAPI 3.1 Spec link, and CSP-safe collapsible CI callout.

const served = async (): Promise<string> => {
  const listening = await listen(
    createApp(
      memoryRepositories(),
      undefined,
      () => Promise.resolve({ kind: "identified", subject: "test", roles }),
      () => {},
    ),
    LOCAL,
  );

  onTestFinished(() => listening.close());

  return `http://127.0.0.1:${listening.port}`;
};

const readySession = (
  viewer: Viewer,
  extra: Partial<Extract<Session, { kind: "ready" }>> = {},
): Session => ({
  kind: "ready",
  viewer,
  fetch: (input, init) => fetch(input, init),
  ...extra,
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("Waymark public & role-aware UI", () => {
  it("shows anonymous visitors public tabs, OpenAPI spec link, and Sign in button while hiding webhook endpoints", async () => {
    const url = await served();
    const signIn = vi.fn();

    render(
      <Frame
        session={readySession({ kind: "anonymous" }, { signIn })}
        url={url}
      />,
    );

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Releases",
      "Roadmap-items",
      "Feedback-items",
    ]);

    const openApiLink = screen.getByRole("link", { name: "OpenAPI 3.1 Spec" });
    expect(openApiLink.getAttribute("href")).toBe(`${url}/openapi.json`);

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(signIn).toHaveBeenCalledOnce();
  });

  it("withholds individual feedback record pages from anonymous visitors even though the feedback list is public", async () => {
    const url = await served();

    window.history.pushState(
      null,
      "",
      "/feedback-items/00000000-0000-4000-8000-000000000001",
    );
    render(
      <Frame session={readySession({ kind: "anonymous" })} url={url} />,
    );

    expect(
      screen.getByText("You are not permitted to see this page."),
    ).toBeDefined();
  });

  it("renders role badges and exposes webhook endpoints only to maintainers and admins", async () => {
    const url = await served();

    const { unmount } = render(
      <Frame
        session={readySession(
          { kind: "signed-in", roles: [] },
          { name: "maya@finchpay.io", signOut: () => {} },
        )}
        url={url}
      />,
    );

    expect(screen.getByText("customer")).toBeDefined();
    expect(screen.getByText("maya@finchpay.io")).toBeDefined();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Releases",
      "Roadmap-items",
      "Feedback-items",
    ]);

    unmount();

    render(
      <Frame
        session={readySession(
          { kind: "signed-in", roles: ["maintainer", "admin"] },
          { name: "jordan@waymark.dev", signOut: () => {} },
        )}
        url={url}
      />,
    );

    expect(screen.getByText("maintainer · admin")).toBeDefined();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Releases",
      "Roadmap-items",
      "Feedback-items",
      "Webhook-endpoints",
    ]);
  });

  it("toggles the GitHub Actions / curl release snippet without inline style attributes or alert roles", async () => {
    const url = await served();

    const { container, unmount } = render(<ApiCallout url={url} />);

    const toggle = screen.getByRole("button", {
      name: "Push from GitHub Actions / curl",
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(/WAYMARK_TOKEN/)).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/WAYMARK_TOKEN/)).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(container.querySelectorAll("[style]").length).toBe(0);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(/WAYMARK_TOKEN/)).toBeNull();
    unmount();

    render(<Frame session={readySession({ kind: "anonymous" })} url={url} />);
    expect(
      screen.getByRole("button", { name: "Push from GitHub Actions / curl" }),
    ).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("resolves App from starting state directly into anonymous public browsing when OIDC settings are present", async () => {
    const url = await served();

    vi.stubEnv("VITE_OIDC_ISSUER", "http://localhost:9090");
    vi.stubEnv("VITE_OIDC_CLIENT_ID", "web");
    vi.stubEnv("VITE_API_URL", url);
    vi.resetModules();

    const { App } = await import("../src/web/App");

    render(<App />);
    // Synchronously starts in `starting` before the resume promise settles.
    expect(screen.queryAllByRole("tab")).toEqual([]);

    await waitFor(() =>
      expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
        "Releases",
        "Roadmap-items",
        "Feedback-items",
      ]),
    );
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDefined();
  });

  it("navigates to the How to Waymark guide page from AppBar and back to Releases", async () => {
    const url = await served();

    render(
      <Frame session={readySession({ kind: "anonymous" })} url={url} />,
    );

    const navLinks = screen.getAllByRole("link", { name: "How to Waymark" });
    fireEvent.click(navLinks[0]!);

    expect(window.location.pathname).toBe("/how-to");
    expect(
      screen.getByRole("heading", { level: 1, name: "How to Waymark" }),
    ).toBeDefined();
    expect(
      screen.getByText("Viewing as: anonymous visitor"),
    ).toBeDefined();
    expect(
      screen.getByRole("table", { name: "Role permissions matrix" }),
    ).toBeDefined();

    fireEvent.click(screen.getByRole("link", { name: "Browse Releases" }));
    expect(window.location.pathname).toBe("/releases");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Releases" }),
    ).toBeDefined();
  });
});
