import {
  Alert,
  AlertTitle,
  AppBar,
  Box,
  Button,
  Chip,
  Container,
  Paper,
  Stack,
  Tab,
  Tabs,
  Toolbar,
  Typography,
} from "@mui/material";
import { useMemo, useState } from "react";
import type { ReactElement } from "react";

import { API_URL } from "./api";
import { HowToPage } from "./HowToPage";
import type { Api, AppPage, Navigation, Viewer } from "./pages";
import { authentication, pages } from "./pages";
import { go, linkTo, usePath } from "./router";
import type { Session } from "./session";
import { SIGNS_IN, useSession } from "./session";

// The app around the pages: its bar, its navigation, and what is drawn in
// place of a page when there is none to draw. This file is the project's own.
//
// The pages themselves are not listed here. `./pages` is generated from
// formation.config.json and holds one for every resource, with who each is
// shown to, so a resource that is added turns up in the navigation without
// this file changing. Change this file for how the app looks and is laid out.

const TITLE = "Waymark";
const TAGLINE = "Changelog · Roadmap · Customer Feedback";
const HOW_TO_PATH = "/how-to";

type Ready = Extract<Session, { kind: "ready" }>;

/**
 * How a page changes page: this app's own router, handed to every page.
 * Nothing generated imports `./router`, so replacing that file with a router
 * of your choosing means changing this line and no page.
 */
const NAVIGATION: Navigation = { go, linkTo };

/**
 * What a path asks for: one of the pages, one record of a page that has a
 * page for one, or nothing this app has.
 */
type Asked =
  | Readonly<{ kind: "page"; page: AppPage }>
  | Readonly<{
      kind: "record";
      page: AppPage;
      record: NonNullable<AppPage["record"]>;
      /** The record's key, as text. */
      id: string;
    }>
  | Readonly<{ kind: "nothing" }>;

export type ApiCalloutProps = Readonly<{
  url: string;
}>;

type ShownProps = Readonly<{
  asked: Exclude<Asked, { kind: "nothing" }>;
  session: Ready;
  url: string;
}>;

type BodyProps = Readonly<{
  session: Session;
  url: string;
  path: string;
}>;

export type FrameProps = Readonly<{
  session: Session;
  /** Where the service is. Left out, where the build says: `/api`. */
  url?: string;
  /**
   * How the service asks who is calling, where it asks and this app has no
   * way to answer. Given, that is all that is drawn: see `App`.
   */
  unanswered?: string;
}>;

/**
 * Human-readable role badge text for a signed-in viewer. Callers with no
 * service roles are signed-in customers who can still submit and inspect
 * feedback items.
 */
const roleLabelOf = (viewer: Viewer): string | undefined => {
  switch (viewer.kind) {
    case "anonymous":
      return undefined;
    case "signed-in":
      return viewer.roles.length > 0 ? viewer.roles.join(" · ") : "customer";
  }
};

const ciCurlSnippet = (url: string): string =>
  [
    `# Publish a release directly from GitHub Actions CI or curl`,
    `curl -sS -X POST "${url}/releases" \\`,
    `  -H "Authorization: Bearer $WAYMARK_TOKEN" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{`,
    `    "repo": "Scrumrot/formationjs",`,
    `    "version": "v2.1.0",`,
    `    "headline": "Zero-downtime webhook replay and cursor pagination",`,
    `    "channel": "stable",`,
    `    "publishedOn": "2026-12-11",`,
    `    "impactScore": 8,`,
    `    "notice": {`,
    `      "kind": "feature",`,
    `      "summary": "Replay failed webhook deliveries from any checkpoint via API or UI.",`,
    `      "docsUrl": "https://docs.waymark.dev/webhooks/replay"`,
    `    },`,
    `    "links": [{ "label": "Docs", "url": "https://docs.waymark.dev/changelog/v2-1-0" }]`,
    `  }'`,
  ].join("\n");

/**
 * A segment of a path as the text it stands for, or `undefined` for one that
 * stands for none ("%" and then not two hex digits, say). An address is
 * whatever somebody typed, so this is an answer and not an exception.
 */
const decoded = (segment: string): string | undefined => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
};

/**
 * What a path asks for. A page is at its own path, and one of its records is
 * one segment under it: `/releases`, and `/releases/42`. Anything deeper is
 * nothing here.
 */
const askedAt = (path: string): Asked => {
  const page = pages.find((candidate) => candidate.path === path);
  const owner = pages.find(
    (candidate) =>
      candidate.record !== undefined && path.startsWith(`${candidate.path}/`),
  );
  const segment = owner === undefined ? "" : path.slice(owner.path.length + 1);
  const id =
    segment === "" || segment.includes("/") ? undefined : decoded(segment);

  return page !== undefined
    ? { kind: "page", page }
    : owner?.record === undefined || id === undefined
      ? { kind: "nothing" }
      : { kind: "record", page: owner, record: owner.record, id };
};

/**
 * Compact collapsible API-first callout. Uses conditional rendering and MUI
 * `sx` styles rather than height-transition wrappers so strict CSP headers
 * (without `unsafe-inline` style attributes) never block rendering.
 * Rendered in a `Paper` rather than `Alert` so `role="alert"` stays reserved
 * for actual problems.
 */
export const ApiCallout = ({ url }: ApiCalloutProps) => {
  const [open, setOpen] = useState(false);

  return (
    <Paper
      variant="outlined"
      sx={{
        mb: 2.5,
        px: 2,
        py: 1.25,
        bgcolor: "background.paper",
        borderColor: "divider",
      }}
    >
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{
          alignItems: { xs: "flex-start", sm: "center" },
          justifyContent: "space-between",
        }}
      >
        <Box>
          <Typography variant="subtitle2" component="div" sx={{ fontWeight: 600 }}>
            API-First Release Automation
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Every changelog entry, roadmap milestone, and customer request is backed by a validated REST API and live OpenAPI 3.1 contract.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
          <Button
            size="small"
            variant="text"
            component="a"
            {...linkTo(HOW_TO_PATH)}
          >
            How to Waymark
          </Button>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setOpen((current) => !current)}
            aria-expanded={open}
          >
            Push from GitHub Actions / curl
          </Button>
        </Stack>
      </Stack>
      {open ? (
        <Box
          component="pre"
          sx={{
            mt: 1.5,
            mb: 0,
            p: 1.5,
            borderRadius: 1,
            bgcolor: "#0f172a",
            color: "#e2e8f0",
            fontSize: "0.78rem",
            lineHeight: 1.55,
            overflowX: "auto",
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
          }}
        >
          {ciCurlSnippet(url)}
        </Box>
      ) : null}
    </Paper>
  );
};

/** One page, handed how to reach the service, who is looking, and how to go elsewhere. */
const Shown = ({ asked, session, url }: ShownProps) => {
  // The same object until one of the two changes: a page takes a new one as a
  // reason to load again.
  const api = useMemo<Api>(
    () => ({ url, fetch: session.fetch }),
    [url, session.fetch],
  );

  return asked.kind === "page" ? (
    <asked.page.Page
      api={api}
      viewer={session.viewer}
      navigation={NAVIGATION}
    />
  ) : (
    <asked.record.Page
      api={api}
      viewer={session.viewer}
      navigation={NAVIGATION}
      id={asked.id}
    />
  );
};

/** What is said in place of a page, where the path the browser is at has none to draw. */
const noPage = (path: string, withheld: boolean): ReactElement =>
  pages.length === 0 ? (
    <Alert severity="info">
      No resource of this project has a page yet. Add one to
      formation.config.json and run npm run sync.
    </Alert>
  ) : withheld ? (
    // The page is there and this viewer is not shown it. Said as that, and
    // not as a page that does not exist: they may have been sent the address.
    <Alert severity="warning">You are not permitted to see this page.</Alert>
  ) : (
    <Alert severity="info">There is no page at {path}.</Alert>
  );

/**
 * Everything under the bar, which is a different thing for each state the
 * session can be in. A `switch` with no default, so that a state added to
 * `Session` does not compile until it is given something to draw.
 */
const body = ({ session, url, path }: BodyProps): ReactElement => {
  switch (session.kind) {
    case "starting":
      return (
        <Container component="main" sx={{ py: 3 }}>
          <Typography color="text.secondary">
            Finding out who you are...
          </Typography>
        </Container>
      );
    case "signed-out":
      return (
        <Container component="main" sx={{ py: 3 }}>
          <Alert
            severity={session.said === undefined ? "info" : "warning"}
            action={
              <Button color="inherit" size="small" onClick={session.signIn}>
                Sign in
              </Button>
            }
          >
            {session.said ?? "Sign in to go on."}
          </Alert>
        </Container>
      );
    case "ready": {
      const shown = pages.filter((page) => page.shownTo(session.viewer));
      // The root is the first page this viewer has, so the app opens on
      // something and not on a greeting.
      const asked: Asked =
        path === "/" && shown[0] !== undefined
          ? { kind: "page", page: shown[0] }
          : askedAt(path);
      // A list and one of its records are shown by rules of their own: who
      // may list is not always who may read one.
      const permitted =
        (asked.kind === "page" && asked.page.shownTo(session.viewer)) ||
        (asked.kind === "record" && asked.record.shownTo(session.viewer));

      return (
        <>
          <Box
            component="nav"
            aria-label="Pages"
            sx={{
              borderBottom: 1,
              borderColor: "divider",
              bgcolor: "background.paper",
            }}
          >
            {/* In the same column as the page under it, so the names line up
                with what they open. */}
            <Container>
              {/* A record's page is under its list's name. `false` where the
                  viewer has no such tab, which is the one value Tabs takes
                  for "none of these". */}
              <Tabs
                value={
                  asked.kind !== "nothing" && shown.includes(asked.page)
                    ? asked.page.path
                    : false
                }
                variant="scrollable"
                scrollButtons="auto"
              >
                {shown.map((page) => (
                  <Tab
                    key={page.path}
                    value={page.path}
                    label={page.title}
                    component="a"
                    {...linkTo(page.path)}
                  />
                ))}
              </Tabs>
            </Container>
          </Box>
          <Container component="main" sx={{ py: 3 }}>
            {path === HOW_TO_PATH ? (
              <HowToPage
                url={url}
                viewer={session.viewer}
                navigation={NAVIGATION}
              />
            ) : (
              <>
                <ApiCallout url={url} />
                {asked.kind === "nothing" || !permitted ? (
                  // Something is there and this viewer is not shown it, or
                  // nothing is.
                  noPage(path, asked.kind !== "nothing")
                ) : (
                  // Keyed by where it is, so that going from one page to another
                  // starts the new one from nothing and not from the last one's
                  // list. A list is where its page is whatever path led to it
                  // (the root leads to the first), and a record is at its own.
                  <Shown
                    key={asked.kind === "page" ? asked.page.path : path}
                    asked={asked}
                    session={session}
                    url={url}
                  />
                )}
              </>
            )}
          </Container>
        </>
      );
    }
  }
};

/**
 * The app, given its session. Apart from `App` so that a test can draw it as
 * anybody, against a service of its own.
 */
export const Frame = ({ session, url = API_URL, unanswered }: FrameProps) => {
  const path = usePath();
  const roleBadge =
    session.kind === "ready" ? roleLabelOf(session.viewer) : undefined;

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#f8fafc" }}>
      <AppBar
        position="static"
        elevation={0}
        sx={{
          bgcolor: "#0f172a",
          borderBottom: 1,
          borderColor: "rgba(255, 255, 255, 0.12)",
        }}
      >
        <Container>
          <Toolbar disableGutters sx={{ gap: 1.5, minHeight: 60 }}>
            <Stack
              direction="row"
              spacing={1.5}
              sx={{ flexGrow: 1, alignItems: "baseline" }}
            >
              <Typography
                variant="h6"
                component="div"
                sx={{ fontWeight: 700, letterSpacing: "-0.02em" }}
              >
                {TITLE}
              </Typography>
              <Typography
                variant="caption"
                component="div"
                sx={{
                  display: { xs: "none", md: "block" },
                  color: "rgba(226, 232, 240, 0.78)",
                }}
              >
                {TAGLINE}
              </Typography>
            </Stack>
            <Button
              color="inherit"
              size="small"
              component="a"
              {...linkTo(HOW_TO_PATH)}
              sx={{
                textTransform: "none",
                fontWeight: path === HOW_TO_PATH ? 700 : 500,
                bgcolor:
                  path === HOW_TO_PATH
                    ? "rgba(56, 189, 248, 0.2)"
                    : "transparent",
                color:
                  path === HOW_TO_PATH
                    ? "#bae6fd"
                    : "rgba(226, 232, 240, 0.92)",
              }}
            >
              How to Waymark
            </Button>
            <Button
              color="inherit"
              size="small"
              component="a"
              href={`${url}/openapi.json`}
              target="_blank"
              rel="noreferrer"
              sx={{
                textTransform: "none",
                color: "rgba(226, 232, 240, 0.92)",
              }}
            >
              OpenAPI 3.1 Spec
            </Button>
            {roleBadge !== undefined ? (
              <Chip
                size="small"
                label={roleBadge}
                sx={{
                  bgcolor: "rgba(56, 189, 248, 0.18)",
                  color: "#bae6fd",
                  fontWeight: 600,
                  height: 24,
                }}
              />
            ) : null}
            {session.kind === "ready" && session.name !== undefined ? (
              <Typography variant="body2" sx={{ color: "#f8fafc" }}>
                {session.name}
              </Typography>
            ) : null}
            {session.kind === "ready" &&
            session.viewer.kind === "anonymous" &&
            session.signIn !== undefined ? (
              <Button
                color="inherit"
                variant="outlined"
                size="small"
                onClick={session.signIn}
                sx={{ borderColor: "rgba(226, 232, 240, 0.4)" }}
              >
                Sign in
              </Button>
            ) : null}
            {session.kind === "ready" && session.signOut !== undefined ? (
              <Button color="inherit" size="small" onClick={session.signOut}>
                Sign out
              </Button>
            ) : null}
          </Toolbar>
        </Container>
      </AppBar>
      {unanswered !== undefined ? (
        <Container component="main" sx={{ py: 3 }}>
          <Alert severity="error">
            <AlertTitle>This app cannot sign anyone in</AlertTitle>
            formation.config.json says the service asks who is calling
            (&quot;auth&quot;: &quot;
            {unanswered}&quot;), and src/web/session.ts signs nobody in. Every
            request would be refused. Make src/web/session.ts sign people in the
            way the service checks them.
          </Alert>
        </Container>
      ) : (
        body({ session, url, path })
      )}
    </Box>
  );
};

/** The prop, where there is something to say. Left out and not passed as undefined. */
const withUnanswered = (
  asked: string | undefined,
): Pick<FrameProps, "unanswered"> =>
  asked === undefined ? {} : { unanswered: asked };

/** The app, as `main.tsx` puts it on the page. */
export const App = () => {
  const session = useSession();

  // The service asks who is calling and this app has no way to say. Every
  // request would be answered 401, on every page, so it is said once, as what
  // it is: the project's two halves have come apart. Decided here and not in
  // `Frame`, which draws whatever session it is handed: this is about the
  // session this app would make for itself.
  return (
    <Frame
      session={session}
      {...(SIGNS_IN ? {} : withUnanswered(authentication))}
    />
  );
};
