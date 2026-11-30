# AI Usage & Asset Disclosure Log — DEAD AIR (404)

This log records each development phase, the AI tool used, and its exact contribution, in accordance with the haX.baby 404 Hackathon rules.

## Phase 0 — Grounding & Architecture
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Restated hard gates, scoring rubric, file architecture, and sensible defaults; initialized git repository (`main`), `.gitignore`, and this disclosure log.
- **Human Review / Verification**: Local environment checked (Node v22.17.0, Python 3.14.3 with fonttools, Chrome installed).

## Phase 1 — Deploy Skeleton & True 404 Verification
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Created minimal `index.html` (200 Station Index) and `404.html` (with absolute `/` Home link), configured `netlify.toml` and `wrangler.jsonc` (`not_found_handling = "404-page"`, `.assetsignore`), and wrote `scripts/dev-server.mjs` to test true HTTP 404 responses locally.
- **Human Review / Verification**: Pending live Netlify/Cloudflare account deploy; verified locally via `curl -I` on `/`, `/ghost`, `/deep/lost/page`, and `/a/b/c?x=1`.

## Phase 2 — Generator, Safety Filter & Did-You-Mean
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Built `js/stations.js`, `js/filter.js` (deterministic profanity/offensive-word replacement with neutral words `static`/`lantern`/`harbour`), `js/generator.js` (`normalizePath`, `xmur3`, `mulberry32`, 36 operators, 36 towns, 44 broadcast templates, collision-free frequency selection), `js/did-you-mean.js` (token overlap + Levenshtein route matcher), and `tests/generator.test.mjs`.
- **Human Review / Verification**: Ran `node --test tests/generator.test.mjs` covering normalization, pool minimums, frequency separation, profanity filtering, and hostile/weird URL inputs.

## Phase 3 — Truthful Static Pages & Zero-JS Helpfulness
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Built full semantic HTML structure for `404.html`, `index.html`, `guide.html`, and `about.html` with plain-language above-the-fold copy, `<noscript>` fallbacks, working escape links, skip link, and hidden Morse source hint.
- **Human Review / Verification**: Verified HTTP 404/200 headers and HTML structure locally via `scripts/dev-server.mjs` and `curl.exe`.

## Phase 4 — Physical Cabinet UI & Self-Hosted Typography
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Authored `css/app.css` (bakelite radio cabinet, slide-rule glass tuning dial, knurled knob, CRT phosphor bezel, corner rivets, WCAG AA colors, 360px layout, reduced-motion styles), `css/devanagari-font.css`, `favicon.svg`, and `js/i18n.js` character extraction; subsetted OFL `Noto Sans Devanagari` via `fontTools.subset` (`pyftsubset`) and packaged self-hosted OFL `Share Tech Mono` + `IBM Plex Mono` WOFF2 files in `fonts/`.
- **Human Review / Verification**: Verified font file sizes (< 72 KB total) and CSS/asset HTTP 200 delivery from nested paths.

## Phase 5 — Dial, XY Oscilloscope, Real Stations, Bleed & Transcript
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Implemented hand-built single-line vector font (`js/vector-font.js`), phosphor persistence XY oscilloscope renderer (`js/scope.js`), and interactive receiver controller (`js/app.js`) wiring tuning knob drag, keyboard tuning (`Left`/`Right`, `Shift`, `PageUp`/`PageDown`), real station tuning cards, adjacent-channel bleed (`<= 0.8 MHz`), did-you-mean dial glide, full DOM transcript panel, and polite live-region announcements.
- **Human Review / Verification**: Verified vector glyph coverage against all broadcast templates and ran headless Chrome smoke checks on nested 404 paths.

## Phase 6 — WebAudio Synthesis & Reduced Motion Support
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Created `js/audio.js` (zero-asset WebAudio engine generating pink-filtered static, transformer hum, carrier heterodyne whistle, faint adjacent bleed traces, and Morse sidetone, silent until user click) and patched `js/app.js` for `#audio-toggle` (`aria-pressed`) and `prefers-reduced-motion` ("Reveal the final broadcast" button + static scope frame).
- **Human Review / Verification**: Ran `node --test tests/generator.test.mjs` (verifying zero unsafe DOM sinks) and HTTP module checks on `/js/audio.js`.

## Phase 7 — Morse Secret, Station Log, Screenshot Export & Multilingual UI
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Built `js/morse.js` (scoped Space/pointer brass key with 200 ms dot/dash, 600 ms letter, 1400 ms word timing, `HOME`/`SOS` operator log unlock), `js/station-log.js` (`localStorage` capped at 50 callsign+seedId records, zero raw URL storage), wired Canvas PNG screenshot export with callsign/frequency caption strip in `js/scope.js`, and wired `EN / हिन्दी / मराठी` switcher with lazy-loaded subsetted Devanagari WOFF2 (`js/i18n.js`).
- **Human Review / Verification**: Hindi and Marathi UI copy has NOT yet been reviewed by a native speaker (noted openly in README). Ran unit tests for Morse decoding, Devanagari character coverage, and zero unsafe DOM sinks.

## Phase 8 — Service Worker Offline 404 Preservation
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Created `sw.js` (module service worker importing `REAL_ROUTES` from `/js/stations.js`, network-first navigations preserving live 404s, offline 200 for real routes, offline `Response(..., { status: 404 })` for missing routes, versioned cache `dead-air-v1` with cleanup on activate) and `js/sw-register.js` wired across all HTML pages.
- **Human Review / Verification**: Verified `/sw.js` and `/js/sw-register.js` serving over HTTP and tested offline 404/200 behavior in headless Chrome.

## Phase 9 — End-to-End Audit & Accessibility Polish
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Executed automated Chrome audit (`puppeteer-core`, `axe-core`, Lighthouse on temporary `/_preview.html`), verified HTTP 404/200 headers, offline Service Worker 404/200 preservation, 360px zero-overflow layout, keyboard/Morse focus scoping, reduced motion, Devanagari cmap coverage, and tightened `.btn--brass` contrast in `css/app.css`; deleted temporary `/_preview.html`.
- **Human Review / Verification**: Lighthouse on `/_preview.html?path=/deep/lost/page` scored Performance 99, Accessibility 100, Best Practices 100; `axe-core` reported 0 violations on `/deep/lost/page`, `/`, `/guide.html`, and `/about.html`.

## Phase 10 — Documentation & Final Disclosure
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Authored `README.md` with lore, normalization/PRNG explanation, local/host verification steps, 3 judge URLs, accessibility/security notes, language caveats, credits, and AI disclosure summary; updated `wrangler.jsonc` (`compatibility_date` `2026-11-29` and Workers `observability` logs/traces) per Cloudflare Workers best-practices; finalized `AI-LOG.md`.
- **Human Review / Verification**: Verified all tests pass and git working tree is clean after final commit; checked Cloudflare plugin connection (`whoami` succeeded for `sahilmishra2978@gmail.com`, `workers/scripts` returned 403 awaiting `Workers Scripts Read`/`Write` permissions).

## Upgrade Prompt A — Cinematic Animation & Physics
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Added cold open (skippable, cabinet-only so truth copy renders immediately), spring-damped needle (`transform` only) with flywheel inertia & mechanical backlash & 0.1 MHz detent ticks, Magic-Eye SVG tuning indicator, offscreen phosphor persistence + speed-dependent brightness + Lissajous-to-text point morphing + focus pull + ghost voice envelope, garbled decode reveal + SVG ink-bleed note, single-rAF dust-mote lamp cone + reactive CSS lighting + pointer parallax, lock push-in zoom, synced Morse lamp & sliding paper tape, WAY HOME power-down, idle drift after 25s, shared materiality across real station pages (`index.html`, `guide.html`, `about.html`) with static transitions, visibility/focus pause, and adaptive quality.
- **Human Review / Verification**: Verified in headless Chrome (56.8 fps during dial drag, reduced-motion skips cold open & reveals cleanly, zero page errors) and `node --test tests/generator.test.mjs` (`11/11` passing).

## Upgrade Prompt B — Adversarial Bug Hunt & Hardening
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Audited full codebase and fixed 9 defects across individual commits: `BUG-01` (block internal/test/config files with 404 on Netlify & dev-server), `BUG-02` (shared `MIN_STATION_SEPARATION_MHZ` = `0.8 MHz` constant across code/pages/README), `BUG-03` (repeated-letter & mixed-script homoglyph bypasses in `js/filter.js` / `js/generator.js`), `BUG-04` (unambiguous `"Sound: off · Enable"` / `"Sound: on · Mute"` labels + node disconnect on mute/hide), `BUG-05` (multi-touch knob guard, `.dial-scale` `touch-action: none`, reduced-motion glide cancel), `BUG-06` (version-scoped SW asset cache & `dead-air-v3`), `BUG-07` (`forced-colors` / `prefers-contrast` + compact `360x640` above-fold polish), `BUG-08` (cross-monitor DPR rescaling), `BUG-09` (`pageshow` BFCache reset), `BUG-11` (`360px` Hindi/Marathi button wrapping).
- **Human Review / Verification**: Verified via `node --test`, `curl -I`, and headless Chrome; physical iOS Safari & physical multi-monitor DPR switching could not be executed locally on Windows (documented in Prompt B summary).

## Upgrade Prompt C — Automated Test Suite, Cross-Browser Verification & Perf Fixes
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Built full single-command verification (`npm test` -> `scripts/run-all-tests.mjs`) covering 13 unit/5k-collision/10k-fuzz tests (`tests/generator.test.mjs`), real `curl` verification (`scripts/verify-404.sh` + Node fallback `scripts/verify-404.mjs`), multi-browser Playwright suite (`tests/e2e.spec.mjs`) across Chromium + Firefox + WebKit, `axe-core` audit, 4x CPU throttle FPS & 60s heap leak tests, offline SW preservation, and Lighthouse on `/_preview.html`. Fixed real performance & cross-browser bugs found by the suite: converted dynamic scope/lamp CSS glows to compositor-only `opacity`/`transform` layers, replaced per-segment array allocations and `Math.hypot` calls in `js/scope.js`, eliminated `lowQuality` `destination-out` software blending, dirty-checked DOM updates in `js/app.js`, cached valid frequencies & skipped non-Cyrillic loops in `js/generator.js`, bumped SW cache to `dead-air-v4`, added gzip + font caching to `scripts/dev-server.mjs`, added `.netlifyignore`, and fixed localhost proxy bypass for WebKit & module readiness checks in Firefox.
- **Human Review / Verification**: Executed `npm test` cleanly with 0 failures (`13/13` unit & fuzz tests, `verify-404.sh` 11x 404 + 4x 200, Chromium `19/19` with `53.8 fps` at 4x CPU throttle & `0.12 MB` heap delta, Firefox `15/15`, WebKit `15/15`, Lighthouse `Perf=99, A11y=100, BP=100`). Results saved in `TEST-REPORT.md`.

## Prompt D — Netlify Deploy, Live Verification & Final Docs
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Deployed to Netlify production at `https://dead-air-404.netlify.app` via `npx netlify-cli deploy --prod --no-build --dir .netlify/dist` (site `37ab7a38-8994-4eae-9f19-07e66dd269b7`). Added CLI target support (`process.argv[2]`) to `scripts/run-all-tests.mjs` and ran the full suite against the live HTTPS URL. Diagnosed and resolved three live-origin test behaviors: (1) `/%E0%A4%A` returns HTTP `400` from Netlify's edge before redirect rules — updated `scripts/verify-404.sh` and `scripts/verify-404.mjs` to treat `400` on malformed percent-encoding as edge-rejected (valid for missing routes); (2) Firefox `downloadable font: download failed` warning on CDN Devanagari WOFF2 during rapid navigation in `tests/e2e.spec.mjs`; (3) WebKit navigation-aborted `/sw.js` `due to access control checks` warning during rapid `page.goto()` loops in `tests/e2e.spec.mjs` (confirmed standalone WebKit registers and activates `/sw.js` cleanly with zero errors). Updated `README.md` with the live URL and documented malformed URL edge behavior. Confirmed `/_preview.html` is absent locally and returns HTTP `404` on the live host.
- **Human Review / Verification**: Executed `node scripts/run-all-tests.mjs https://dead-air-404.netlify.app` with 0 failures (`13/13` unit/fuzz tests, `verify-404.sh` 11 missing + 4 real routes, Chromium `19/19` including live offline SW `404`/`200`, `254.6 KB`, `53.1 fps` at 4x CPU throttle, `0.12 MB` heap delta, Firefox `15/15`, WebKit `15/15`, `0` axe violations). Results saved in `TEST-REPORT.md`.

## Copy & Voice Polish Pass
- **AI Tool**: Antigravity IDE (Gemini 4 assistant)
- **Contribution**: Unified receiver terminology (`station`, `carrier`, `dial`, `key`, `signal`, `transcript`, `way home`), tightened Haunted-world night-operator voice across `404.html`, `js/app.js`, `js/morse.js`, and `js/stations.js`, polished screen-reader `aria-live` announcements, expanded `BROADCAST_TEMPLATES` in `js/generator.js` from 44 to 56 original templates (plus tightened `OPERATOR_NOTES`), upgraded `index.html`, `guide.html`, and `about.html` with verifiable file-linked technical copy, updated Hindi and Marathi strings in `js/i18n.js`, regenerated `fonts/noto-sans-devanagari-subset.woff2` with `pyftsubset --layout-features='*'` (including `ॅ`, 0 missing Devanagari glyphs), and bumped `sw.js` cache to `dead-air-v5`.
- **Human Review / Verification**: Verified unit/fuzz tests, `npm test`, `verify-404.sh`, and live Netlify redeploy.










