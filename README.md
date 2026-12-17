# Keystep Studio

Keystep Studio is an original typing practice app built on the existing Typing Speed Test project using plain HTML, CSS and JavaScript. It gives immediate character feedback, timed practice and browser-based progress insights.

No frameworks, no backend, no build step. Open the file and it runs.

*A Tinkering Labs Initiative ❄️*

---

## Screenshots

**Live typing feedback**

![Typing in progress](assets/screenshots/typing.png)

**Dark theme**

![Keystep Studio dark interface](assets/screenshots/desktop.png)

**Light and adaptive system themes**

![Keystep Studio light interface](assets/screenshots/light.png)

![Keystep Studio system interface](assets/screenshots/system.png)

**Custom duration and mobile layout**

![Custom timer selected](assets/screenshots/custom-timer.png)

**Completed session report**

![Compact typing session report with sampled pace and focus keys](assets/screenshots/results.png)

**Full page with results, weak keys and history**

![Desktop view](assets/screenshots/desktop.png)

**Mobile layout**

<img src="assets/screenshots/mobile.png" width="320" alt="Mobile view">

The analytics and history values visible in these screenshots are isolated browser-test fixtures, not a user's personal records.

---

## Features

**Typing test**
- A random passage each round, never the same one twice in a row
- Live character feedback: correct, incorrect, and the character you are on
- A blinking caret that follows your position and scrolls the passage for you
- The countdown starts on your first keystroke, not on page load
- 15, 30 and 60 second modes
- Words, punctuation and numbers passage modes
- The passage extends itself as you approach the end, so a fast typist never
  runs out of words before the clock runs out
- Pasting and dropping text are blocked
- Input locks when time expires
- Restart from the button or with <kbd>Escape</kbd>; Tab remains normal keyboard navigation
- Dark, light and system appearance themes, with a saved preference
- Integrated custom timer from 5 to 600 seconds; longer values display as minutes and seconds
- Persistent typing passage text-size preference

**Statistics**
- Words per minute, both net and raw
- Accuracy measured per keystroke, so a mistake you fixed still counts
- Correct and incorrect character totals
- A results panel at the end of every test

**Mistyped key analysis**
- Every wrong keystroke is recorded against the key you were meant to press
- The five weakest keys are ranked, with `space` shown by name
- Clear empty states for a clean run and for a test with no keystrokes
- Weak-key drills generated from actual saved mistakes

**Typing history**
- Date, mode, WPM and accuracy saved for every finished test
- Up to twenty attempts, newest first, surviving a page refresh
- Average and best WPM, average accuracy, WPM and accuracy trends, plus a key error heatmap
- Practice analytics presents the QWERTY heatmap before WPM and accuracy trends in a responsive row
- Session pace samples and a consistency score when enough samples exist
- Personal best marker for the current mode and duration
- Filter and sort history, then export it as CSV
- Corrupted or partial saved data is ignored rather than breaking the page
- Clear history behind a confirmation dialog

**Interface**
- Keystep Studio visual identity with CSS design tokens and system, dark and light themes
- Responsive from 320px phones up to wide desktops
- Secondary text and error colours meet 4.5:1 contrast
- Honours `prefers-reduced-motion`
- Labelled controls, a live status line, and visible focus outlines

---

## Technology stack

| Layer | Used |
|---|---|
| Markup | HTML5 |
| Styling | CSS3 (custom properties, Flexbox, Grid, media queries) |
| Behaviour | Vanilla JavaScript (ES6), DOM and keyboard events |
| Storage | Browser `localStorage` |
| Tests (dev only) | Python + Playwright |

There are no runtime dependencies. Nothing is installed to run the app.

---

## How to run locally

**Option 1 — open the file**

```bash
git clone https://github.com/harshjang/Typing_Speed_Test.git
cd Typing_Speed_Test
```

Then open `index.html` in your browser.

**Option 2 — serve it locally (recommended)**

Some browsers restrict `localStorage` on `file://` URLs, so the history
feature is best tested over HTTP:

```bash
python -m http.server 8000
```

Then visit <http://localhost:8000>.

---

## Project structure

```
Typing_Speed_Test/
├── index.html              # Markup and page structure
├── css/
│   └── style.css           # Theme tokens, layout, typing area, responsive rules
├── js/
│   ├── passages.js         # The pool of practice passages
│   └── script.js           # Typing engine, statistics, weak keys, history
├── assets/
│   └── screenshots/        # Images used in this README
├── tests/
│   └── browser-test.py     # Automated browser checks (development only)
└── docs/
    ├── TESTING.md          # Manual testing checklist
    ├── DEMO-SCRIPT.md      # Two-minute demonstration script
    ├── CODE-EXPLANATION.md # How to explain the main implementation
    └── NOTES.md            # Tools, challenges, bugs fixed, lessons learned
```

---

## How WPM and accuracy are calculated

One **word is five characters**. This is the standard used by typing tests so
that long and short words count fairly, and it is why a passage full of short
words does not inflate your score.

```
WPM (net) = (correct characters currently typed / 5) / minutes elapsed
WPM (raw) = (all characters typed        / 5) / minutes elapsed
Accuracy  =  correct keystrokes / total keystrokes
```

Three deliberate choices behind these formulas:

1. **Minutes elapsed is real time since your first keystroke**, not the length
   of the mode you picked. A test that ends early, or a short 15 second run,
   still produces a sensible number instead of being divided by the full
   duration.

2. **WPM is measured against the text as it currently stands.** If you type a
   wrong letter and fix it, that character counts towards your speed, because
   the text you produced is correct.

3. **Accuracy is measured per keystroke and never decreases retroactively.**
   Every character you add is counted once, the moment you type it. Fixing a
   mistake does not erase it from the accuracy figure. This is the part most
   naive implementations get wrong: if accuracy is recalculated from the final
   text, a user can backspace their way to 100% on every test.

Backspacing itself is not counted as a keystroke, and WPM is suppressed for
the first second of a test so the display does not flash a meaningless
three-digit number on the very first letter.

**Worked example.** You type 10 correct characters, then one wrong character,
backspace, and type the right one.

- Keystrokes: 12 total, 11 correct → accuracy **91.7%**
- Correct characters in the text: 11 → net WPM uses 11
- The wrong keystroke is also recorded against the key you should have pressed,
  and appears in *Keys you missed most*

---

## Themes and local storage

History, personal records, analytics, weak-key statistics, appearance, typing text size and custom timer duration are stored in this browser's `localStorage`. Completed tests remain available after reopening the app. Data stays local to this browser profile and device; it is not an account, private storage or cross-device sync.

On first launch after the single-user update, the app copies the last selected regular user's saved history and preferences into the existing single-user keys. It does not merge other users' histories. The former `keystep.localProfiles.v1` record is retained untouched as a recovery archive, so other saved users' data is not irreversibly erased. The migration is version-marked and does not repeat on reload. Malformed archived data is ignored while existing single-user keys remain available. Obsolete WPM goal, accuracy goal and default-time preferences are not used.

An early inline script resolves the saved theme before rendering to avoid a wrong-theme flash. System is the default and adapts to the operating system; manually selected Light and Dark themes persist. Storage read/write failures are handled. Other open tabs refresh history and appearance, and history saves merge concurrent additions by result id; browser `localStorage` still has no atomic transaction guarantee. Different browser profiles and devices keep independent data.

---

## Testing

A manual checklist is in [`docs/TESTING.md`](docs/TESTING.md).

The automated suite drives Chromium with Python Playwright and covers typing calculations, single-user persistence and migration, themes, modes, custom durations, keyboard navigation, cross-tab refresh, and layouts from 320px through 1920px:

```bash
pip install playwright
playwright install chromium

python -m http.server 8899       # terminal 1, from the project root
py -3.14 tests/browser-test.py   # terminal 2; use an installed Python with Playwright
```

Final single-user pass verification: **138 Playwright checks passed, 0 failed**;
`node --check js/script.js` and `git diff --check` also passed.

---

## Deployment

**Live link:** Not yet verified. No production URL is claimed.

The project is static HTML/CSS/JavaScript. To configure the requested Vercel deployment after signing into Vercel:

1. Import `harshjang/Typing_Speed_Test` from GitHub.
2. Set the production branch to `feature/typing-speed-test`.
3. Select the repository root, framework preset **Other**, and leave the build command empty. The root directory is the static output.
4. Deploy, then verify persistence, assets and responsive layout at the assigned production URL before publishing it here.

Keep any existing GitHub Pages configuration intact. The repository is at <https://github.com/harshjang/Typing_Speed_Test> on branch [`feature/typing-speed-test`](https://github.com/harshjang/Typing_Speed_Test/tree/feature/typing-speed-test).

---

## Future improvements

- A words mode (25, 50, 100 words) alongside the timed modes
- Per-mode analytics comparisons
- A configurable phrase or language library
- Sound and haptic feedback toggles

