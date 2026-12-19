import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Undefined when the icons match the loaded cache, or the renderer has never been used. */
export async function staleIconsWarning(imagesDir: string, cacheId: string): Promise<string | undefined> {
  if (!existsSync(imagesDir)) return undefined;
  const rendered = await readFile(join(imagesDir, ".cache-id"), "utf8").catch(() => undefined);
  if (rendered === cacheId) return undefined;
  const from = rendered ? `are from cache ${rendered}` : "have no record of a completed render";
  return `Rendered images ${from}, but cache ${cacheId} is loaded. Run the icon renderer again: docker compose --profile icons run --rm icons`;
}
