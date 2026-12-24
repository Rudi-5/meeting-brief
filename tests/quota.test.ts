import test from "node:test";
import assert from "node:assert/strict";
import { reserveRequest } from "../lib/quota";

test("общая квота: одновременные попытки не выходят за пределы минуты", async () => {
  // These unit tests run in a dedicated Node test worker with no external service.
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.VERCEL;
  Reflect.set(process.env, "NODE_ENV", "development");
  const results = await Promise.allSettled(
    Array.from({ length: 6 }, () => reserveRequest()),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 5);
  assert.equal(
    results.filter((r) => r.status === "rejected" && r.reason.status === 429)
      .length,
    1,
  );
});

test("распределённый лимит: отказ и сбой хранилища останавливают запрос", async (t) => {
  process.env.UPSTASH_REDIS_REST_URL = "https://quota.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-only";
  const transport = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ result: 0 }),
  );
  await assert.rejects(reserveRequest(), { status: 429 });
  transport.mock.mockImplementation(async () =>
    Response.json({ error: "failure" }),
  );
  await assert.rejects(reserveRequest());
});
