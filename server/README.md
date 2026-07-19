# server/

Minimal Node + Express proxy for the BA Workbench. It holds the Anthropic
API key server-side and forwards protocol text to Claude, so the key is
never exposed to the browser. It's optional. See the
[project README](../README.md) for how the front end behaves without it
(the built-in demo-mode fallback).

## Setup

```
cd server
npm install
cp .env.example .env
```

Edit `.env` and set your real `ANTHROPIC_API_KEY`, then:

```
npm start
```

The server listens on `http://localhost:3000` by default (override with
`PORT` in `.env`; if you do, also update the `DRAFT_API_URL` constant near
the top of the BA Workbench section in `../app.js`, which points at
`http://localhost:3000/api/draft` directly).

## Endpoint

`POST /api/draft`

Request body:

```json
{ "protocol": "<protocol clause text>" }
```

Success response: the parsed JSON object described in
[`../docs/api_system_prompt.md`](../docs/api_system_prompt.md)
(`requirements`, `acceptance_criteria`, `edge_cases`, `ambiguities`), built
using the exact system prompt from that file against model
`claude-sonnet-4-6` with `max_tokens: 2000`.

Failure response (any non-2xx status): `{ "error": "<message>" }`. The
front end catches this, along with network errors and a 20-second
client-side timeout, and falls back to the built-in demo example, so the
BA Workbench never breaks if the server isn't running or the call fails.

## Requires

- **Node.js 18 or later**, with npm. The server uses the built-in global
  `fetch` to call the Anthropic API directly, so there's no separate HTTP
  client dependency.
- An **Anthropic API key**, set as `ANTHROPIC_API_KEY` in `.env`.

## Dependencies

Installed by `npm install`, pinned in `package.json`:

- `express` (^4.19.2): the HTTP server framework handling `POST /api/draft`
- `dotenv` (^16.4.5): loads `ANTHROPIC_API_KEY` and `PORT` from `.env` at
  startup

No other runtime dependencies. `npm install` will also pull each
package's own transitive dependencies into `node_modules/`, which is
gitignored.

## Troubleshooting

- **`ANTHROPIC_API_KEY is not configured on the server` (500)**: `.env`
  is missing or empty. Confirm it exists in `server/` (not the project
  root) and actually contains `ANTHROPIC_API_KEY=sk-ant-...`.
- **`The Anthropic API request failed` (502)**: check the server's
  terminal output; it logs the upstream status code and response body.
  Common causes are an invalid or revoked API key, or an invalid `model`
  name. The model is hardcoded to `claude-sonnet-4-6` in `index.js`.
  If Anthropic reports an unknown-model error, update the `MODEL` constant
  there to a model ID your key actually has access to.
- **`The model response was not valid JSON` (502)**: the model returned
  something `stripJsonFences()` plus `JSON.parse()` couldn't handle. The
  server logs the raw text it received; the system prompt asks for JSON
  only, but a very long or unusual protocol snippet could still cause
  drift. This fails safe: the front end falls back to the demo example
  rather than rendering broken output.
- **CORS errors in the browser console**: shouldn't happen. This server
  responds with `Access-Control-Allow-Origin: *` on every request
  (including preflight `OPTIONS`) specifically because the front end is
  opened as a static file with a `null` origin. See "Known prototype gap"
  below if you're adapting this for a real deployment.

## Known prototype gap

CORS is currently wide open (`Access-Control-Allow-Origin: *`) since the
front end is opened as a static file rather than served from a matching
origin. The API key itself never reaches the browser either way, but a
production deployment would scope this to a known origin instead of `*`.
