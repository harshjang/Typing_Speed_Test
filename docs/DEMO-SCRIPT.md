# Keystep Studio: two-minute demo

Prepare three short test records first so the analytics and weak-key practice are populated. Serve the project with `python -m http.server 8000` and use a clean browser at 100% zoom. Screen-record with OBS Studio or the built-in Windows Snipping Tool screen recorder. Keep the browser address visible only if recording the verified live deployment; no live deployment is configured yet.

| Time | Show | Voiceover |
|---|---|---|
| 0:00–0:15 | Keystep Studio home and mark | “Keystep Studio is a lightweight typing practice app built with HTML, CSS and JavaScript. It tracks speed, accuracy and the keys I want to practice.” |
| 0:15–0:30 | Theme menu; select Light, Dark, then System | “I can choose a fixed light or dark palette, or let System follow my device preference.” |
| 0:30–0:45 | Choose 30 seconds, then Custom at 45 seconds | “There are quick presets and a custom timer from five seconds to ten minutes. It starts on the first keystroke.” |
| 0:45–1:00 | Type accurately, then make and correct a typo | “Correct and incorrect characters are marked as I type. Fixing a typo improves the final text and speed, while the original mistake still counts against keystroke accuracy.” |
| 1:00–1:15 | Show WPM and accuracy, then results | “The results include net and raw WPM, accuracy, personal best for this mode and duration, and pace consistency when there are enough samples.” |
| 1:15–1:32 | Focus practice and heatmap | “Past mistakes identify focus keys. Practice uses those actual characters, and normalized error rates compare completed practice sessions.” |
| 1:32–1:48 | QWERTY heatmap beside WPM and accuracy trends; history controls | “Practice analytics puts my most-mistyped keys before the WPM and accuracy trends. I can also filter local history or export it as CSV.” |
| 1:48–2:00 | Profile selector, then phone width | “I can keep separate local profiles or use Guest for an unsaved run. Profiles stay on this browser, and the controls adapt to phone screens.” |

## Recording checklist

- [ ] Have a few real attempts in history and at least two focus-practice sessions if you want to show progress comparisons.
- [ ] Create a second profile with a short name so switching can be shown briefly; switch back before the typing demonstration.
- [ ] Mention that Guest results are temporary and local profiles do not provide password protection or syncing.
- [ ] Check the selected theme and timer before recording.
- [ ] Close unrelated tabs and notifications; verify the browser zoom is 100%.
- [ ] Record at a readable desktop size, then show the responsive phone layout.
- [ ] Keep the recording near two minutes and review the exported file before sharing.
- [ ] Do not describe localhost as the production deployment. Add the Vercel URL after it has been authenticated and verified.

## Code explanation guide

- `index.html` contains the accessible profile selector and native modal dialog.
- `js/script.js` assigns stable random ids to profiles and scopes history, theme, text size and custom duration under the active id. Results retain the id of the profile that started the test.
- The first run copies the legacy history and preferences into a versioned profile record. It leaves the old keys untouched as a recovery copy.
- Guest values remain in memory; selecting a saved profile or reloading discards them.
- The browser `storage` event refreshes other open tabs. `localStorage` does not provide transactions, so truly simultaneous writes can still race.
- Profiles organize data on this device; they are not authentication, private storage or synchronization.
