# Project notes

Tools used, problems hit, bugs fixed, and what came out of it.

## Tools used

| Tool | Why |
|---|---|
| HTML5, CSS3, vanilla JavaScript | The whole app. No framework was needed, and adding one would have made a three-file project harder to read. |
| CSS custom properties | One set of theme tokens drives every colour, so changing the palette is a four-line edit. |
| CSS Grid and Flexbox | Grid for the stat and result cards, Flexbox for the rows of controls and key chips. |
| `localStorage` | Persistence without a backend. |
| Git with conventional commits | One commit per milestone so the history reads as a changelog. |
| Python + Playwright | Automated browser tests, run against a real Chromium instance. |
| `python -m http.server` | Local serving, because `localStorage` is restricted on `file://` in some browsers. |

## Challenges

**Making the typed text and the displayed passage agree.**
The first version showed a textarea *below* the passage, so the user had two
places to look and the caret in the textarea never lined up with the
highlighted character. The fix was to layer a fully transparent textarea on
top of the passage: the browser still handles input, selection and the caret,
but the user only sees the highlighted passage with a caret drawn in CSS.

**Deciding what accuracy actually means.**
Recalculating accuracy from the final typed text looks correct and is wrong:
you can type garbage, backspace it, and finish at 100%. Accuracy had to be
counted per keystroke as it happens and never recalculated. Speed, on the
other hand, *should* reward corrections, so WPM is still measured against the
text as it stands. Having two different definitions in the same app needed a
comment next to the code and a section in the README.

**Short tests and incomplete passages.**
Dividing by the selected mode length (15, 30, 60) breaks any test that ends
early. Dividing by real elapsed time fixes it, but then the first keystroke
divides by roughly 0.05 seconds and flashes a four-digit WPM. The answer was
to use real elapsed time and suppress the display below one second.

**A fast typist running out of words.**
A 60 second test ended after 20 seconds because the passage was finished. The
app now appends another random passage once the user is within 120 characters
of the end, so the clock is always what ends the test.

**Trusting `localStorage`.**
Storage can be unavailable entirely (private mode, blocked cookies) and the
stored value can be anything, since users can edit it. Every read and write is
wrapped, and every entry is validated field by field before it is displayed.

## Bugs found and fixed

| # | Bug | Fix |
|---|---|---|
| 1 | WPM was never calculated — the display stayed at 0 for the whole test | Added net and raw WPM, updated live and at the end |
| 2 | Accuracy was recomputed from the current text, so backspacing restored 100% | Switched to per-keystroke counters that never decrease |
| 3 | The countdown counted interval ticks, which drift in a background tab | Drive the clock from timestamps and derive the remaining seconds |
| 4 | A 60 second test ended early when the passage ran out | Append another passage before the text runs out |
| 5 | Only one hardcoded passage existed, so every test was identical | Added a pool of ten with no immediate repeats |
| 6 | The focus overlay covered the passage after a test ended, hiding the result of the run | Hide the overlay once the test is finished and dim the passage instead |
| 7 | Secondary text and the error red failed WCAG AA contrast (2.9:1) | Raised them to 4.5:1 and split the dim "pending passage" colour out as its own token |
| 8 | Dropped text bypassed the paste guard | Block `drop` alongside `paste` |
| 9 | `style.css` declared `.typing-input` twice with conflicting rules | Reorganised the stylesheet into numbered sections with one rule per concern |
| 10 | Nothing stopped a stale timer when a new test started from the mode buttons | `resetTest()` clears the interval before anything else |
| 11 | A mistyped character past the end of the passage recorded `undefined` as a key | Guard `recordMistypedKey` against a missing expected character |

## Lessons learned

- **Define the metric before writing the code.** Most of the rework in this
  project came from WPM and accuracy being "obvious" until the first edge case
  showed up. Writing the formulas into the README forced the ambiguity out.
- **Test the states, not the happy path.** Every real bug above lives in a
  state the happy path never visits: a finished test, an empty history, a
  corrupted key, a tab in the background, a fast typist.
- **Automated browser tests are worth the setup for UI work.** Sixty-two
  checks run in a couple of minutes and catch regressions that are easy to
  miss by hand, like the layout overflowing at 320px.
- **Separate meaning from appearance in CSS variables.** `--muted` was doing
  two unrelated jobs — interface text and dim passage text — which is why
  fixing contrast first made the passage look wrong.
- **Guard anything you do not own.** `localStorage` content is user-editable;
  treating it as untrusted input cost about fifteen lines and removed a whole
  class of crashes.
- **Commit at milestones, not at the end.** Six focused commits made it easy
  to describe what changed, and would have made any of it easy to undo.

## Submission update

The refreshed interface uses the Keystep Studio name, system/light/dark themes, punctuation and number modes, a historical weak-key drill, and basic trend charts and key-error heatmap. Codex was used as an AI coding assistant for reviewing and implementing these changes. The Python 3.14 Playwright suite was available and run; Python 3.12 on this machine has no pip module. No deployment has been verified because GitHub CLI authentication is invalid in the environment. The existing history model was extended with optional mode and weak-key fields so older saved entries remain readable. A future improvement is to identify weak-practice sessions separately so progress comparisons can be more meaningful.
