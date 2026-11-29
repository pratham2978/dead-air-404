# DEAD AIR — 404 ("The Last Transmission")

A custom HTTP 404 radio transceiver experience built for the haX.baby **404 Hackathon** (Haunted world).

> **Live**: [https://dead-air-404.netlify.app](https://dead-air-404.netlify.app)

## Concept & Lore

Long after the valley relays shut down for winter, the night operator never stopped transmitting the way home. On this band, every missing URL corresponds to the last FM frequency of a quiet station waiting between active channels (`87.6`–`107.9 MHz`). Working routes sit at fixed frequencies (`88.1`, `94.5`, `101.3 MHz`), while missing paths surface out of the static on an XY phosphor oscilloscope. When you find a quiet broadcast—or anytime you feel lost—tap **HOME** (`.... --- -- .`) on the brass Morse key to answer him, and his glowing **WAY HOME** signal guides you safely back to `88.1 MHz` (`/`).

---

## Three Hand-Picked Judge URLs

Try these unlisted routes (all return genuine HTTP `404` while resolving to deterministic ghost stations):

1. **`/deep/lost/page`** → `KHAL-404` · `97.5 MHz` · `ALDER HOLLOW, OR` (`2004`)
   *Reel-to-reel loop missing-harbor broadcast weaving `"DEEP"` into a gentle coastal warning.*
2. **`/midnight/lantern/pier`** → `WAQR-404` · `105.1 MHz` · `STILLWATER BASIN, WY` (`1987`)
   *Five-line night-duty transmission from Operator Halvorsen inviting listeners to key `HOME`.*
3. **`/lighthouse/fog/signal`** → `KAYN-404` · `99.1 MHz` · `RYEGRASS VALLEY, SD` (`1996`)
   *Shortwave skip from Ryegrass Valley pointing travelers gently back toward shore.*

*(Equivalence check: `/Ghost`, `/ghost/`, and `/ghost?x=1` normalize to `/ghost` and produce the exact same station.)*

---

## How Per-URL Stations Are Normalized & Generated

In [`js/generator.js`](js/generator.js) and [`js/filter.js`](js/filter.js):

1. **Normalization**: Strips `?query` and `#hash`, runs `decodeURIComponent` inside `try/catch` (falling back to the raw string on malformed `%` sequences), applies Unicode `NFKC`, folds to lowercase, strips combining diacritics and control characters, collapses repeated slashes, and trims trailing slashes.
2. **Segment Extraction**: Extracts up to 6 segments, max 24 characters each, keeping strictly ASCII `[a-z0-9]`. If nothing usable remains (e.g. `/👻/📻` or `/...`), hashing falls back to the raw input string while using `"static"` as the display word so distinct weird URLs still generate distinct stations.
3. **Deterministic PRNG**: Hashes the normalized key with `xmur3` into a 32-bit seed and steps `mulberry32` to select:
   - **Callsign** (`KXXX-404` / `WXXX-404`)
   - **Frequency** (`87.6`–`107.9 MHz`), chosen strictly from channels with at least `0.8 MHz` minimum clearance (`MIN_STATION_SEPARATION_TENTHS = 8`) from every real station in [`js/stations.js`](js/stations.js)
   - **Year silent** (`1968`–`2004`), **Night operator** (36 original names), **Town** (36 original towns), **Broadcast** (44 original 3–5 line templates), and **Closing operator note** (16 notes in recording ink).

---

## Tech Stack

- **Zero frameworks, zero bundlers, zero external runtime dependencies or CDNs**
- Vanilla HTML5, CSS3, ES Modules (`/js/*.js`)
- Hand-built single-line polyline vector font rendered on Canvas 2D (`js/vector-font.js`, `js/scope.js`)
- WebAudio API procedural synthesizer (`js/audio.js` — pink-filtered static, 60/120 Hz transformer hum, carrier heterodyne whistle, adjacent-channel bleed trace, Morse sidetone; zero audio files)

---

## How to Verify (Local & Deployed)

Start the local static server (mirrors Cloudflare/Netlify `404-page` behavior with real HTTP status codes):

```bash
node scripts/dev-server.mjs --port 4040
```

Run the full automated test & audit suite (unit/fuzz tests, HTTP `404`/`200` verification, Playwright Chromium + Firefox + WebKit E2E, `axe-core`, 4x CPU throttle FPS, 60s heap check, and Lighthouse on temporary `/_preview.html`):

```bash
npm test
```

Run the exact same suite and `curl` route check against a deployed `https://HOST` URL:

```bash
bash scripts/verify-404.sh https://HOST
BASE_URL=https://HOST npm test
```

Or verify HTTP headers directly with `curl`:

```bash
curl -I http://127.0.0.1:4040/
curl -I http://127.0.0.1:4040/ghost
curl -I http://127.0.0.1:4040/deep/lost/page
curl -I "http://127.0.0.1:4040/a/b/c?x=1"
```

Expected statuses: `200 OK` on `/`, `/guide.html`, and `/about.html`; `404 Not Found` on `/ghost`, `/deep/lost/page`, and `/a/b/c?x=1`. See [`TEST-REPORT.md`](TEST-REPORT.md) for the recorded run table and commit hash.

---

## Hosting Configuration (True HTTP 404)

Both Netlify and Cloudflare Workers static assets configurations are included (with **no** SPA `/* /index.html 200` catch-all):

- **Cloudflare Workers (`wrangler.jsonc`)**: `"not_found_handling": "404-page"` with `"directory": "."` and `.assetsignore` excluding dev/test files (`tests/`, `scripts/`, `README.md`, `AI-LOG.md`). Deploy with `npx wrangler deploy`.
- **Netlify (`netlify.toml`)**: `publish = "."` with `[[redirects]]` `from = "/*"`, `to = "/404.html"`, `status = 404`. Deploy with `npx netlify deploy --prod`.

All stylesheet, script, font, and route URLs are root-absolute (`/css/app.css`, `/js/app.js`, `/`) so nested 404 paths like `/deep/lost/page` load assets reliably.

---

## Accessibility Notes

- **Above-the-fold zero-JS fallback**: Plain explanation (`"This page doesn't exist. The address you typed leads nowhere."`) with working `<a href="/">Go home</a>` and `<noscript>` links to all real stations (`/`, `/guide.html`, `/about.html`). `Go back` falls back to `/` when `history.length <= 1`.
- **Keyboard tuning**: Accessible `<input type="range">` with dynamic `aria-valuetext`, `Left`/`Right` (`Shift` = `0.1 MHz` fine, default `0.2 MHz`), `PageUp`/`PageDown` (`1.0 MHz` coarse), plus `44px+` step buttons.
- **Screen-reader transcript**: Full broadcast text, callsign, town, year, operator, and final note live in the DOM (`Read the transcript` toggle) and announce via a throttled `aria-live="polite"` region once tuned.
- **`prefers-reduced-motion: reduce`**: Disables needle nudge, CRT animation, and drift; shows a **Reveal the final broadcast** button that locks immediately and renders a crisp static scope frame.
- **Contrast & Layout**: WCAG AA contrast across all pairs (including `#ff5c61` recording ink on `#12090c` / `#1b0f13` at `> 6.1:1`), visible `#9dff7a` focus rings, zero horizontal overflow down to `360px`.

---

## Security Notes

- **No unsafe HTML sinks**: Client code strictly uses `textContent` and `document.createElement` (verified by unit test; zero `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `eval`).
- **Raw path never echoed**: The raw URL path is never displayed unfiltered anywhere in the UI or stored in `localStorage`.
- **Profanity / offensive-word filter**: Sanitized URL segments pass through `js/filter.js` (including common leetspeak variants) before entering templates or display; filtered terms are replaced deterministically from `["static", "lantern", "harbour"]`.
- **Hostile path test coverage**: `tests/generator.test.mjs` verifies `/<script>alert(1)</script>`, `/%3Cimg%20onerror%3Dalert(1)%3E`, `/"onmouseover="...`, 15 KB paths, malformed `%ZZ`, `/../../../etc/passwd`, null bytes, emoji, and RTL bidi controls.

---

## Side Quests Implemented (Tier 2 & Tier 3)

- **Brass Morse Key (`js/morse.js`)**: Pointer/touch `KEY` button plus `Space` key scoped strictly to when the `KEY` button or Morse panel has focus (`< 200 ms` dot, `>= 200 ms` dash, `600 ms` letter gap, `1400 ms` word gap). Sending `HOME` or `SOS` unlocks the hidden Night Operator Log.
- **Log of Lost Stations (`js/station-log.js`)**: Stores up to 50 found `{ callsign, seedId, frequency }` records in `localStorage` inside `try/catch` (never raw URLs).
- **Screenshot Export (`js/scope.js`)**: Exports the phosphor scope canvas with a callsign/frequency footer caption via `canvas.toBlob(..., 'image/png')`.
- **Three-Language UI (`js/i18n.js`)**: `EN / हिन्दी / मराठी` toggle persisted in `localStorage`, setting `<html lang>` and lazy-loading `/css/devanagari-font.css` (`fonts/noto-sans-devanagari-subset.woff2`) only when Hindi or Marathi is selected.
- **Service Worker (`sw.js`)**: Network-first navigation preserving real server `404`s; offline fallback serves cached `200` for `REAL_ROUTES` (`/`, `/index.html`, `/guide.html`, `/about.html`) and constructs a true `404` `Response` from cached `/404.html` for all other routes (`dead-air-v3` cache).

---

## Language Caveat

- **Broadcasts stay English-only**: Per design, radio callsigns, operator towns, broadcast transmissions, and the hand-drawn XY oscilloscope polyline font remain English/Latin-only across all language modes.
- **Native-speaker review status**: **Hindi (`हिन्दी`) and Marathi (`मराठी`) UI translations have NOT yet been reviewed by a native speaker** and should be checked before final distribution if native fluency is required.

---

## AI Usage Disclosure

Full phase-by-phase breakdown is recorded in [`AI-LOG.md`](AI-LOG.md):

- **Antigravity IDE (Gemini 4 assistant)**: Assisted across Phases 0–10 with repository scaffolding, `netlify.toml`/`wrangler.jsonc` 404 configs, deterministic generator/filter/did-you-mean modules, semantic HTML/CSS cabinet styling, hand-built vector glyph coordinates, Canvas 2D oscilloscope rendering, WebAudio synthesis, Morse decoder, `localStorage` station log, `EN/hi/mr` translations and Devanagari font subset extraction, Service Worker offline 404 logic, Node/Chrome/axe/Lighthouse verification scripts, and documentation.
- **Verification**: All code, HTTP 404 headers, unit tests, hostile-path checks, `axe-core`, Lighthouse, and offline Service Worker behavior were verified locally after edits.

---

## Credits

- **Fonts (SIL Open Font License 1.1, self-hosted via Fontsource packages)**:
  - `Share Tech Mono` (Latin 400 WOFF2)
  - `IBM Plex Mono` (Latin 400 & 600 WOFF2)
  - `Noto Sans Devanagari` (subsetted to exact UI characters with `fontTools.subset` / `pyftsubset`, `--layout-features='*'`)
- **Audio & Visuals**: 100% procedural WebAudio synthesis, CSS/SVG cabinet textures, and custom single-line vector glyphs created in-repo.
- **Local Audit Dev Tools (devDependencies only — excluded from deploy via `.assetsignore` & `netlify.toml`)**: Node test runner (`node:test`), `playwright` (Chromium, Firefox, WebKit), `@axe-core/playwright`, and `lighthouse`.

---

## Known Limitations

- **Lighthouse & HTTP 404**: Lighthouse declines/fails audits on `4xx` responses (and flags non-200 status in SEO). Performance (`99`), Accessibility (`100`), and Best Practices (`100`) were measured on a temporary identical `200`-status `/_preview.html?path=/deep/lost/page` copy (deleted before final commit), while `axe-core` (`0` violations) and functional checks ran directly on the true `404` routes.
- **Malformed percent-encoding**: URLs with broken `%` sequences (e.g. `/%E0%A4%A`) may return HTTP `400` from the CDN edge before reaching redirect rules. This is expected CDN behavior and does not expose a `200`.
