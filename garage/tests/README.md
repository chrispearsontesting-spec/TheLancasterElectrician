# Trac3 automatic tests

Run everything from the repo root:

    python3 garage/tests/run.py

Needs Python Playwright (pip install playwright) and Google Chrome
(/usr/bin/google-chrome, or set CHROME=/path/to/chrome). No internet is used.

What it checks (headless Chrome, 390px wide phone size):
- every page in garage/ loads with no JavaScript errors, with no car and with one saved car
- adding a car, the setup documents expander, planner Best price slots, Find parts, the Wallet opening, Record journey
- the older Node unit tests in garage/*.test.js and *.test.mjs

Left out: reminders-core.test.mjs (2 checks are out of date: the tyre booking email now
includes the saved tyre size since 119-pre17) and car-profile.test.mjs /
features-preview.test.mjs (they load Playwright from a /tmp path that no longer exists).

Ignored on purpose: outside services blocked offline, requests cut off by a redirect page
(index, jobs, renew, view), and the Wallet OCR probe 404 for eng.traineddata
(the website uses eng.traineddata.gz; the Android app has the plain file).

Exit code 0 means everything passed.
