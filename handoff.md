This is a handoff from an earlier chat. Check it against the files in this folder, then confirm the next step with me before changing anything.

## GOAL
Continue developing **Hebrew Typing Trainer**: one self-contained HTML file (`hebrew-typing-trainer.html`, no build, no libraries, opens by double-click in Edge/Chrome, works from file://). UI is English, theme follows system light/dark until one is picked (see "Theme and landscape"). The app was started in earlier chats with another Claude instance. The full spec is in `hebrew-typing-trainer-HANDOVER_md.docx` (sections 1-16: layout, typing rules, input modes, keyboard, speech, Auto Suggest, sessions/storage, progress/badges, translation tooltip, settings, implementation notes).

## DECISIONS (and why)
Latest feature added in this chat: **see-through hands overlay on the on-screen keyboard**. Choices I picked from multiple-choice questions:
- Hands rest on the home row; the needed finger reaches out to the next key and returns.
- Simple outline hands, see-through, one colour; only the active finger is coloured (accent blue).
- Animation: active finger reaches, presses down, returns, with a faint dotted path line (plus a small ripple on the key).

Smaller choices I made without asking (stated to the user when delivered):
- Both new settings default **on** and are saved with the other settings.
- The overlay works independently of the existing "Highlight the key for the next letter" setting.
- Respects the system "reduce motion" setting (animation off).
- Scales with the keyboard; works with the German (ISO) and US key labels.
- Hand shapes are plain geometry, not realistic. I offered to make them more natural if wanted (no answer yet).

## MY REQUIREMENTS AND PREFERENCES
- **Do not assume. Ask before building**, as multiple-choice questions (rounds of up to 4, recommended option first). I do not want to type answers.
- "Make it a setting, default X" is often chosen.
- For UI changes, wireframe options before asking worked well.
- Small follow-ups can be built directly, stating the minor choices made.
- Test thoroughly before delivering.

## CURRENT STATUS
The hands overlay is implemented and delivered as `hebrew-typing-trainer.html` (172,384 bytes, ~170 KB). Tested in headless Chromium (Playwright), not yet in a real Edge window with real typing:
- No console or page errors.
- Correct finger for far keys, Shift (other hand's little finger holds Shift), Space (thumb), AltGr (right thumb), and Backspace after a wrong letter with auto-select off.
- Next key advances after correct typing; the "Hands" button and the settings checkboxes toggle correctly.
- With animation off the overlay is static; with it on the frames change. Settings persist after reload.
- No page scroll at 1280×720, 1100×700, 1440×900, 1920×1080; dark mode and German ISO layout look fine.

## NEXT STEPS
1. Ask me what to work on next (not decided yet). Earlier options offered: per-letter speed stats, fixing/improving something I noticed, another new feature, or reviewing/testing the current app.
2. Ideas not built yet (from the handover section 16): per-letter speed; plural/inflection handling in the offline dictionary; native-speaker review of the 698 built-in translations; testing below 720 px window height and on touch devices.

## OPEN QUESTIONS
- Does the hands overlay look and behave right in a real Edge window? (Not yet confirmed by me.)
- Do I want the hands to look more natural (not requested so far)?

## KEY FACTS
Hands overlay implementation (all in `hebrew-typing-trainer.html`):
- New settings in `DEFAULTS`: `showHands: true`, `animateHands: true`. Both are checkboxes in Settings → Display (`data-setting="showHands"` / `"animateHands"`).
- Body class `hide-hands` hides the overlay (`applySettings` toggles it).
- New "Hands" chip button `#handsBtn` next to "Weak letters" in the control row (hidden with the keyboard via `.hide-kb #handsBtn`).
- Markup: `#kbStage` (position: relative) wraps `#kb` plus an `<svg id="handsSvg" class="hands">`.
- JS module `const Hands = (() => {...})()`, defined just before the "global keys" section. API: `Hands.layout()` (called at the end of `renderKeyboard`), `Hands.setTarget(spec)` (called from `updateKeyHint`), `Hands.refresh()` (called from `applySettings`).
- `nextKeySpec()` was split out of `updateKeyHint()`; the hands use the raw next-key spec even when `highlightNextKey` is off.
- Finger map: `FINGER_KEYS` (L5…R5, thumbs L1/R1); home-row rest keys `REST_KEY` (A S D F / J K L ;). Animation period 1700 ms; fingers are SVG capsules, palms are rounded rects, with a bottom fade mask. Geometry is recomputed by a ResizeObserver on `#kbStage`.
- Other known facts from the handover:
  - localStorage keys (see also "Sync between devices"): `hebrew-typing-trainer.settings.v1`, `.mode.v1`, `.sessions.v1`, `.translations.v1`.
  - Built-in dictionary `DICT_SOURCE` has 698 words.
  - Watch for CSS class-name collisions.
  - `[hidden] { display: none !important; }` is required.
  - Testing approach that worked: headless browser loading the real file:// page with synthetic key events, screenshots, no localStorage overwrite on unload.
  - Playwright gotcha: keyboard events must go to the typed field (`#typed`) after pasting text into `#orig`.

### Theme and landscape (December 2026)
- Theme: `#themeBtn` in the top bar and `#themeSelect` in Settings → Display. Saved in localStorage `hebrew-typing-trainer.theme.v1` (absent = follow the device), independent of "Remember settings". A small script in `<head>` sets `data-theme` on `<html>` before drawing; the dark colours exist once, under `:root[data-theme="dark"]`.
- Landscape layout: the `@container (max-height: 500px) and (min-width: 540px)` block at the end of the CSS (texts side by side, compact keyboard).
- `<body>` is a size container: use `cqw`/`cqh` and `@container`, not `vw`/`vh` and `@media (max-width)`, or the sizes are wrong when the content is turned.
- `#landBtn` (touch screens held upright only) tries full screen + `screen.orientation.lock` first, and otherwise turns the content with the class `turned`. Not remembered after a reload.
- For element positions use `appRect()` / `appPoint()`, not `getBoundingClientRect()` / `clientX` directly.
- Tested in headless Chromium only, not on a real iPhone or Android phone.

### Installing as an app (December 2026)
- Chrome needs `hebrew-typing-trainer.webmanifest` and `hebrew-typing-trainer-icons/` next to the HTML file. Do not change `id` in the manifest, or installed copies stop being recognised as the same app.
- No service worker: the installed app needs an internet connection to open.
- Opened from file://, the app works as before, but the console shows a harmless error that the manifest is blocked.
- To test: `Page.getInstallabilityErrors` over CDP in full Chromium with a persistent profile. The headless shell always returns an empty list.

### Sync between devices (December 2026)
- Cloud button `#syncBtn` opens `#syncDlg`. The central copy is a Google Sheet of its own. `hebrew-typing-trainer-google-sheet/Code.gs` runs inside it as a web app and merges; setup is in the README of that folder.
- A device is connected with a link `hebrew-typing-trainer.html#sync=<script id>.<secret key>`. **The link is secret and must never be in GitHub**, because the repo is public. It leaves the address bar at once, and nothing is sent before Connect is pressed.
- JS module `Sync`, just before the "start" section. It hooks into `saveStore` (`Sync.note()`), so other code does not report changes.
- Shared: sessions, letter statistics, badges. Not shared: settings, theme, mode, translations.
- Every progress entry and letter session has a random `id`. Only the device that made an entry changes it, so merging is "keep each id once". Totals, records, streak, rating and goal are always calculated from the merged entries. A badge keeps its earliest date.
- `store.archive` (sessions beyond the newest 1000) is rebuilt from the sheet on every full sync, so that nothing counts twice. `archive.uid` says which sheet it came from.
- "Reset all" is sent as a time per kind (`wipe`) and deletes everything up to then in the sheet and on all connected devices. Texts another device has not sent yet survive.
- Syncs at startup, 1.5 seconds after a completed text, otherwise 1 minute after a change, when the app is hidden or shown again, and when the connection is back. A full comparison runs once a day.
- Two windows in one browser no longer overwrite each other (`adoptStore`).
- The timer stops after 30 seconds without a key (`IDLE_MS`), and the time since the last key is taken out. So nothing is sent while nobody is typing.
- A window with a version from before the sync may still be open and keeps saving entries without ids. `giveIds` gives such an entry the same id every time, and `adoptStore` keeps what that window does not know. Random ids here made the first real sync send the badges only (27 Dec 2026).
- Storage: `hebrew-typing-trainer.sync.v1` (connection, secret, unsent changes) and `.device.v1` (device name).
- Tested with simulated devices and a simulated Google Sheet running the real script. Not yet tested with the real Google service.

### Recent texts (December 2026)
- Clock button `#textsBtn` above the original text opens `#textsDlg`: the last 20 texts, newest first. JS module `Texts`, before the settings dialog section. Storage: `hebrew-typing-trainer.texts.v1`.
- Ingo's choices: pasted **and** Auto Suggest texts count together, and the app reopens the last text from its beginning.
- A text counts from its first typed letter. The id is made from the text, so the same text is one entry on all devices, and typing it again moves it up.
- In manual mode the app opens with the newest own text. If the first sync brings a newer one from another device, that one replaces it, as long as nothing was typed or changed. Auto Suggest mode still opens with new words. Choosing a text from the list also switches to its mode.
- Synced as kind `t`, tab "Texts". A removed text stays as `gone: true` until 20 newer texts exist, so that all devices hear of it. The rule is in `Texts.trim` and in `trimTexts` in Code.gs: keep them the same.
- A sheet with the script from before this feature still syncs everything else. `z.txt` is false then, and the sync window links to "Update the script" in the README. After the update the app notices by itself and sends its list.
- Texts of more than about 45,000 characters are not kept (limit of a cell in Google Sheets).

## FILES IN THE PROJECT FOLDER
- `hebrew-typing-trainer.html`: the app, latest version including the hands overlay (this is the file to continue from).
- `hebrew-typing-trainer-HANDOVER_md.docx`: full requirements and decisions up to before the hands overlay (the hands overlay is not in it; see above).
- `handoff.md`: this file.
- `hebrew-typing-trainer.webmanifest`, `hebrew-typing-trainer-icons/`: name and icons for installing the app from Chrome.
- `hebrew-typing-trainer-google-sheet/`: script and setup guide for the sync between devices.
