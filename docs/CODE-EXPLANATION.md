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

- A versioned `keystep.localProfiles.v1` record contains independent history, theme, text-size and custom-duration values for each profile id. Existing legacy values are copied into the first profile without deleting the originals.
- Guest mode uses an in-memory storage adapter. It can run tests, but reload or switching away discards the guest history.
- Each test captures its owner profile id when it begins; the completed result cannot be written under a different active profile.
- History keeps up to twenty result records and reads older records with optional newer fields.
- Session pace samples feed the session chart. Consistency is `max(0, 100 × (1 − standard deviation / mean))`; fewer than three samples or a zero mean are reported as insufficient data.
- Weak-key rates compare recorded misses with keystrokes, rather than comparing raw miss counts across sessions.
- `renderAnalytics()` builds the keyboard heatmap in three standard QWERTY rows from the active profile's mistakes; CSS places it before the two trend plots and stacks the layout at smaller widths.
- The SVG mark in `assets/keystep-mark.svg` is a single teal rhythm line used as both the navigation mark and favicon.
- History filters and CSV export operate on the locally stored records; no backend is involved.
- The `storage` event refreshes the current profile when a different tab updates it. Since localStorage has no atomic transactions, simultaneous same-profile writes may still race.

## Profiles and boundaries

Profiles are convenient local data partitions, not login or privacy controls. They are available to anyone who can access the same browser profile and do not synchronize across devices. The active saved profile id is remembered; Guest itself is not remembered, so a reload returns to the last saved profile.

## What to explain honestly

Mention the actual browser tests you ran and the features you verified. Distinguish a local test server from a deployed site. The Vercel CLI currently has no credentials in this environment, so there is no verified production URL to present yet.
