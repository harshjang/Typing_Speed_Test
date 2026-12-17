"""
Automated browser tests for the Typing Speed Test.

These are not part of the app: the app itself has no dependencies and no
build step. This file is a developer convenience that drives a real
Chromium browser so the behaviour can be checked without clicking
through every case by hand.

Usage:
    pip install playwright && playwright install chromium
    python -m http.server 8899        # from the project root
    python tests/browser-test.py      # in a second terminal

Exit code is 0 when every check passes.
"""

import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8899/index.html"
HISTORY_KEY = "typingSpeedTest.history"
SCREENSHOT_DIR = Path(__file__).resolve().parents[1] / "assets" / "screenshots"

failures = []
passes = 0


def check(name, condition, detail=""):
    global passes
    print(("PASS  " if condition else "FAIL  ") + name +
          ("" if condition else "   -> " + str(detail)))
    if not condition:
        failures.append(name)
    else:
        passes += 1


def type_passage(page, count):
    """Types the first `count` characters of the current passage."""
    target = page.evaluate("targetText")
    page.click("#typing-area")
    page.keyboard.type(target[:count])
    return target


def finish_15s_test(page):
    page.wait_for_timeout(16000)


def run(page):
    check("System is the default appearance for a fresh browser", page.locator("#theme-select").input_value() == "system" and page.locator("html").get_attribute("data-theme-choice") == "system")
    check("single-user interface has no profile controls or guest mode", page.locator("#profile-select, #create-profile, #manage-profile, #profile-dialog").count() == 0)
    # ------------------------------------------------------------------
    # Passage rendering and random selection
    # ------------------------------------------------------------------
    check("passage renders characters", page.locator("#passage .char").count() > 50)
    check("cursor starts on the first character",
          "current" in page.locator("#passage .char").first.get_attribute("class"))
    empty_trend_state = page.evaluate("() => ({plotHidden: document.querySelector('#wpm-chart').hidden, display: getComputedStyle(document.querySelector('#wpm-chart')).display, height: document.querySelector('#wpm-chart').getBoundingClientRect().height, messageHidden: document.querySelector('#wpm-chart-empty').hidden})")
    check("empty analytics charts do not reserve a blank plot area", empty_trend_state["plotHidden"] and empty_trend_state["display"] == "none" and empty_trend_state["height"] == 0 and not empty_trend_state["messageHidden"], empty_trend_state)

    seen = []
    for _ in range(6):
        page.click("#restart-btn")
        seen.append(page.evaluate("targetText"))
    check("passage never repeats back to back",
          all(seen[i] != seen[i + 1] for i in range(len(seen) - 1)))
    check("more than one passage is used", len(set(seen)) > 1)

    # ------------------------------------------------------------------
    # Timer behaviour
    # ------------------------------------------------------------------
    page.click("#restart-btn")
    page.wait_for_timeout(1300)
    check("timer does not start before typing", page.inner_text("#timer") == "15")

    target = type_passage(page, 5)
    page.wait_for_timeout(1500)
    remaining = int(page.inner_text("#timer"))
    check("timer starts on the first keystroke", 12 <= remaining <= 14, remaining)

    # repeated restarts must not leave extra intervals running
    for _ in range(5):
        page.click("#restart-btn")
    type_passage(page, 3)
    page.wait_for_timeout(2000)
    remaining = int(page.inner_text("#timer"))
    check("restarting repeatedly does not speed up the clock",
          12 <= remaining <= 14, remaining)

    # ------------------------------------------------------------------
    # Character feedback
    # ------------------------------------------------------------------
    page.click("#restart-btn")
    target = type_passage(page, 10)
    classes = [page.locator("#passage .char").nth(i).get_attribute("class") for i in range(11)]
    check("correct characters marked correct", all("correct" in c for c in classes[:10]))
    check("cursor follows the typed text", "current" in classes[10])

    wrong = "X" if target[10] != "X" else "Q"
    page.keyboard.type(wrong)
    check("wrong character marked incorrect",
          "incorrect" in page.locator("#passage .char").nth(10).get_attribute("class"))

    page.keyboard.press("Backspace")
    after = page.locator("#passage .char").nth(10).get_attribute("class")
    check("backspace clears the mark", "incorrect" not in after and "current" in after)

    # ------------------------------------------------------------------
    # Paste and drop are blocked
    # ------------------------------------------------------------------
    page.evaluate("""() => {
        const data = new DataTransfer();
        data.setData('text/plain', 'PASTED');
        document.getElementById('typing-input').dispatchEvent(
            new ClipboardEvent('paste',
                {clipboardData: data, bubbles: true, cancelable: true}));
    }""")
    check("pasting is blocked", "PASTED" not in page.input_value("#typing-input"))

    # ------------------------------------------------------------------
    # Statistics
    # ------------------------------------------------------------------
    check("WPM formula: 100 correct characters in 30s is 40 WPM",
          page.evaluate("() => { startTimestamp = Date.now() - 30000; return wordsPerMinute(100); }") == 40)
    check("WPM formula: 250 correct characters in 60s is 50 WPM",
          page.evaluate("() => { startTimestamp = Date.now() - 60000; return wordsPerMinute(250); }") == 50)
    check("WPM is suppressed below one second",
          page.evaluate("() => { startTimestamp = Date.now() - 200; return wordsPerMinute(60); }") == 0)
    check("accuracy with no keystrokes is 100%",
          page.evaluate("() => { totalKeystrokes = 0; return accuracyPercentage(); }") == 100)

    page.click("#restart-btn")
    target = type_passage(page, 10)
    wrong = "X" if target[10] != "X" else "Q"
    page.keyboard.type(wrong)
    page.keyboard.press("Backspace")
    page.keyboard.type(target[10])
    stats = page.evaluate("() => ({total: totalKeystrokes, correct: correctKeystrokes, chars: correctCharacterCount()})")
    check("every keystroke is counted once", stats["total"] == 12, stats)
    check("a corrected mistake still counts against accuracy", stats["correct"] == 11, stats)
    check("a corrected character counts towards WPM", stats["chars"] == 11, stats)
    check("accuracy reflects keystrokes, not the final text",
          page.inner_text("#accuracy") == "91.7%", page.inner_text("#accuracy"))

    # ------------------------------------------------------------------
    # Mistyped key analysis
    # ------------------------------------------------------------------
    ranked = page.evaluate("""() => {
        mistypedKeys = {e: 4, a: 7, ' ': 2, t: 7, z: 1};
        return weakKeys().map(k => k.character + ':' + k.count);
    }""")
    check("weak keys ranked by count, ties alphabetically",
          ranked == ["a:7", "t:7", "e:4", " :2", "z:1"], ranked)
    labels = page.evaluate("() => { renderWeakKeys(); return [...document.querySelectorAll('.weak-key-char')].map(e => e.textContent); }")
    check("space has a readable label", "space" in labels, labels)
    empty = page.evaluate("""() => {
        mistypedKeys = {}; totalKeystrokes = 20; renderWeakKeys();
        return document.getElementById('weak-keys-empty').textContent;
    }""")
    check("a clean run has its own empty state", "clean run" in empty, empty)
    check("no expected character records no key",
          page.evaluate("() => { mistypedKeys = {}; recordMistypedKey(undefined); return Object.keys(mistypedKeys).length; }") == 0)

    # ------------------------------------------------------------------
    # End of test: results, locking, restart
    # ------------------------------------------------------------------
    page.evaluate("() => __testReplaceHistory('[]')")
    page.reload()
    check("history empty state before any test", page.locator("#history-empty").is_visible())
    check("clear button disabled while history is empty",
          page.get_attribute("#clear-history-btn", "disabled") is not None)

    check("results hidden before the test ends", page.locator("#results").is_hidden())
    type_passage(page, 25)
    finish_15s_test(page)

    check("results shown when the test ends", page.locator("#results").is_visible())
    check("input is locked after the test", page.get_attribute("#typing-input", "disabled") is not None)
    before = page.input_value("#typing-input")
    page.keyboard.type("zzz")
    check("no further input is accepted", page.input_value("#typing-input") == before)
    check("timer finishes at zero", page.inner_text("#timer") == "0")
    check("passage stays visible after the test", page.locator("#focus-overlay").is_hidden())
    check("result duration matches the mode", page.inner_text("#result-duration") == "15s")
    check("raw WPM is at least net WPM",
          int(page.inner_text("#result-raw")) >= int(page.inner_text("#result-wpm")))

    # ------------------------------------------------------------------
    # History persistence
    # ------------------------------------------------------------------
    check("finished test is saved to history", page.locator("#history-body tr").count() == 1)
    page.reload()
    check("history survives a reload", page.locator("#history-body tr").count() == 1)

    page.evaluate(f"""() => __testReplaceHistory(JSON.stringify([
        {{date: '2026-01-02T10:00:00.000Z', duration: 30, wpm: 55, accuracy: 97.5}},
        {{date: '2026-01-01T10:00:00.000Z', duration: 60, wpm: 40, accuracy: 90}}
    ]))""")
    page.evaluate("() => localStorage.setItem('typingSpeedTest.preferences', JSON.stringify({wpmGoal:'99',accuracyGoal:'100',defaultDuration:'60',textSize:'26'}))")
    page.reload()
    check("newest attempt is listed first",
          "55" in page.locator("#history-body tr").first.inner_text())

    for label, value in [("invalid JSON", "{broken"), ("wrong type", '"text"'),
                         ("null", "null"), ("junk array", '[1,"x",null,{"wpm":5}]')]:
        page.evaluate("(v) => __testReplaceHistory(v)", value)
        page.reload()
        check("corrupted history is ignored: " + label,
              page.locator("#history-empty").is_visible())

    page.evaluate(f"""() => __testReplaceHistory(JSON.stringify([
        {{date: 'nonsense', duration: 15, wpm: 10, accuracy: 50}},
        {{date: '2026-01-01T10:00:00.000Z', duration: 15, wpm: 42, accuracy: 95}},
        {{date: '2026-01-01T10:00:00.000Z', duration: 15, wpm: -3, accuracy: 95}},
        {{date: '2026-01-01T10:00:00.000Z', duration: 15, wpm: 10, accuracy: 150}}
    ]))""")
    page.reload()
    check("only valid history entries are kept",
          page.locator("#history-body tr").count() == 1,
          page.locator("#history-body tr").count())

    page.evaluate(f"""() => {{
        const list = [];
        for (let i = 0; i < 40; i++) {{
            list.push({{date: new Date(2026, 0, 1, 0, i).toISOString(),
                       duration: 15, wpm: i, accuracy: 90}});
        }}
        __testReplaceHistory(JSON.stringify(list));
    }}""")
    page.reload()
    check("history is capped at twenty rows", page.locator("#history-body tr").count() == 20)

    page.once("dialog", lambda dialog: dialog.dismiss())
    page.click("#clear-history-btn")
    page.wait_for_timeout(300)
    check("cancelling the confirmation keeps history",
          page.locator("#history-body tr").count() == 20)

    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#clear-history-btn")
    page.wait_for_timeout(300)
    check("confirming clears the table", page.locator("#history-empty").is_visible())
    check("confirming clears storage",
          page.evaluate("() => loadHistory().length") == 0)

    page.evaluate(f"""() => __testReplaceHistory(JSON.stringify([
        {{date: '2026-01-04T10:00:00Z', duration: 30, wpm: 60, accuracy: 98, weakKeys: {{a: 1}}, practice: true, keystrokes: 20}},
        {{date: '2026-01-03T10:00:00Z', duration: 15, wpm: 40, accuracy: 92, weakKeys: {{e: 2}}, practice: true, keystrokes: 20}},
        {{date: '2026-01-02T10:00:00Z', duration: 30, wpm: 60, accuracy: 98, weakKeys: {{a: 3}}}},
        {{date: '2026-01-01T10:00:00Z', duration: 15, wpm: 40, accuracy: 92, weakKeys: {{e: 2}}}}
    ]))""")
    page.reload()
    summary = page.inner_text("#analytics-summary")
    check("goal and default-duration controls are removed", page.locator("#goal-wpm, #goal-accuracy, #default-duration").count() == 0)
    header_order = page.evaluate("[...document.querySelector('.header-tools').children].map(el => el.classList.contains('text-size-control') ? 'text-size' : 'appearance')")
    check("typing text control sits immediately left of Appearance", header_order == ["text-size", "appearance"], header_order)
    check("appearance and typing text selectors show consistent control heights", page.evaluate("Math.abs(document.querySelector('#theme-select').getBoundingClientRect().height - document.querySelector('#text-size').getBoundingClientRect().height) < 2"))
    check("typing text selector offers the Medium size", page.locator("#text-size option[value='22']").inner_text() == "Medium")
    check("legacy text-size preference remains supported", page.locator("#text-size").input_value() == "26")
    check("legacy preferences do not change the preset timer", page.inner_text("#timer") == "15")
    check("analytics calculates average and best WPM", "50" in summary and "60" in summary, summary)
    check("analytics calculates average accuracy", "95.0%" in summary, summary)
    check("analytics draws both trends with enough results", not page.locator("#wpm-chart").is_hidden() and not page.locator("#accuracy-chart").is_hidden())
    heat_label = page.evaluate("""() => [...document.querySelectorAll('#keyboard-heatmap .heat-key')].find(key => key.textContent === 'a')?.getAttribute('aria-label')""")
    check("heatmap reflects saved mistake counts", "4 recorded errors" in heat_label, heat_label)
    key_rows = page.evaluate("[...document.querySelectorAll('.keyboard-row')].map(row => [...row.querySelectorAll('.heat-key')].map(key => key.textContent).join(''))")
    check("heatmap follows standard QWERTY rows", key_rows == ["qwertyuiop", "asdfghjkl", "zxcvbnm"], key_rows)
    components = page.evaluate("[...document.querySelector('.analytics-layout').children].map(node => node.classList.contains('keyboard-panel') ? 'keyboard' : node.querySelector('svg').id)")
    check("analytics orders keyboard, WPM and accuracy side by side", components == ["keyboard", "wpm-chart", "accuracy-chart"], components)
    check("weak practice enables when mistake history exists", not page.is_disabled("#practice-btn"))
    check("weak practice progress uses saved sessions", "improving" in page.inner_text("#practice-summary"))
    page.click("#practice-btn")
    check("weak practice passage uses historical weak keys",
          set(page.evaluate("targetText")).issubset(set("ae")) and len(page.evaluate("targetText")) == 40)

    page.select_option("#theme-select", "system")
    page.emulate_media(color_scheme="light")
    page.wait_for_function("document.documentElement.dataset.theme === 'light'")
    check("system theme follows OS light preference", page.locator("html").get_attribute("data-theme") == "light")
    page.emulate_media(color_scheme="dark")
    page.wait_for_function("document.documentElement.dataset.theme === 'dark'")
    check("system theme follows OS dark preference", page.locator("html").get_attribute("data-theme") == "dark")
    system_dark_surface = page.locator("body").evaluate("element => getComputedStyle(element).backgroundColor")
    page.select_option("#theme-select", "dark")
    manual_dark_surface = page.locator("body").evaluate("element => getComputedStyle(element).backgroundColor")
    check("adaptive dark palette differs from manual dark", system_dark_surface != manual_dark_surface, (system_dark_surface, manual_dark_surface))
    page.select_option("#theme-select", "system")

    page.evaluate("""() => { window.originalSetItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('storage blocked'); }; }""")
    storage_result = page.evaluate("() => writeStorage('blocked-test', 'value')")
    check("localStorage write failures are handled", storage_result is False)
    page.evaluate("() => { Storage.prototype.setItem = window.originalSetItem; delete window.originalSetItem; }")

    page.select_option("#history-sort", "wpm")
    check("history sorts by WPM", "60" in page.locator("#history-body tr").first.inner_text())
    page.select_option("#history-mode", "words")
    check("history filters by mode", all("words" in row.lower() for row in page.locator("#history-body tr").all_inner_texts()))
    page.select_option("#history-duration", "15")
    check("history filters by duration", all("15s" in row for row in page.locator("#history-body tr").all_inner_texts()))
    page.select_option("#history-mode", "all")
    page.select_option("#history-duration", "all")
    page.select_option("#history-sort", "date")
    page.evaluate("() => __testReplaceHistory('[]')")
    page.reload()

    # ------------------------------------------------------------------
    # Modes, accessible restart shortcut, long tests
    # ------------------------------------------------------------------
    page.keyboard.press("Tab")
    check("Tab keeps normal keyboard navigation", page.inner_text("#timer") == "15")
    page.keyboard.press("Escape")
    check("Escape restarts the test", page.input_value("#typing-input") == "")
    page.locator("#typing-input").focus()
    page.keyboard.type("abc")
    page.keyboard.press("Escape")
    check("Escape restarts while typing textarea has focus", page.input_value("#typing-input") == "")

    page.select_option("#theme-select", "light")
    check("light theme applies", page.locator("html").get_attribute("data-theme") == "light")
    check("theme preference persists", page.evaluate("readStorage(THEME_KEY)") == "light")
    page.reload()
    check("manually selected theme persists after reload", page.locator("#theme-select").input_value() == "light")
    page.select_option("#theme-select", "dark")
    check("dark theme applies", page.locator("html").get_attribute("data-theme") == "dark")
    page.select_option("#theme-select", "system")

    logo_svg = page.request.get("http://127.0.0.1:8899/assets/keystep-mark.svg").text()
    check("updated logo asset uses teal and has no yellow-green stroke", "#64cfc2" in logo_svg and "#c4ef9a" not in logo_svg)
    check("favicon uses the updated custom SVG mark", page.locator("link[rel='icon']").get_attribute("href") == "assets/keystep-mark.svg")
    check("system preference is selectable", page.locator("#theme-select").input_value() == "system")

    page.click('.content-mode[data-mode="punctuation"]')
    check("punctuation mode includes punctuation", any(char in page.evaluate("targetText") for char in ",!?;:\""))
    page.click('.content-mode[data-mode="numbers"]')
    check("number mode includes digits", any(char.isdigit() for char in page.evaluate("targetText")))
    page.click('.content-mode[data-mode="words"]')
    check("weak practice starts disabled with empty history", page.is_disabled("#practice-btn"))
    check("heatmap renders accessible keys", page.locator("#keyboard-heatmap .heat-key").count() == 26)

    page.click('.mode-btn[data-time="custom"]')
    check("custom timer reveals integrated duration control", page.locator("#custom-duration").is_visible())
    for invalid in ("", "-2", "5.5", "601", "0"):
        page.locator("#custom-seconds").fill(invalid)
        page.click("#apply-duration")
        check("custom duration rejects " + repr(invalid), page.get_attribute("#custom-seconds", "aria-invalid") == "true")
    for seconds, display in (("5", "5"), ("45", "45"), ("600", "10:00")):
        page.locator("#custom-seconds").fill(seconds)
        page.click("#apply-duration")
        check("custom duration applies " + seconds, page.inner_text("#timer") == display, page.inner_text("#timer"))
        check("custom duration persists", page.evaluate("readStorage('typingSpeedTest.customDuration')") == seconds)
        if seconds == "5":
            page.evaluate("() => { startTimestamp = Date.now() - 5000; finishTest(); }")
            check("custom duration is recorded in history", "5s" in page.locator("#history-body tr").first.inner_text())
        if seconds == "600":
            page.screenshot(path=str(SCREENSHOT_DIR / "custom-timer.png"), full_page=True)
    page.locator("#custom-seconds").fill("45")
    page.click("#apply-duration")
    page.evaluate("() => { startTimestamp = Date.now() - 30000; selectedTime = 45; return wordsPerMinute(100); }")
    check("custom-duration WPM uses real elapsed time", page.evaluate("() => wordsPerMinute(100)") == 40)
    check("logo asset loads", page.locator(".logo-icon").evaluate("image => image.complete && image.naturalWidth > 0"))
    check("favicon asset is configured", page.locator('link[rel="icon"]').get_attribute("href") == "assets/keystep-mark.svg")
    page.select_option("#text-size", "26")
    check("text size preference applies", page.locator("#passage").evaluate("element => getComputedStyle(element).fontSize") == "26px")
    check("text size preference persists", "26" in page.evaluate("readStorage(SETTINGS_KEY)"))
    with page.expect_download() as download_info:
        page.click("#export-history")
    check("CSV export downloads a file", download_info.value.suggested_filename == "keystep-history.csv")
    page.evaluate("document.getElementById('results').hidden = false; drawSessionChart([])")
    empty_chart = page.evaluate("() => ({plotHidden: document.getElementById('session-chart').hidden, messageHidden: document.getElementById('session-chart-empty').hidden})")
    check("results chart shows compact empty state for insufficient samples", empty_chart == {"plotHidden": True, "messageHidden": False}, empty_chart)
    page.evaluate("drawSessionChart([20, 30, 25])")
    check("results chart renders sampled WPM and axes", not page.locator("#session-chart").is_hidden() and "samples across" in page.get_attribute("#session-chart", "aria-label"))

    for seconds in ("30", "60"):
        page.click(f'.mode-btn[data-time="{seconds}"]')
        expected_clock = "1:00" if seconds == "60" else seconds
        check(f"{seconds}s mode sets the clock", page.inner_text("#timer") == expected_clock)
        check(f"{seconds}s mode button is marked active",
              page.get_attribute(f'.mode-btn[data-time="{seconds}"]', "aria-pressed") == "true")

    # a fast typist must not run out of text in a 60 second test
    page.click('.mode-btn[data-time="60"]')
    start_length = page.evaluate("targetText.length")
    target = page.evaluate("targetText")
    page.click("#typing-area")
    page.keyboard.type(target[:start_length - 40])
    check("passage extends before the text runs out",
          page.evaluate("targetText.length") > start_length,
          page.evaluate("targetText.length"))
    check("test is still running after the first passage ends",
          page.get_attribute("#typing-input", "disabled") is None)

    # switching mode mid-test resets cleanly
    page.click('.mode-btn[data-time="15"]')
    check("switching mode mid-test resets the clock", page.inner_text("#timer") == "15")
    check("switching mode mid-test clears the input", page.input_value("#typing-input") == "")
    check("switching mode mid-test clears counters",
          page.evaluate("() => totalKeystrokes") == 0)

    # ------------------------------------------------------------------
    # Responsive layout
    # ------------------------------------------------------------------
    for width in (320, 375, 390, 768, 1024, 1280, 1440, 1920):
        page.set_viewport_size({"width": width, "height": 900})
        page.wait_for_timeout(150)
        overflow = page.evaluate(
            "() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check(f"no horizontal overflow at {width}px", overflow <= 0, overflow)
        if width == 768:
            check("analytics uses two columns at tablet width", len(page.evaluate("getComputedStyle(document.querySelector('.analytics-layout')).gridTemplateColumns.split(' ')")) == 2)
        if width == 390:
            check("analytics uses one column on mobile", len(page.evaluate("getComputedStyle(document.querySelector('.analytics-layout')).gridTemplateColumns.split(' ')")) == 1)
    page.set_viewport_size({"width": 1280, "height": 900})
    page.evaluate("""() => {
        __testReplaceHistory(JSON.stringify([
            {date:'2026-05-03T10:00:00Z',duration:15,mode:'words',wpm:62,accuracy:98,weakKeys:{e:2},keystrokes:100},
            {date:'2026-05-02T10:00:00Z',duration:30,mode:'punctuation',wpm:54,accuracy:95,weakKeys:{a:1},keystrokes:80}
        ]));
        renderHistory(); renderAnalytics();
    }""")
    page.set_viewport_size({"width": 1440, "height": 1000})
    page.select_option("#text-size", "22")
    page.emulate_media(color_scheme="dark")
    page.select_option("#theme-select", "dark")
    page.screenshot(path=str(SCREENSHOT_DIR / "desktop.png"), full_page=True)
    page.select_option("#theme-select", "light")
    page.screenshot(path=str(SCREENSHOT_DIR / "light.png"), full_page=True)
    page.emulate_media(color_scheme="light")
    page.select_option("#theme-select", "system")
    page.screenshot(path=str(SCREENSHOT_DIR / "system.png"), full_page=True)
    page.set_viewport_size({"width": 390, "height": 844})
    page.screenshot(path=str(SCREENSHOT_DIR / "mobile.png"), full_page=True)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    context = browser.new_context(viewport={"width": 1280, "height": 900})
    context.add_init_script("window.__testReplaceHistory = raw => { localStorage.setItem('typingSpeedTest.history', raw); renderHistory(); renderAnalytics(); };")
    page = context.new_page()

    console_errors = []
    page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: console_errors.append(str(e)))

    page.goto(URL)
    run(page)

    check("no console errors during the run", not console_errors, console_errors)

    # Single-user migration, legacy archive preservation and cross-tab updates.
    migration_context = browser.new_context(viewport={"width": 1280, "height": 900})
    migration_page = migration_context.new_page()
    migration_page.add_init_script("""
        if (!localStorage.getItem('keystep.localProfiles.v1')) {
        const before = [
            {date:'2026-01-01T10:00:00Z', duration:15, wpm:32, accuracy:88, weakKeys:{a:3}, keystrokes:20},
            {date:'2026-02-01T10:00:00Z', duration:30, wpm:88, accuracy:99, weakKeys:{e:2}, keystrokes:40}
        ];
        const archive = {version:1, lastProfileId:'active-b', profiles:[
            {id:'profile-a', name:'Other', data:{'typingSpeedTest.history':JSON.stringify([before[0]]), 'typingSpeedTest.theme':'dark'}},
            {id:'active-b', name:'Selected', data:{'typingSpeedTest.history':JSON.stringify([before[1]]), 'typingSpeedTest.theme':'light', 'typingSpeedTest.preferences':JSON.stringify({textSize:'26'}), 'typingSpeedTest.customDuration':'90'}}
        ]};
        localStorage.setItem('keystep.localProfiles.v1', JSON.stringify(archive));
        localStorage.setItem('typingSpeedTest.history', JSON.stringify([before[0]]));
        localStorage.setItem('typingSpeedTest.theme', 'dark');
        window.profileArchiveBefore = JSON.stringify(archive);
        }
    """)
    migration_page.goto(URL)
    check("profile controls and guest mode are removed", migration_page.locator("#profile-select, #create-profile, #manage-profile, #profile-dialog").count() == 0)
    check("last selected regular history migrates without merging", migration_page.evaluate("loadHistory().length === 1 && loadHistory()[0].wpm === 88"))
    check("selected regular profile preferences migrate", migration_page.locator("#theme-select").input_value() == "light" and migration_page.locator("#text-size").input_value() == "26" and migration_page.locator("#custom-seconds").input_value() == "90")
    check("migrated history keeps weak-key analytics", migration_page.evaluate("historicalWeakKeys().e === 2 && document.querySelector('#analytics-summary').textContent.includes('88')"))
    check("other regular profile data remains in untouched archive", migration_page.evaluate("localStorage.getItem('keystep.localProfiles.v1') === window.profileArchiveBefore && JSON.parse(localStorage.getItem('keystep.localProfiles.v1')).profiles[0].data['typingSpeedTest.history'].includes('32')"))
    check("migration is marked complete", migration_page.evaluate("localStorage.getItem('keystep.singleUserMigration.v1') === '1'"))
    migration_page.reload()
    check("migration does not duplicate history on reload", migration_page.evaluate("loadHistory().length === 1 && loadHistory()[0].wpm === 88"))
    migration_context.close()

    sync_context = browser.new_context(viewport={"width": 1280, "height": 900})
    sync_one = sync_context.new_page()
    sync_two = sync_context.new_page()
    sync_one.goto(URL)
    sync_two.goto(URL)
    sync_one.evaluate("writeStorage(HISTORY_KEY, JSON.stringify([{date:'2026-03-01T10:00:00Z',duration:15,wpm:64,accuracy:96}]))")
    sync_two.wait_for_function("document.querySelectorAll('#history-body tr').length === 1")
    check("single-user history refreshes in another tab", "64" in sync_two.locator("#history-body tr").first.inner_text())
    sync_one.select_option("#theme-select", "dark")
    sync_two.wait_for_function("document.querySelector('#theme-select').value === 'dark'")
    check("single-user theme preference refreshes in another tab", sync_two.locator("#theme-select").input_value() == "dark")
    sync_context.close()

    invalid_theme_context = browser.new_context(color_scheme="light")
    invalid_theme_page = invalid_theme_context.new_page()
    invalid_theme_page.add_init_script("if (!localStorage.getItem('theme-fixture-seeded')) { localStorage.setItem('typingSpeedTest.theme', 'invalid-theme'); localStorage.setItem('theme-fixture-seeded', '1'); }")
    invalid_theme_page.goto(URL)
    check("invalid saved theme falls back to adaptive System", invalid_theme_page.locator("#theme-select").input_value() == "system" and invalid_theme_page.locator("html").get_attribute("data-theme-choice") == "system" and invalid_theme_page.locator("html").get_attribute("data-theme") == "light")
    invalid_theme_page.select_option("#theme-select", "dark")
    invalid_theme_page.reload()
    check("manual theme selection persists after reload", invalid_theme_page.locator("#theme-select").input_value() == "dark" and invalid_theme_page.locator("html").get_attribute("data-theme") == "dark")
    invalid_theme_context.close()

    blocked_context = browser.new_context()
    blocked_page = blocked_context.new_page()
    blocked_page.add_init_script("Storage.prototype.setItem = function () { throw new Error('blocked'); };")
    blocked_page.goto(URL)
    check("blocked storage leaves app usable and uses System appearance", blocked_page.locator("#typing-input").is_visible() and blocked_page.locator("#theme-select").input_value() == "system")
    blocked_context.close()
    browser.close()

print()
print("Passed: " + str(passes) + ", Failed: " + str(len(failures)))
if failures:
    print("FAILED (" + str(len(failures)) + "): " + ", ".join(failures))
    sys.exit(1)

print("All checks passed.")
