import { buildOpenApi } from "./openapi.js";

/** The widest form of the spec (key and rate limit documented), so generated clients know about 401 and 429. */
process.stdout.write(`${JSON.stringify(buildOpenApi({ apiKeyRequired: true, rateLimited: true }), null, 2)}\n`);
