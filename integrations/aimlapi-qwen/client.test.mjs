import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient, MODEL, AimlApiError } from "./client.mjs";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });

test("sends model, bearer auth and messages", async () => {
  let seen;
  const c = createClient({
    apiKey: "k",
    fetch: async (url, init) => {
      seen = { url, init };
      return json({ choices: [{ message: { content: "hi" } }] });
    },
  });
  assert.equal(await c.complete("Write a haiku."), "hi");
  assert.equal(seen.url, "https://api.aimlapi.com/v1/chat/completions");
  assert.equal(seen.init.headers.Authorization, "Bearer k");
  const body = JSON.parse(seen.init.body);
  assert.equal(body.model, MODEL);
  assert.deepEqual(body.messages, [{ role: "user", content: "Write a haiku." }]);
});

test("retries on 500 then succeeds; no retry on 400", async () => {
  let n = 0;
  const c = createClient({
    apiKey: "k",
    fetch: async () => (++n < 2 ? json({}, 500) : json({ choices: [{ message: { content: "ok" } }] })),
  });
  assert.equal(await c.complete("x"), "ok");
  assert.equal(n, 2);

  let m = 0;
  const bad = createClient({ apiKey: "k", fetch: async () => (m++, json({ error: "bad" }, 400)) });
  await assert.rejects(bad.complete("x"), (e) => e instanceof AimlApiError && e.status === 400);
  assert.equal(m, 1);
});

test("streams deltas", async () => {
  const sse = 'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\ndata: {"choices":[{"delta":{"content":"lo"}}]}\n\ndata: [DONE]\n\n';
  const c = createClient({ apiKey: "k", fetch: async () => new Response(sse) });
  let out = "";
  for await (const d of c.stream({ messages: [{ role: "user", content: "x" }] })) out += d;
  assert.equal(out, "Hello");
});

test("requires an API key", () => {
  const prev = process.env.AIMLAPI_KEY;
  delete process.env.AIMLAPI_KEY;
  assert.throws(() => createClient(), /AIMLAPI_KEY/);
  if (prev) process.env.AIMLAPI_KEY = prev;
});
