/**
 * A short-lived, per-login cache of stored AI runs for server downloads. A download of the fix
 * list reads about seventeen runs (60 MB); the same login downloading again within minutes on the
 * same server instance reads them from here instead.
 *
 * Isolation: every key names the brand and the signed-in user (the `sub` of the viewer's token),
 * so one login never reads a run another login's request cached, and one brand never reads
 * another's. Without a token, or a token without a user, nothing is cached.
 *
 * Only finished reads are kept: a failed read is dropped so the next request asks again. A run's
 * rows can still be corrected after it is published, so entries expire after `ttlMs`.
 */
export type RunCache = {
  read<V extends { phase: string }>(key: string, load: () => Promise<V>): Promise<V>;
  size(): number;
};

type Entry = { at: number; value: Promise<{ phase: string }> };

export function createRunCache(options: { ttlMs: number; max: number; now?: () => number }): RunCache {
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry>();
  const drop = (key: string, entry: Entry) => {
    if (entries.get(key) === entry) entries.delete(key);
  };
  return {
    read<V extends { phase: string }>(key: string, load: () => Promise<V>): Promise<V> {
      const found = entries.get(key);
      if (found && now() - found.at < options.ttlMs) {
        // Most recently used last, so the oldest is evicted first.
        entries.delete(key);
        entries.set(key, found);
        return found.value as Promise<V>;
      }
      if (found) entries.delete(key);
      const entry: Entry = { at: now(), value: load() };
      entries.set(key, entry);
      while (entries.size > options.max) {
        const oldest = entries.keys().next().value as string;
        entries.delete(oldest);
      }
      entry.value.then(
        (result) => {
          if (result.phase !== "ready") drop(key, entry);
        },
        () => drop(key, entry),
      );
      return entry.value as Promise<V>;
    },
    size: () => entries.size,
  };
}

/** The signed-in user a viewer token names, or null. The route has already verified the session. */
export function tokenUser(token: string | null): string | null {
  if (!token) return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const payload = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { sub?: unknown };
    return typeof payload.sub === "string" && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

/** The cache scope for one request: brand and user, or null when the request may not cache. */
export function runCacheScope(clientKey: string, token: string | null): string | null {
  const user = tokenUser(token);
  return user ? `${clientKey}:${user}` : null;
}
