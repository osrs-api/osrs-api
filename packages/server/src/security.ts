import type { Context, MiddlewareHandler } from "hono";

export interface RateLimitOptions {
  limitPerMinute: number;
  trustProxyHops: number;
}

const WINDOW_MS = 60_000;

/**
 * The socket address is the client unless the server sits behind `trustProxyHops` proxies, in which
 * case the address that many entries from the end of X-Forwarded-For is the one the nearest trusted
 * proxy saw. Earlier entries are client-supplied and cannot be trusted.
 */
export function clientAddress(c: Context, trustProxyHops: number): string {
  if (trustProxyHops > 0) {
    const forwarded = c.req.header("x-forwarded-for")?.split(",").map((part) => part.trim()) ?? [];
    const address = forwarded[forwarded.length - trustProxyHops];
    if (address) return address;
  }
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
  return env?.incoming?.socket?.remoteAddress ?? "unknown";
}

/** Fixed one-minute window per client, held in memory: fine for one instance, not shared across replicas. */
export function rateLimit({ limitPerMinute, trustProxyHops }: RateLimitOptions): MiddlewareHandler {
  const windows = new Map<string, { count: number; resetAt: number }>();
  let nextSweep = 0;

  return async (c, next) => {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [address, window] of windows) if (window.resetAt <= now) windows.delete(address);
      nextSweep = now + WINDOW_MS;
    }

    const address = clientAddress(c, trustProxyHops);
    let window = windows.get(address);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + WINDOW_MS };
      windows.set(address, window);
    }
    window.count++;

    const resetSeconds = Math.ceil((window.resetAt - now) / 1000);
    c.header("RateLimit-Limit", String(limitPerMinute));
    c.header("RateLimit-Remaining", String(Math.max(0, limitPerMinute - window.count)));
    c.header("RateLimit-Reset", String(resetSeconds));
    if (window.count > limitPerMinute) {
      c.header("Retry-After", String(resetSeconds));
      return c.json({ error: "Rate limit exceeded" }, 429);
    }
    await next();
  };
}
