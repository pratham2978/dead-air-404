# DEAD AIR — Automated Test & Audit Report

- **Date**: 2026-11-29T19:27:11.279Z
- **Commit**: `2c1b532`
- **Target**: `https://dead-air-404.netlify.app`

| Area | Test | Result | Details |
|---|---|---|---|
| Unit & Fuzz | Normalization, determinism, 5k collision, 10k fuzz, Morse, sinks | PASS | 13 tests passed |
| HTTP 404/200 | scripts/verify-404.sh across 11 missing + 4 real routes | PASS | verify-404.sh: all 11 missing (404) & 4 real (200) routes passed |
| E2E (chromium) | 404 document status on shallow & nested URLs | PASS | shallow=404, nested=404 |
| E2E (chromium) | Zero external requests & Devanagari lazy-load deferred on EN | PASS | 3rdParty=0, failedAssets=0 |
| E2E (chromium) | Dial tunes to dead station, announces live region & unlocks WAY HOME | PASS | lamp=locked |
| E2E (chromium) | Transcript drawer opens on demand | PASS | open |
| E2E (chromium) | Dial tunes onto real station card | PASS | real station card active |
| E2E (chromium) | AudioContext silent/uncreated before user click | PASS | no AudioContext before click |
| E2E (chromium) | Morse Space scoped strictly & decodes HOME | PASS | decoded=HOME |
| E2E (chromium) | Language toggle EN/HI/MR & lazy Devanagari font | PASS | hi=hi, mr=mr |
| E2E (chromium) | Station log capped at 50 & safe when localStorage blocked | PASS | capped=50, noRawUrl=true, blockedSafe=true |
| E2E (chromium) | Hostile XSS URLs inert (zero dialog / zero __pwned) | PASS | inert |
| E2E (chromium) | Zero-JS context & fresh escape Home/Back navigate to / | PASS | noscript & escape ok (histLen=2) |
| E2E (chromium) | Reduced motion stops rAF, reveals broadcast & 360x640 above fold | PASS | aboveFold=true, revealed=true |
| E2E (chromium) | No horizontal overflow across viewports & 200% zoom | PASS | 360x640:ok, 390x844:ok, 768x1024:ok, 1440x900:ok, 1920x1080:ok |
| E2E (chromium) | axe-core zero serious/critical violations on 404 & real routes | PASS | violations=0 |
| E2E (chromium) | Zero console/page errors across browser run | PASS | errors=0 |
| E2E (chromium) | Offline SW preserves 404 on /ghost and 200 on / | PASS | ctrl=true, /ghost=404, /=200 |
| E2E (chromium) | First English load under 400 KB budget | PASS | 254.6 KB transferred |
| E2E (chromium) | 4x CPU throttle >= 30 fps over 10s dial drag | PASS | 53.1 fps (p95 frame 33.3 ms) |
| E2E (chromium) | 60s dial sweep heap flat (no leak) | PASS | delta 0.12 MB (2.88 -> 3.00 MB) |
| E2E (firefox) | 404 document status on shallow & nested URLs | PASS | shallow=404, nested=404 |
| E2E (firefox) | Zero external requests & Devanagari lazy-load deferred on EN | PASS | 3rdParty=0, failedAssets=0 |
| E2E (firefox) | Dial tunes to dead station, announces live region & unlocks WAY HOME | PASS | lamp=locked |
| E2E (firefox) | Transcript drawer opens on demand | PASS | open |
| E2E (firefox) | Dial tunes onto real station card | PASS | real station card active |
| E2E (firefox) | AudioContext silent/uncreated before user click | PASS | no AudioContext before click |
| E2E (firefox) | Morse Space scoped strictly & decodes HOME | PASS | decoded=HOME |
| E2E (firefox) | Language toggle EN/HI/MR & lazy Devanagari font | PASS | hi=hi, mr=mr |
| E2E (firefox) | Station log capped at 50 & safe when localStorage blocked | PASS | capped=50, noRawUrl=true, blockedSafe=true |
| E2E (firefox) | Hostile XSS URLs inert (zero dialog / zero __pwned) | PASS | inert |
| E2E (firefox) | Zero-JS context & fresh escape Home/Back navigate to / | PASS | noscript & escape ok (histLen=1) |
| E2E (firefox) | Reduced motion stops rAF, reveals broadcast & 360x640 above fold | PASS | aboveFold=true, revealed=true |
| E2E (firefox) | No horizontal overflow across viewports & 200% zoom | PASS | 360x640:ok, 390x844:ok, 768x1024:ok, 1440x900:ok, 1920x1080:ok |
| E2E (firefox) | axe-core zero serious/critical violations on 404 & real routes | PASS | violations=0 |
| E2E (firefox) | Zero console/page errors across browser run | PASS | errors=0 |
| E2E (webkit) | 404 document status on shallow & nested URLs | PASS | shallow=404, nested=404 |
| E2E (webkit) | Zero external requests & Devanagari lazy-load deferred on EN | PASS | 3rdParty=0, failedAssets=0 |
| E2E (webkit) | Dial tunes to dead station, announces live region & unlocks WAY HOME | PASS | lamp=locked |
| E2E (webkit) | Transcript drawer opens on demand | PASS | open |
| E2E (webkit) | Dial tunes onto real station card | PASS | real station card active |
| E2E (webkit) | AudioContext silent/uncreated before user click | PASS | no AudioContext before click |
| E2E (webkit) | Morse Space scoped strictly & decodes HOME | PASS | decoded=HOME |
| E2E (webkit) | Language toggle EN/HI/MR & lazy Devanagari font | PASS | hi=hi, mr=mr |
| E2E (webkit) | Station log capped at 50 & safe when localStorage blocked | PASS | capped=50, noRawUrl=true, blockedSafe=true |
| E2E (webkit) | Hostile XSS URLs inert (zero dialog / zero __pwned) | PASS | inert |
| E2E (webkit) | Zero-JS context & fresh escape Home/Back navigate to / | PASS | noscript & escape ok (histLen=2) |
| E2E (webkit) | Reduced motion stops rAF, reveals broadcast & 360x640 above fold | PASS | aboveFold=true, revealed=true |
| E2E (webkit) | No horizontal overflow across viewports & 200% zoom | PASS | 360x640:ok, 390x844:ok, 768x1024:ok, 1440x900:ok, 1920x1080:ok |
| E2E (webkit) | axe-core zero serious/critical violations on 404 & real routes | PASS | violations=0 |
| E2E (webkit) | Zero console/page errors across browser run | PASS | errors=0 |
| Lighthouse | Remote /_preview.html deleted check | PASS | Skipped remote Lighthouse (preview file intentionally absent/404 in prod) |
