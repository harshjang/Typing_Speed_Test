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

// ========================================
// 3. PASSAGE BUILDING AND RENDERING
// ========================================

/**
 * Returns a random passage, avoiding the one used immediately before.
 * With only one passage available it simply returns that passage.
 */
function pickPassage() {
    if (PASSAGES.length === 1) {
        return PASSAGES[0];
    }

    let index = lastPassageIndex;

    while (index === lastPassageIndex) {
        index = Math.floor(Math.random() * PASSAGES.length);
    }

    lastPassageIndex = index;

    return PASSAGES[index];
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
        timerDisplay.textContent = Math.ceil(remainingSeconds());
        updateLiveStatistics();

        if (remainingSeconds() <= 0) {
            finishTest();
        }
    }, 100);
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

    renderWeakKeys();

    saveResultToHistory({
        date: new Date().toISOString(),
        duration: selectedTime,
        wpm: wordsPerMinute(correctCharacters),
        accuracy: accuracyPercentage()
    });

    renderHistory();

    resultsSection.hidden = false;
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
const MAX_HISTORY_ENTRIES = 20;

/** Reads a key from localStorage, returning null if storage is unusable. */
function readStorage(key) {
    try {
        return window.localStorage.getItem(key);
    } catch (error) {
        return null;
    }
}

/** Writes to localStorage. Returns false if the write was refused. */
function writeStorage(key, value) {
    try {
        window.localStorage.setItem(key, value);
        return true;
    } catch (error) {
        return false;
    }
}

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
        entry.accuracy <= 100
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
    const history = loadHistory();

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
            entry.duration + "s",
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

    try {
        window.localStorage.removeItem(HISTORY_KEY);
    } catch (error) {
        // Nothing more we can do; the table below will show what is left.
    }

    renderHistory();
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
    statusElement.textContent = "Test complete. Press Tab to try again.";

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

    resultsSection.hidden = true;

    typingInput.value = "";
    typingInput.disabled = false;
    typingArea.classList.remove("finished");

    timerDisplay.textContent = selectedTime;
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

        selectedTime = Number(button.dataset.time);

        resetTest();
    });
});

restartButton.addEventListener("click", resetTest);

clearHistoryButton.addEventListener("click", clearHistory);

// Tab restarts the test from anywhere, the way typing trainers usually do.
document.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
        event.preventDefault();
        resetTest();
    }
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

resetTest();
renderHistory();
