import { existsSync } from "node:fs";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { getMeta, openReadOnly } from "./db.js";
import { startUpdateLoop } from "./updater.js";

const port = Number(process.env.PORT ?? 3000);
const dataDir = process.env.DATA_DIR ?? "data";
const databasePath = process.env.DB_PATH ?? join(dataDir, "osrs.db");

function numberFromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!(value >= 0)) {
    console.error(`${name} must be a number of 0 or more`);
    process.exit(2);
  }
  return value;
}

const list = (value: string | undefined) => (value ?? "").split(",").map((part) => part.trim()).filter(Boolean);

const updateIntervalHours = numberFromEnv("UPDATE_INTERVAL_HOURS", 6);
const apiKeys = list(process.env.API_KEY);
const corsOrigins = list(process.env.CORS_ORIGIN);
const appOptions = {
  apiKeys,
  rateLimitPerMinute: numberFromEnv("RATE_LIMIT_PER_MINUTE", 0),
  trustProxyHops: numberFromEnv("TRUST_PROXY_HOPS", 0),
  ...(corsOrigins.length > 0 ? { corsOrigin: corsOrigins } : {}),
};

let database = existsSync(databasePath) ? openReadOnly(databasePath) : undefined;

serve({ fetch: createApp(() => database, appOptions).fetch, port }, () => {
  console.log(`osrs-api listening on :${port}`);
});

if (updateIntervalHours === 0) {
  if (!database) console.warn(`No database at ${databasePath} and updates are off: serving /health only`);
} else {
  startUpdateLoop(
    {
      dataDir,
      databasePath,
      currentCacheId: () => {
        const id = database && getMeta(database).cacheId;
        return id ? Number(id) : undefined;
      },
      onUpdated: () => {
        const previous = database;
        database = openReadOnly(databasePath);
        previous?.close();
      },
    },
    updateIntervalHours * 60 * 60 * 1000,
  );
}
