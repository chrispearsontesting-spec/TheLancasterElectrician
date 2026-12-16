# Trac3 maintainability report (16 Dec 2026)

Tidy-up done: removed unused home-ratings.js (no page, script or service worker loads it;
it only hid the old home NCAP badge), and made ?v= cache versions consistent so every page
loads the same version of a shared file (icons.js, reminders-core.js, wallet-lock.js,
mot-client.js, mot-config.js, compare.js, fuel-value.js, perf-g.js, outlook.js, ui.css).
No behaviour or visible changes. Duplicate helpers were left alone: esc() is copied in
26 files but in several slightly different forms, so merging them is not risk-free.

## Biggest risks
1. Very large single files. home-app.js (~780 lines, dense), wallet.js, fuel.js,
   and big inline scripts in home.html. Most features are added into these, so merges clash.
2. Cache versions by hand. Each ?v= is bumped manually per page, which is how versions
   drifted apart. Easy to forget and serve stale files.
3. Two copies of the app. garage/ is copied into the Android app (build-www.sh).
   The Android copy can lag behind, and some files differ on purpose (OCR data).
4. Old tests not runnable. Three .test.mjs files fail or can't load (see README).
5. Storage keys are unversioned strings (gt.*) spread across many files, with no single list.
6. Leftover files in garage/ served publicly: car-specs-sheet-v2.zip (build source),
   jobs-db-notes.md, store-listing.txt. Not removed (not proven unused / may be linked).

## Suggested next refactors (not done)
- One shared util.js for esc, date and money helpers, moved over page by page with tests.
- A small script that checks or sets ?v= for shared files, run before each commit.
- Split home-app.js into car list, car sheet, reminders and settings parts.
- Keep a list of all gt.* keys and their shapes in one file.
- Fix or retire the three broken old tests, and run garage/tests/run.py before every push.
