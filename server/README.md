# Insights proxy

Small Node (22+, no extra dependencies) service that holds the AI provider key so the browser never does.

```bash
GEMINI_API_KEY=... ALLOWED_ORIGINS=http://localhost:3000 npm run insights-server
# then in the front end:  VITE_INSIGHTS_ENDPOINT=http://localhost:8787/insights
npm run test:server
```

`POST /insights` with `{ "requests": [{ "type", "amount", "status" }] }` returns `{ "summary": string }`.
`GET /health` returns `{ "ok": true }`.

Safeguards: origin allow-list (`ALLOWED_ORIGINS`), 64 kB body cap, max 500 items, input validation,
20 requests/minute per client address, 15 s provider timeout, key sent in a header (not the URL),
and provider errors are logged but never returned to the client.
Behind a reverse proxy, rate limiting sees the proxy's address, so also limit at the proxy.
