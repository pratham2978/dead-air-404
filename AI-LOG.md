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






