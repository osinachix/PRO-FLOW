# PRO-Flow: Demo Prototype

A single-page web app demonstrating an AI-native approach to a clinical
**ePRO** (electronic patient-reported outcome) tool for the Patient Reported
Outcomes & Digital Health Technology domain.

**This is a prototype, explicitly NOT validated clinical software.** The UI must
say so. The goal is to demonstrate judgment, domain fluency, and a disciplined
AI-native way of working; not to ship a feature-complete product. Depth and
finish beat breadth.

---

## What this prototype demonstrates

Two views, toggled by a top nav:

1. **Patient view** — an accessible ePRO daily symptom check-in form with visible
   clinical-grade data integrity.
2. **BA Workbench view** — an AI-assisted tool that drafts requirements,
   acceptance criteria, edge cases, and (critically) ambiguities from a clinical
   protocol snippet, with full source traceability.

## The three problems it addresses

1. **Patient burden (Patient view).** Patients skip questions, submit incomplete
   responses, or abandon ePRO forms when they are hard to use, which weakens the
   completeness and reliability of study data. The patient view must make
   reporting effortless: autosave on every change, pause-and-resume, genuine
   accessibility (see below), forgiving validation that never blocks or scolds, a
   clear progress indicator, and large touch targets for elderly, tired, or
   impaired users.

2. **Delivery speed (BA Workbench).** A lean team cannot build fast enough with
   manual methods. The workbench uses AI to draft functional and non-functional
   requirements, Given/When/Then acceptance criteria, positive/negative/boundary/
   edge-case scenarios, and flagged ambiguities from a protocol snippet.

3. **Stakeholder alignment (anchored, not faked).** The verified artifacts the
   workbench produces become a single source of truth shared across clinical,
   engineering, and vendor teams. Anchored in the UI with a note and the
   traceability view; a people-and-process outcome, not something software alone
   solves.

## Non-negotiable principle

**AI drafts, humans approve, everything traces to a source.**

- Every AI output must appear as an **unverified draft** requiring human
  verification before use, with a "Verified" checkbox and a "Flag" control.
- Each requirement carries a **visible citation** back to the protocol clause.
- The AI must **flag ambiguity or missing information rather than invent an
  answer** ("silence in a protocol is a finding, not a blank to be filled").
- A prominent banner states the output is an AI draft and **not GxP-validated**.
- Never imply the tool produces compliant or validated output.

---

## QUALITY BAR — build to this standard from the first line

These are what make the prototype credible at the level of a global,
prestige healthcare company. Treat them as first-class requirements, not extras.

### 1. Data integrity made visible (the standout feature — go deep)

The patient form must demonstrate clinical-grade data integrity based on the
**ALCOA+** principles (Attributable, Legible, Contemporaneous, Original,
Accurate, Complete, Consistent, Enduring, Available).

- Every data entry is tied to a **participant ID and session ID** (mock, e.g.
  P-0412 / S-14) and carries an **accurate timestamp** at the moment of entry.
- Maintain a visible, collapsible **Audit Trail** panel that logs every event
  as an **append-only** list: create, change, and submit. Each entry records
  timestamp, participant ID, session ID, field, event type, and old value ->
  new value on changes. Nothing is ever silently overwritten or deleted from
  the log; edits append a new "changed" entry showing the transition.
- Format log lines clearly, e.g.:
  `2026-07-19 09:14:31 | P-0412 | S-14 | fatigue_level | changed | 3 -> 4`
- Include a short honest note that this demonstrates the ALCOA+ principle and
  that a production system would additionally need cryptographic integrity,
  access controls, and formal 21 CFR Part 11 / CSV validation.

### 2. Real accessibility (WCAG 2.1 AA), not decorative

- Meet WCAG 2.1 AA colour-contrast ratios in both normal and high-contrast modes.
- Full keyboard navigation with a visible focus indicator and logical tab order.
- Proper semantic HTML and ARIA labels so a screen reader can use the form.
- The accessibility toggle genuinely increases text size and contrast.
- Offer a voice-entry option for the free-text field where the browser supports
  it (with graceful fallback to typing).

### 3. Ambiguity detection as the centrepiece of the workbench

- The AI's flagged **ambiguities** must be rendered prominently (near the top of
  the output, not hidden at the bottom). This is the proof the tool surfaces
  gaps instead of fabricating. The mock protocol contains a genuine internal
  tension (preserve session state on interruption vs. the recall phase cannot be
  paused) — the tool should be capable of surfacing exactly this kind of finding.

### 4. Traceability view

- Provide a small visual view that links each requirement to its acceptance
  criteria and back to its protocol clause (requirement -> criteria -> source).
  This mirrors regulated data-lineage / traceability practice.

### 5. Restrained, clinical, trustworthy visual design

- Calm and serious; it should read like a professional medical tool, not a
  hackathon app. Generous whitespace, large readable type, high contrast, one
  restrained accent colour, no gimmicks or decorative animation. Prestige reads
  as restraint.

### 6. Honest "About this prototype" panel

- A single screen stating plainly: what this is, what it is NOT (not validated,
  not production, mock data only), the assumptions made, and what production
  would require (validation/CSV, security review, real backend, access control,
  multi-language, offline sync). Naming the gap is a deliberate signal of
  maturity, not a weakness.

---

## Technical constraints

- Plain **HTML / CSS / JS**. No framework, no build step, no bundler.
- A small **Node + Express proxy** in `server/` holds the Anthropic API key in an
  environment variable and forwards requests. **Never hardcode an API key** and
  never commit one. `.gitignore` must exclude `.env` and `node_modules`. Provide
  a `.env.example`.
- The workbench must include an **offline demo-mode fallback**: if the API call
  fails or no server is running, show a pre-generated example so the demo never
  breaks live.
- Model for API calls: `claude-sonnet-4-6`.
- The system prompt for the proxy is in `docs/api_system_prompt.md`. The mock
  protocol input is in `docs/mock_protocol_snippet.md`.

## Scope discipline (realistic for my timeframe)

- BUILD: the two views, the six quality-bar items above, the proxy, and the
  demo-mode fallback. Finish these well.
- DO NOT BUILD (name them in the About panel as "what production needs" instead):
  real backend persistence, multi-language, offline sync, a full design system,
  user accounts. Half-built versions of these add risk and little demo value.
- Depth over breadth. A tight, deeply-finished prototype beats a sprawling one.

## How to work with me

Go stage by stage; do not build everything at once. After each stage, stop so I
can check it in the browser before we continue. When I ask you to build a stage,
build only that stage. Suggested order: (0) scaffold + two-view toggle,
(1) patient form, (2) data-integrity/audit-trail layer, (3) accessibility pass,
(4) workbench UI with demo-mode example, (5) live API proxy, (6) traceability
view + About panel + final polish.
