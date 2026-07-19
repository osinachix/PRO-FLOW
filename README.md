# PRO-Flow

A demo prototype of an AI-native approach to a clinical **ePRO** (electronic
patient-reported outcome) tool.

**This is a prototype, not validated clinical software.** It has not been
through any formal verification, validation, or regulatory review, and there
is no real backend behind it. See the in-app **About** tab for the full,
honest account of what this is and isn't.

---

## Requirements

To open and use the app:

- Any modern desktop browser (Chrome, Edge, Firefox, or Safari). No
  installation, no build step, no package manager needed for this part.

To additionally turn on live AI drafting in the BA Workbench (optional):

- **Node.js 18 or later**, with npm (npm ships with Node; check with
  `node -v` and `npm -v`)
- An **Anthropic API key** (from https://console.anthropic.com)

## Dependencies

The front end (`index.html`, `styles.css`, `app.js`) has zero dependencies.
It's plain HTML, CSS, and JavaScript, no framework, no bundler, no npm
packages of its own.

The proxy (`server/`) depends on two npm packages, both installed by
`npm install`:

- `express`: the HTTP server framework that handles `POST /api/draft`
- `dotenv`: loads `ANTHROPIC_API_KEY` and `PORT` from `server/.env` at
  startup

Exact versions are pinned in `server/package.json`.

## What's here

Three views, behind a single top nav:

- **Patient**: a daily symptom check-in form (wellbeing, fatigue, pain,
  symptoms, free text) built around visible, clinical-grade data integrity.
  Every entry is attributed to a mock participant/session, timestamped, and
  logged to an append-only **Audit Trail** panel based on ALCOA+ principles.
- **BA Workbench**: pastes a protocol clause and drafts requirements,
  Given/When/Then acceptance criteria, edge cases, and (most prominently)
  **ambiguities** the protocol leaves unclear or contradictory. Every
  drafted item carries a source citation, a **Verified** checkbox, and a
  **Flag** button, and nothing is presented as approved output. A
  **Traceability** table links each requirement forward to the acceptance
  criteria that verify it and back to the protocol clause it came from.
- **About**: states plainly what this is, what it is not, the assumptions
  made building it, and what a production version would still require.

The whole thing runs as plain HTML/CSS/JS with no framework and no build
step. An optional Node + Express proxy in `server/` adds live AI generation
to the Workbench; without it, the Workbench falls back to a built-in
example so the demo never breaks.

## How to run

### Option A: front end only (fastest, nothing to install)

1. Open `index.html` directly in a browser (double-click it, or
   File → Open in your browser).
2. That's it. The Patient view works fully. The BA Workbench works in
   demo mode: clicking "Generate draft artifacts" always succeeds using a
   built-in example, since no live server is running.

### Option B: with live AI drafting

1. Confirm Node 18+ is installed: `node -v`.
2. In a terminal, from the project root:
   ```
   cd server
   npm install
   cp .env.example .env
   ```
3. Open `server/.env` in an editor and set `ANTHROPIC_API_KEY` to a real
   key.
4. Start the proxy:
   ```
   npm start
   ```
   You should see `PRO-Flow proxy listening on http://localhost:3000`.
5. Open `index.html` in a browser as in Option A. The Workbench now calls
   the live API; if that call ever fails for any reason, it falls back to
   the demo example automatically and says so on screen.

Full proxy details (the endpoint contract, error responses, and
troubleshooting) are in [`server/README.md`](server/README.md).

## How to use

### Patient view

1. Answer any of the four questions (overall wellbeing, fatigue, pain,
   symptoms). All of them are optional; nothing blocks submission.
2. Watch the "Saved" indicator: every change autosaves, so you can close
   the tab and reopen it later to resume exactly where you left off.
3. Expand the "Audit Trail" panel to see every change logged with a
   timestamp, participant/session ID, and old-to-new value.
4. Click "Submit today's check-in" to see the confirmation screen. Use
   "Start a new check-in (demo)" to reset the form and try again; this
   keeps the audit trail rather than clearing it, since real audit trails
   don't get wiped between sessions.

### BA Workbench

1. Switch to the "BA Workbench" tab.
2. The left panel is pre-filled with a sample protocol clause; edit it or
   leave it as-is.
3. Click "Generate draft artifacts."
4. Review the output, starting with "Ambiguities": the most important
   section, since the tool is deliberately built to flag what the protocol
   leaves unclear rather than invent an answer.
5. Check "Verified" or click "Flag" on any item. Expand "Traceability" to
   see how each requirement links to its acceptance criteria and its
   source clause.

### About

Read this tab for a plain statement of what the prototype is, is not,
what was assumed while building it, and what production would still need.

## Project structure

```
Pro-Flow/
├── index.html                     Front-end shell: header, nav, all three views
├── styles.css                     All styling (one file, CSS custom properties, no framework)
├── app.js                         All front-end behavior (vanilla JS, no build step)
├── server/                        Optional Node + Express proxy for live AI generation
│   ├── index.js                   POST /api/draft, calls the Anthropic API server-side
│   ├── package.json               Dependencies: express, dotenv
│   ├── .env.example                Copy to .env and add your ANTHROPIC_API_KEY
│   └── README.md                  Proxy setup, endpoint contract, troubleshooting
├── docs/
│   ├── api_system_prompt.md       System prompt the proxy sends, verbatim
│   └── mock_protocol_snippet.md   Fictional protocol clause used as demo input
├── CLAUDE.md                      The original build brief this prototype follows
└── .gitignore                     Excludes node_modules/ and .env everywhere in the repo
```

## How data persists

There is no real backend or database. Everything (the patient's in-progress
check-in, the audit trail, accessibility preference, session identity) is
stored in the browser's `localStorage`, scoped to one browser on one
device. The BA Workbench's Verified/Flag states are in-memory only and
reset when a new draft is generated. None of this is meant to survive a
real deployment as-is. See the About tab for what production would need
instead.

## Known limitations

Named explicitly (not hidden) in the in-app **About** tab: no formal
validation (CSV / 21 CFR Part 11), no independent security review, no real
backend or database, no real user accounts or access control, English only,
no offline sync, and a small hand-built component set rather than a full
design system.

## Troubleshooting

- **BA Workbench always says "Couldn't reach the live API"**: either the
  proxy isn't running (`npm start` in `server/`), or `ANTHROPIC_API_KEY`
  isn't set in `server/.env`. Check the terminal running the proxy for a
  clearer error.
- **Proxy fails immediately on `npm start`**: confirm Node 18+
  (`node -v`). The server uses the built-in global `fetch`, which older
  Node versions don't have.
- **Port 3000 already in use**: set `PORT` in `server/.env` to something
  else. Note that `app.js` currently points at `http://localhost:3000`
  directly, so update that constant too if you change the port.
- **Voice entry button never appears**: it's intentional progressive
  enhancement. It only shows up in browsers with `SpeechRecognition`
  support (Chrome/Edge). Everywhere else, typing is the only path.
