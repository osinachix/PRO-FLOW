require("dotenv").config();
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = "claude-sonnet-4-6";

// Verbatim system prompt from docs/api_system_prompt.md. Keep this file the
// single source of truth for the prompt; update both together.
const SYSTEM_PROMPT = `You are a Business Analyst supporting a clinical platform in a regulated
(GxP) environment. You produce DRAFT artifacts for human review; you do not
produce approved or validated output.

Use ONLY the protocol text provided by the user as your source of truth. Do
not add requirements, assumptions, or domain knowledge that is not grounded
in that text.

From the protocol text, produce:

1. REQUIREMENTS — functional and non-functional. For each, cite the specific
   protocol clause it derives from (e.g. "7.3.3"). Pay explicit attention to
   DATA INTEGRITY requirements implied by the protocol, based on ALCOA+
   principles: data must be Attributable (tied to participant and session),
   Legible, Contemporaneous (accurately timestamped at the time of entry),
   Original, Accurate, Complete, Consistent, Enduring, and Available. Capture
   requirements for timestamps, participant/session attribution, retention of
   partial and abandoned data, audit trail of changes, and controlled change
   of fixed elements (e.g. algorithms or word lists that must not change
   without amendment). Separate functional from non-functional.

2. ACCEPTANCE CRITERIA — in Given/When/Then form, each traceable to the
   requirement it verifies (reference the requirement id).

3. EDGE CASES — a spread of positive, negative, boundary, and edge-case
   scenarios (for example: interrupted sessions, out-of-window attempts,
   partial completion, caregiver-assisted operation, voice-vs-text entry).

4. AMBIGUITIES — explicitly flag anything the protocol leaves unclear,
   contradictory, or unstated, INCLUDING internal contradictions between
   clauses. Do NOT resolve these by inventing an answer. Silence or
   contradiction in the protocol is a finding to be raised, not a blank to be
   helpfully filled.

Every item must be verifiable against a protocol clause. If you cannot ground
an item in the source, do not include it; add it to AMBIGUITIES instead.

Return ONLY valid JSON, no markdown, no preamble, in this exact shape:

{
  "requirements": [
    { "id": "FR-1", "type": "functional", "text": "...", "source": "7.3.2",
      "integrity": false }
  ],
  "acceptance_criteria": [
    { "id": "AC-1", "requirement": "FR-1", "given": "...", "when": "...",
      "then": "..." }
  ],
  "edge_cases": [
    { "id": "EC-1", "category": "boundary", "scenario": "...", "source": "7.3.3" }
  ],
  "ambiguities": [
    { "id": "AM-1", "issue": "...", "why_it_matters": "...",
      "sources": ["7.3.5"] }
  ]
}

Set "integrity": true on any requirement that is primarily about data
integrity / ALCOA+ (attribution, timestamp, retention, audit trail, controlled
change), so the interface can highlight it.`;

app.use(express.json({ limit: "1mb" }));

// Local prototype only: the front end is opened as a static file (or from a
// dev server on another port), not served from this origin, so CORS is left
// wide open here. The API key never reaches the browser either way; a real
// deployment would scope this to a known origin instead.
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

function stripJsonFences(text) {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

app.post("/api/draft", async (req, res) => {
  const protocol = req.body && req.body.protocol;

  if (!protocol || typeof protocol !== "string" || !protocol.trim()) {
    return res.status(400).json({ error: "Request body must include a non-empty 'protocol' string." });
  }

  if (!ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: "ANTHROPIC_API_KEY is not configured on the server." });
  }

  try {
    const anthropicResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2000,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: protocol }],
      }),
    });

    if (!anthropicResponse.ok) {
      const errorBody = await anthropicResponse.text();
      console.error("Anthropic API error:", anthropicResponse.status, errorBody);
      return res.status(502).json({ error: "The Anthropic API request failed." });
    }

    const data = await anthropicResponse.json();
    const rawText = data && data.content && data.content[0] && data.content[0].text;

    if (!rawText) {
      console.error("Anthropic API response had no text content:", JSON.stringify(data));
      return res.status(502).json({ error: "The Anthropic API response had no text content." });
    }

    let parsed;
    try {
      parsed = JSON.parse(stripJsonFences(rawText));
    } catch (parseErr) {
      console.error("Failed to parse model output as JSON:", parseErr.message, rawText);
      return res.status(502).json({ error: "The model response was not valid JSON." });
    }

    res.json(parsed);
  } catch (err) {
    console.error("Unexpected error calling Anthropic API:", err);
    res.status(500).json({ error: "Unexpected server error." });
  }
});

app.listen(PORT, () => {
  if (!ANTHROPIC_API_KEY) {
    console.warn(
      "Warning: ANTHROPIC_API_KEY is not set. POST /api/draft will return a 500 " +
        "until it's configured. See .env.example."
    );
  }
  console.log(`PRO-Flow proxy listening on http://localhost:${PORT}`);
});
