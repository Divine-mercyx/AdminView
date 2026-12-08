// Insights proxy: keeps the AI provider key on the server.
// POST /insights  { requests: [{ type, amount, status }] }  ->  { summary }
import http from "node:http";

const MAX_BODY_BYTES = 64 * 1024;
const MAX_REQUESTS = 500;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;

export function validate(body) {
  if (!body || !Array.isArray(body.requests)) return null;
  if (body.requests.length > MAX_REQUESTS) return null;
  const out = [];
  for (const r of body.requests) {
    if (!r || typeof r.type !== "string" || typeof r.status !== "string") return null;
    const amount = Number(r.amount);
    if (!Number.isFinite(amount)) return null;
    out.push({ type: r.type.slice(0, 64), status: r.status.slice(0, 32), amount });
  }
  return out;
}

export function buildPrompt(requests) {
  return (
    "You are an analyst for a loan/investment admin dashboard. Using ONLY the data below, " +
    "write a short (max 4 sentences) summary of the queue: volume, total value, and anything " +
    "needing attention. Do not invent figures.\n\nData:\n" + JSON.stringify(requests)
  );
}

async function callGemini({ apiKey, model, prompt, fetchImpl, signal }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    signal,
  });
  if (!res.ok) throw new Error(`provider ${res.status}`);
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.map(p => p.text ?? "").join("").trim() ?? "";
}

export function createHandler({
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || "gemini-2.0-flash",
  allowedOrigins = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean),
  fetchImpl = fetch,
  now = Date.now,
} = {}) {
  const hits = new Map(); // ip -> timestamps

  const limited = ip => {
    const t = now();
    const recent = (hits.get(ip) || []).filter(x => t - x < WINDOW_MS);
    recent.push(t);
    hits.set(ip, recent);
    return recent.length > MAX_PER_WINDOW;
  };

  return async (req, res) => {
    const origin = req.headers.origin;
    const send = (status, obj) => {
      const headers = { "Content-Type": "application/json" };
      if (origin && allowedOrigins.includes(origin)) {
        headers["Access-Control-Allow-Origin"] = origin;
        headers["Vary"] = "Origin";
      }
      res.writeHead(status, headers);
      res.end(JSON.stringify(obj));
    };

    if (req.method === "OPTIONS") {
      if (!origin || !allowedOrigins.includes(origin)) return send(403, { error: "origin_not_allowed" });
      res.writeHead(204, {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        Vary: "Origin",
      });
      return res.end();
    }
    if (req.url === "/health") return send(200, { ok: true });
    if (req.method !== "POST" || req.url !== "/insights") return send(404, { error: "not_found" });
    if (origin && !allowedOrigins.includes(origin)) return send(403, { error: "origin_not_allowed" });
    if (!apiKey) return send(503, { error: "not_configured" });
    if (limited(req.socket?.remoteAddress || "unknown")) return send(429, { error: "rate_limited" });

    let size = 0;
    const chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size > MAX_BODY_BYTES) return send(413, { error: "too_large" });
      chunks.push(c);
    }
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
    catch { return send(400, { error: "invalid_json" }); }

    const requests = validate(body);
    if (!requests) return send(400, { error: "invalid_body" });
    if (requests.length === 0) return send(200, { summary: "The queue is empty." });

    try {
      const summary = await callGemini({
        apiKey, model, prompt: buildPrompt(requests), fetchImpl,
        signal: AbortSignal.timeout(15_000),
      });
      return send(200, { summary });
    } catch (e) {
      console.error("insights provider error:", e.message);
      return send(502, { error: "provider_error" });
    }
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 8787);
  http.createServer(createHandler()).listen(port, () => console.log(`insights proxy on :${port}`));
}
