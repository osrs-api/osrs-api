import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Tests run against the client's source, so they do not need it built first.
    alias: { "@osrs-api/client": fileURLToPath(new URL("../client/src/index.ts", import.meta.url)) },
  },
  test: { environment: "jsdom" },
});
