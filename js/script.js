// ========================================
// TYPING SPEED TEST
// ========================================
// Plain browser JavaScript. No frameworks, no build step.
// Sections:
//   1. DOM references
//   2. State
//   3. Passage building and rendering
//   4. Character feedback and cursor
//   5. Timer
//   6. Statistics (WPM and accuracy)
//   7. Mistyped key analysis
//   8. Typing history (localStorage)
//   9. Test lifecycle (start / finish / reset)
//  10. Input handling
//  11. Controls and wiring

// ========================================
// 1. DOM REFERENCES
// ========================================

const modeButtons = document.querySelectorAll(".mode-btn");
const timerDisplay = document.getElementById("timer");
const wpmDisplay = document.getElementById("wpm");
const accuracyDisplay = document.getElementById("accuracy");
const restartButton = document.getElementById("restart-btn");
const passageElement = document.getElementById("passage");
const typingInput = document.getElementById("typing-input");
const statusElement = document.getElementById("typing-status");
const typingArea = document.getElementById("typing-area");
const focusOverlay = document.getElementById("focus-overlay");
const resultsSection = document.getElementById("results");
const resultWpm = document.getElementById("result-wpm");
const resultAccuracy = document.getElementById("result-accuracy");
const resultRaw = document.getElementById("result-raw");
const resultCharacters = document.getElementById("result-characters");
const resultDuration = document.getElementById("result-duration");
const weakKeysList = document.getElementById("weak-keys");
const weakKeysEmpty = document.getElementById("weak-keys-empty");
const historyBody = document.getElementById("history-body");
const historyTable = document.getElementById("history-table");
const historyEmpty = document.getElementById("history-empty");
const clearHistoryButton = document.getElementById("clear-history-btn");
const themeSelect = document.getElementById("theme-select");
const contentModeButtons = document.querySelectorAll(".content-mode");
const practiceButton = document.getElementById("practice-btn");
const practiceSummary = document.getElementById("practice-summary");
const analyticsSummary = document.getElementById("analytics-summary");
const keyboardHeatmap = document.getElementById("keyboard-heatmap");
const customDurationPanel = document.getElementById("custom-duration");
const customDurationInput = document.getElementById("custom-seconds");
const customDurationError = document.getElementById("custom-duration-error");
const applyDurationButton = document.getElementById("apply-duration");
const historyModeFilter = document.getElementById("history-mode");
const historyDurationFilter = document.getElementById("history-duration");
const historySortSelect = document.getElementById("history-sort");
const exportHistoryButton = document.getElementById("export-history");
const textSizeSelect = document.getElementById("text-size");
let selectedContentMode = "words";
let practiceSession = false;

// ========================================
// 2. STATE
// ========================================

// How much text to keep ahead of the cursor so a timed test never
// runs out of words before the clock runs out.
const REFILL_THRESHOLD = 120;

let selectedTime = 15; // seconds, chosen with the mode buttons
let targetText = ""; // the text the user has to type
let characterSpans = []; // one <span> per character, in order
let lastPassageIndex = -1; // avoids repeating the same passage twice

let startTimestamp = null; // ms, set on the very first keystroke
let timerInterval = null;
let testStarted = false;
let testFinished = false;

// Keystroke counters. These only ever grow during a test: a character
// that was typed wrongly stays counted as a mistake even after the user
// backspaces and fixes it, which is what keeps accuracy honest.
let totalKeystrokes = 0;
let correctKeystrokes = 0;
let previousInputLength = 0;

// Counts how often each expected character was typed wrongly,
// e.g. { "e": 3, " ": 1 }. Used for the weak key summary.
let mistypedKeys = {};
let wpmSamples = [];
let lastWpmSampleSecond = 0;

// ========================================
// 3. PASSAGE BUILDING AND RENDERING
// ========================================

/**
 * Returns a random passage, avoiding the one used immediately before.
 * With only one passage available it simply returns that passage.
 */
function pickPassage() {
    const pool = selectedContentMode === "numbers" ? NUMBER_PASSAGES : selectedContentMode === "punctuation" ? PUNCTUATION_PASSAGES : PASSAGES;
    if (pool.length === 1) return pool[0];

    let index = lastPassageIndex;

    while (index === lastPassageIndex) {
        index = Math.floor(Math.random() * pool.length);
    }

    lastPassageIndex = index;

    return pool[index];
}

/** Starts a fresh target text from a single random passage. */
function buildTargetText() {
    targetText = pickPassage();
}

/**
 * Adds another passage to the end of the target text when the user is
 * close to running out. This keeps a 60 second test going even for a
 * very fast typist, instead of ending the test early.
 */
function extendTargetTextIfNeeded() {
    const remaining = targetText.length - typingInput.value.length;

    if (remaining > REFILL_THRESHOLD) {
        return;
    }

    targetText += " " + pickPassage();
    renderPassage();
    updateCharacterFeedback();
}

/**
 * Draws the target text as individual character spans, grouped into
 * words so that lines wrap between words rather than inside them.
 */
function renderPassage() {
    passageElement.innerHTML = "";
    characterSpans = [];

    const words = targetText.split(" ");

    words.forEach((word, wordIndex) => {
        const wordElement = document.createElement("span");
        wordElement.className = "word";

        const isLastWord = wordIndex === words.length - 1;
        const wordText = isLastWord ? word : word + " ";

        for (const character of wordText) {
            const span = document.createElement("span");

            span.className = "char";
            span.textContent = character;

            wordElement.appendChild(span);
            characterSpans.push(span);
        }

        passageElement.appendChild(wordElement);
    });
}

// ========================================
// 4. CHARACTER FEEDBACK AND CURSOR
// ========================================

/**
 * Marks every character as correct, incorrect, pending or current.
 * Classes are only written when they actually change, so repainting
 * on each keystroke stays cheap.
 */
function updateCharacterFeedback() {
    const typedText = typingInput.value;

    for (let index = 0; index < characterSpans.length; index++) {
        const span = characterSpans[index];

        let className = "char";

        if (index < typedText.length) {
            className +=
                typedText[index] === targetText[index]
                    ? " correct"
                    : " incorrect";
        }

        if (index === typedText.length && !testFinished) {
            className += " current";
        }

        if (span.className !== className) {
            span.className = className;
        }
    }

    scrollCursorIntoView();
}

/** Keeps the character being typed visible inside the passage box. */
function scrollCursorIntoView() {
    const current = passageElement.querySelector(".char.current");

    if (!current) {
        return;
    }

    const boxTop = passageElement.scrollTop;
    const boxBottom = boxTop + passageElement.clientHeight;
    const charTop = current.offsetTop;
    const charBottom = charTop + current.offsetHeight;

    if (charBottom > boxBottom || charTop < boxTop) {
        passageElement.scrollTop =
            charTop - passageElement.clientHeight / 2 + current.offsetHeight;
    }
}

// ========================================
// 5. TIMER
// ========================================

/** Seconds elapsed since the first keystroke (0 before the test starts). */
function elapsedSeconds() {
    if (startTimestamp === null) {
        return 0;
    }

    return (Date.now() - startTimestamp) / 1000;
}

/** Whole seconds still on the clock, never below zero. */
function remainingSeconds() {
    return Math.max(0, selectedTime - elapsedSeconds());
}

/**
 * The clock is driven by timestamps rather than by counting interval
 * ticks, so a background tab or a slow frame cannot make it drift.
 */
function startTimer() {
    startTimestamp = Date.now();

    timerInterval = setInterval(() => {
        timerDisplay.textContent = formatTime(Math.ceil(remainingSeconds()));
        updateLiveStatistics();
        const elapsedWholeSecond = Math.floor(elapsedSeconds());
        if (testStarted && !testFinished && elapsedWholeSecond > lastWpmSampleSecond) {
            wpmSamples.push(wordsPerMinute(correctCharacterCount()));
            lastWpmSampleSecond = elapsedWholeSecond;
        }

        if (remainingSeconds() <= 0) {
            finishTest();
        }
    }, 100);
}

function formatTime(seconds) {
    if (seconds >= 60) return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    return String(seconds);
}

function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
}

// ========================================
// 6. STATISTICS
// ========================================
//
// How the numbers are defined
// ---------------------------
// One "word" is five characters, which is the standard used by typing
// tests so that long and short words count fairly.
//
//   WPM (net)  = (correct characters currently typed / 5) / minutes
//   WPM (raw)  = (all characters typed / 5) / minutes
//   Accuracy   = correct keystrokes / total keystrokes
//
// WPM is measured against the text as it now stands, so correcting a
// mistake earns the character back. Accuracy is measured per keystroke,
// so a mistake that was fixed still counts as a mistake. Minutes are
// the real seconds elapsed since the first keystroke, which keeps short
// tests and tests that end early honest.

/** Characters in the typed text that currently match the passage. */
function correctCharacterCount() {
    const typedText = typingInput.value;
    let count = 0;

    for (let index = 0; index < typedText.length; index++) {
        if (typedText[index] === targetText[index]) {
            count++;
        }
    }

    return count;
}

/**
 * Converts a character count into words per minute.
 * Returns 0 for the first second so the display does not flash a
 * meaningless three digit number on the very first keystroke.
 */
function wordsPerMinute(characterCount) {
    const minutes = elapsedSeconds() / 60;

    if (minutes <= 0 || elapsedSeconds() < 1) {
        return 0;
    }

    return Math.round(characterCount / 5 / minutes);
}

function accuracyPercentage() {
    if (totalKeystrokes === 0) {
        return 100;
    }

    return (correctKeystrokes / totalKeystrokes) * 100;
}

/**
 * Counts the characters added since the last input event. Characters are
 * only counted when the text grows, so backspacing does not add or
 * remove keystrokes from the totals.
 */
function recordKeystrokes() {
    const typedText = typingInput.value;

    for (
        let index = previousInputLength;
        index < typedText.length;
        index++
    ) {
        totalKeystrokes++;

        if (typedText[index] === targetText[index]) {
            correctKeystrokes++;
        } else {
            recordMistypedKey(targetText[index]);
        }
    }

    previousInputLength = typedText.length;
}

function updateLiveStatistics() {
    wpmDisplay.textContent = wordsPerMinute(correctCharacterCount());
    accuracyDisplay.textContent = accuracyPercentage().toFixed(1) + "%";
}

/** Fills in and reveals the panel shown when a test ends. */
function showResults() {
    const correctCharacters = correctCharacterCount();
    const typedLength = typingInput.value.length;
    const seconds = Math.min(elapsedSeconds(), selectedTime);

    resultWpm.textContent = wordsPerMinute(correctCharacters);
    resultAccuracy.textContent = accuracyPercentage().toFixed(1) + "%";
    resultRaw.textContent = wordsPerMinute(typedLength);
    resultCharacters.textContent =
        correctCharacters + " / " + (totalKeystrokes - correctKeystrokes);
    resultDuration.textContent = Math.round(seconds) + "s";
    const consistency = typingConsistency(wpmSamples);
    const consistencyResult = document.getElementById("consistency-result");
    consistencyResult.textContent = consistency === null ? "—" : consistency.toFixed(0) + "%";
    consistencyResult.setAttribute("aria-label", consistency === null ? "Unavailable: at least three samples are required" : "Consistency " + consistency.toFixed(0) + " percent");
    drawSessionChart(wpmSamples);
    const history = loadHistory();
    const previousBest = Math.max(0, ...history.filter((entry) => (entry.mode || "words") === selectedContentMode && entry.duration === selectedTime).map((entry) => entry.wpm));
    const currentWpm = wordsPerMinute(correctCharacters);
    document.getElementById("personal-record").textContent = currentWpm > 0 && currentWpm > previousBest ? "New personal best · " + currentWpm + " WPM" : previousBest > 0 ? "Personal best · " + previousBest + " WPM" : "No personal best yet";

    renderWeakKeys();

    saveResultToHistory({
        id: globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2),
        date: new Date().toISOString(),
        duration: selectedTime,
        wpm: wordsPerMinute(correctCharacters),
        accuracy: accuracyPercentage(),
        mode: practiceSession ? "weak-practice" : selectedContentMode,
        weakKeys: { ...mistypedKeys },
        keystrokes: totalKeystrokes,
        practice: practiceSession
    });

    renderHistory();
    renderAnalytics();

    resultsSection.hidden = false;
}

function typingConsistency(samples) {
    if (!Array.isArray(samples) || samples.length < 3) return null;
    const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    if (!mean) return null;
    const variance = samples.reduce((sum, value) => sum + (value - mean) ** 2, 0) / samples.length;
    return Math.max(0, Math.min(100, 100 * (1 - Math.sqrt(variance) / mean)));
}

function drawSessionChart(samples) {
    const svg = document.getElementById("session-chart");
    const empty = document.getElementById("session-chart-empty");
    svg.replaceChildren();
    if (samples.length < 3) { svg.hidden = true; svg.setAttribute("hidden", ""); svg.setAttribute("aria-hidden", "true"); empty.hidden = false; return; }
    svg.hidden = false; svg.removeAttribute("hidden"); svg.removeAttribute("aria-hidden"); empty.hidden = true; svg.setAttribute("viewBox", "0 0 420 150");
    svg.setAttribute("aria-label", "Words per minute samples across the test: " + samples.join(", "));
    const max = Math.max(...samples, 1), min = Math.min(...samples, 0), range = Math.max(max - min, 1), ns = "http://www.w3.org/2000/svg";
    const addLabel = (x, y, text, anchor = "middle") => { const node=document.createElementNS(ns,"text"); node.setAttribute("x",x); node.setAttribute("y",y); node.setAttribute("text-anchor",anchor); node.setAttribute("fill","var(--muted)"); node.setAttribute("font-size","11"); node.textContent=text; svg.appendChild(node); };
    const axis=document.createElementNS(ns,"path"); axis.setAttribute("d","M42 12 V118 H408"); axis.setAttribute("fill","none"); axis.setAttribute("stroke","var(--chart-axis)"); svg.appendChild(axis);
    addLabel(36,18,String(max),"end"); addLabel(36,118,String(min),"end"); addLabel(42,140,"Start","start"); addLabel(408,140,"Finish","end"); addLabel(12,72,"WPM");
    const points=samples.map((value,index)=>`${42+index*366/(samples.length-1)},${112-(value-min)/range*88}`).join(" ");
    const line=document.createElementNS(ns,"polyline"); line.setAttribute("points",points); line.setAttribute("fill","none"); line.setAttribute("stroke","var(--accent)"); line.setAttribute("stroke-width","3"); line.setAttribute("stroke-linecap","round"); line.setAttribute("stroke-linejoin","round");
    const title=document.createElementNS(ns,"title"); title.textContent="Sampled WPM: "+samples.join(", "); line.appendChild(title); svg.appendChild(line);
}

// ========================================
// 7. MISTYPED KEY ANALYSIS
// ========================================
// Mistakes are stored against the key the user was *meant* to press,
// which is what makes the summary useful for practice.

const MAX_WEAK_KEYS = 5;

function recordMistypedKey(expectedCharacter) {
    // Typing past the end of the passage has no expected character.
    if (typeof expectedCharacter !== "string") {
        return;
    }

    mistypedKeys[expectedCharacter] =
        (mistypedKeys[expectedCharacter] || 0) + 1;
}

/** Turns a character into something readable on a key chip. */
function keyLabel(character) {
    if (character === " ") {
        return "space";
    }

    return character;
}

/** The most frequently mistyped keys, highest count first. */
function weakKeys(limit = MAX_WEAK_KEYS) {
    return Object.keys(mistypedKeys)
        .map((character) => ({
            character: character,
            count: mistypedKeys[character]
        }))
        .sort((a, b) => b.count - a.count || a.character.localeCompare(b.character))
        .slice(0, limit);
}

/** Renders the weak key chips, or an encouraging empty state. */
function renderWeakKeys() {
    const keys = weakKeys();

    weakKeysList.innerHTML = "";

    if (keys.length === 0) {
        weakKeysList.hidden = true;
        weakKeysEmpty.hidden = false;
        weakKeysEmpty.textContent =
            totalKeystrokes === 0
                ? "No keystrokes recorded for this test."
                : "No mistyped keys. That was a clean run.";
        return;
    }

    weakKeysEmpty.hidden = true;
    weakKeysList.hidden = false;

    keys.forEach((key) => {
        const item = document.createElement("li");
        item.className = "weak-key";

        const label = document.createElement("span");
        label.className = "weak-key-char";
        label.textContent = keyLabel(key.character);

        const count = document.createElement("span");
        count.className = "weak-key-count";
        count.textContent =
            key.count + (key.count === 1 ? " miss" : " misses");

        item.appendChild(label);
        item.appendChild(count);
        weakKeysList.appendChild(item);
    });
}

// ========================================
// 8. TYPING HISTORY (localStorage)
// ========================================
// Results are kept in the browser only. Everything that touches storage
// is wrapped, because localStorage can be unavailable (private mode,
// blocked cookies) or hold data written by an older version of the app.

const HISTORY_KEY = "typingSpeedTest.history";
const THEME_KEY = "typingSpeedTest.theme";
const SETTINGS_KEY = "typingSpeedTest.preferences";
const THEME_OPTIONS = ["system", "light", "dark"];
const DEFAULT_THEME = "system";
const MAX_HISTORY_ENTRIES = 20;

/** Reads a key from localStorage, returning null if storage is unusable. */
function readStorage(key) {
    try { return window.localStorage.getItem(key); }
    catch (error) { return null; }
}

/** Writes a storage value, merging concurrent history additions by result id. */
function writeStorage(key, value) {
    try {
        if (key === HISTORY_KEY) {
            const incoming = JSON.parse(value || "[]");
            if (!Array.isArray(incoming)) return false;
            // An explicit empty list means the user cleared history; do not merge it back.
            if (incoming.length) {
                let latest = [];
                try { latest = JSON.parse(window.localStorage.getItem(HISTORY_KEY) || "[]"); } catch (_) {}
                if (!Array.isArray(latest)) latest = [];
                const identity = (entry) => entry.id || [entry.date, entry.duration, entry.mode, entry.wpm, entry.accuracy].join("|");
                const merged = new Map([...incoming, ...latest].filter(isValidEntry).map((entry) => [identity(entry), entry]));
                value = JSON.stringify([...merged.values()].slice(0, MAX_HISTORY_ENTRIES));
            }
        }
        window.localStorage.setItem(key, value);
        return true;
    } catch (error) {
        if (statusElement) statusElement.textContent = "Changes could not be saved in this browser.";
        return false;
    }
}

function applyThemeChoice(choice) {
    const selected = THEME_OPTIONS.includes(choice) ? choice : DEFAULT_THEME;
    const resolved = selected === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : selected;
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.themeChoice = selected;
    themeSelect.value = selected;
}

const initialCustomDuration = Number(readStorage("typingSpeedTest.customDuration"));
if (Number.isInteger(initialCustomDuration) && initialCustomDuration >= 5 && initialCustomDuration <= 600) {
    customDurationInput.value = initialCustomDuration;
}

window.addEventListener("storage", (event) => {
    if (event.key === HISTORY_KEY) { renderHistory(); renderAnalytics(); }
    if (event.key === THEME_KEY) applyThemeChoice(readStorage(THEME_KEY));
    if (event.key === SETTINGS_KEY && document.activeElement !== textSizeSelect) {
        const preferences = loadPreferences();
        textSizeSelect.value = ["18", "22", "26"].includes(preferences.textSize) ? preferences.textSize : "22";
        applyTextSize();
    }
    if (event.key === "typingSpeedTest.customDuration" && document.activeElement !== customDurationInput) {
        const saved = Number(readStorage(event.key));
        if (Number.isInteger(saved) && saved >= 5 && saved <= 600) customDurationInput.value = saved;
    }
});

/** A stored entry is only used if every field is present and sane. */
function isValidEntry(entry) {
    return (
        entry !== null &&
        typeof entry === "object" &&
        typeof entry.date === "string" &&
        !Number.isNaN(Date.parse(entry.date)) &&
        Number.isFinite(entry.duration) &&
        entry.duration > 0 &&
        Number.isFinite(entry.wpm) &&
        entry.wpm >= 0 &&
        Number.isFinite(entry.accuracy) &&
        entry.accuracy >= 0 &&
        entry.accuracy <= 100 &&
        (entry.weakKeys === undefined || (entry.weakKeys && typeof entry.weakKeys === "object" && !Array.isArray(entry.weakKeys))) &&
        (entry.keystrokes === undefined || (Number.isFinite(entry.keystrokes) && entry.keystrokes >= 0)) &&
        (entry.practice === undefined || typeof entry.practice === "boolean")
    );
}

/**
 * Loads saved results. Corrupted or partially corrupted data is dropped
 * rather than crashing the page, so a bad entry can never lock the user
 * out of the app.
 */
function loadHistory() {
    const raw = readStorage(HISTORY_KEY);

    if (!raw) {
        return [];
    }

    let parsed;

    try {
        parsed = JSON.parse(raw);
    } catch (error) {
        return [];
    }

    if (!Array.isArray(parsed)) {
        return [];
    }

    return parsed.filter(isValidEntry).slice(0, MAX_HISTORY_ENTRIES);
}

/** Saves one finished test at the top of the history list. */
function saveResultToHistory(entry) {
    const history = [entry].concat(loadHistory()).slice(0, MAX_HISTORY_ENTRIES);

    const saved = writeStorage(HISTORY_KEY, JSON.stringify(history));

    if (!saved) {
        statusElement.textContent =
            "Result could not be saved: browser storage is unavailable.";
    }

    return saved;
}

/** Date formatting that still works if the locale API misbehaves. */
function formatDate(isoString) {
    const date = new Date(isoString);

    try {
        return date.toLocaleString(undefined, {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    } catch (error) {
        return date.toISOString().slice(0, 16).replace("T", " ");
    }
}

/** Draws the history table, or its empty state. */
function renderHistory() {
    let history = loadHistory();
    if (historyModeFilter.value !== "all") history = history.filter((entry) => (entry.mode || "words") === historyModeFilter.value);
    if (historyDurationFilter.value !== "all") history = history.filter((entry) => historyDurationFilter.value === "custom" ? ![15,30,60].includes(entry.duration) : entry.duration === Number(historyDurationFilter.value));
    if (historySortSelect.value === "wpm") history.sort((a,b) => b.wpm-a.wpm);
    if (historySortSelect.value === "accuracy") history.sort((a,b) => b.accuracy-a.accuracy);

    historyBody.innerHTML = "";

    if (history.length === 0) {
        historyTable.hidden = true;
        historyEmpty.hidden = false;
        clearHistoryButton.disabled = true;
        return;
    }

    historyTable.hidden = false;
    historyEmpty.hidden = true;
    clearHistoryButton.disabled = false;

    history.forEach((entry) => {
        const row = document.createElement("tr");

        const cells = [
            formatDate(entry.date),
            entry.duration + "s · " + (entry.mode || "words"),
            String(entry.wpm),
            entry.accuracy.toFixed(1) + "%"
        ];

        cells.forEach((text) => {
            const cell = document.createElement("td");
            cell.textContent = text;
            row.appendChild(cell);
        });

        historyBody.appendChild(row);
    });
}

/** Clears saved results after the user confirms. */
function clearHistory() {
    const history = loadHistory();

    if (history.length === 0) {
        return;
    }

    const confirmed = window.confirm(
        "Delete all " + history.length + " saved results? This cannot be undone."
    );

    if (!confirmed) {
        return;
    }

    writeStorage(HISTORY_KEY, "[]");

    renderHistory();
    renderAnalytics();
}

// ========================================
// 9. TEST LIFECYCLE
// ========================================

function startTest() {
    if (testStarted || testFinished) {
        return;
    }

    testStarted = true;
    statusElement.textContent = "Test in progress. Keep going.";

    startTimer();
}

function finishTest() {
    if (testFinished) {
        return;
    }

    stopTimer();

    testFinished = true;
    typingInput.disabled = true;
    typingArea.classList.add("finished");

    timerDisplay.textContent = "0";
    statusElement.textContent = "Test complete. Press Escape to try again.";

    updateCharacterFeedback();
    updateLiveStatistics();
    showResults();
}

function resetTest() {
    stopTimer();

    startTimestamp = null;
    testStarted = false;
    testFinished = false;

    totalKeystrokes = 0;
    correctKeystrokes = 0;
    previousInputLength = 0;
    mistypedKeys = {};
    wpmSamples = [];
    lastWpmSampleSecond = 0;

    resultsSection.hidden = true;

    typingInput.value = "";
    typingInput.disabled = false;
    typingArea.classList.remove("finished");

    timerDisplay.textContent = formatTime(selectedTime);
    wpmDisplay.textContent = "0";
    accuracyDisplay.textContent = "100%";
    statusElement.textContent = "Start typing to begin the test.";

    buildTargetText();
    renderPassage();
    updateCharacterFeedback();

    typingInput.focus();
}

// ========================================
// 10. INPUT HANDLING
// ========================================

typingInput.addEventListener("input", () => {
    if (testFinished) {
        typingInput.value = "";
        return;
    }

    if (typingInput.value.length > 0) {
        startTest();
    }

    recordKeystrokes();
    updateCharacterFeedback();
    updateLiveStatistics();
    extendTargetTextIfNeeded();
});

// Pasting (and dropping) text would make the result meaningless.
["paste", "drop"].forEach((eventName) => {
    typingInput.addEventListener(eventName, (event) => {
        event.preventDefault();
        statusElement.textContent = "Pasting is disabled. Type the passage.";
    });
});

// ========================================
// 11. CONTROLS AND WIRING
// ========================================

modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
        modeButtons.forEach((other) => {
            other.classList.remove("active");
            other.setAttribute("aria-pressed", "false");
        });

        button.classList.add("active");
        button.setAttribute("aria-pressed", "true");

        const isCustom = button.dataset.time === "custom";
        customDurationPanel.hidden = !isCustom;
        if (isCustom) {
            const saved = Number(readStorage("typingSpeedTest.customDuration"));
            customDurationInput.value = Number.isInteger(saved) && saved >= 5 && saved <= 600 ? saved : 45;
            customDurationInput.focus();
            return;
        }
        selectedTime = Number(button.dataset.time);

        resetTest();
    });
});

function applyCustomDuration() {
    const value = Number(customDurationInput.value);
    if (!customDurationInput.value.trim() || !Number.isInteger(value) || value < 5 || value > 600) {
        customDurationError.textContent = "Enter a whole number from 5 to 600.";
        customDurationInput.setAttribute("aria-invalid", "true");
        customDurationInput.focus();
        return;
    }
    customDurationError.textContent = "";
    customDurationInput.removeAttribute("aria-invalid");
    selectedTime = value;
    writeStorage("typingSpeedTest.customDuration", String(value));
    resetTest();
    statusElement.textContent = "Custom " + value + " second test. The timer starts on your first keystroke.";
}
applyDurationButton.addEventListener("click", applyCustomDuration);
customDurationInput.addEventListener("keydown", (event) => { if (event.key === "Enter") applyCustomDuration(); });

restartButton.addEventListener("click", resetTest);

clearHistoryButton.addEventListener("click", clearHistory);
[historyModeFilter, historyDurationFilter, historySortSelect].forEach((control) => control.addEventListener("change", renderHistory));
exportHistoryButton.addEventListener("click", () => {
    const rows = loadHistory();
    const fields = ["date", "duration", "mode", "wpm", "accuracy", "keystrokes", "practice"];
    const csv = [fields.join(","), ...rows.map((row) => fields.map((field) => '"' + String(row[field] ?? "").replaceAll('"', '""') + '"').join(","))].join("\r\n");
    const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); link.download = "keystep-history.csv"; link.click(); URL.revokeObjectURL(link.href);
});

function loadPreferences() {
    try { const value = JSON.parse(readStorage(SETTINGS_KEY) || "{}"); return value && typeof value === "object" ? value : {}; }
    catch (_) { return {}; }
}
function savePreferences() {
    writeStorage(SETTINGS_KEY, JSON.stringify({ textSize: textSizeSelect.value }));
}
const preferences = loadPreferences();
textSizeSelect.value = ["18", "22", "26"].includes(preferences.textSize) ? preferences.textSize : "22";
function applyTextSize() { passageElement.style.fontSize = textSizeSelect.value + "px"; typingInput.style.fontSize = textSizeSelect.value + "px"; }
applyTextSize();
textSizeSelect.addEventListener("change", () => { savePreferences(); applyTextSize(); });

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && event.target !== themeSelect) {
        event.preventDefault();
        resetTest();
    }
});

function setTheme(choice) {
    applyThemeChoice(choice);
    writeStorage(THEME_KEY, themeSelect.value);
}
themeSelect.addEventListener("change", () => setTheme(themeSelect.value));
const colorScheme = matchMedia("(prefers-color-scheme: light)");
colorScheme.addEventListener?.("change", () => { if (themeSelect.value === "system") setTheme("system"); });
const savedTheme = readStorage(THEME_KEY);
setTheme(THEME_OPTIONS.includes(savedTheme) ? savedTheme : DEFAULT_THEME);

contentModeButtons.forEach((button) => button.addEventListener("click", () => {
    selectedContentMode = button.dataset.mode;
    contentModeButtons.forEach((item) => { item.classList.toggle("active", item === button); item.setAttribute("aria-pressed", String(item === button)); });
    practiceSession = false; resetTest();
}));

function historicalWeakKeys() {
    const totals = {};
    loadHistory().forEach((entry) => Object.entries(entry.weakKeys || {}).forEach(([key, count]) => {
        if (Number.isFinite(count) && count > 0) totals[key] = (totals[key] || 0) + count;
    }));
    return totals;
}
function renderAnalytics() {
    const history = loadHistory().slice().reverse();
    const avg = (key) => history.length ? history.reduce((sum, entry) => sum + entry[key], 0) / history.length : 0;
    const best = history.reduce((value, entry) => Math.max(value, entry.wpm), 0);
    analyticsSummary.innerHTML = "<span>Average WPM <b>" + Math.round(avg("wpm")) + "</b></span><span>Best WPM <b>" + best + "</b></span><span>Average accuracy <b>" + (history.length ? avg("accuracy").toFixed(1) : "0.0") + "%</b></span>";
    drawTrend("wpm-chart", history.map((entry) => entry.wpm), "WPM");
    drawTrend("accuracy-chart", history.map((entry) => entry.accuracy), "accuracy");
    const errors = historicalWeakKeys();
    keyboardHeatmap.replaceChildren();
    [
        { label: "Top row", keys: "qwertyuiop" },
        { label: "Home row", keys: "asdfghjkl" },
        { label: "Bottom row", keys: "zxcvbnm" }
    ].forEach(({ label, keys }) => {
        const row = document.createElement("div");
        row.className = "keyboard-row";
        row.style.setProperty("--key-count", keys.length);
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", label);
        keys.split("").forEach((key) => {
            const count = errors[key] || 0;
            const chip = document.createElement("span");
            chip.className = "heat-key";
            chip.textContent = key;
            chip.title = key + ": " + count + " recorded errors";
            chip.setAttribute("role", "img");
            chip.setAttribute("aria-label", key + ": " + count + " recorded errors");
            chip.style.setProperty("--error-level", Math.min(count / 8, 1));
            row.appendChild(chip);
        });
        keyboardHeatmap.appendChild(row);
    });
    const ranked = Object.entries(errors).sort((a,b) => b[1]-a[1]).slice(0, 5);
    practiceButton.disabled = !ranked.length;
    const practiceRuns = history.filter((entry) => entry.practice && entry.keystrokes > 0);
    let progress = "Complete two weak-key sessions to see whether your error rate is improving.";
    if (practiceRuns.length >= 2) {
        const rates = practiceRuns.map((entry) => Object.values(entry.weakKeys || {}).reduce((sum, value) => sum + value, 0) / entry.keystrokes * 100);
        const change = rates[rates.length - 1] - rates[rates.length - 2];
        progress = change < 0 ? "Your weak-key error rate is improving (" + Math.abs(change).toFixed(1) + " points lower)." : change > 0 ? "Your weak-key error rate rose by " + change.toFixed(1) + " points; keep practicing." : "Your last two weak-key sessions had the same error rate.";
    }
    practiceSummary.textContent = ranked.length ? "Your focus keys: " + ranked.map(([key]) => keyLabel(key)).join(", ") + ". " + progress : "Complete a few tests to find your focus keys.";
}
function drawTrend(id, values, label) {
    const svg = document.getElementById(id); svg.replaceChildren(); svg.setAttribute("viewBox", "0 0 300 90");
    const empty = document.getElementById(id + "-empty");
    if (values.length < 2) { svg.hidden = true; svg.setAttribute("hidden", ""); svg.setAttribute("aria-hidden", "true"); empty.hidden = false; svg.setAttribute("aria-label", label + " trend unavailable until two results are saved"); return; }
    svg.hidden = false; svg.removeAttribute("hidden"); svg.removeAttribute("aria-hidden"); empty.hidden = true;
    svg.setAttribute("aria-label", label + " trend across " + values.length + " recent tests: " + values.join(", "));
    const max = Math.max(...values, 1), points = values.map((value, index) => (values.length === 1 ? 150 : 10 + index * 280 / (values.length - 1)) + "," + (80 - value / max * 65)).join(" ");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline"); line.setAttribute("points", points); line.setAttribute("fill", "none"); line.setAttribute("stroke", "var(--accent)"); line.setAttribute("stroke-width", "3"); svg.appendChild(line);
}
practiceButton.addEventListener("click", () => {
    const weak = Object.entries(historicalWeakKeys()).sort((a,b) => b[1]-a[1]).slice(0, 5).map(([key]) => key.toLowerCase());
    if (!weak.length) return;
    practiceSession = true; selectedContentMode = "words";
    const seed = weak.join(""); resetTest();
    targetText = Array.from({length: 40}, (_, i) => seed[i % seed.length]).join(""); renderPassage(); updateCharacterFeedback();
    statusElement.textContent = "Weak key practice: focus on " + weak.map(keyLabel).join(", ") + "."; typingInput.focus();
});

// The textarea sits invisibly on top of the passage, so clicking the
// passage should focus it and the overlay should show when it is not.
typingArea.addEventListener("click", () => {
    if (!typingInput.disabled) {
        typingInput.focus();
    }
});

typingInput.addEventListener("focus", () => {
    typingArea.classList.remove("unfocused");
});

typingInput.addEventListener("blur", () => {
    typingArea.classList.add("unfocused");
});

focusOverlay.addEventListener("click", () => {
    typingInput.focus();
});

// ========================================
// START THE APPLICATION
// ========================================

modeButtons.forEach((button) => { const active = button.dataset.time === "15"; button.classList.toggle("active", active); button.setAttribute("aria-pressed", String(active)); });
resetTest();
renderHistory();
renderAnalytics();
