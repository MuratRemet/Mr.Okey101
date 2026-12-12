// Eenvoudige beperking van het aantal pogingen (tegen wachtwoorden raden en spam).
// Houdt tellers bij in het geheugen van het serverproces. Genoeg voor één Hostinger-proces;
// bij meerdere servers later naar de database of een gedeelde opslag verplaatsen.

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

/** Teller wissen, bijvoorbeeld na een geslaagde poging. */
export function clearRateLimit(key: string) {
  buckets.delete(key);
}

/** Alleen voor tests. */
export function resetRateLimits() {
  buckets.clear();
}
