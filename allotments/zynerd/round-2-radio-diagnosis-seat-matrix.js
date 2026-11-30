/**
 * Zxtract — ZyNerd Round 2 MD Radio Diagnosis Seat Matrix
 * Version: 1.0.0
 *
 * Run on the ZyNerd seat-matrix page with Round 2 selected.
 * Choose an output JSON file, then trigger the first table-page load.
 * The extractor observes JSON API responses and advances through the visible
 * pagination controls. Original record objects are preserved without reshaping.
 *
 * Validation:
 * - Course must identify MD Radio Diagnosis.
 * - If a record exposes a round/phase field, it must identify Round 2.
 * - If no round field exists, the page must be filtered to Round 2 manually.
 * - Expected record count is 380; a different count is reported, not hidden.
 */

(() => {
  "use strict";

  const KEY = "__ZXTRACT_ZYNERD_R2_RADIO_MATRIX_V1__";
  const EXPECTED_RECORDS = 380;
  const COURSE_PATTERN = /radio\s*diagnosis/i;
  const ROUND_KEY_PATTERN = /round|phase/i;

  if (window[KEY]?.installed) {
    alert("ZyNerd Round 2 Radio Diagnosis extractor is already installed. Reload the page before running it again.");
    return;
  }
  if (!document.body || !window.XMLHttpRequest) {
    console.error("[Zxtract] Page or XMLHttpRequest is unavailable.");
    return;
  }

  const state = {
    installed: true,
    active: false,
    file: null,
    queue: Promise.resolve(),
    pages: 0,
    records: 0,
    rejectedCourse: 0,
    rejectedRound: 0,
    duplicates: 0,
    errors: 0,
    hasRecords: false,
    seenRecords: new Set(),
    seenPages: new Set(),
    status: null,
    stats: null,
    startButton: null,
    stopButton: null,
    closeButton: null,
    lastRequest: null,
    waitingForPage: false
  };
  window[KEY] = state;

  const xhrProto = XMLHttpRequest.prototype;
  const originalOpen = xhrProto.open;
  const originalSend = xhrProto.send;
  const originalFetch = window.fetch;
  let wrappedOpen;
  let wrappedSend;
  let wrappedFetch;

  function update(message) {
    if (state.status) state.status.textContent = message;
    if (state.stats) {
      state.stats.textContent =
        "Pages " + state.pages +
        " · Saved " + state.records +
        " · Duplicates " + state.duplicates +
        " · Rejected " + (state.rejectedCourse + state.rejectedRound) +
        " · Errors " + state.errors;
    }
    if (state.startButton) state.startButton.disabled = state.active;
  }

  function getCourseName(record) {
    return String(
      record?.course?.name ??
      record?.course_name ??
      record?.course ??
      record?.speciality?.name ??
      record?.specialty?.name ??
      ""
    );
  }

  function roundValues(value, depth = 0, found = []) {
    if (!value || typeof value !== "object" || depth > 5) return found;
    for (const [key, child] of Object.entries(value)) {
      if (ROUND_KEY_PATTERN.test(key)) {
        if (child && typeof child === "object") {
          for (const [nestedKey, nestedValue] of Object.entries(child)) {
            if (/name|title|label|number|code|id/i.test(nestedKey) && nestedValue != null) {
              found.push(String(nestedValue));
            }
          }
        } else if (child != null) {
          found.push(String(child));
        }
      }
      if (child && typeof child === "object") roundValues(child, depth + 1, found);
    }
    return found;
  }

  function isRoundTwo(record) {
    const values = [...new Set(roundValues(record))];
    if (!values.length) return { valid: true, known: false, values: [] };
    const matches = values.some(value => {
      const text = value.trim().toLowerCase();
      return /(^|[^a-z0-9])r\s*2([^a-z0-9]|$)/i.test(text) ||
        /round\s*(no\.?\s*)?2\b/i.test(text) ||
        /phase\s*2\b/i.test(text) ||
        /^(2|02)$/.test(text);
    });
    return { valid: matches, known: true, values };
  }

  function findRecordArray(payload, depth = 0) {
    if (!payload || typeof payload !== "object" || depth > 6) return null;
    if (Array.isArray(payload)) {
      if (payload.length && payload.some(item =>
        item && typeof item === "object" &&
        item.institute && item.course
      )) return payload;
      for (const item of payload.slice(0, 5)) {
        const found = findRecordArray(item, depth + 1);
        if (found) return found;
      }
      return null;
    }
    for (const [key, value] of Object.entries(payload)) {
      if (Array.isArray(value) && /records|rows|results|data|items/i.test(key)) {
        const found = findRecordArray(value, depth + 1);
        if (found) return found;
      }
      if (value && typeof value === "object") {
        const found = findRecordArray(value, depth + 1);
        if (found) return found;
      }
    }
    return null;
  }

  function stableRecordKey(record) {
    if (record?.id != null) return "id:" + String(record.id);
    return "json:" + JSON.stringify(record);
  }

  function append(text, recordChunk = false) {
    state.queue = state.queue.then(async () => {
      const current = await state.file.getFile();
      const writer = await state.file.createWritable({ keepExistingData: true });
      try {
        await writer.seek(current.size);
        if (recordChunk && state.hasRecords) await writer.write(",\n");
        await writer.write(text);
        await writer.close();
        if (recordChunk) state.hasRecords = true;
      } catch (error) {
        try { await writer.abort(); } catch (_) {}
        throw error;
      }
    });
    return state.queue;
  }

  async function finalize(message) {
    if (!state.file) return;
    state.active = false;
    try {
      await state.queue;
      const validation = {
        expected_records: EXPECTED_RECORDS,
        expected_count_matches: state.records === EXPECTED_RECORDS,
        pages_captured: state.pages,
        records_saved: state.records,
        duplicate_records_skipped: state.duplicates,
        rejected_non_radio_diagnosis: state.rejectedCourse,
        rejected_non_round_two: state.rejectedRound,
        errors: state.errors,
        round_field_observed: state.roundFieldObserved === true,
        round_validation_note: state.roundFieldObserved
          ? "Round 2 verified from record fields."
          : "No round field found in records; extraction relied on the user selecting Round 2 in the source page."
      };
      await append("\n],\n  \"validation\": " + JSON.stringify(validation, null, 2) + "\n}");
      removeHooks();
      update(message + (state.records === EXPECTED_RECORDS
        ? " Count matches 380."
        : " WARNING: expected 380 records; review the count before using this file."));
      if (state.closeButton) state.closeButton.style.display = "inline-block";
      if (state.startButton) state.startButton.style.display = "none";
      console.info("[Zxtract] Extraction complete.", validation);
    } catch (error) {
      state.errors++;
      removeHooks();
      update("Could not finalize JSON: " + (error?.message || String(error)));
    }
  }

  function removeHooks() {
    if (xhrProto.open === wrappedOpen) xhrProto.open = originalOpen;
    if (xhrProto.send === wrappedSend) xhrProto.send = originalSend;
    if (window.fetch === wrappedFetch) window.fetch = originalFetch;
  }

  function getNextControl() {
    const selectors = [
      'a[aria-label="Next page"]',
      'button[aria-label="Next page"]',
      'a[aria-label*="next" i]',
      'button[aria-label*="next" i]',
      '.pagination a[rel="next"]',
      'a[rel="next"]'
    ];
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) return element;
    }
    return [...document.querySelectorAll("a,button")].find(element => {
      const text = (element.innerText || "").trim();
      const label = element.getAttribute("aria-label") || "";
      return /^(next|›|»|>)$/i.test(text) || /next/i.test(label);
    }) || null;
  }

  function isDisabled(element) {
    const parent = element?.parentElement;
    return !element ||
      element.disabled === true ||
      element.getAttribute("aria-disabled") === "true" ||
      element.hasAttribute("disabled") ||
      element.getAttribute("tabindex") === "-1" ||
      parent?.getAttribute("aria-disabled") === "true" ||
      /disabled/i.test(String(element.className) + " " + String(parent?.className || ""));
  }

  function processResponse(payload, requestUrl) {
    if (!state.active) return;
    const records = findRecordArray(payload);
    if (!records) return;

    const relevant = records.some(record =>
      COURSE_PATTERN.test(getCourseName(record)) &&
      record?.institute && record?.course
    );
    if (!relevant) return;

    const pageSignature = records.map(stableRecordKey).sort().join("|");
    if (state.seenPages.has(pageSignature)) {
      state.duplicates += records.length;
      update("Repeated API page detected. Capture paused to prevent duplicate data.");
      state.active = false;
      removeHooks();
      return;
    }
    state.seenPages.add(pageSignature);

    const output = [];
    for (const record of records) {
      if (!COURSE_PATTERN.test(getCourseName(record))) {
        state.rejectedCourse++;
        continue;
      }
      const round = isRoundTwo(record);
      if (!round.valid) {
        state.rejectedRound++;
        continue;
      }
      if (!round.known) state.roundFieldObserved = false;
      else state.roundFieldObserved = true;

      const key = stableRecordKey(record);
      if (state.seenRecords.has(key)) {
        state.duplicates++;
        continue;
      }
      state.seenRecords.add(key);
      output.push(record);
    }

    const pageNumber = state.pages + 1;
    state.queue = state.queue.then(async () => {
      if (output.length) {
        const chunk = output.map(record => "    " + JSON.stringify(record, null, 2).replaceAll("\n", "\n    ")).join(",\n");
        await append(chunk, true);
        state.records += output.length;
      }
      state.pages++;
      state.lastRequest = requestUrl;
      update("Captured page " + pageNumber + ": " + output.length + " Radio Diagnosis records. Preparing next page…");
      await advancePage();
    }).catch(error => {
      state.errors++;
      state.active = false;
      removeHooks();
      update("Write failed; extraction paused. " + (error?.message || String(error)));
      console.error("[Zxtract] Write failed:", error);
    });
  }

  async function advancePage() {
    if (!state.active) return;
    const next = getNextControl();
    if (!next || isDisabled(next)) {
      await finalize("Pagination complete.");
      return;
    }
    state.waitingForPage = true;
    update("Saved page " + state.pages + ". Loading the next page…");
    next.click();
  }

  function parseText(text) {
    if (typeof text !== "string" || !text) return null;
    try { return JSON.parse(text); } catch (_) { return null; }
  }

  wrappedOpen = function(method, url) {
    this.__zxtractUrl = String(url || "");
    return originalOpen.apply(this, arguments);
  };

  wrappedSend = function() {
    const xhr = this;
    const url = xhr.__zxtractUrl || "";
    if (state.active) {
      xhr.addEventListener("loadend", function() {
        if (!state.active || xhr.status < 200 || xhr.status >= 300) return;
        let payload = null;
        try {
          if (xhr.responseType === "json" && xhr.response && typeof xhr.response === "object") {
            payload = xhr.response;
          } else {
            payload = parseText(xhr.responseText);
          }
        } catch (_) {}
        if (payload) processResponse(payload, url);
      }, { once: true });
    }
    return originalSend.apply(this, arguments);
  };

  wrappedFetch = function(input, init) {
    const url = typeof input === "string" ? input : input?.url || String(input);
    return originalFetch.apply(this, arguments).then(response => {
      if (state.active) {
        response.clone().json().then(payload => processResponse(payload, url)).catch(() => {});
      }
      return response;
    });
  };

  function installHooks() {
    xhrProto.open = wrappedOpen;
    xhrProto.send = wrappedSend;
    window.fetch = wrappedFetch;
  }

  function installPanel() {
    const panel = document.createElement("section");
    panel.id = "zxtract-zynerd-r2-radio-matrix";
    panel.style.cssText =
      "position:fixed;z-index:2147483647;right:12px;bottom:12px;left:12px;" +
      "max-width:540px;margin-left:auto;padding:12px;background:#111827;color:#f9fafb;" +
      "border:1px solid #374151;border-radius:12px;box-shadow:0 4px 24px #0008;font:13px/1.45 system-ui;";

    const heading = document.createElement("div");
    heading.textContent = "Zxtract · ZyNerd R2 Radio Diagnosis";
    heading.style.cssText = "font-weight:700;margin-bottom:7px;";
    const status = document.createElement("div");
    status.textContent = "Ready. Choose a JSON file, then trigger the first table-page load.";
    status.style.cssText = "color:#bfdbfe;margin-bottom:8px;";
    const stats = document.createElement("div");
    stats.textContent = "Pages 0 · Saved 0 · Duplicates 0 · Rejected 0 · Errors 0";
    stats.style.cssText = "font-size:11px;color:#d1d5db;margin-bottom:9px;";

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;";
    const start = document.createElement("button");
    start.type = "button";
    start.textContent = "Choose file & start";
    start.style.cssText = "padding:8px 11px;border:0;border-radius:7px;background:#2563eb;color:white;font:600 13px system-ui;min-height:36px;";
    const stop = document.createElement("button");
    stop.type = "button";
    stop.textContent = "Stop & finalize";
    stop.style.cssText = "padding:8px 11px;border:1px solid #6b7280;border-radius:7px;background:#374151;color:white;font:600 13px system-ui;min-height:36px;";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Close";
    close.style.cssText = "display:none;padding:8px 11px;border:1px solid #6b7280;border-radius:7px;background:#374151;color:white;font:600 13px system-ui;min-height:36px;";
    actions.append(start, stop, close);
    panel.append(heading, status, stats, actions);
    document.body.appendChild(panel);

    state.status = status;
    state.stats = stats;
    state.startButton = start;
    state.stopButton = stop;
    state.closeButton = close;

    start.addEventListener("click", async () => {
      if (!window.showSaveFilePicker) {
        update("File picker API unavailable. Open ZyNerd in a supported desktop Chrome/Edge context.");
        return;
      }
      let handle;
      try {
        handle = await window.showSaveFilePicker({
          suggestedName: "ZyNerd-R2-MD-Radio-Diagnosis-Seat-Matrix-2026.json",
          types: [{ description: "JSON", accept: { "application/json": [".json"] } }]
        });
      } catch (error) {
        if (error?.name !== "AbortError") update("File picker failed: " + (error?.message || String(error)));
        return;
      }

      state.file = handle;
      state.pages = 0;
      state.records = 0;
      state.rejectedCourse = 0;
      state.rejectedRound = 0;
      state.duplicates = 0;
      state.errors = 0;
      state.hasRecords = false;
      state.seenRecords.clear();
      state.seenPages.clear();
      state.roundFieldObserved = null;
      state.queue = Promise.resolve();

      const metadata = {
        source: "ZyNerd Seat Matrix",
        dataset: "MD Radio Diagnosis",
        round: 2,
        academic_year: 2026,
        extracted_at: new Date().toISOString(),
        expected_records: EXPECTED_RECORDS,
        extraction_method: "Browser API response capture; original records preserved"
      };
      try {
        const writer = await handle.createWritable();
        await writer.write("{\n  \"metadata\": " + JSON.stringify(metadata, null, 2) + ",\n  \"records\": [\n");
        await writer.close();
      } catch (error) {
        update("Could not initialize output file: " + (error?.message || String(error)));
        return;
      }

      state.active = true;
      start.style.display = "none";
      stop.style.display = "inline-block";
      installHooks();
      update("Armed. Trigger the first page load or refresh the current Round 2 table. Keep the Round 2 filter selected.");
    });

    stop.addEventListener("click", async () => {
      if (!state.active) return;
      await finalize("Stopped by user.");
    });
    close.addEventListener("click", () => {
      removeHooks();
      state.installed = false;
      panel.remove();
    });
  }

  installPanel();
  console.info("[Zxtract] ZyNerd R2 Radio Diagnosis extractor v1.0.0 installed.");
})();