import { PublicError } from "./errors";

// Shared demo budget. Only counters leave the app, never transcripts or IP addresses.
const limits = [
  { span: 60, max: 5 },
  { span: 86_400, max: 35 },
];
const localCounters = new Map<number, { bucket: number; count: number }>();
const script = `
for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or 0) >= tonumber(ARGV[2*i-1]) then return 0 end
end
for i = 1, #KEYS do
  if redis.call('INCR', KEYS[i]) == 1 then redis.call('EXPIRE', KEYS[i], ARGV[2*i]) end
end
return 1`;
const exhausted = () =>
  new PublicError(429, "Достигнут лимит демо. Попробуйте позже.");
export async function reserveRequest() {
  const now = Math.floor(Date.now() / 1000);
  const buckets = limits.map(({ span }) => Math.floor(now / span));
  const url = process.env.UPSTASH_REDIS_REST_URL,
    token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    const keys = buckets.map(
      (bucket, i) => "meeting-brief:" + limits[i].span + ":" + bucket,
    );
    const res = await fetch(url, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        "EVAL",
        script,
        keys.length,
        ...keys,
        ...limits.flatMap((l) => [l.max, l.span + 1]),
      ]),
    });
    if (!res.ok) throw Error("Quota service unavailable");
    const { result } = await res.json();
    if (result === 0) throw exhausted();
    if (result !== 1) throw Error("Quota unavailable");
    return;
  }
  if (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL ||
    url ||
    token
  )
    throw new PublicError(
      503,
      "Для публичного демо ещё не настроен лимит запросов.",
    );
  const counts = limits.map(({ span }, i) => {
    const previous = localCounters.get(span);
    return previous?.bucket === buckets[i] ? previous.count : 0;
  });
  if (counts.some((count, i) => count >= limits[i].max)) throw exhausted();
  limits.forEach(({ span }, i) =>
    localCounters.set(span, { bucket: buckets[i], count: counts[i] + 1 }),
  );
}
