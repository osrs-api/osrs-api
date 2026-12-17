import { existsSync } from "node:fs";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { getMeta, openReadOnly } from "./db.js";
import { startUpdateLoop } from "./updater.js";

const port = Number(process.env.PORT ?? 3000);
const dataDir = process.env.DATA_DIR ?? "data";
const databasePath = process.env.DB_PATH ?? join(dataDir, "osrs.db");
const updateIntervalHours = Number(process.env.UPDATE_INTERVAL_HOURS ?? 6);
if (!(updateIntervalHours >= 0)) {
  console.error("UPDATE_INTERVAL_HOURS must be a number of hours, or 0 to turn automatic updates off");
  process.exit(2);
}

let database = existsSync(databasePath) ? openReadOnly(databasePath) : undefined;

serve({ fetch: createApp(() => database).fetch, port }, () => {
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
