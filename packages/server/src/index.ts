import { existsSync } from "node:fs";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { getMeta, openReadOnly, readRevision } from "./db.js";
import { staleIconsWarning } from "./icons.js";
import { startUpdateLoop, type UpdateStatus } from "./updater.js";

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
const iconDir = join(dataDir, "images", "items");
const appOptions = {
  apiKeys,
  iconDir,
  rateLimitPerMinute: numberFromEnv("RATE_LIMIT_PER_MINUTE", 0),
  trustProxyHops: numberFromEnv("TRUST_PROXY_HOPS", 0),
  ...(corsOrigins.length > 0 ? { corsOrigin: corsOrigins } : {}),
};

function openExisting(path: string) {
  if (!existsSync(path)) return undefined;
  const db = openReadOnly(path);
  try {
    getMeta(db);
    return db;
  } catch {
    console.warn(`${path} is not a usable database; serving 503 until it is rebuilt`);
    db.close();
    return undefined;
  }
}

let database = openExisting(databasePath);

let updateStatus: UpdateStatus = {};

async function warnIfIconsAreStale() {
  const revision = database && readRevision(database);
  const warning = revision && (await staleIconsWarning(iconDir, String(revision.id)));
  if (warning) console.warn(warning);
}

serve({ fetch: createApp(() => database, { ...appOptions, getUpdateStatus: () => updateStatus }).fetch, port }, () => {
  console.log(`osrs-api listening on :${port}`);
});

if (updateIntervalHours === 0) {
  if (!database) console.warn(`No database at ${databasePath} and updates are off: serving /health only`);
  void warnIfIconsAreStale();
} else {
  startUpdateLoop(
    {
      dataDir,
      databasePath,
      currentRevision: () => database && readRevision(database),
      onCheck: (status) => {
        updateStatus = status;
        void warnIfIconsAreStale();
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
