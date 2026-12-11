import {
  Box,
  Button,
  Chip,
  Divider,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";

import type { Navigation, Viewer } from "./pages";

export type HowToPageProps = Readonly<{
  url: string;
  viewer: Viewer;
  navigation: Navigation;
}>;

type StepCard = Readonly<{
  step: string;
  actor: string;
  title: string;
  body: string;
}>;

type MatrixRow = Readonly<{
  persona: string;
  who: string;
  releases: string;
  roadmap: string;
  feedback: string;
  webhooks: string;
}>;

const WORKFLOW_STEPS: readonly StepCard[] = [
  {
    step: "01",
    actor: "anyone",
    title: "Browse Public Changelog & Roadmap",
    body: "Visitors explore Releases, Roadmap-items, and community Feedback-items immediately with zero login wall — filtering by channel, stage, date range, or impact score.",
  },
  {
    step: "02",
    actor: "customer",
    title: "Sign In & Submit Feature Requests",
    body: "Click Sign in (Continue with GitHub or Email) to unlock + New on Feedback-items. Include urgency, plan tier, and team seat count so high-impact requests stand out.",
  },
  {
    step: "03",
    actor: "maintainer",
    title: "Triage by Seats & Plan Roadmap",
    body: "Maintainers filter Feedback-items by teamSeats >= 50 and blocking urgency, move triage status from open to planned, and publish milestones on Roadmap-items.",
  },
  {
    step: "04",
    actor: "CI / maintainer",
    title: "Ship Releases via GitHub Actions or UI",
    body: "Publish feature, improvement, or breaking-change notices (with migration steps) from the UI or automatically from GitHub Releases, and manage Webhook-endpoints.",
  },
];

const ROLE_MATRIX: readonly MatrixRow[] = [
  {
    persona: "anonymous",
    who: "Unauthenticated visitor",
    releases: "List, filter, sort & view details",
    roadmap: "List, filter, sort & view details",
    feedback: "List & filter only (record details locked)",
    webhooks: "Hidden from navigation (401)",
  },
  {
    persona: "customer",
    who: "Signed in via GitHub / Email",
    releases: "List, filter, sort & view details",
    roadmap: "List, filter, sort & view details",
    feedback: "+ New request & read record details",
    webhooks: "Hidden from navigation (403)",
  },
  {
    persona: "maintainer",
    who: "Product team & GitHub Actions CI",
    releases: "+ New & Edit releases",
    roadmap: "+ New & Edit milestones",
    feedback: "+ New, read & triage status",
    webhooks: "Tab visible · + New & Edit endpoints",
  },
  {
    persona: "admin",
    who: "Workspace owner",
    releases: "Full access + Delete",
    roadmap: "Full access + Delete",
    feedback: "Full access + Delete",
    webhooks: "Full access + Delete",
  },
];

const resolvedApiOrigin = (url: string): string =>
  url.startsWith("http://") || url.startsWith("https://")
    ? url
    : `${typeof window === "undefined" ? "https://waymark-420m.onrender.com" : window.location.origin}${url}`;

const publicQuerySnippet = (apiBase: string): string =>
  [
    `# 1. Filter releases for one specific repository (no token needed)`,
    `curl -sS "${apiBase}/releases?repo=Scrumrot/formationjs&channel=stable&sort=-impactScore"`,
    ``,
    `# 2. Enterprise & 50+ seat customer requests for a repository`,
    `curl -sS "${apiBase}/feedback-items?repo=Scrumrot/formationjs&teamSeats.from=50&sort=-teamSeats"`,
    ``,
    `# 3. Live OpenAPI 3.1 specification (generated from route validators)`,
    `curl -sS "${apiBase}/openapi.json"`,
  ].join("\n");

const ciReleaseSnippet = (apiBase: string): string =>
  [
    `# Publish a release for any GitHub repository (repo defaults to Scrumrot/formationjs if omitted)`,
    `curl -sS -X POST "${apiBase}/releases" \\`,
    `  -H "Authorization: Bearer $WAYMARK_TOKEN" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{`,
    `    "repo": "Scrumrot/formationjs",`,
    `    "version": "v2.0.0",`,
    `    "headline": "Signed release webhooks and cursor pagination",`,
    `    "channel": "stable",`,
    `    "publishedOn": "2026-12-11",`,
    `    "impactScore": 9,`,
    `    "notice": {`,
    `      "kind": "breaking-change",`,
    `      "summary": "All webhook deliveries now carry HMAC-SHA256 signatures.",`,
    `      "affectedVersions": "< v2.0.0",`,
    `      "migrationGuide": "Verify X-Waymark-Signature-256 against your endpoint secret before upgrading."`,
    `    },`,
    `    "links": [{ "label": "Migration Docs", "url": "https://github.com/Scrumrot/waymark" }]`,
    `  }'`,
  ].join("\n");

const codeBlockSx = {
  m: 0,
  p: 2,
  borderRadius: 1.5,
  bgcolor: "#0f172a",
  color: "#e2e8f0",
  fontSize: "0.78rem",
  lineHeight: 1.6,
  overflowX: "auto",
  fontFamily:
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
} as const;

export const HowToPage = ({ url, viewer, navigation }: HowToPageProps) => {
  const apiBase = resolvedApiOrigin(url);
  const currentRole =
    viewer.kind === "anonymous"
      ? "anonymous visitor"
      : viewer.roles.length > 0
        ? viewer.roles.join(" · ")
        : "customer (signed-in)";

  return (
    <Stack spacing={3}>
      <Paper variant="outlined" sx={{ p: { xs: 2.5, md: 3.5 }, bgcolor: "background.paper" }}>
        <Stack spacing={2}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1.5}
            sx={{
              alignItems: { xs: "flex-start", sm: "center" },
              justifyContent: "space-between",
            }}
          >
            <Box>
              <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 0.5 }}>
                How to Waymark
              </Typography>
              <Typography variant="body1" color="text.secondary">
                Product guide &amp; API quickstart for browsing releases, submitting customer feedback, triaging roadmap milestones, and automating changelogs from GitHub Actions.
              </Typography>
            </Box>
            <Chip
              label={`Viewing as: ${currentRole}`}
              size="small"
              sx={{ fontWeight: 600, flexShrink: 0 }}
            />
          </Stack>
          <Stack direction="row" spacing={1.5} sx={{ flexWrap: "wrap", rowGap: 1 }}>
            <Button
              variant="contained"
              size="small"
              component="a"
              {...navigation.linkTo("/releases")}
            >
              Browse Releases
            </Button>
            <Button
              variant="outlined"
              size="small"
              component="a"
              {...navigation.linkTo("/roadmap-items")}
            >
              Explore Roadmap
            </Button>
            <Button
              variant="outlined"
              size="small"
              component="a"
              {...navigation.linkTo("/feedback-items")}
            >
              Customer Feedback
            </Button>
            <Button
              variant="text"
              size="small"
              component="a"
              href={`${url}/openapi.json`}
              target="_blank"
              rel="noreferrer"
            >
              OpenAPI 3.1 JSON
            </Button>
          </Stack>
        </Stack>
      </Paper>

      <Box>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 1.5 }}>
          1. The 4-Step Product Loop
        </Typography>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              sm: "repeat(2, minmax(0, 1fr))",
              lg: "repeat(4, minmax(0, 1fr))",
            },
            gap: 2,
          }}
        >
          {WORKFLOW_STEPS.map((item) => (
            <Paper
              key={item.step}
              variant="outlined"
              sx={{ p: 2.25, display: "flex", flexDirection: "column", gap: 1 }}
            >
              <Stack
                direction="row"
                sx={{ alignItems: "center", justifyContent: "space-between" }}
              >
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 800, color: "primary.main", letterSpacing: "0.06em" }}
                >
                  STEP {item.step}
                </Typography>
                <Chip size="small" label={item.actor} variant="outlined" />
              </Stack>
              <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
                {item.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.55 }}>
                {item.body}
              </Typography>
            </Paper>
          ))}
        </Box>
      </Box>

      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 0.5 }}>
          2. Roles &amp; Permissions Across Tabs
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Waymark verifies OIDC access tokens server-side and asks <code>/api/whoami</code> which actions to unlock — tokens are kept strictly in memory and never stored in <code>localStorage</code>.
        </Typography>
        <TableContainer>
          <Table size="small" aria-label="Role permissions matrix">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700 }}>Role</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Releases</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Roadmap-items</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Feedback-items</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Webhook-endpoints</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {ROLE_MATRIX.map((row) => (
                <TableRow key={row.persona}>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {row.persona}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {row.who}
                    </Typography>
                  </TableCell>
                  <TableCell>{row.releases}</TableCell>
                  <TableCell>{row.roadmap}</TableCell>
                  <TableCell>{row.feedback}</TableCell>
                  <TableCell>{row.webhooks}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
        <Stack spacing={2}>
          <Box>
            <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 0.5 }}>
              3. Multi-Repository Filtering, Ranges &amp; Deep Links
            </Typography>
            <Typography variant="body2" color="text.secondary">
              One Waymark instance tracks as many repositories as you connect. Every release, roadmap milestone, feedback item, and webhook carries a <strong>Repository</strong> (<code>repo</code>, such as <code>Scrumrot/formationjs</code> or <code>Scrumrot/formstand</code>) as its first column and top filter box.
            </Typography>
          </Box>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={2}
            divider={<Divider orientation="vertical" flexItem />}
          >
            <Box sx={{ flex: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                In the Browser UI
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                Set any combination of dropdowns, numbers, or calendar dates above a table and press <strong>Apply</strong> (or <strong>Enter</strong>). Click a column header once for ascending order, twice for descending, and a third time to reset. Press <strong>View</strong> on any row to open its shareable deep link (such as <code>/releases/&lt;id&gt;</code>).
              </Typography>
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                Dynamic Release Notice Picker
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                When a maintainer clicks <strong>New</strong> on <strong>Releases</strong>, the <strong>Release Notice</strong> branch selector dynamically adapts its fields: <em>Feature</em> asks for an optional Docs URL, <em>Improvement</em> tracks Latency Gain (%), and <em>Breaking Change</em> enforces Affected Versions and a Migration Guide.
              </Typography>
            </Box>
          </Stack>
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
        <Stack spacing={2}>
          <Box>
            <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 0.5 }}>
              4. Automate Releases from GitHub Actions or curl
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Connect any repository by minting an OIDC Machine-to-Machine token with the <code>maintainer</code> role (see <code>docs/publish-to-waymark.yml</code> in the Waymark repository) and posting directly to <code>POST {url}/releases</code>.
            </Typography>
          </Box>
          <Box component="pre" sx={codeBlockSx}>
            {publicQuerySnippet(apiBase)}
          </Box>
          <Box component="pre" sx={codeBlockSx}>
            {ciReleaseSnippet(apiBase)}
          </Box>
        </Stack>
      </Paper>
    </Stack>
  );
};
