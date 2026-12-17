# Two-minute demonstration script

A narrated walkthrough for a screen recording or a live demo.
Target length: **2 minutes**. Timings are cues, not a stopwatch.

Before you start:
- Serve the project (`python -m http.server 8000`) and open `localhost:8000`
- Finish two or three tests first so the history section is not empty
- Set the browser to a clean window, no bookmarks bar, 100% zoom

---

### 0:00 – 0:15 — Opening

> "This is a typing speed test I built with plain HTML, CSS and JavaScript.
> No frameworks, no backend, no database. It measures how fast and how
> accurately you type, shows you which keys you miss most, and keeps a history
> of your attempts in the browser."

*On screen: the full page, scrolled to the top.*

---

### 0:15 – 0:35 — Starting a test

> "The passage is chosen at random, and it never repeats twice in a row. The
> timer doesn't start when the page loads — it starts on my first keystroke,
> so there's no rush while you get ready."

*Pause on the idle timer for a beat, then start typing.*

> "As I type, every character is checked live. Correct characters brighten,
> and the caret moves ahead of me."

---

### 0:35 – 0:55 — Mistakes and corrections

*Deliberately type two wrong letters.*

> "A wrong character turns red immediately. I can backspace and fix it, and
> the red mark clears — but the mistake is still counted. That's deliberate:
> accuracy is measured per keystroke, so you can't backspace your way to a
> perfect score. Speed is measured against the text as it stands, so fixing a
> mistake does earn the character back."

*Point at the accuracy figure, which is now below 100%.*

---

### 0:55 – 1:10 — Modes and anti-cheating

> "There are 15, 30 and 60 second modes, and Escape restarts at any time, while Tab works normally for keyboard navigation."

*Click 30s, then 15s.*

> "Pasting is blocked — otherwise the whole thing is meaningless."

*Attempt Ctrl+V; nothing is inserted.*

> "And if you type faster than the passage, more text is appended automatically,
> so a 60 second test always runs the full 60 seconds."

---

### 1:10 – 1:35 — Results and weak keys

*Let the 15 second test run out.*

> "When time expires, input locks and the results appear: words per minute,
> accuracy, raw WPM before corrections, correct and wrong character counts,
> and the duration. A word here is five characters, which is the standard
> typing-test definition."

*Scroll to the weak-key chips.*

> "Below that is the part I find most useful — the keys I missed most often,
> ranked. Every wrong keystroke is recorded against the key I was *meant* to
> press, so this tells me exactly what to drill."

---

### 1:35 – 1:55 — History and persistence

*Scroll to Previous attempts.*

> "Every finished test is saved to localStorage: date, mode, WPM and accuracy,
> newest first, up to twenty attempts."

*Refresh the page.*

> "It survives a refresh. And if that stored data is ever corrupted or comes
> from an older version, the app validates it and drops bad entries instead of
> breaking. Clearing the history asks for confirmation first."

---

### 1:55 – 2:00 — Close

*Resize the window narrow, or show the mobile view.*

> "It's responsive down to small phones, respects reduced-motion settings, and
> the whole thing is three files: one HTML, one CSS, and the JavaScript.
> Thanks for watching."

---

## Quick cue card

| Time | Beat | Action |
|---|---|---|
| 0:00 | Intro | Full page |
| 0:15 | Timer starts on first keystroke | Pause, then type |
| 0:35 | Mistake and correction | Type two wrong letters, fix one |
| 0:55 | Themes, modes, Escape restart, paste blocked | Click 30s/15s, try Ctrl+V |
| 1:10 | Results panel | Let the clock run out |
| 1:25 | Weak keys | Scroll to chips |
| 1:35 | History + refresh | Scroll down, hit refresh |
| 1:55 | Responsive close | Narrow the window |

