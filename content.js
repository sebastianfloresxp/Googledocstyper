(async () => {
  if (window.__googleDocsTyperLoaded) {
    return;
  }
  window.__googleDocsTyperLoaded = true;

  const STORAGE_KEY = "googleDocsTyper.state";
  const KEYBOARD_ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
  const EDITOR_LOCATORS = [
    "iframe.docs-texteventtarget-iframe",
    ".kix-appview-editor",
    ".kix-page-paginated",
    ".kix-page",
    "[role='textbox']"
  ];

  const DEFAULTS = {
    text: "",
    minWordsPerMinute: 20,
    maxWordsPerMinute: 110,
    noiseEnabled: false,
    typoChance: 0.055,
    pauseChance: 0.12,
    minPauseMs: 500,
    maxPauseMs: 2200,
    jitterPercent: 45,
    sentencePauseEvery: 2,
    sentencePauseMs: 10000,
    sentencePauseVarianceMs: 4000,
    longPauseEvery: 10,
    longPauseMs: 180000,
    longPauseVarianceMs: 120000
  };

  const state = {
    settings: { ...DEFAULTS },
    typing: false,
    stopRequested: false,
    completedSentences: 0,
    typedCharacters: 0,
    totalCharacters: 0,
    currentWordsPerMinute: 0,
    charactersUntilTempoShift: 0,
    saveTimer: 0
  };

  const dom = {};

  await hydrate();
  render();
  bindEvents();
  updateReadout();
  setStatus("Ready when you are.", "Place your insertion point in the doc, then press Start typing.");

  async function hydrate() {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    state.settings = normalizeState(stored[STORAGE_KEY]);
  }

  function render() {
    const root = document.createElement("div");
    root.id = "gdt-root";
    root.innerHTML = `
      <button type="button" class="gdt-launcher" id="gdt-launcher">Typer</button>
      <section class="gdt-panel gdt-hidden" id="gdt-panel">
        <div class="gdt-panel__scroll">
          <div class="gdt-header">
            <div>
              <p class="gdt-kicker">Google Docs Typer</p>
              <h2 class="gdt-title">Natural typing, right inside Docs</h2>
              <p class="gdt-subtitle">Paste text or load a file, click your cursor into the document, and let it type with the same paced rhythm as your desktop bot.</p>
            </div>
            <button type="button" class="gdt-icon-button" id="gdt-close" aria-label="Close panel">x</button>
          </div>

          <div class="gdt-toolbar">
            <button type="button" class="gdt-secondary-button" id="gdt-load-file">Load file</button>
            <button type="button" class="gdt-secondary-button" id="gdt-reset">Reset settings</button>
            <input type="file" class="gdt-hidden" id="gdt-file-input" accept=".txt,.md,text/plain,text/markdown" />
          </div>

          <div class="gdt-text-label">
            <span>Text to type</span>
            <span class="gdt-char-count" id="gdt-char-count">0 characters</span>
          </div>
          <textarea class="gdt-textarea" id="gdt-text" placeholder="Paste AI-generated text here, or load a text file."></textarea>

          <div class="gdt-status">
            <div>
              <p class="gdt-status__label" id="gdt-status-text">Ready when you are.</p>
              <p class="gdt-status__hint" id="gdt-status-hint">Place your insertion point in the doc, then press Start typing.</p>
            </div>
            <span class="gdt-pill" id="gdt-progress-pill">Idle</span>
          </div>

          <details class="gdt-section" open>
            <summary>Speed</summary>
            <div class="gdt-grid">
              <div class="gdt-field">
                <label for="gdt-min-wpm">Min WPM</label>
                <input class="gdt-number" id="gdt-min-wpm" type="number" min="10" max="220" step="1" />
              </div>
              <div class="gdt-field">
                <label for="gdt-max-wpm">Max WPM</label>
                <input class="gdt-number" id="gdt-max-wpm" type="number" min="10" max="220" step="1" />
              </div>
              <div class="gdt-field gdt-field--wide">
                <label for="gdt-jitter">Burst jitter (%)</label>
                <input class="gdt-number" id="gdt-jitter" type="number" min="0" max="100" step="1" />
              </div>
            </div>
          </details>

          <details class="gdt-section">
            <summary>Human feel</summary>
            <div class="gdt-toggle">
              <label for="gdt-noise-enabled">Enable typo + correction noise</label>
              <label class="gdt-switch">
                <input id="gdt-noise-enabled" type="checkbox" />
                <span></span>
              </label>
            </div>
            <div class="gdt-grid">
              <div class="gdt-field">
                <label for="gdt-typo-chance">Typo chance</label>
                <input class="gdt-number" id="gdt-typo-chance" type="number" min="0" max="0.35" step="0.005" />
              </div>
              <div class="gdt-field">
                <label for="gdt-pause-chance">Pause chance</label>
                <input class="gdt-number" id="gdt-pause-chance" type="number" min="0" max="0.75" step="0.01" />
              </div>
              <div class="gdt-field">
                <label for="gdt-min-pause">Min extra pause (ms)</label>
                <input class="gdt-number" id="gdt-min-pause" type="number" min="0" max="60000" step="50" />
              </div>
              <div class="gdt-field">
                <label for="gdt-max-pause">Max extra pause (ms)</label>
                <input class="gdt-number" id="gdt-max-pause" type="number" min="0" max="120000" step="50" />
              </div>
            </div>
          </details>

          <details class="gdt-section">
            <summary>Thinking pauses</summary>
            <div class="gdt-grid">
              <div class="gdt-field">
                <label for="gdt-sentence-every">Pause every N sentences</label>
                <input class="gdt-number" id="gdt-sentence-every" type="number" min="0" max="1000" step="1" />
              </div>
              <div class="gdt-field">
                <label for="gdt-sentence-ms">Sentence pause (ms)</label>
                <input class="gdt-number" id="gdt-sentence-ms" type="number" min="0" max="600000" step="250" />
              </div>
              <div class="gdt-field">
                <label for="gdt-sentence-variance">Sentence variance (ms)</label>
                <input class="gdt-number" id="gdt-sentence-variance" type="number" min="0" max="600000" step="250" />
              </div>
              <div class="gdt-field">
                <label for="gdt-long-every">Long pause every N sentences</label>
                <input class="gdt-number" id="gdt-long-every" type="number" min="0" max="1000" step="1" />
              </div>
              <div class="gdt-field">
                <label for="gdt-long-ms">Long pause (ms)</label>
                <input class="gdt-number" id="gdt-long-ms" type="number" min="0" max="1800000" step="1000" />
              </div>
              <div class="gdt-field">
                <label for="gdt-long-variance">Long pause variance (ms)</label>
                <input class="gdt-number" id="gdt-long-variance" type="number" min="0" max="1800000" step="1000" />
              </div>
            </div>
          </details>

          <p class="gdt-footer-note">Chrome will briefly show its standard debugger banner while typing is active. That is expected here because the extension uses trusted browser input events so Google Docs accepts the keystrokes.</p>

          <div class="gdt-error gdt-hidden" id="gdt-error"></div>

          <div class="gdt-actions">
            <button type="button" class="gdt-secondary-button" id="gdt-close-secondary">Close</button>
            <button type="button" class="gdt-primary-button" id="gdt-start">Start typing</button>
          </div>
        </div>
      </section>

      <section class="gdt-mini gdt-hidden" id="gdt-mini">
        <div class="gdt-mini__status">
          <span class="gdt-mini__eyebrow" id="gdt-mini-eyebrow">Typing</span>
          <span class="gdt-mini__text" id="gdt-mini-text">Waiting to begin...</span>
        </div>
        <button type="button" class="gdt-danger-button" id="gdt-stop">Stop</button>
      </section>

      <div class="gdt-toast gdt-hidden" id="gdt-toast"></div>
    `;

    document.body.appendChild(root);

    dom.root = root;
    dom.launcher = root.querySelector("#gdt-launcher");
    dom.panel = root.querySelector("#gdt-panel");
    dom.closeButton = root.querySelector("#gdt-close");
    dom.closeSecondaryButton = root.querySelector("#gdt-close-secondary");
    dom.loadFileButton = root.querySelector("#gdt-load-file");
    dom.fileInput = root.querySelector("#gdt-file-input");
    dom.resetButton = root.querySelector("#gdt-reset");
    dom.text = root.querySelector("#gdt-text");
    dom.charCount = root.querySelector("#gdt-char-count");
    dom.statusText = root.querySelector("#gdt-status-text");
    dom.statusHint = root.querySelector("#gdt-status-hint");
    dom.progressPill = root.querySelector("#gdt-progress-pill");
    dom.error = root.querySelector("#gdt-error");
    dom.startButton = root.querySelector("#gdt-start");
    dom.mini = root.querySelector("#gdt-mini");
    dom.miniEyebrow = root.querySelector("#gdt-mini-eyebrow");
    dom.miniText = root.querySelector("#gdt-mini-text");
    dom.stopButton = root.querySelector("#gdt-stop");
    dom.toast = root.querySelector("#gdt-toast");

    dom.fields = {
      minWordsPerMinute: root.querySelector("#gdt-min-wpm"),
      maxWordsPerMinute: root.querySelector("#gdt-max-wpm"),
      jitterPercent: root.querySelector("#gdt-jitter"),
      noiseEnabled: root.querySelector("#gdt-noise-enabled"),
      typoChance: root.querySelector("#gdt-typo-chance"),
      pauseChance: root.querySelector("#gdt-pause-chance"),
      minPauseMs: root.querySelector("#gdt-min-pause"),
      maxPauseMs: root.querySelector("#gdt-max-pause"),
      sentencePauseEvery: root.querySelector("#gdt-sentence-every"),
      sentencePauseMs: root.querySelector("#gdt-sentence-ms"),
      sentencePauseVarianceMs: root.querySelector("#gdt-sentence-variance"),
      longPauseEvery: root.querySelector("#gdt-long-every"),
      longPauseMs: root.querySelector("#gdt-long-ms"),
      longPauseVarianceMs: root.querySelector("#gdt-long-variance")
    };

    syncInputsFromState();
  }

  function bindEvents() {
    dom.launcher.addEventListener("click", () => {
      togglePanel(true);
    });
    dom.closeButton.addEventListener("click", () => togglePanel(false));
    dom.closeSecondaryButton.addEventListener("click", () => togglePanel(false));
    dom.loadFileButton.addEventListener("click", () => dom.fileInput.click());
    dom.fileInput.addEventListener("change", onFileChosen);
    dom.resetButton.addEventListener("click", resetSettings);
    dom.text.addEventListener("input", () => {
      state.settings.text = dom.text.value;
      updateReadout();
      scheduleSave();
    });
    dom.startButton.addEventListener("click", startTyping);
    dom.stopButton.addEventListener("click", () => {
      state.stopRequested = true;
      setMiniStatus("Stopping", "Wrapping up after the current keystroke...");
    });

    Object.entries(dom.fields).forEach(([key, element]) => {
      const eventName = element.type === "checkbox" ? "change" : "input";
      element.addEventListener(eventName, () => {
        state.settings[key] = element.type === "checkbox" ? element.checked : parseNumericInput(key, element.value);
        state.settings = normalizeState(state.settings);
        syncInputsFromState();
        updateReadout();
        scheduleSave();
      });
    });
  }

  async function onFileChosen(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      dom.text.value = text;
      state.settings.text = text;
      updateReadout();
      scheduleSave();
      clearError();
      setStatus("Text loaded.", `Loaded ${formatNumber(Array.from(text).length)} characters from ${file.name}.`);
    } catch (error) {
      showError(`Could not read ${file.name}: ${String(error?.message ?? error)}`);
    } finally {
      dom.fileInput.value = "";
    }
  }

  function resetSettings() {
    state.settings = { ...DEFAULTS, text: state.settings.text };
    syncInputsFromState();
    updateReadout();
    scheduleSave();
    clearError();
    setStatus("Settings reset.", "You are back on the original desktop app defaults.");
  }

  function togglePanel(visible) {
    dom.panel.classList.toggle("gdt-hidden", !visible);
    dom.launcher.classList.toggle("gdt-hidden", visible || state.typing);
    if (visible) {
      dom.text.focus();
    }
  }

  function syncInputsFromState() {
    dom.text.value = state.settings.text;
    dom.fields.minWordsPerMinute.value = state.settings.minWordsPerMinute;
    dom.fields.maxWordsPerMinute.value = state.settings.maxWordsPerMinute;
    dom.fields.jitterPercent.value = state.settings.jitterPercent;
    dom.fields.noiseEnabled.checked = state.settings.noiseEnabled;
    dom.fields.typoChance.value = state.settings.typoChance;
    dom.fields.pauseChance.value = state.settings.pauseChance;
    dom.fields.minPauseMs.value = state.settings.minPauseMs;
    dom.fields.maxPauseMs.value = state.settings.maxPauseMs;
    dom.fields.sentencePauseEvery.value = state.settings.sentencePauseEvery;
    dom.fields.sentencePauseMs.value = state.settings.sentencePauseMs;
    dom.fields.sentencePauseVarianceMs.value = state.settings.sentencePauseVarianceMs;
    dom.fields.longPauseEvery.value = state.settings.longPauseEvery;
    dom.fields.longPauseMs.value = state.settings.longPauseMs;
    dom.fields.longPauseVarianceMs.value = state.settings.longPauseVarianceMs;
  }

  function updateReadout() {
    const characters = Array.from(state.settings.text).length;
    dom.charCount.textContent = `${formatNumber(characters)} ${characters === 1 ? "character" : "characters"}`;
  }

  function setStatus(title, hint) {
    dom.statusText.textContent = title;
    dom.statusHint.textContent = hint;
  }

  function setProgress(text) {
    dom.progressPill.textContent = text;
  }

  function setMiniStatus(eyebrow, text) {
    dom.miniEyebrow.textContent = eyebrow;
    dom.miniText.textContent = text;
  }

  function showError(message) {
    dom.error.textContent = message;
    dom.error.classList.remove("gdt-hidden");
  }

  function clearError() {
    dom.error.textContent = "";
    dom.error.classList.add("gdt-hidden");
  }

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.remove("gdt-hidden");
  }

  function hideToast() {
    dom.toast.classList.add("gdt-hidden");
    dom.toast.textContent = "";
  }

  function scheduleSave() {
    window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(async () => {
      await chrome.storage.local.set({
        [STORAGE_KEY]: state.settings
      });
    }, 160);
  }

  async function startTyping() {
    if (state.typing) {
      return;
    }

    const units = Array.from(state.settings.text.replace(/\r\n/g, "\n"));
    if (units.length === 0) {
      showError("Paste some text or load a file before you start.");
      return;
    }

    clearError();
    state.typing = true;
    state.stopRequested = false;
    state.completedSentences = 0;
    state.typedCharacters = 0;
    state.totalCharacters = units.length;
    state.currentWordsPerMinute = 0;
    state.charactersUntilTempoShift = 0;

    togglePanel(false);
    dom.launcher.classList.add("gdt-hidden");
    dom.mini.classList.remove("gdt-hidden");
    setProgress("Arming");
    setMiniStatus("Cursor", "Click into the doc if you want to reposition the insertion point.");
    setStatus("Typing is armed.", "You have a short moment to click the insertion point before typing begins.");

    try {
      await countdown(3);
      await sendRuntimeMessage({ type: "docs-typer:start-session" });
      await focusDocumentEditor();
      await interruptiblePause(140);

      chooseNextTempoBurst();
      setProgress("Typing");

      for (let index = 0; index < units.length && !state.stopRequested; index += 1) {
        if (state.charactersUntilTempoShift <= 0) {
          chooseNextTempoBurst();
        }

        const current = units[index];
        await typeCharacter(current);
        state.typedCharacters = index + 1;
        state.charactersUntilTempoShift -= 1;
        updateTypingProgress();

        const delay = delayFor(current);
        await interruptiblePause(delay);

        if (completesSentence(units, index)) {
          state.completedSentences += 1;
          if (index < units.length - 1) {
            await applySentencePauseIfNeeded();
          }
          chooseNextTempoBurst();
          updateTypingProgress();
        }
      }

      if (state.stopRequested) {
        setStatus("Typing stopped.", `Stopped after ${formatNumber(state.typedCharacters)} characters.`);
      } else {
        setStatus("Finished typing.", `Typed ${formatNumber(state.totalCharacters)} characters into the active Google Doc.`);
      }
    } catch (error) {
      showError(String(error?.message ?? error));
      setStatus("Typing paused by an error.", "You can adjust the settings and try again.");
    } finally {
      state.typing = false;
      state.stopRequested = false;
      setProgress("Idle");
      setMiniStatus("Idle", "Ready for another run.");
      dom.mini.classList.add("gdt-hidden");
      dom.launcher.classList.remove("gdt-hidden");
      hideToast();
      try {
        await sendRuntimeMessage({ type: "docs-typer:stop-session" });
      } catch (error) {
        showError(String(error?.message ?? error));
      }
    }
  }

  async function countdown(seconds) {
    for (let remaining = seconds; remaining >= 1; remaining -= 1) {
      if (state.stopRequested) {
        throw new Error("Typing was cancelled before it started.");
      }
      const plural = remaining === 1 ? "" : "s";
      showToast(`Typing begins in ${remaining} second${plural}. Click the insertion point now if you want to reposition it.`);
      setMiniStatus("Starting", `Typing begins in ${remaining} second${plural}...`);
      await interruptiblePause(1000);
    }
    hideToast();
  }

  function updateTypingProgress() {
    const progress = `${formatNumber(state.typedCharacters)} / ${formatNumber(state.totalCharacters)}`;
    const wpm = Math.round(state.currentWordsPerMinute);
    setMiniStatus("Typing", `${progress} characters - ${wpm} WPM burst`);
    setStatus("Typing in progress.", `Currently working through ${progress} characters with a ${wpm} WPM burst.`);
  }

  async function typeCharacter(character) {
    if (state.settings.noiseEnabled && shouldMistype(character)) {
      const wrongCharacter = mistypedCharacterFor(character);
      await sendCharacter(wrongCharacter);
      setMiniStatus("Correcting", "A natural-looking typo slipped in and is being corrected...");
      await interruptiblePause(Math.max(70, Math.round(delayFor(wrongCharacter) / 2)));
      await interruptiblePause(randomBetween(120, 420));
      await sendSpecialKey("Backspace");
      await interruptiblePause(randomBetween(120, 300));
    }

    await sendCharacter(character);
  }

  async function sendCharacter(character) {
    if (character === "\r") {
      return;
    }
    if (character === "\n") {
      await sendSpecialKey("Enter");
      return;
    }
    if (character === "\t") {
      await sendSpecialKey("Tab");
      return;
    }
    await sendRuntimeMessage({
      type: "docs-typer:insert-text",
      text: character
    });
  }

  async function sendSpecialKey(key) {
    await sendRuntimeMessage({
      type: "docs-typer:press-key",
      key
    });
  }

  async function sendRuntimeMessage(message) {
    const response = await chrome.runtime.sendMessage(message);
    if (!response?.ok) {
      throw new Error(response?.error || "The extension background worker did not complete the request.");
    }
  }

  async function focusDocumentEditor() {
    const iframe = document.querySelector("iframe.docs-texteventtarget-iframe");
    if (iframe) {
      try {
        iframe.focus();
        iframe.contentWindow?.focus();
        iframe.contentDocument?.body?.focus();
        return true;
      } catch (error) {
        // Google sometimes wraps the text event target differently. Fall back below.
      }
    }

    for (const selector of EDITOR_LOCATORS) {
      const element = document.querySelector(selector);
      if (!element) {
        continue;
      }
      try {
        element.focus?.();
        return true;
      } catch (error) {
        // Keep trying the next fallback.
      }
    }

    return false;
  }

  function shouldMistype(character) {
    return /^[\p{L}\p{N}]$/u.test(character) && Math.random() < state.settings.typoChance;
  }

  function mistypedCharacterFor(character) {
    const lower = character.toLowerCase();
    for (const row of KEYBOARD_ROWS) {
      const position = row.indexOf(lower);
      if (position < 0) {
        continue;
      }

      const left = Math.max(0, position - 1);
      const right = Math.min(row.length - 1, position + 1);
      if (left === right && row[left] === lower) {
        break;
      }

      let candidate = lower;
      while (candidate === lower) {
        candidate = row[randomBetween(left, right)];
      }

      return character === character.toUpperCase() ? candidate.toUpperCase() : candidate;
    }

    const fallback = String.fromCharCode(97 + randomBetween(0, 25));
    return character === character.toUpperCase() ? fallback.toUpperCase() : fallback;
  }

  function delayFor(character) {
    const baseDelayMs = 60000 / (state.currentWordsPerMinute * 5);
    const jitterScale = state.settings.jitterPercent / 100;
    const jitterMultiplier = 1 + ((Math.random() * 2) - 1) * jitterScale;
    let delay = Math.max(20, Math.round(baseDelayMs * jitterMultiplier));

    if (character === "\n") {
      delay += randomBetween(250, 650);
    } else if (character === " ") {
      delay += randomBetween(30, 80);
    } else if (isSentencePauseCharacter(character)) {
      delay += randomBetween(160, 450);
    } else if (",;:".includes(character)) {
      delay += randomBetween(80, 220);
    }

    if (
      state.settings.noiseEnabled &&
      (/\s/.test(character) || isSentencePauseCharacter(character)) &&
      Math.random() < state.settings.pauseChance
    ) {
      delay += randomBetween(state.settings.minPauseMs, state.settings.maxPauseMs);
    }

    return delay;
  }

  function chooseNextTempoBurst() {
    state.currentWordsPerMinute = randomBetween(
      state.settings.minWordsPerMinute,
      state.settings.maxWordsPerMinute
    );
    state.charactersUntilTempoShift = randomBetween(18, 65);
  }

  async function applySentencePauseIfNeeded() {
    let pauseMs = 0;
    let label = "";

    if (
      state.settings.longPauseEvery > 0 &&
      state.completedSentences % state.settings.longPauseEvery === 0
    ) {
      pauseMs = withVariance(state.settings.longPauseMs, state.settings.longPauseVarianceMs);
      label = "Long pause";
    } else if (
      state.settings.sentencePauseEvery > 0 &&
      state.completedSentences % state.settings.sentencePauseEvery === 0
    ) {
      pauseMs = withVariance(state.settings.sentencePauseMs, state.settings.sentencePauseVarianceMs);
      label = "Sentence pause";
    }

    if (pauseMs <= 0) {
      return;
    }

    await pauseWithCountdown(label, pauseMs);
  }

  async function pauseWithCountdown(label, totalMs) {
    const startedAt = Date.now();

    while (!state.stopRequested) {
      const elapsed = Date.now() - startedAt;
      const remaining = totalMs - elapsed;
      if (remaining <= 0) {
        break;
      }

      const countdown = formatDuration(remaining);
      setMiniStatus(label, `${label} - ${countdown} remaining`);
      setStatus(`${label} in progress.`, `Sentence ${state.completedSentences} completed. ${countdown} remaining.`);
      await interruptiblePause(Math.min(remaining, 250));
    }
  }

  function completesSentence(units, index) {
    const current = units[index];

    if (index === units.length - 1) {
      return endsWithSentenceTerminator(units, index);
    }

    if (!/\s/u.test(current)) {
      return false;
    }

    if (index > 0 && /\s/u.test(units[index - 1])) {
      return false;
    }

    return endsWithSentenceTerminator(units, index - 1);
  }

  function endsWithSentenceTerminator(units, index) {
    let probe = index;
    while (probe >= 0 && isClosingPunctuation(units[probe])) {
      probe -= 1;
    }
    return probe >= 0 && isSentencePauseCharacter(units[probe]);
  }

  function isSentencePauseCharacter(character) {
    return character === "." || character === "!" || character === "?";
  }

  function isClosingPunctuation(character) {
    return ["\"", "'", ")", "]", "}"].includes(character);
  }

  async function interruptiblePause(durationMs) {
    const stepMs = 120;
    const end = Date.now() + durationMs;
    while (!state.stopRequested) {
      const remaining = end - Date.now();
      if (remaining <= 0) {
        return;
      }
      await new Promise((resolve) => window.setTimeout(resolve, Math.min(stepMs, remaining)));
    }
  }

  function normalizeState(rawState) {
    const next = {
      ...DEFAULTS,
      ...(rawState && typeof rawState === "object" ? rawState : {})
    };

    next.text = typeof next.text === "string" ? next.text : "";
    next.minWordsPerMinute = clampInteger(next.minWordsPerMinute, 10, 220, DEFAULTS.minWordsPerMinute);
    next.maxWordsPerMinute = clampInteger(
      next.maxWordsPerMinute,
      next.minWordsPerMinute,
      220,
      DEFAULTS.maxWordsPerMinute
    );
    next.noiseEnabled = Boolean(next.noiseEnabled);
    next.typoChance = clampNumber(next.typoChance, 0, 0.35, DEFAULTS.typoChance);
    next.pauseChance = clampNumber(next.pauseChance, 0, 0.75, DEFAULTS.pauseChance);
    next.minPauseMs = clampInteger(next.minPauseMs, 0, 60000, DEFAULTS.minPauseMs);
    next.maxPauseMs = clampInteger(next.maxPauseMs, next.minPauseMs, 120000, DEFAULTS.maxPauseMs);
    next.jitterPercent = clampInteger(next.jitterPercent, 0, 100, DEFAULTS.jitterPercent);
    next.sentencePauseEvery = clampInteger(next.sentencePauseEvery, 0, 1000, DEFAULTS.sentencePauseEvery);
    next.sentencePauseMs = clampInteger(next.sentencePauseMs, 0, 600000, DEFAULTS.sentencePauseMs);
    next.sentencePauseVarianceMs = clampInteger(
      next.sentencePauseVarianceMs,
      0,
      600000,
      DEFAULTS.sentencePauseVarianceMs
    );
    next.longPauseEvery = clampInteger(next.longPauseEvery, 0, 1000, DEFAULTS.longPauseEvery);
    next.longPauseMs = clampInteger(next.longPauseMs, 0, 1800000, DEFAULTS.longPauseMs);
    next.longPauseVarianceMs = clampInteger(
      next.longPauseVarianceMs,
      0,
      1800000,
      DEFAULTS.longPauseVarianceMs
    );

    return next;
  }

  function parseNumericInput(key, value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : DEFAULTS[key];
  }

  function clampInteger(value, min, max, fallback) {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return Math.min(max, Math.max(min, parsed));
  }

  function clampNumber(value, min, max, fallback) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return Math.min(max, Math.max(min, parsed));
  }

  function withVariance(base, variance) {
    const offset = randomBetween(-variance, variance);
    return Math.max(0, base + offset);
  }

  function randomBetween(min, max) {
    const floor = Math.ceil(min);
    const ceil = Math.floor(max);
    if (ceil <= floor) {
      return floor;
    }
    return floor + Math.floor(Math.random() * (ceil - floor + 1));
  }

  function formatNumber(value) {
    return new Intl.NumberFormat().format(value);
  }

  function formatDuration(ms) {
    const totalSeconds = Math.max(1, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (minutes === 0) {
      return `${seconds}s`;
    }
    return `${minutes}m ${seconds}s`;
  }
})();
