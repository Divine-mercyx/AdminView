import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createHandler, validate } from "./insights.mjs";

const start = async opts => {
  const server = http.createServer(createHandler(opts));
  await new Promise(r => server.listen(0, r));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
};
const post = (url, body, headers = {}) =>
  fetch(url + "/insights", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const okProvider = async (url, init) => {
  assert.equal(init.headers["x-goog-api-key"], "k");
  assert.ok(!String(url).includes("k="));
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: " Summary. " }] } }] }) };
};

test("validate rejects bad shapes", () => {
  assert.equal(validate(null), null);
  assert.equal(validate({ requests: [{ type: "Loan", amount: "x", status: "a" }] }), null);
  assert.deepEqual(validate({ requests: [{ type: "Loan", amount: 5, status: "Pending" }] }), [{ type: "Loan", amount: 5, status: "Pending" }]);
});

test("returns summary from provider", async () => {
  const { server, url } = await start({ apiKey: "k", fetchImpl: okProvider });
  const r = await post(url, { requests: [{ type: "Loan", amount: 10, status: "Pending" }] });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { summary: "Summary." });
  server.close();
});

test("503 without key, 400 on bad input, 413 on big body", async () => {
  let s = await start({ apiKey: "" });
  assert.equal((await post(s.url, { requests: [] })).status, 503);
  s.server.close();
  s = await start({ apiKey: "k", fetchImpl: okProvider });
  assert.equal((await post(s.url, "{nope")).status, 400);
  assert.equal((await post(s.url, { requests: "x" })).status, 400);
  assert.equal((await post(s.url, "x".repeat(70_000))).status, 413);
  s.server.close();
});

test("CORS: only allowed origins; provider failure is 502 without leaking", async () => {
  const { server, url } = await start({
    apiKey: "k", allowedOrigins: ["https://admin.example.com"],
    fetchImpl: async () => ({ ok: false, status: 500 }),
  });
  const body = { requests: [{ type: "Loan", amount: 1, status: "Pending" }] };
  assert.equal((await post(url, body, { Origin: "https://evil.example" })).status, 403);
  const r = await post(url, body, { Origin: "https://admin.example.com" });
  assert.equal(r.status, 502);
  assert.equal(r.headers.get("access-control-allow-origin"), "https://admin.example.com");
  assert.deepEqual(await r.json(), { error: "provider_error" });
  server.close();
});

test("rate limits per client", async () => {
  const { server, url } = await start({ apiKey: "k", fetchImpl: okProvider, now: () => 1000 });
  const body = { requests: [{ type: "Loan", amount: 1, status: "Pending" }] };
  let last;
  for (let i = 0; i < 21; i++) last = await post(url, body);
  assert.equal(last.status, 429);
  server.close();
});
