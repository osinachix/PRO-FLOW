(function () {
  "use strict";

  const tabs = document.querySelectorAll(".nav-tab");
  const views = {
    patient: document.getElementById("view-patient"),
    workbench: document.getElementById("view-workbench"),
    about: document.getElementById("view-about"),
  };

  function activate(viewName) {
    tabs.forEach((tab) => {
      tab.setAttribute("aria-pressed", String(tab.dataset.view === viewName));
    });
    Object.entries(views).forEach(([name, section]) => {
      if (name === viewName) {
        section.hidden = false;
        // Force a reflow between removing [hidden] and adding the
        // opacity:1 class, otherwise the browser collapses both into one
        // frame and there's nothing to transition from.
        section.classList.remove("view--active");
        void section.offsetWidth;
        section.classList.add("view--active");
      } else {
        section.hidden = true;
        section.classList.remove("view--active");
      }
    });
    // Move focus into the newly shown view so keyboard and screen-reader
    // users land on its content instead of a tab button that's still
    // focused but no longer near anything visible.
    const activeSection = views[viewName];
    const target = activeSection.querySelector("h1, h2") || activeSection;
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus();
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => activate(tab.dataset.view));
  });
})();

/* ==========================================================================
   Accessibility toggle: larger text and higher contrast, genuinely applied
   by swapping the CSS custom properties every rule in styles.css is built
   from (see html.a11y-enhanced). Preference persists across reloads.
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = "proflow_a11y_enhanced_v1";
  const toggle = document.getElementById("a11y-toggle");
  if (!toggle) return;

  function apply(enabled) {
    document.documentElement.classList.toggle("a11y-enhanced", enabled);
    toggle.setAttribute("aria-pressed", String(enabled));
  }

  let enabled = false;
  try {
    enabled = localStorage.getItem(STORAGE_KEY) === "true";
  } catch (e) {
    // localStorage unavailable; default to standard presentation
  }
  apply(enabled);

  toggle.addEventListener("click", () => {
    enabled = !enabled;
    apply(enabled);
    try {
      localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch (e) {
      // preference just won't survive a reload
    }
  });
})();

/* ==========================================================================
   Patient view: daily check-in form
   Autosave to localStorage on every change so a half-finished form survives
   a closed tab or lost connection (pause-and-resume). Validation never
   blocks submission: every field is optional, nothing is scolded.
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = "proflow_patient_draft_v1";
  const AUDIT_LOG_KEY = "proflow_audit_log_v1";
  const SESSION_COUNTER_KEY = "proflow_session_counter_v1";
  const PARTICIPANT_ID = "P-0412";

  const FIELD_LABELS = {
    wellbeing: "wellbeing_level",
    fatigue: "fatigue_level",
    pain: "pain_level",
    symptoms: "symptoms",
    notes: "notes",
  };

  const SYMPTOM_LABELS = {
    nausea: "Nausea",
    headache: "Headache",
    dizziness: "Dizziness",
    shortness_of_breath: "Shortness of breath",
    none: "None of these",
  };

  const defaultState = {
    sessionId: null,
    wellbeing: null,
    fatigue: null,
    pain: 0,
    painAnswered: false,
    symptoms: [],
    notes: "",
    submitted: false,
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...defaultState };
      return { ...defaultState, ...JSON.parse(raw) };
    } catch (e) {
      return { ...defaultState };
    }
  }

  function loadAuditLog() {
    try {
      const raw = localStorage.getItem(AUDIT_LOG_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  // Participant/session identity persists in the same storage as the audit
  // log itself, and is enduring across a "Start a new check-in" reset: only
  // the in-progress draft resets, never the history already recorded.
  function nextSessionId() {
    let n = 1;
    try {
      const raw = localStorage.getItem(SESSION_COUNTER_KEY);
      n = raw ? Number(raw) + 1 : 1;
      localStorage.setItem(SESSION_COUNTER_KEY, String(n));
    } catch (e) {
      // counter unavailable; fall back to a single-use id for this load
    }
    return "S-" + n;
  }

  let state = loadState();
  let auditLog = loadAuditLog();

  const form = document.getElementById("patient-form");
  const confirmationPanel = document.getElementById("confirmation-panel");
  const confirmationPartialNote = document.getElementById("confirmation-partial-note");
  const progressSection = document.querySelector(".progress");
  const progressFill = document.getElementById("progress-fill");
  const progressLabel = document.getElementById("progress-label");
  const resumeNote = document.getElementById("resume-note");
  const saveStatus = document.getElementById("save-status");
  const painSlider = document.getElementById("pain-slider");
  const painValueOutput = document.getElementById("pain-value");
  const notesField = document.getElementById("notes");
  const restartBtn = document.getElementById("restart-demo-btn");
  const identityParticipant = document.getElementById("identity-participant");
  const identitySession = document.getElementById("identity-session");
  const auditLogList = document.getElementById("audit-log-list");
  const auditLogEmpty = document.getElementById("audit-log-empty");
  const auditLogScroll = document.getElementById("audit-log-scroll");
  const voiceBtn = document.getElementById("voice-btn");
  const voiceStatus = document.getElementById("voice-status");

  if (!form) return; // patient view not present on this page

  let lastCommittedPain = state.painAnswered ? state.pain : null;
  let notesSnapshot = state.notes || "";

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // localStorage unavailable (private browsing, quota). The session
      // still works in-memory, it just won't survive a reload.
    }
    saveStatus.textContent = "✓ Saved";
    saveStatus.classList.add("is-visible");
  }

  function formatTimestamp(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return (
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
      `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    );
  }

  function formatSymptoms(values) {
    if (!values || values.length === 0) return "(none selected)";
    return values.map((v) => SYMPTOM_LABELS[v] || v).join(", ");
  }

  function arraysEqual(a, b) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }

  function truncateForLog(text) {
    const t = text.trim();
    if (t === "") return "(empty)";
    return t.length > 60 ? t.slice(0, 60) + "…" : t;
  }

  // Every audit entry is attributed to the current participant/session and
  // stamped with the wall-clock time at the moment of entry (ALCOA+:
  // Attributable, Contemporaneous).
  function makeEntry(field, event, detail) {
    return {
      timestamp: formatTimestamp(new Date()),
      participantId: PARTICIPANT_ID,
      sessionId: state.sessionId,
      field,
      event,
      detail,
    };
  }

  function renderLogLine(entry) {
    const li = document.createElement("li");
    li.className = "audit-log__entry";
    li.textContent =
      `${entry.timestamp} | ${entry.participantId} | ${entry.sessionId} | ` +
      `${entry.field} | ${entry.event} | ${entry.detail}`;
    auditLogList.appendChild(li);
  }

  function updateAuditEmptyState() {
    auditLogEmpty.hidden = auditLog.length > 0;
  }

  // Append-only: entries are only ever pushed, never edited or removed.
  // A field change appends a new "changed" entry rather than touching the
  // entry that recorded its prior value.
  function appendAuditEntry(entry) {
    auditLog.push(entry);
    try {
      localStorage.setItem(AUDIT_LOG_KEY, JSON.stringify(auditLog));
    } catch (e) {
      // ignore; the entry still rendered for this session
    }
    renderLogLine(entry);
    updateAuditEmptyState();
    auditLogScroll.scrollTop = auditLogScroll.scrollHeight;
  }

  function logSymptomsChange(oldValues, newValues) {
    if (arraysEqual(oldValues, newValues)) return;
    const event = oldValues.length === 0 ? "created" : "changed";
    const detail =
      event === "created"
        ? formatSymptoms(newValues)
        : `${formatSymptoms(oldValues)} → ${formatSymptoms(newValues)}`;
    appendAuditEntry(makeEntry(FIELD_LABELS.symptoms, event, detail));
  }

  // Logs on blur rather than per keystroke: the audit trail records
  // committed values, the same way a real ePRO/EDC system logs a field
  // once it's saved, not every keystroke typed while composing it.
  function flushNotesIfChanged() {
    const current = notesField.value;
    if (current === notesSnapshot) return;
    const event = notesSnapshot.trim() === "" ? "created" : "changed";
    const detail =
      event === "created"
        ? truncateForLog(current)
        : `${truncateForLog(notesSnapshot)} → ${truncateForLog(current)}`;
    appendAuditEntry(makeEntry(FIELD_LABELS.notes, event, detail));
    notesSnapshot = current;
  }

  function renderIdentity() {
    identityParticipant.textContent = PARTICIPANT_ID;
    identitySession.textContent = state.sessionId;
  }

  function answeredCount() {
    return [
      state.wellbeing !== null,
      state.fatigue !== null,
      state.painAnswered,
      state.symptoms.length > 0,
    ].filter(Boolean).length;
  }

  function updateProgress() {
    const answered = answeredCount();
    progressFill.style.width = Math.round((answered / 4) * 100) + "%";
    progressLabel.textContent = `${answered} of 4 answered`;
  }

  function getScaleGroup(field) {
    return document.querySelector(`.scale-buttons[data-field="${field}"]`);
  }

  function paintScaleGroup(field, value) {
    const group = getScaleGroup(field);
    if (!group) return;
    group.querySelectorAll(".scale-btn").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.value) === value));
    });
  }

  function paintChips() {
    document.querySelectorAll(".chip-group .chip").forEach((chip) => {
      chip.setAttribute("aria-pressed", String(state.symptoms.includes(chip.dataset.value)));
    });
  }

  function paintPain() {
    painValueOutput.textContent = state.painAnswered ? String(state.pain) : "-";
    painSlider.setAttribute(
      "aria-valuetext",
      state.painAnswered ? `${state.pain} out of 10` : "Not yet answered"
    );
  }

  document.querySelectorAll(".scale-buttons").forEach((group) => {
    const field = group.dataset.field;
    group.querySelectorAll(".scale-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const newValue = Number(btn.dataset.value);
        const oldValue = state[field];
        if (oldValue === newValue) return;
        state[field] = newValue;
        paintScaleGroup(field, newValue);
        updateProgress();
        saveState();
        const event = oldValue === null ? "created" : "changed";
        const detail = oldValue === null ? String(newValue) : `${oldValue} → ${newValue}`;
        appendAuditEntry(makeEntry(FIELD_LABELS[field], event, detail));
      });
    });
  });

  document.querySelectorAll(".chip-group .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const oldSymptoms = state.symptoms.slice();
      const value = chip.dataset.value;
      if (value === "none") {
        state.symptoms = ["none"];
      } else {
        state.symptoms = state.symptoms.filter((s) => s !== "none" && s !== value);
        if (!chip.matches('[aria-pressed="true"]')) {
          state.symptoms.push(value);
        }
      }
      paintChips();
      updateProgress();
      saveState();
      logSymptomsChange(oldSymptoms, state.symptoms);
    });
  });

  // 'input' keeps the live readout and autosave responsive while dragging;
  // 'change' fires once per commit (drag release, or one step via keyboard)
  // so the audit trail records the values the patient actually settled on,
  // not every intermediate tick of a drag gesture.
  painSlider.addEventListener("input", () => {
    state.pain = Number(painSlider.value);
    state.painAnswered = true;
    paintPain();
    updateProgress();
    saveState();
  });

  painSlider.addEventListener("change", () => {
    const newValue = Number(painSlider.value);
    if (lastCommittedPain === null) {
      appendAuditEntry(makeEntry(FIELD_LABELS.pain, "created", String(newValue)));
    } else if (lastCommittedPain !== newValue) {
      appendAuditEntry(
        makeEntry(FIELD_LABELS.pain, "changed", `${lastCommittedPain} → ${newValue}`)
      );
    }
    lastCommittedPain = newValue;
  });

  notesField.addEventListener("input", () => {
    state.notes = notesField.value;
    saveState();
  });

  notesField.addEventListener("focus", () => {
    notesSnapshot = notesField.value;
  });

  notesField.addEventListener("blur", flushNotesIfChanged);

  // Voice entry: progressive enhancement only. If the browser has no speech
  // recognition API, the button stays hidden and typing is the only path,
  // which is the graceful fallback rather than a visible broken control.
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (SpeechRecognitionCtor && voiceBtn) {
    voiceBtn.hidden = false;

    const recognition = new SpeechRecognitionCtor();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    const voiceLabel = voiceBtn.querySelector(".btn-voice__label");
    let listening = false;

    function setListening(isListening) {
      listening = isListening;
      voiceBtn.setAttribute("aria-pressed", String(isListening));
      voiceLabel.textContent = isListening ? "Stop" : "Speak your answer";
      voiceStatus.textContent = isListening ? "Listening..." : "";
    }

    voiceBtn.addEventListener("click", () => {
      if (listening) {
        recognition.stop();
        return;
      }
      try {
        recognition.start();
        setListening(true);
      } catch (e) {
        voiceStatus.textContent = "Voice input didn't work. You can type instead.";
      }
    });

    recognition.addEventListener("result", (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join(" ")
        .trim();
      if (!transcript) return;
      const existing = notesField.value.trim();
      notesField.value = existing ? `${existing} ${transcript}` : transcript;
      notesField.dispatchEvent(new Event("input", { bubbles: true }));
    });

    recognition.addEventListener("error", () => {
      voiceStatus.textContent = "Voice input didn't work. You can type instead.";
    });

    recognition.addEventListener("end", () => {
      setListening(false);
      flushNotesIfChanged();
    });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    flushNotesIfChanged();
    state.submitted = true;
    saveState();
    appendAuditEntry(makeEntry("check_in", "submitted", `${answeredCount()}/4 answered`));
    showConfirmation(true);
  });

  // moveFocus is true when submit was just triggered by the user (so focus
  // should jump to the new content) and false when this only restores an
  // already-submitted session on page load (so focus should stay put).
  function showConfirmation(moveFocus) {
    form.hidden = true;
    progressSection.hidden = true;
    resumeNote.hidden = true;
    confirmationPanel.hidden = false;
    if (answeredCount() < 4) {
      confirmationPartialNote.hidden = false;
      confirmationPartialNote.textContent =
        "You left some questions blank. That's completely fine. Every bit of information helps.";
    } else {
      confirmationPartialNote.hidden = true;
    }
    if (moveFocus) {
      const heading = confirmationPanel.querySelector("h1");
      if (heading) {
        if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
        heading.focus();
      }
    }
  }

  restartBtn.addEventListener("click", () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      // ignore
    }
    // A new session starts, but the audit log itself is never cleared here:
    // ALCOA+ "Enduring" means history survives across sessions.
    state = { ...defaultState, sessionId: nextSessionId() };
    lastCommittedPain = null;
    notesSnapshot = "";
    paintScaleGroup("wellbeing", null);
    paintScaleGroup("fatigue", null);
    painSlider.value = 0;
    paintPain();
    paintChips();
    notesField.value = "";
    saveStatus.textContent = "";
    saveStatus.classList.remove("is-visible");
    confirmationPanel.hidden = true;
    progressSection.hidden = false;
    form.hidden = false;
    updateProgress();
    renderIdentity();
  });

  function init() {
    if (!state.sessionId) {
      state.sessionId = nextSessionId();
    }
    renderIdentity();

    auditLog.forEach(renderLogLine);
    updateAuditEmptyState();
    auditLogScroll.scrollTop = auditLogScroll.scrollHeight;

    if (state.submitted) {
      showConfirmation(false);
      return;
    }

    if (state.wellbeing !== null) paintScaleGroup("wellbeing", state.wellbeing);
    if (state.fatigue !== null) paintScaleGroup("fatigue", state.fatigue);
    if (state.painAnswered) painSlider.value = state.pain;
    paintPain();
    paintChips();
    notesField.value = state.notes || "";
    updateProgress();

    const hasProgress =
      state.wellbeing !== null ||
      state.fatigue !== null ||
      state.painAnswered ||
      state.symptoms.length > 0 ||
      (state.notes && state.notes.trim() !== "");

    if (hasProgress) {
      resumeNote.hidden = false;
      saveStatus.textContent = "✓ Saved";
      saveStatus.classList.add("is-visible");
    }
  }

  init();
})();

/* ==========================================================================
   BA Workbench view
   Calls the local proxy (server/, Stage 5) which forwards the protocol text
   to the Anthropic API. EXAMPLE_RESPONSE is kept as the offline demo-mode
   fallback: if the server isn't running or the call fails for any reason,
   the workbench renders this fixed example instead so the demo never breaks.
   ========================================================================== */

(function () {
  "use strict";

  const generateBtn = document.getElementById("generate-btn");
  if (!generateBtn) return; // workbench view not present on this page

  const protocolInput = document.getElementById("protocol-input");
  const workbenchStatus = document.getElementById("workbench-status");
  const workbenchEmpty = document.getElementById("workbench-empty");
  const workbenchResults = document.getElementById("workbench-results");

  const EXAMPLE_RESPONSE = {
    requirements: [
      { id: "FR-1", type: "functional", source: "7.3.2", integrity: false,
        text: "Present a list of 12 words for a fixed exposure of 30 seconds at the start of each daily session." },
      { id: "FR-2", type: "functional", source: "7.3.2", integrity: false,
        text: "Present a 60-second distractor interval immediately after word exposure and before prompting for recall." },
      { id: "FR-3", type: "functional", source: "7.3.2", integrity: false,
        text: "Accept recalled words via free-text entry or voice entry." },
      { id: "FR-4", type: "functional", source: "7.3.3", integrity: false,
        text: "Permit a session to be started only within the daily window of 08:00-11:00 local time." },
      { id: "FR-5", type: "functional", source: "7.3.3", integrity: false,
        text: "Mark a session as incomplete if it is not finished within the daily window." },
      { id: "FR-6", type: "functional", source: "7.3.4", integrity: true,
        text: "Permit a caregiver to operate the device while requiring the participant to perform the recall task independently, and record whether caregiver device assistance occurred in that session." },
      { id: "FR-7", type: "functional", source: "7.3.5", integrity: true,
        text: "Preserve session state when a session is interrupted (incoming call, app backgrounded, loss of network) prior to the recall phase beginning." },
      { id: "FR-8", type: "functional", source: "7.3.6", integrity: true,
        text: "Timestamp every session record, including partial and abandoned sessions, at the moment of capture." },
      { id: "FR-9", type: "functional", source: "7.3.6", integrity: true,
        text: "Attribute every session record to the specific participant ID and session instance." },
      { id: "FR-10", type: "functional", source: "7.3.6", integrity: true,
        text: "Retain partial and abandoned session data rather than discarding it." },
      { id: "FR-11", type: "functional", source: "7.3.7", integrity: true,
        text: "Lock the assessment algorithm and word lists against modification after study start unless applied through a documented protocol amendment." },
      { id: "NFR-1", type: "non-functional", source: "7.3.2", integrity: false,
        text: "Keep word-exposure and distractor-interval timing accurate and consistent across supported devices, since timing variance could affect the validity of the derived memory measure." },
      { id: "NFR-2", type: "non-functional", source: "7.3.6", integrity: true,
        text: "Maintain an audit trail of any change made to a previously submitted recall entry, recording the prior and new value." },
    ],

    acceptance_criteria: [
      { id: "AC-1", requirement: "FR-1", given: "a participant begins their daily session", when: "the session starts", then: "the system displays 12 words for exactly 30 seconds before advancing" },
      { id: "AC-2", requirement: "FR-2", given: "the 30-second word exposure has ended", when: "the distractor interval begins", then: "the system runs the distractor activity for exactly 60 seconds before prompting recall" },
      { id: "AC-3", requirement: "FR-3", given: "the distractor interval has ended", when: "the participant is prompted to recall words", then: "the system accepts input via typed free-text or voice entry" },
      { id: "AC-4", requirement: "FR-4", given: "a participant attempts to start a session", when: "the local time is outside 08:00-11:00", then: "the system does not permit the session to start" },
      { id: "AC-5", requirement: "FR-5", given: "a participant starts a session within the window", when: "the window closes before the session is finished", then: "the system marks that day's session as incomplete" },
      { id: "AC-6", requirement: "FR-6", given: "a caregiver assists with device operation", when: "the session is logged", then: "the system records that caregiver device assistance occurred for that session" },
      { id: "AC-7", requirement: "FR-7", given: "a session is interrupted before the recall phase begins", when: "the participant returns to the app", then: "the system restores the session to its prior state where possible" },
      { id: "AC-8", requirement: "FR-8", given: "any session event occurs (create, change, or submit)", when: "it is recorded", then: "the system stores an accurate timestamp captured at that moment" },
      { id: "AC-9", requirement: "FR-9", given: "any session record is created", when: "it is stored", then: "the record includes the participant ID and the specific session ID" },
      { id: "AC-10", requirement: "FR-10", given: "a session is abandoned partway through", when: "the participant exits without finishing", then: "the system retains the partial data collected rather than deleting it" },
      { id: "AC-11", requirement: "FR-11", given: "the study is underway", when: "a change to the word list is attempted without a documented protocol amendment", then: "the system rejects the change" },
      { id: "AC-12", requirement: "NFR-2", given: "a previously submitted recall entry is edited", when: "the change is saved", then: "the system appends an audit entry recording the prior and new value rather than overwriting the original" },
    ],

    edge_cases: [
      { id: "EC-1", category: "positive", source: "7.3.2",
        scenario: "Participant completes a full session using voice entry for recall within the daily window." },
      { id: "EC-2", category: "positive", source: "7.3.4",
        scenario: "Caregiver operates the device to start the session, then the participant independently completes the recall task; caregiver assistance is recorded." },
      { id: "EC-3", category: "boundary", source: "7.3.3",
        scenario: "Participant starts a session at 10:59 local time and the recall phase extends past 11:00." },
      { id: "EC-4", category: "boundary", source: "7.3.3",
        scenario: "Participant attempts to start a session at exactly 08:00:00 or 11:00:00 local time." },
      { id: "EC-5", category: "negative", source: "7.3.3",
        scenario: "Participant attempts to start a session at 07:59 or 11:01 local time." },
      { id: "EC-6", category: "negative", source: "7.3.5",
        scenario: "Network loss occurs during the distractor interval, before the recall phase has begun." },
      { id: "EC-7", category: "edge", source: "7.3.5",
        scenario: "The app is backgrounded or interrupted by an incoming call after the recall phase has already begun." },
      { id: "EC-8", category: "edge", source: "7.3.6",
        scenario: "Participant abandons the session partway through the recall phase without completing it." },
      { id: "EC-9", category: "boundary", source: "7.3.2",
        scenario: "Participant recalls zero words and submits the session." },
    ],

    ambiguities: [
      { id: "AM-1", sources: ["7.3.5"],
        issue: "Clause 7.3.5 requires session state to be preserved when a session is interrupted, but also states the recall phase may not be paused once begun. If an interruption (call, backgrounded, network loss) occurs during the recall phase itself, it is unclear whether the system should preserve and resume the in-progress recall or terminate it, since the two instructions conflict for that specific window.",
        why_it_matters: "This determines whether interruptions during the highest-value part of the session result in salvageable partial data or lost sessions, directly affecting completion rates and data volume for the exploratory endpoint." },
      { id: "AM-2", sources: ["7.3.3"],
        issue: "The protocol does not specify what happens if the participant travels across time zones during the 84-day treatment period; it is unclear whether the 08:00-11:00 window should be evaluated in the participant's current local time, their enrollment time zone, or a fixed site time zone.",
        why_it_matters: "Time zone handling changes which sessions count as within-window versus incomplete, affecting both data validity for the time-of-day-controlled endpoint and how many valid days a traveling participant can contribute." },
      { id: "AM-3", sources: ["7.3.3", "7.3.5"],
        issue: "Clause 7.3.3 states a session not completed within the window is considered incomplete, but does not specify whether the participant may retry with a new session that same day if time remains in the window, or must wait until the next day.",
        why_it_matters: "This affects whether a technical interruption near the end of the window costs the participant an entire study day of data or just a few minutes, and changes the retry logic the system must implement." },
      { id: "AM-4", sources: ["7.3.2"],
        issue: "The protocol does not state how the system should handle a participant recalling zero words, recalling words not on the presented list, or recalling duplicate words; whether these should be scored as zero, flagged for review, or rejected as invalid entries is unspecified.",
        why_it_matters: "The primary derived measure is the count of correctly recalled words, so undefined handling of edge-value or off-list responses could silently bias the endpoint calculation." },
      { id: "AM-5", sources: ["7.3.4"],
        issue: "Clause 7.3.4 requires the participant to perform recall independently when a caregiver assists with device operation, but does not specify how the system should verify or enforce that the recall itself, as opposed to device handling, was performed by the participant rather than the caregiver.",
        why_it_matters: "Without an enforcement or attestation mechanism, this requirement is a rule the system cannot actually verify, which is a data-provenance risk for a measure whose validity depends on it being the participant's own memory being tested." },
    ],
  };

  function makeTag(text, variant) {
    const tag = document.createElement("span");
    tag.className = variant ? `tag tag--${variant}` : "tag";
    tag.textContent = text;
    return tag;
  }

  function buildDraftItem({ id, metaChips, bodyNodes, extraClass }) {
    const article = document.createElement("article");
    article.className = extraClass ? `draft-item ${extraClass}` : "draft-item";

    const meta = document.createElement("div");
    meta.className = "draft-item__meta";
    const idEl = document.createElement("span");
    idEl.className = "draft-item__id";
    idEl.textContent = id;
    meta.appendChild(idEl);
    metaChips.forEach((chip) => meta.appendChild(chip));
    article.appendChild(meta);

    bodyNodes.forEach((node) => article.appendChild(node));

    const actions = document.createElement("div");
    actions.className = "draft-item__actions";

    const verifyLabel = document.createElement("label");
    verifyLabel.className = "draft-item__verify";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.addEventListener("change", () => {
      article.classList.toggle("is-verified", checkbox.checked);
    });
    verifyLabel.appendChild(checkbox);
    verifyLabel.appendChild(document.createTextNode(" Verified"));
    actions.appendChild(verifyLabel);

    const flagBtn = document.createElement("button");
    flagBtn.type = "button";
    flagBtn.className = "btn-flag";
    flagBtn.setAttribute("aria-pressed", "false");
    flagBtn.textContent = "Flag";
    flagBtn.addEventListener("click", () => {
      const flagged = flagBtn.getAttribute("aria-pressed") === "true";
      flagBtn.setAttribute("aria-pressed", String(!flagged));
      flagBtn.textContent = flagged ? "Flag" : "Flagged";
      article.classList.toggle("is-flagged", !flagged);
    });
    actions.appendChild(flagBtn);

    article.appendChild(actions);
    return article;
  }

  function buildRequirementItem(req) {
    const metaChips = [makeTag(req.type), makeTag(req.source, "source")];
    if (req.integrity) metaChips.push(makeTag("Data integrity", "integrity"));
    const text = document.createElement("p");
    text.className = "draft-item__text";
    text.textContent = req.text;
    return buildDraftItem({ id: req.id, metaChips, bodyNodes: [text] });
  }

  function buildAcceptanceCriterionItem(ac) {
    const metaChips = [makeTag(`Verifies ${ac.requirement}`)];
    const text = document.createElement("p");
    text.className = "draft-item__text";
    [
      ["Given ", ac.given, " "],
      ["when ", ac.when, " "],
      ["then ", ac.then, ""],
    ].forEach(([label, value, trailing]) => {
      const strong = document.createElement("strong");
      strong.textContent = label;
      text.appendChild(strong);
      text.appendChild(document.createTextNode(value + trailing));
    });
    return buildDraftItem({ id: ac.id, metaChips, bodyNodes: [text] });
  }

  function buildEdgeCaseItem(ec) {
    const metaChips = [makeTag(ec.category), makeTag(ec.source, "source")];
    const text = document.createElement("p");
    text.className = "draft-item__text";
    text.textContent = ec.scenario;
    return buildDraftItem({ id: ec.id, metaChips, bodyNodes: [text] });
  }

  function buildAmbiguityItem(am) {
    const metaChips = am.sources.map((s) => makeTag(s, "source"));

    const issue = document.createElement("p");
    issue.className = "draft-item__text";
    const issueLabel = document.createElement("strong");
    issueLabel.textContent = "Issue: ";
    issue.appendChild(issueLabel);
    issue.appendChild(document.createTextNode(am.issue));

    const why = document.createElement("p");
    why.className = "draft-item__why";
    const whyLabel = document.createElement("strong");
    whyLabel.textContent = "Why it matters: ";
    why.appendChild(whyLabel);
    why.appendChild(document.createTextNode(am.why_it_matters));

    return buildDraftItem({
      id: am.id,
      metaChips,
      bodyNodes: [issue, why],
      extraClass: "draft-item--ambiguity",
    });
  }

  function renderSection(containerId, countId, items, builder) {
    const container = document.getElementById(containerId);
    container.innerHTML = "";
    items.forEach((item) => container.appendChild(builder(item)));
    document.getElementById(countId).textContent = `(${items.length})`;
  }

  function isValidDraftShape(data) {
    return (
      data &&
      Array.isArray(data.requirements) &&
      Array.isArray(data.acceptance_criteria) &&
      Array.isArray(data.edge_cases) &&
      Array.isArray(data.ambiguities)
    );
  }

  // requirement -> acceptance criteria -> source clause, in one place so a
  // reviewer can see the whole traceability chain without hunting across
  // three separate collapsible sections.
  function renderTraceability(data) {
    const tbody = document.getElementById("traceability-body");
    tbody.innerHTML = "";

    data.requirements.forEach((req) => {
      const matchingAcs = data.acceptance_criteria.filter((ac) => ac.requirement === req.id);
      const row = document.createElement("tr");

      const reqCell = document.createElement("td");
      const reqIdEl = document.createElement("div");
      reqIdEl.className = "draft-item__id";
      reqIdEl.textContent = req.id;
      const reqTextEl = document.createElement("div");
      reqTextEl.className = "traceability-req-text";
      reqTextEl.textContent = req.text;
      reqCell.appendChild(reqIdEl);
      reqCell.appendChild(reqTextEl);
      row.appendChild(reqCell);

      const acCell = document.createElement("td");
      if (matchingAcs.length === 0) {
        const none = document.createElement("span");
        none.className = "traceability-none";
        none.textContent = "No acceptance criteria drafted yet";
        acCell.appendChild(none);
      } else {
        const list = document.createElement("div");
        list.className = "traceability-ac-list";
        matchingAcs.forEach((ac) => list.appendChild(makeTag(ac.id)));
        acCell.appendChild(list);
      }
      row.appendChild(acCell);

      const sourceCell = document.createElement("td");
      sourceCell.appendChild(makeTag(req.source, "source"));
      row.appendChild(sourceCell);

      tbody.appendChild(row);
    });

    document.getElementById("count-traceability").textContent = `(${data.requirements.length})`;
  }

  function renderDraft(data) {
    renderSection("list-ambiguities", "count-ambiguities", data.ambiguities, buildAmbiguityItem);
    renderSection("list-requirements", "count-requirements", data.requirements, buildRequirementItem);
    renderSection("list-acceptance", "count-acceptance", data.acceptance_criteria, buildAcceptanceCriterionItem);
    renderSection("list-edge-cases", "count-edge-cases", data.edge_cases, buildEdgeCaseItem);
    renderTraceability(data);

    workbenchEmpty.hidden = true;
    workbenchResults.hidden = false;
    if (!workbenchResults.hasAttribute("tabindex")) workbenchResults.setAttribute("tabindex", "-1");
    workbenchResults.focus();
  }

  const DRAFT_API_URL = "http://localhost:3000/api/draft";
  const DRAFT_API_TIMEOUT_MS = 20000;

  generateBtn.addEventListener("click", async () => {
    generateBtn.disabled = true;
    workbenchStatus.textContent = "Generating draft artifacts...";

    const protocolText = protocolInput.value;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), DRAFT_API_TIMEOUT_MS);

    try {
      const response = await fetch(DRAFT_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ protocol: protocolText }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Server responded with ${response.status}`);
      }

      const data = await response.json();
      if (!isValidDraftShape(data)) {
        throw new Error("Response did not match the expected draft shape.");
      }

      renderDraft(data);
      workbenchStatus.textContent = "Draft generated live from the Anthropic API.";
    } catch (err) {
      // No server running, the API call failed, or the response was
      // malformed: fall back to the built-in example so the demo never
      // breaks, and say plainly that's what happened.
      renderDraft(EXAMPLE_RESPONSE);
      workbenchStatus.textContent =
        "Couldn't reach the live API (server not running, or the call failed), so this is the built-in demo example.";
    } finally {
      window.clearTimeout(timeoutId);
      generateBtn.disabled = false;
    }
  });
})();
