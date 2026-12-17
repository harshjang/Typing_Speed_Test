# Code explanation guide

Use this guide to explain the project in your own words. Read the linked source sections and be ready to describe what you observed; it is not a memorized script.

## Page and appearance

- `index.html` contains the semantic controls and page sections, including the inline early theme choice that reduces a wrong-color flash.
- `css/style.css` defines shared color tokens and responsive rules. The `data-theme-choice` and `data-theme` attributes let System use an adaptive palette distinct from manually selected palettes.
- `assets/keystep-mark.svg` is the custom vector brand mark used as the displayed logo and favicon.

## Typing engine

- `js/passages.js` contains ordinary, punctuation and number passages.
- `js/script.js` keeps the current target, input counters and timer state. The timer is measured from timestamps, so delayed browser interval ticks do not add time.
- Net WPM uses correctly matched characters currently in the text; raw WPM uses total typed characters. Accuracy is correct keystrokes divided by all keystrokes, so backspacing cannot erase a mistake.
- Custom durations are validated as whole seconds from 5 through 600 and saved separately from the test-history list.

## Local data and analytics

- `js/script.js` reads and writes the single-user history, theme, text-size and custom-duration keys in `localStorage`. Results remain available after closing and reopening this browser.
- A small versioned startup migration copies the last selected regular user's values from the old `keystep.localProfiles.v1` record into the single-user keys. It leaves the old record untouched as a recovery archive, does not combine histories, and runs only once.
- History keeps up to twenty result records and reads older records with optional newer fields.
- Session pace samples feed the session chart. Consistency is `max(0, 100 × (1 − standard deviation / mean))`; fewer than three samples or a zero mean are reported as insufficient data.
- Weak-key rates compare recorded misses with keystrokes, rather than comparing raw miss counts across sessions.
- `renderAnalytics()` builds the keyboard heatmap in three standard QWERTY rows from saved mistakes; CSS places it before the two trend plots and stacks the layout at smaller widths.
- The SVG mark in `assets/keystep-mark.svg` is a single teal rhythm line used as both the navigation mark and favicon.
- History filters and CSV export operate on the locally stored records; no backend is involved.
- The `storage` event refreshes history and appearance when another tab updates them. History additions are deduplicated by result id, though browser storage has no atomic transaction guarantee.

Saved data belongs to this browser profile and device. It is not password-protected and does not synchronize to other devices.

## What to explain honestly

Mention the actual browser tests you ran and the features you verified. Distinguish a local test server from a deployed site. The Vercel CLI currently has no credentials in this environment, so there is no verified production URL to present yet.
