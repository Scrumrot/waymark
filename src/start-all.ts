import { spawn, spawnSync } from "node:child_process";

// Single-container production entrypoint (`node dist/start-all.js`) for
// single-service hosts like Render Free Web Services:
//   1. Applies pending database migrations (`dist/migrate.js`).
//   2. Starts the Hono API (`dist/server.js`) on internal loopback only.
//   3. Starts the CSP front server (`dist/web-server.js`) on the public `PORT`,
//      serving the built React app and proxying `/api/*` to loopback.

const publicPort = (process.env["PORT"] ?? "8080").trim() || "8080";
const apiPort =
  (process.env["INTERNAL_API_PORT"] ?? "").trim() ||
  (publicPort === "3000" ? "3001" : "3000");

const migrated = spawnSync(process.execPath, ["dist/migrate.js"], {
  stdio: "inherit",
  env: process.env,
});

if (migrated.status !== 0) {
  process.exit(migrated.status ?? 1);
}

const api = spawn(process.execPath, ["dist/server.js"], {
  stdio: "inherit",
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: apiPort,
  },
});

const web = spawn(process.execPath, ["dist/web-server.js"], {
  stdio: "inherit",
  env: {
    ...process.env,
    PORT: publicPort,
    API_URL: `http://127.0.0.1:${apiPort}`,
  },
});

const children = [api, web] as const;

const forward = (signal: NodeJS.Signals): void => {
  children
    .filter((child) => child.exitCode === null && child.signalCode === null)
    .forEach((child) => {
      child.kill(signal);
    });
};

process.on("SIGTERM", () => forward("SIGTERM"));
process.on("SIGINT", () => forward("SIGINT"));

children.forEach((child) => {
  child.on("exit", (code) => {
    forward("SIGTERM");
    const allStopped = children.every(
      (other) => other.exitCode !== null || other.signalCode !== null,
    );
    if (allStopped || (code !== null && code !== 0)) {
      process.exit(code ?? 0);
    }
  });
});
