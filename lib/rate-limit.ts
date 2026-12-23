// A small per-visitor limit held in memory. Each server instance counts on its own, so it slows down abuse; it is not a quota.
export function rateLimit({ max, windowMs, maxKeys = 5000 }: { max: number; windowMs: number; maxKeys?: number }) {
  const seen = new Map<string, { count: number; until: number }>();
  return (key: string, now = Date.now()): boolean => {
    const entry = seen.get(key);
    if (entry && entry.until > now) {
      entry.count += 1;
      return entry.count <= max;
    }
    if (seen.size >= maxKeys) {
      for (const [old, value] of seen) if (value.until <= now) seen.delete(old);
      if (seen.size >= maxKeys) seen.clear();
    }
    seen.set(key, { count: 1, until: now + windowMs });
    return true;
  };
}
