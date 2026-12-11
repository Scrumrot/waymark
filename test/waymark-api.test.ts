import { describe, expect, it, onTestFinished } from "vitest";

import { identityProvider } from "../dev/identity";
import {
  mintDevToken,
  SEED_FEEDBACK_ITEMS,
  SEED_RELEASES,
  SEED_ROADMAP_ITEMS,
  SEED_WEBHOOK_ENDPOINTS,
  seedWaymark,
} from "../scripts/seed";
import type { Caller, Identify } from "../src/app";
import { createApp, memoryRepositories, roles } from "../src/app";
import { identifyFrom } from "../src/auth";
import { listen } from "../src/listen";
import { createFeedbackItemClient } from "../src/resources/feedback-items/client";
import { createReleaseClient } from "../src/resources/releases/client";
import { createRoadmapItemClient } from "../src/resources/roadmap-items/client";
import { createWebhookEndpointClient } from "../src/resources/webhook-endpoints/client";
import { LOCAL } from "../src/settings";

// Focused API & client tests for Waymark's 4-tier access model (anonymous
// visitor, signed-in customer, maintainer, admin), rich range/enum filtering,
// Release notice discriminated unions, and the typed demo seed workflow.

const PERSONA_CALLERS: Readonly<Record<string, Caller>> = {
  customer: {
    kind: "identified",
    subject: "maya@finchpay.io",
    roles: [],
  },
  maintainer: {
    kind: "identified",
    subject: "alex@waymark.dev",
    roles: ["maintainer"],
  },
  admin: {
    kind: "identified",
    subject: "jordan@waymark.dev",
    roles: ["maintainer", "admin"],
  },
};

const identifyByPersonaToken: Identify = (header) => {
  const raw = header("authorization");
  const key =
    raw !== undefined && raw.startsWith("Bearer ")
      ? raw.slice("Bearer ".length)
      : "";
  const matched = PERSONA_CALLERS[key];

  return Promise.resolve(matched ?? { kind: "anonymous" });
};

const startPersonaServer = async (): Promise<string> => {
  const listening = await listen(
    createApp(
      memoryRepositories(),
      { title: "Waymark Test API", version: "1.0.0" },
      identifyByPersonaToken,
      () => {},
    ),
    LOCAL,
  );

  onTestFinished(() => listening.close());

  return `http://127.0.0.1:${listening.port}`;
};

const clientsFor = (url: string, personaToken?: string) => {
  const auth =
    personaToken === undefined
      ? {}
      : { headers: { authorization: `Bearer ${personaToken}` } };

  return {
    releases: createReleaseClient({ url: `${url}/releases`, ...auth }),
    roadmapItems: createRoadmapItemClient({
      url: `${url}/roadmap-items`,
      ...auth,
    }),
    feedbackItems: createFeedbackItemClient({
      url: `${url}/feedback-items`,
      ...auth,
    }),
    webhookEndpoints: createWebhookEndpointClient({
      url: `${url}/webhook-endpoints`,
      ...auth,
    }),
  };
};

describe("Waymark role-based access and API workflows", () => {
  it("allows anonymous visitors to browse releases, roadmap items, and feedback lists while guarding writes and private details", async () => {
    const url = await startPersonaServer();
    const maintainer = clientsFor(url, "maintainer");
    const customer = clientsFor(url, "customer");
    const anonymous = clientsFor(url);

    const publishedRelease = await maintainer.releases.create({
      version: "v1.8.0",
      headline: "Public changelog browsing without login wall",
      channel: "stable",
      publishedOn: "2026-12-01",
      impactScore: 8,
      notice: {
        kind: "feature",
        summary: "Anonymous visitors can filter and read every release.",
        docsUrl: "https://docs.waymark.dev/changelog",
      },
      links: [{ label: "Docs", url: "https://docs.waymark.dev/changelog" }],
    });
    expect(publishedRelease.kind).toBe("created");

    const createdRoadmap = await maintainer.roadmapItems.create({
      title: "Public roadmap date-range filters",
      stage: "in-progress",
      area: "dashboard",
      targetDate: "2027-01-15",
      upvotes: 42,
      tier: "all-plans",
    });
    expect(createdRoadmap.kind).toBe("created");

    const createdFeedback = await customer.feedbackItems.create({
      title: "Add webhook signing secret rotation",
      category: "feature-request",
      planTier: "enterprise",
      teamSeats: 120,
    });
    expect(createdFeedback.kind).toBe("created");

    const releaseList = await anonymous.releases.list();
    expect(releaseList).toMatchObject({
      kind: "ok",
      page: { total: 1 },
    });

    const releaseId =
      publishedRelease.kind === "created" ? publishedRelease.record.id : "";
    const readRelease = await anonymous.releases.read(releaseId);
    expect(readRelease.kind).toBe("found");

    const roadmapList = await anonymous.roadmapItems.list();
    expect(roadmapList).toMatchObject({
      kind: "ok",
      page: { total: 1 },
    });

    // Anonymous visitors can list feedback items to see community demand,
    // cannot open an individual customer's feedback record (401), and cannot create one (401).
    const feedbackList = await anonymous.feedbackItems.list();
    expect(feedbackList).toMatchObject({
      kind: "ok",
      page: { total: 1 },
    });

    const feedbackId =
      createdFeedback.kind === "created" ? createdFeedback.record.id : "";
    expect((await anonymous.feedbackItems.read(feedbackId)).kind).toBe(
      "unauthenticated",
    );
    expect(
      (
        await anonymous.feedbackItems.create({
          title: "Anonymous submission attempt",
          category: "bug",
        })
      ).kind,
    ).toBe("unauthenticated");

    // Anonymous visitors cannot publish releases or see webhook subscribers.
    expect(
      (
        await anonymous.releases.create({
          version: "v9.9.9",
          headline: "Unauthorized release",
          publishedOn: "2026-12-11",
          notice: { kind: "feature", summary: "Blocked" },
        })
      ).kind,
    ).toBe("unauthenticated");
    expect((await anonymous.webhookEndpoints.list()).kind).toBe(
      "unauthenticated",
    );
  });

  it("lets signed-in customers submit and read feedback items while forbidding triage, release publishing, and webhooks", async () => {
    const url = await startPersonaServer();
    const customer = clientsFor(url, "customer");

    const created = await customer.feedbackItems.create({
      title: "Support OpenTelemetry trace context on webhook deliveries",
      category: "integration",
      planTier: "team",
      teamSeats: 64,
      details: "Propagate traceparent headers on outbound webhook POSTs.",
    });

    expect(created.kind).toBe("created");
    const record = created.kind === "created" ? created.record : undefined;
    expect(record).toMatchObject({
      urgency: "important",
      status: "open",
      planTier: "team",
      teamSeats: 64,
    });

    const readBack = await customer.feedbackItems.read(record?.id ?? "");
    expect(readBack.kind).toBe("found");

    // Regular signed-in customers cannot triage status, delete feedback,
    // publish releases, or access webhook endpoints (403 forbidden).
    expect(
      (
        await customer.feedbackItems.revise(record?.id ?? "", {
          status: "planned",
        })
      ).kind,
    ).toBe("forbidden");
    expect(
      (await customer.feedbackItems.remove(record?.id ?? "")).kind,
    ).toBe("forbidden");
    expect(
      (
        await customer.releases.create({
          version: "v1.2.3",
          headline: "Customer release attempt",
          publishedOn: "2026-12-11",
          notice: { kind: "feature", summary: "Not permitted" },
        })
      ).kind,
    ).toBe("forbidden");
    expect((await customer.webhookEndpoints.list()).kind).toBe("forbidden");
  });

  it("lets maintainers publish all Release notice variants, triage feedback, and manage webhooks while reserving deletion for admins", async () => {
    const url = await startPersonaServer();
    const maintainer = clientsFor(url, "maintainer");
    const admin = clientsFor(url, "admin");

    const breakingRelease = await maintainer.releases.create({
      version: "v2.0.0",
      headline: "Strict webhook signature verification",
      channel: "stable",
      publishedOn: "2026-12-10",
      impactScore: 10,
      notice: {
        kind: "breaking-change",
        summary: "Unsigned webhook headers removed.",
        affectedVersions: "< v2.0.0",
        migrationGuide:
          "Validate X-Waymark-Signature-256 with your endpoint HMAC secret before upgrading.",
      },
    });
    expect(breakingRelease.kind).toBe("created");

    // Schema validation rejects malformed semver tags and too-short migration guides.
    const invalidRelease = await maintainer.releases.create({
      version: "not-semver",
      headline: "Bad version tag",
      publishedOn: "2026-12-10",
      notice: {
        kind: "breaking-change",
        summary: "Missing real guide",
        affectedVersions: "< v2.0.0",
        migrationGuide: "Too short",
      },
    });
    expect(invalidRelease.kind).toBe("invalid");

    const webhook = await maintainer.webhookEndpoints.create({
      label: "Ops PagerDuty Hook",
      targetUrl: "https://hooks.waymark.dev/pagerduty",
      channelFilter: "breaking-only",
    });
    expect(webhook.kind).toBe("created");

    const feedback = await maintainer.feedbackItems.create({
      title: "Enterprise audit export",
      category: "feature-request",
      planTier: "enterprise",
      teamSeats: 250,
    });
    expect(feedback.kind).toBe("created");

    const feedbackId = feedback.kind === "created" ? feedback.record.id : "";
    const triaged = await maintainer.feedbackItems.revise(feedbackId, {
      status: "planned",
    });
    expect(triaged).toMatchObject({
      kind: "revised",
      record: { status: "planned" },
    });

    const releaseId =
      breakingRelease.kind === "created" ? breakingRelease.record.id : "";
    const webhookId = webhook.kind === "created" ? webhook.record.id : "";

    // Maintainer cannot delete any resource (403 forbidden).
    expect((await maintainer.releases.remove(releaseId)).kind).toBe(
      "forbidden",
    );
    expect((await maintainer.feedbackItems.remove(feedbackId)).kind).toBe(
      "forbidden",
    );
    expect((await maintainer.webhookEndpoints.remove(webhookId)).kind).toBe(
      "forbidden",
    );

    // Admin can delete across all resources (204 removed).
    expect((await admin.releases.remove(releaseId)).kind).toBe("removed");
    expect((await admin.feedbackItems.remove(feedbackId)).kind).toBe("removed");
    expect((await admin.webhookEndpoints.remove(webhookId)).kind).toBe(
      "removed",
    );
    expect((await admin.releases.read(releaseId)).kind).toBe("not_found");
  });

  it("tags each record with its target repository and filters multi-repo releases cleanly", async () => {
    const url = await startPersonaServer();
    const maintainer = clientsFor(url, "maintainer");
    const anonymous = clientsFor(url);

    const formationRelease = await maintainer.releases.create({
      repo: "Scrumrot/formationjs",
      version: "v0.1.0",
      headline: "Deterministic schema-to-fullstack compiler",
      channel: "stable",
      publishedOn: "2026-12-10",
      impactScore: 9,
      notice: {
        kind: "feature",
        summary: "Compile JSON Schema and Zod to Hono, Axum, Postgres, and React.",
      },
    });
    expect(formationRelease.kind).toBe("created");

    const formstandRelease = await maintainer.releases.create({
      repo: "Scrumrot/formstand",
      version: "v1.4.0",
      headline: "Zero-boilerplate typed form stores",
      channel: "stable",
      publishedOn: "2026-12-11",
      impactScore: 8,
      notice: {
        kind: "improvement",
        summary: "Faster discriminated-union branch switching.",
        latencyGainPct: 35,
      },
    });
    expect(formstandRelease.kind).toBe("created");

    const onlyFormation = await anonymous.releases.list({
      filter: { repo: "Scrumrot/formationjs" },
    });
    expect(onlyFormation.kind).toBe("ok");
    if (onlyFormation.kind === "ok") {
      expect(onlyFormation.page.total).toBe(1);
      expect(onlyFormation.page.items[0]?.repo).toBe("Scrumrot/formationjs");
    }

    const onlyFormstand = await anonymous.releases.list({
      filter: { repo: "Scrumrot/formstand" },
    });
    expect(onlyFormstand.kind).toBe("ok");
    if (onlyFormstand.kind === "ok") {
      expect(onlyFormstand.page.total).toBe(1);
      expect(onlyFormstand.page.items[0]?.repo).toBe("Scrumrot/formstand");
    }
  });

  it("seeds realistic Waymark demo data idempotently using a real dev OIDC token and supports B2B seat range filtering", async () => {
    const audience = "waymark-api";
    const provider = await identityProvider({
      port: 0,
      audience,
      roles,
      lifetime: 600,
    });
    const identify = identifyFrom({
      OIDC_ISSUER: provider.issuer,
      OIDC_AUDIENCE: audience,
      OIDC_JWKS_URL: provider.jwks,
    });
    const service = await listen(
      createApp(memoryRepositories(), undefined, identify, () => {}),
      LOCAL,
    );

    onTestFinished(async () => {
      await service.close();
      await provider.close();
    });

    const url = `http://127.0.0.1:${service.port}`;
    const minted = await mintDevToken(provider.issuer);
    expect(minted.kind).toBe("issued");
    const token = minted.kind === "issued" ? minted.token : "";

    const firstRun = await seedWaymark({ url, token });
    expect(firstRun).toEqual({
      kind: "ok",
      counts: {
        releases: { created: SEED_RELEASES.length, skipped: 0 },
        roadmapItems: { created: SEED_ROADMAP_ITEMS.length, skipped: 0 },
        feedbackItems: { created: SEED_FEEDBACK_ITEMS.length, skipped: 0 },
        webhookEndpoints: {
          created: SEED_WEBHOOK_ENDPOINTS.length,
          skipped: 0,
        },
      },
    });

    // Running seedWaymark a second time skips existing records cleanly.
    const secondRun = await seedWaymark({ url, token });
    expect(secondRun).toEqual({
      kind: "ok",
      counts: {
        releases: { created: 0, skipped: SEED_RELEASES.length },
        roadmapItems: { created: 0, skipped: SEED_ROADMAP_ITEMS.length },
        feedbackItems: { created: 0, skipped: SEED_FEEDBACK_ITEMS.length },
        webhookEndpoints: {
          created: 0,
          skipped: SEED_WEBHOOK_ENDPOINTS.length,
        },
      },
    });

    // Public anonymous client can immediately filter seeded data by range and enum.
    const publicClients = clientsFor(url);
    const highImpactStable = await publicClients.releases.list({
      filter: { channel: "stable", "impactScore.from": 8 },
      sort: { by: "impactScore", descending: true },
    });
    expect(highImpactStable.kind).toBe("ok");
    if (highImpactStable.kind === "ok") {
      expect(highImpactStable.page.total).toBe(3);
      expect(highImpactStable.page.items[0]?.version).toBe("v2.0.0");
      expect(highImpactStable.page.items[0]?.notice.kind).toBe(
        "breaking-change",
      );
    }

    const largeTeamFeedback = await publicClients.feedbackItems.list({
      filter: { "teamSeats.from": 50 },
      sort: { by: "teamSeats", descending: true },
    });
    expect(largeTeamFeedback.kind).toBe("ok");
    if (largeTeamFeedback.kind === "ok") {
      expect(largeTeamFeedback.page.total).toBe(3);
      expect(
        largeTeamFeedback.page.items.every((item) => (item.teamSeats ?? 0) >= 50),
      ).toBe(true);
    }
  });
});
