import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { openReadOnly } from "./db.js";

const port = Number(process.env.PORT ?? 3000);
const databasePath = process.env.DB_PATH ?? "data/osrs.db";

const database = existsSync(databasePath) ? openReadOnly(databasePath) : undefined;
if (!database) console.warn(`No database at ${databasePath}: serving /health only until game data is loaded`);

serve({ fetch: createApp(database).fetch, port }, () => {
  console.log(`osrs-api listening on :${port}`);
});
