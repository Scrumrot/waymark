import { createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

import {
  createFeedbackItemClient,
  type FeedbackItemBody,
  type FeedbackItemCreateReply,
  type FeedbackItemListReply,
} from "../src/resources/feedback-items/client";
import {
  createReleaseClient,
  type ReleaseBody,
  type ReleaseCreateReply,
  type ReleaseListReply,
} from "../src/resources/releases/client";
import {
  createRoadmapItemClient,
  type RoadmapItemBody,
  type RoadmapItemCreateReply,
  type RoadmapItemListReply,
} from "../src/resources/roadmap-items/client";
import {
  createWebhookEndpointClient,
  type WebhookEndpointBody,
  type WebhookEndpointCreateReply,
  type WebhookEndpointListReply,
} from "../src/resources/webhook-endpoints/client";

// Populates a running Waymark service with realistic demo data through the
// generated typed fetch clients. Exported so tests can verify the seed dataset
// and idempotency against an in-memory service, and runnable from the terminal
// via `npm run seed` against `npm run dev` (acquiring a development OIDC token
// automatically when `WAYMARK_TOKEN` is not set).

export type SeedOptions = Readonly<{
  /** Base URL of the Waymark API (for example `http://localhost:3000`). */
  url: string;
  /** Optional bearer token for authenticated write endpoints. */
  token?: string;
  /** Optional custom fetch transport for in-process testing. */
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
}>;

export type ResourceSeedCount = Readonly<{
  created: number;
  skipped: number;
}>;

export type SeedCounts = Readonly<{
  releases: ResourceSeedCount;
  roadmapItems: ResourceSeedCount;
  feedbackItems: ResourceSeedCount;
  webhookEndpoints: ResourceSeedCount;
}>;

export type SeedOutcome =
  | Readonly<{ kind: "ok"; counts: SeedCounts }>
  | Readonly<{ kind: "failed"; resource: string; reason: string }>;

type StepResult<T> =
  | Readonly<{ kind: "ok"; value: T }>
  | Readonly<{ kind: "failed"; reason: string }>;

type DevTokenOutcome =
  | Readonly<{ kind: "issued"; token: string }>
  | Readonly<{ kind: "failed"; reason: string }>;

export const SEED_RELEASES: readonly ReleaseBody[] = [
  {
    version: "v2.0.0",
    headline: "HMAC-SHA256 webhook signatures and removal of unsigned delivery headers",
    channel: "stable",
    publishedOn: "2026-12-09",
    impactScore: 10,
    notice: {
      kind: "breaking-change",
      summary:
        "All outbound release webhook payloads are now signed with HMAC-SHA256 under X-Waymark-Signature-256, and legacy X-Waymark-Plain-Token headers have been removed.",
      affectedVersions: "< v2.0.0",
      migrationGuide:
        "1. Read X-Waymark-Signature-256 and X-Waymark-Timestamp from incoming webhook requests.\n2. Compute HMAC-SHA256 over `${timestamp}.${rawBody}` using your endpoint signing secret.\n3. Compare digests in constant time and remove references to X-Waymark-Plain-Token before upgrading.",
    },
    links: [
      {
        label: "v2.0 Migration Guide",
        url: "https://docs.waymark.dev/webhooks/v2-migration",
      },
      {
        label: "Security Advisory",
        url: "https://docs.waymark.dev/security/hmac-signatures",
      },
    ],
  },
  {
    version: "v1.9.2",
    headline: "Edge-cached public roadmap feeds and faster range filter queries",
    channel: "stable",
    publishedOn: "2026-11-28",
    impactScore: 6,
    notice: {
      kind: "improvement",
      summary:
        "Composite index tuning and zero-copy JSONB projection cut p99 latency on filtered public changelog and roadmap queries.",
      latencyGainPct: 47.5,
    },
    links: [
      {
        label: "Benchmark Report",
        url: "https://docs.waymark.dev/engineering/query-latency-v1-9-2",
      },
    ],
  },
  {
    version: "v1.9.0",
    headline: "B2B seat-weighted customer feedback triage and plan-tier filters",
    channel: "stable",
    publishedOn: "2026-11-14",
    impactScore: 8,
    notice: {
      kind: "feature",
      summary:
        "Product teams can filter customer feature requests by account plan tier and minimum seat count to prioritize high-impact enterprise blockers.",
      docsUrl: "https://docs.waymark.dev/feedback/seat-triage",
    },
    links: [
      {
        label: "Triage Playbook",
        url: "https://docs.waymark.dev/feedback/seat-triage",
      },
    ],
  },
  {
    version: "v1.8.0",
    headline: "Scoped webhook subscribers for breaking-only and stable-only streams",
    channel: "stable",
    publishedOn: "2026-10-22",
    impactScore: 8,
    notice: {
      kind: "feature",
      summary:
        "Subscribers can narrow outbound release notifications to all channels, stable releases only, or breaking changes only.",
      docsUrl: "https://docs.waymark.dev/webhooks/channel-filters",
    },
    links: [
      {
        label: "Webhook Filters Reference",
        url: "https://docs.waymark.dev/webhooks/channel-filters",
      },
    ],
  },
  {
    version: "v2.1.0-beta.1",
    headline: "GitHub Actions OIDC release publisher with automatic tag metadata",
    channel: "beta",
    publishedOn: "2026-12-10",
    impactScore: 7,
    notice: {
      kind: "feature",
      summary:
        "Publish validated changelog entries directly from GitHub Actions workflows against POST /api/releases without long-lived static credentials.",
      docsUrl: "https://docs.waymark.dev/ci/github-actions",
    },
    links: [
      {
        label: "GitHub Action Starter",
        url: "https://docs.waymark.dev/ci/github-actions",
      },
    ],
  },
  {
    version: "v2.1.0-canary.4",
    headline: "Zero-allocation OpenAPI 3.1 schema serialization on cold start",
    channel: "canary",
    publishedOn: "2026-12-11",
    impactScore: 4,
    notice: {
      kind: "improvement",
      summary:
        "Precomputed validator metadata reduces memory churn and response latency on /api/openapi.json.",
      latencyGainPct: 24,
    },
  },
];

export const SEED_ROADMAP_ITEMS: readonly RoadmapItemBody[] = [
  {
    title: "Terraform provider for declarative webhook & channel management",
    stage: "in-progress",
    area: "webhooks",
    targetDate: "2027-01-20",
    upvotes: 184,
    tier: "pro",
    description:
      "Manage Waymark release webhook subscribers and channel filters as version-controlled HCL resources across staging and production.",
  },
  {
    title: "TypeScript & Go SDKs generated directly from /api/openapi.json",
    stage: "beta",
    area: "sdk",
    targetDate: "2026-12-22",
    upvotes: 149,
    tier: "all-plans",
    description:
      "Zero-dependency typed clients with built-in retry policies and discriminated-union response helpers.",
  },
  {
    title: "SAML SSO & SCIM directory group mapping for maintainer roles",
    stage: "planned",
    area: "security",
    targetDate: "2027-03-01",
    upvotes: 112,
    tier: "enterprise",
    description:
      "Map Okta and Entra ID security groups directly to Waymark maintainer and admin OIDC role claims.",
  },
  {
    title: "Embeddable in-app changelog widget with unread badge",
    stage: "planned",
    area: "dashboard",
    targetDate: "2027-02-10",
    upvotes: 96,
    tier: "all-plans",
    description:
      "CSP-safe web component that highlights new stable releases and breaking-change notices inside customer dashboards.",
  },
  {
    title: "Signed HMAC-SHA256 webhook delivery headers",
    stage: "shipped",
    area: "api",
    targetDate: "2026-12-09",
    upvotes: 215,
    tier: "pro",
    description:
      "Cryptographic payload signatures with timestamp replay protection on every outbound release webhook event.",
  },
];

export const SEED_FEEDBACK_ITEMS: readonly FeedbackItemBody[] = [
  {
    title: "Automatic PagerDuty change-event format on breaking-change releases",
    category: "integration",
    urgency: "blocking",
    planTier: "enterprise",
    teamSeats: 420,
    status: "planned",
    details:
      "Our SRE organization correlates production incidents against upstream vendor breaking changes and needs native PagerDuty Change Events v2 payloads.",
  },
  {
    title: "Filter changelog RSS and JSON feeds by product area",
    category: "feature-request",
    urgency: "important",
    planTier: "enterprise",
    teamSeats: 165,
    status: "under-review",
    details:
      "Security and SDK platform teams subscribe to separate Slack channels and want area-scoped release streams.",
  },
  {
    title: "GitHub CLI extension for drafting release notices from PR labels",
    category: "dx-ergonomics",
    urgency: "important",
    planTier: "team",
    teamSeats: 78,
    status: "open",
    details:
      "Generating the Release notice discriminated union from merged PRs labeled breaking-change or feature would save 15 minutes per deploy.",
  },
  {
    title: "Webhook test-ping endpoint to verify firewall egress rules",
    category: "feature-request",
    urgency: "important",
    planTier: "pro",
    teamSeats: 28,
    status: "under-review",
    details:
      "Allow maintainers to trigger a synthetic dry-run payload when registering a new corporate webhook receiver.",
  },
  {
    title: "Preserve date-range filter inputs in URL query parameters on share",
    category: "dx-ergonomics",
    urgency: "nice-to-have",
    planTier: "free",
    teamSeats: 6,
    status: "open",
    details:
      "Sharing a deep link to Q4 high-impact releases with stakeholders currently resets the publishedOn range filter on reload.",
  },
];

export const SEED_WEBHOOK_ENDPOINTS: readonly WebhookEndpointBody[] = [
  {
    label: "Slack #eng-releases Announcer",
    targetUrl: "https://hooks.waymark-demo.internal/slack/eng-releases",
    channelFilter: "stable-only",
    enabled: true,
    notes: "Posts production release summaries to customer-facing engineering channels.",
  },
  {
    label: "SRE Breaking-Change Gate",
    targetUrl: "https://hooks.waymark-demo.internal/pagerduty/change-events",
    channelFilter: "breaking-only",
    enabled: true,
    notes: "Pages release engineering on breaking schema or header migrations.",
  },
  {
    label: "Staging Canary Archive",
    targetUrl: "https://hooks.waymark-demo.internal/staging/changelog-sink",
    channelFilter: "all",
    enabled: false,
    notes: "Paused outside pre-release load testing windows.",
  },
];

const formEncoded = (entries: Readonly<Record<string, string>>): string =>
  Object.entries(entries)
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
    )
    .join("&");

const describeIssues = (
  issues: readonly Readonly<{ path: string; message: string }>[],
): string =>
  issues.map((issue) => `${issue.path || "(root)"}: ${issue.message}`).join("; ");

const readReleaseList = (
  reply: ReleaseListReply,
): StepResult<readonly string[]> => {
  switch (reply.kind) {
    case "ok":
      return {
        kind: "ok",
        value: reply.page.items.map((item) => item.version),
      };
    case "invalid":
      return { kind: "failed", reason: describeIssues(reply.issues) };
    case "unreachable":
      return { kind: "failed", reason: `unreachable: ${String(reply.cause)}` };
    case "unexpected":
      return { kind: "failed", reason: `unexpected status ${reply.status}` };
  }
};

const readReleaseCreate = (reply: ReleaseCreateReply): StepResult<true> => {
  switch (reply.kind) {
    case "created":
      return { kind: "ok", value: true };
    case "unauthenticated":
      return {
        kind: "failed",
        reason: "unauthenticated (provide WAYMARK_TOKEN or start dev:identity)",
      };
    case "forbidden":
      return {
        kind: "failed",
        reason: "forbidden (token requires maintainer or admin role)",
      };
    case "invalid":
      return { kind: "failed", reason: describeIssues(reply.issues) };
    case "too_large":
      return { kind: "failed", reason: "payload too large" };
    case "unreachable":
      return { kind: "failed", reason: `unreachable: ${String(reply.cause)}` };
    case "unexpected":
      return { kind: "failed", reason: `unexpected status ${reply.status}` };
  }
};

const readRoadmapList = (
  reply: RoadmapItemListReply,
): StepResult<readonly string[]> => {
  switch (reply.kind) {
    case "ok":
      return {
        kind: "ok",
        value: reply.page.items.map((item) => item.title),
      };
    case "invalid":
      return { kind: "failed", reason: describeIssues(reply.issues) };
    case "unreachable":
      return { kind: "failed", reason: `unreachable: ${String(reply.cause)}` };
    case "unexpected":
      return { kind: "failed", reason: `unexpected status ${reply.status}` };
  }
};

const readRoadmapCreate = (reply: RoadmapItemCreateReply): StepResult<true> => {
  switch (reply.kind) {
    case "created":
      return { kind: "ok", value: true };
    case "unauthenticated":
      return { kind: "failed", reason: "unauthenticated" };
    case "forbidden":
      return { kind: "failed", reason: "forbidden" };
    case "invalid":
      return { kind: "failed", reason: describeIssues(reply.issues) };
    case "too_large":
      return { kind: "failed", reason: "payload too large" };
    case "unreachable":
      return { kind: "failed", reason: `unreachable: ${String(reply.cause)}` };
    case "unexpected":
      return { kind: "failed", reason: `unexpected status ${reply.status}` };
  }
};

const readFeedbackList = (
  reply: FeedbackItemListReply,
): StepResult<readonly string[]> => {
  switch (reply.kind) {
    case "ok":
      return {
        kind: "ok",
        value: reply.page.items.map((item) => item.title),
      };
    case "invalid":
      return { kind: "failed", reason: describeIssues(reply.issues) };
    case "unreachable":
      return { kind: "failed", reason: `unreachable: ${String(reply.cause)}` };
    case "unexpected":
      return { kind: "failed", reason: `unexpected status ${reply.status}` };
  }
};

const readFeedbackCreate = (
  reply: FeedbackItemCreateReply,
): StepResult<true> => {
  switch (reply.kind) {
    case "created":
      return { kind: "ok", value: true };
    case "unauthenticated":
      return { kind: "failed", reason: "unauthenticated" };
    case "invalid":
      return { kind: "failed", reason: describeIssues(reply.issues) };
    case "too_large":
      return { kind: "failed", reason: "payload too large" };
    case "unreachable":
      return { kind: "failed", reason: `unreachable: ${String(reply.cause)}` };
    case "unexpected":
      return { kind: "failed", reason: `unexpected status ${reply.status}` };
  }
};

const readWebhookList = (
  reply: WebhookEndpointListReply,
): StepResult<readonly string[]> => {
  switch (reply.kind) {
    case "ok":
      return {
        kind: "ok",
        value: reply.page.items.map((item) => item.label),
      };
    case "unauthenticated":
      return { kind: "failed", reason: "unauthenticated" };
    case "forbidden":
      return { kind: "failed", reason: "forbidden" };
    case "invalid":
      return { kind: "failed", reason: describeIssues(reply.issues) };
    case "unreachable":
      return { kind: "failed", reason: `unreachable: ${String(reply.cause)}` };
    case "unexpected":
      return { kind: "failed", reason: `unexpected status ${reply.status}` };
  }
};

const readWebhookCreate = (
  reply: WebhookEndpointCreateReply,
): StepResult<true> => {
  switch (reply.kind) {
    case "created":
      return { kind: "ok", value: true };
    case "unauthenticated":
      return { kind: "failed", reason: "unauthenticated" };
    case "forbidden":
      return { kind: "failed", reason: "forbidden" };
    case "invalid":
      return { kind: "failed", reason: describeIssues(reply.issues) };
    case "too_large":
      return { kind: "failed", reason: "payload too large" };
    case "unreachable":
      return { kind: "failed", reason: `unreachable: ${String(reply.cause)}` };
    case "unexpected":
      return { kind: "failed", reason: `unexpected status ${reply.status}` };
  }
};

const populateResource = async <TItem>(
  items: readonly TItem[],
  existing: readonly string[],
  keyOf: (item: TItem) => string,
  createOne: (item: TItem) => Promise<StepResult<true>>,
): Promise<StepResult<ResourceSeedCount>> =>
  items.reduce<Promise<StepResult<ResourceSeedCount>>>(
    async (pending, item) => {
      const current = await pending;

      if (current.kind === "failed") return current;
      if (existing.includes(keyOf(item))) {
        return {
          kind: "ok",
          value: {
            created: current.value.created,
            skipped: current.value.skipped + 1,
          },
        };
      }

      const created = await createOne(item);

      return created.kind === "failed"
        ? created
        : {
            kind: "ok",
            value: {
              created: current.value.created + 1,
              skipped: current.value.skipped,
            },
          };
    },
    Promise.resolve({ kind: "ok", value: { created: 0, skipped: 0 } }),
  );

/**
 * Seeds releases, roadmap milestones, customer feedback requests, and release
 * webhook endpoints idempotently via the generated Formation fetch clients.
 */
export const seedWaymark = async (
  options: SeedOptions,
): Promise<SeedOutcome> => {
  const baseUrl = options.url.replace(/\/+$/, "");
  const shared = {
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    ...(options.token === undefined
      ? {}
      : { headers: { authorization: `Bearer ${options.token}` } }),
  };

  const releases = createReleaseClient({
    url: `${baseUrl}/releases`,
    ...shared,
  });
  const roadmapItems = createRoadmapItemClient({
    url: `${baseUrl}/roadmap-items`,
    ...shared,
  });
  const feedbackItems = createFeedbackItemClient({
    url: `${baseUrl}/feedback-items`,
    ...shared,
  });
  const webhookEndpoints = createWebhookEndpointClient({
    url: `${baseUrl}/webhook-endpoints`,
    ...shared,
  });

  const existingReleases = readReleaseList(await releases.list({ limit: 200 }));
  if (existingReleases.kind === "failed") {
    return {
      kind: "failed",
      resource: "releases",
      reason: existingReleases.reason,
    };
  }

  const seededReleases = await populateResource(
    SEED_RELEASES,
    existingReleases.value,
    (item) => item.version,
    async (item) => readReleaseCreate(await releases.create(item)),
  );
  if (seededReleases.kind === "failed") {
    return {
      kind: "failed",
      resource: "releases",
      reason: seededReleases.reason,
    };
  }

  const existingRoadmap = readRoadmapList(
    await roadmapItems.list({ limit: 200 }),
  );
  if (existingRoadmap.kind === "failed") {
    return {
      kind: "failed",
      resource: "roadmap-items",
      reason: existingRoadmap.reason,
    };
  }

  const seededRoadmap = await populateResource(
    SEED_ROADMAP_ITEMS,
    existingRoadmap.value,
    (item) => item.title,
    async (item) => readRoadmapCreate(await roadmapItems.create(item)),
  );
  if (seededRoadmap.kind === "failed") {
    return {
      kind: "failed",
      resource: "roadmap-items",
      reason: seededRoadmap.reason,
    };
  }

  const existingFeedback = readFeedbackList(
    await feedbackItems.list({ limit: 200 }),
  );
  if (existingFeedback.kind === "failed") {
    return {
      kind: "failed",
      resource: "feedback-items",
      reason: existingFeedback.reason,
    };
  }

  const seededFeedback = await populateResource(
    SEED_FEEDBACK_ITEMS,
    existingFeedback.value,
    (item) => item.title,
    async (item) => readFeedbackCreate(await feedbackItems.create(item)),
  );
  if (seededFeedback.kind === "failed") {
    return {
      kind: "failed",
      resource: "feedback-items",
      reason: seededFeedback.reason,
    };
  }

  const existingWebhooks = readWebhookList(
    await webhookEndpoints.list({ limit: 200 }),
  );
  if (existingWebhooks.kind === "failed") {
    return {
      kind: "failed",
      resource: "webhook-endpoints",
      reason: existingWebhooks.reason,
    };
  }

  const seededWebhooks = await populateResource(
    SEED_WEBHOOK_ENDPOINTS,
    existingWebhooks.value,
    (item) => item.label,
    async (item) => readWebhookCreate(await webhookEndpoints.create(item)),
  );
  if (seededWebhooks.kind === "failed") {
    return {
      kind: "failed",
      resource: "webhook-endpoints",
      reason: seededWebhooks.reason,
    };
  }

  return {
    kind: "ok",
    counts: {
      releases: seededReleases.value,
      roadmapItems: seededRoadmap.value,
      feedbackItems: seededFeedback.value,
      webhookEndpoints: seededWebhooks.value,
    },
  };
};

/**
 * Exchanges a PKCE authorization code against the local development identity
 * provider (`dev/identity.ts`) so `npm run seed` works with zero manual token
 * copying while `npm run dev` is running.
 */
export const mintDevToken = async (
  issuer: string,
  transport: typeof fetch = fetch,
): Promise<DevTokenOutcome> => {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const redirectUri = "http://localhost:5173/";
  const clientId = "waymark-seed";

  try {
    const authorized = await transport(`${issuer}/authorize`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: formEncoded({
        client_id: clientId,
        response_type: "code",
        redirect_uri: redirectUri,
        scope: "openid",
        code_challenge: challenge,
        code_challenge_method: "S256",
        sub: "waymark-seed",
        roles: "maintainer admin",
      }),
      redirect: "manual",
    });
    const code =
      URL.parse(authorized.headers.get("location") ?? "")?.searchParams.get(
        "code",
      ) ?? undefined;

    if (authorized.status !== 303 || code === undefined) {
      return {
        kind: "failed",
        reason: `Dev identity provider at ${issuer} answered ${authorized.status} without a code.`,
      };
    }

    const redeemed = await transport(`${issuer}/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: formEncoded({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: redirectUri,
        code_verifier: verifier,
      }),
    });

    if (!redeemed.ok) {
      return {
        kind: "failed",
        reason: `Token exchange at ${issuer}/token answered ${redeemed.status}.`,
      };
    }

    const body = (await redeemed.json()) as Readonly<{
      access_token?: unknown;
    }>;

    return typeof body.access_token === "string" && body.access_token !== ""
      ? { kind: "issued", token: body.access_token }
      : {
          kind: "failed",
          reason: `Token response from ${issuer}/token carried no access_token.`,
        };
  } catch (cause) {
    return {
      kind: "failed",
      reason: `Could not reach dev identity provider at ${issuer} (${String(cause)}). Start \`npm run dev\` first or set WAYMARK_TOKEN.`,
    };
  }
};

const runCli = async (): Promise<void> => {
  const apiUrl =
    process.env["WAYMARK_API_URL"] ??
    process.env["API_URL"] ??
    `http://localhost:${process.env["PORT"] ?? "3000"}`;
  const envToken = process.env["WAYMARK_TOKEN"]?.trim();
  const devIssuer =
    process.env["OIDC_ISSUER"] ??
    `http://localhost:${process.env["IDENTITY_PORT"] ?? "9090"}`;

  const resolvedToken: DevTokenOutcome =
    envToken !== undefined && envToken !== ""
      ? { kind: "issued", token: envToken }
      : await mintDevToken(devIssuer);

  if (resolvedToken.kind === "failed") {
    console.error(`Waymark seed aborted: ${resolvedToken.reason}`);
    process.exit(1);
  }

  const outcome = await seedWaymark({
    url: apiUrl,
    token: resolvedToken.token,
  });

  switch (outcome.kind) {
    case "failed":
      console.error(
        `Waymark seed failed on ${outcome.resource}: ${outcome.reason}`,
      );
      process.exit(1);
      break;
    case "ok":
      console.log(`Seeded Waymark at ${apiUrl}:`);
      console.log(
        `  releases:          ${outcome.counts.releases.created} created, ${outcome.counts.releases.skipped} existing`,
      );
      console.log(
        `  roadmap-items:     ${outcome.counts.roadmapItems.created} created, ${outcome.counts.roadmapItems.skipped} existing`,
      );
      console.log(
        `  feedback-items:    ${outcome.counts.feedbackItems.created} created, ${outcome.counts.feedbackItems.skipped} existing`,
      );
      console.log(
        `  webhook-endpoints: ${outcome.counts.webhookEndpoints.created} created, ${outcome.counts.webhookEndpoints.skipped} existing`,
      );
      break;
  }
};

const invokedDirectly =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (invokedDirectly) {
  void runCli();
}
