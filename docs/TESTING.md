# Manual testing checklist

Run through this before submitting or deploying. Serve the project over HTTP
(`python -m http.server 8000`) so `localStorage` behaves normally.

Tick a row only after you have actually seen the behaviour.

## Typing test

| # | Check | Expected |
|---|---|---|
| 1 | Load the page | A passage is shown, the first character has a blinking caret |
| 2 | Wait 5 seconds without typing | Timer still reads 15 |
| 3 | Type one correct character | Timer starts counting down from 15 |
| 4 | Type several correct characters | They turn light, caret moves along |
| 5 | Type a wrong character | It turns red with a red tint behind it |
| 6 | Press backspace | The red mark clears, caret moves back |
| 7 | Keep typing to the end of the first line | The passage scrolls to keep the caret visible |
| 8 | Try to paste text (Ctrl/Cmd+V) | Nothing is inserted, status line says pasting is disabled |
| 9 | Let the timer reach zero | Typing stops, status says the test is complete |
| 10 | Try typing after the test ends | Nothing is accepted |
| 11 | Click outside the typing area | "Click here to start typing" overlay appears (mid-test only) |
| 12 | Click the overlay | Focus returns and typing works |

## Timer modes

| # | Check | Expected |
|---|---|---|
| 13 | Click 30s | Timer shows 30, button highlighted, test reset |
| 14 | Click 60s | Timer shows 60, button highlighted, test reset |
| 15 | Switch mode mid-test | Everything resets: clock, text, WPM, accuracy |
| 16 | Run a full 60s test | Test ends exactly when the clock hits zero |
| 17 | Type fast through a whole passage in 60s mode | More text appears, the test does not end early |

## Statistics

| # | Check | Expected |
|---|---|---|
| 18 | Type only correct characters | Accuracy stays 100.0% |
| 19 | Type a wrong character, fix it, continue | Accuracy drops and stays below 100% |
| 20 | Watch WPM while typing | It updates live and stays a sensible number |
| 21 | Finish a test | Results panel appears below the typing area |
| 22 | Compare results to live stats | WPM and accuracy match the live values |
| 23 | Check "Correct / Wrong" | Correct count matches what you typed correctly |
| 24 | Check raw WPM | Equal to or higher than net WPM |
| 25 | Check TIME in results | Matches the mode you selected |

## Mistyped keys

| # | Check | Expected |
|---|---|---|
| 26 | Deliberately mistype the letter "e" three times, finish the test | "e" appears at the top of *Keys you missed most* with 3 misses |
| 27 | Mistype a space | It shows as `space`, not a blank chip |
| 28 | Finish a test with no mistakes | "No mistyped keys. That was a clean run." |
| 29 | Let a test run out without typing anything | "No keystrokes recorded for this test." |
| 30 | Make more than five different mistakes | Only the top five are listed |

## History

| # | Check | Expected |
|---|---|---|
| 31 | Fresh browser, no tests yet | Empty message shown, Clear history disabled |
| 32 | Finish a test | A row appears with date, mode, WPM and accuracy |
| 33 | Refresh the page | The row is still there |
| 34 | Finish a second test | It appears above the first one |
| 35 | Click Clear history, then Cancel | Rows remain |
| 36 | Click Clear history, then OK | Table is replaced by the empty message |
| 37 | Finish more than 20 tests (or paste a long array in DevTools) | Only the 20 newest are kept |
| 38 | In DevTools, set `typingSpeedTest.history` to `not json` and refresh | Page loads normally, empty history message |
| 39 | Set it to `[{"wpm": 5}]` and refresh | The invalid entry is ignored, no console errors |

## Local profiles

| Check | Expected |
|---|---|
| First launch with legacy history and preferences | A Personal profile is created with migrated history, theme, text size and custom duration; legacy keys remain intact |
| Create a second profile | It has a distinct id and starts with independent empty history and default preferences |
| Change theme, text size, timer and history in each profile | Switching restores each profile's own values and derived analytics |
| Create a profile with empty, duplicate, control-character or overlong name | Save is prevented with an accessible explanation |
| Rename and delete a profile | Rename works; deletion requires confirmation and leaves another profile active |
| Start typing, choose another profile, cancel confirmation | Current profile and unfinished input remain unchanged |
| Start typing, choose another profile, confirm | Timer stops and unfinished input is discarded |
| Switch to Guest and finish a run | Temporary session results are visible but do not modify a saved profile |
| Reload while Guest is active | The last saved profile reopens |
| Update history in another open tab | The active tab refreshes its saved history and derived views |
| Block localStorage writes | The page remains usable and reports that changes could not be saved |

These checks are automated in the profile-specific section of `tests/browser-test.py` as well as available for manual verification.

## Passages

| # | Check | Expected |
|---|---|---|
| 40 | Restart five times in a row | The passage changes, never repeating twice in a row |

## Interface and responsiveness

| # | Check | Expected |
|---|---|---|
| 41 | Resize to 320px wide | No horizontal scrollbar, everything readable |
| 42 | Phone width (~390px) | Mode buttons span the row, stats stay on one line |
| 43 | Tablet width (~820px) | Layout stays centred and balanced |
| 44 | Desktop (1440px) | Content stays within a comfortable column |
| 45 | Tab through the controls with the keyboard | A visible yellow focus outline appears on each |
| 46 | Enable "reduce motion" in your OS | The caret stops blinking, no fades |

## Final layout review

| Check | Expected |
|---|---|
| Desktop header | Typing text and Appearance selectors share a row, with Typing text on the left |
| Desktop Practice analytics | Keyboard accuracy, WPM trend and Accuracy trend appear left to right |
| Keyboard heatmap | Three staggered rows read `QWERTYUIOP`, `ASDFGHJKL`, then `ZXCVBNM` |
| Empty trend history | A short message is shown without a blank chart plot area |
| Tablet and phone widths | Analytics changes to two columns and then one; no keys or controls are clipped |
| Logo and favicon | Both use the teal rhythm mark without the removed yellow-green stroke |

## Final sweep

| # | Check | Expected |
|---|---|---|
| 47 | Open DevTools console and repeat a full test | No errors or warnings |
| 48 | Reload with a hard refresh | App initialises cleanly |
| 49 | Run `python tests/browser-test.py` | "All checks passed." |
