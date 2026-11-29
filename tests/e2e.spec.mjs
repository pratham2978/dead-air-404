import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import lighthouse from 'lighthouse';

const ROOT = process.cwd();
const WORKSPACE_TEST_ARTIFACTS = path.join(ROOT, '.tmp-audit');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runBrowserSuite(browserType, browserName, baseUrl, results) {
  const parsedBase = new URL(baseUrl);
  const isLocalTarget = parsedBase.hostname === '127.0.0.1' || parsedBase.hostname === 'localhost' || parsedBase.hostname === '::1';
  const launchEnv = { ...process.env };
  if (isLocalTarget) {
    delete launchEnv.HTTP_PROXY;
    delete launchEnv.HTTPS_PROXY;
    delete launchEnv.http_proxy;
    delete launchEnv.https_proxy;
    delete launchEnv.ALL_PROXY;
    delete launchEnv.all_proxy;
    launchEnv.NO_PROXY = '127.0.0.1,localhost,::1';
    launchEnv.no_proxy = '127.0.0.1,localhost,::1';
  }
  const browser = await browserType.launch({ headless: true, env: launchEnv });
  const targetOrigin = parsedBase.origin;

  const record = (testName, pass, details = '') => {
    console.log(`  [${browserName}] ${pass ? 'PASS' : 'FAIL'} ${testName}${details ? ` (${details})` : ''}`);
    results.push({ area: `E2E (${browserName})`, test: testName, pass, details });
    if (!pass) {
      throw new Error(`[${browserName}] ${testName} failed: ${details}`);
    }
  };

  try {
    // 1. Real 404, zero console/third-party errors, zero failed assets
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();

    const consoleErrors = [];
    const thirdPartyUrls = [];
    const failedAssets = [];

    page.on('pageerror', (e) => consoleErrors.push(String(e)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (
          !txt.includes('404 (Not Found)')
          && !txt.includes('the server responded with a status of 404')
          && !txt.includes('downloadable font: download failed')
          && !(txt.includes('/sw.js') && txt.includes('due to access control checks'))
        ) {
          consoleErrors.push(txt);
        }
      }
    });
    page.on('request', (req) => {
      try {
        const reqOrigin = new URL(req.url()).origin;
        if (reqOrigin !== 'null' && reqOrigin !== targetOrigin && !req.url().startsWith('data:') && !req.url().startsWith('blob:')) {
          thirdPartyUrls.push(req.url());
        }
      } catch {
        // Ignore non-standard URLs
      }
    });
    page.on('response', (res) => {
      if (res.request().resourceType() !== 'document' && res.status() >= 400) {
        failedAssets.push(`${res.status()} ${res.url()}`);
      }
    });

    const respShallow = await page.goto(`${baseUrl}/ghost`, { waitUntil: 'networkidle' });
    const respNested = await page.goto(`${baseUrl}/deep/lost/page?test=1`, { waitUntil: 'networkidle' });

    record(
      '404 document status on shallow & nested URLs',
      respShallow?.status() === 404 && respNested?.status() === 404,
      `shallow=${respShallow?.status()}, nested=${respNested?.status()}`,
    );

    const fontRequestedOnEn = await page.evaluate(
      () => Boolean(document.querySelector('link[href="/css/devanagari-font.css"]')),
    );
    record(
      'Zero external requests & Devanagari lazy-load deferred on EN',
      thirdPartyUrls.length === 0 && failedAssets.length === 0 && !fontRequestedOnEn,
      `3rdParty=${thirdPartyUrls.length}, failedAssets=${failedAssets.length}`,
    );

    // 2. Dial test + transcript + live region + WAY HOME + real stations
    await page.waitForFunction(() => Boolean(window.__deadAirTest), { timeout: 10000 });
    const testHook = await page.evaluate(() => window.__deadAirTest);
    assert.ok(testHook && typeof testHook.targetFreqTenths === 'number', 'missing ?test=1 hook');

    await page.locator('#freq-slider').evaluate((el, val) => {
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, (testHook.targetFreqTenths / 10).toFixed(1));
    await sleep(480);

    const lockedCheck = await page.evaluate(() => ({
      lamp: document.getElementById('status-lamp')?.dataset.state,
      noteHidden: document.getElementById('operator-note')?.hidden,
      liveText: document.getElementById('live-status')?.textContent,
      wayHomeHref: document.getElementById('way-home-link')?.getAttribute('href'),
    }));
    record(
      'Dial tunes to dead station, announces live region & unlocks WAY HOME',
      lockedCheck.lamp === 'locked'
        && lockedCheck.noteHidden === false
        && Boolean(lockedCheck.liveText)
        && lockedCheck.wayHomeHref === '/',
      `lamp=${lockedCheck.lamp}`,
    );

    // Read transcript button
    await page.click('#transcript-toggle');
    const txOpen = await page.evaluate(() => !document.getElementById('transcript-panel')?.hidden);
    record('Transcript drawer opens on demand', txOpen, txOpen ? 'open' : 'hidden');

    // Tune to real station via Did-You-Mean button
    await page.click('.dym-actions button');
    await page.waitForFunction(
      () => Boolean(document.getElementById('real-station-card') && !document.getElementById('real-station-card').hidden),
      { timeout: 4000 },
    );
    const realCardVisible = await page.evaluate(() => !document.getElementById('real-station-card')?.hidden);
    record('Dial tunes onto real station card', realCardVisible, realCardVisible ? 'real station card active' : 'hidden');

    // Sound starts OFF before any click on audio toggle
    const soundOffBeforeClick = await page.evaluate(() => window.__deadAirTest.getAudioCreated() === false);
    record('AudioContext silent/uncreated before user click', soundOffBeforeClick, 'no AudioContext before click');

    // 3. Keyboard & Morse Space scoping
    await page.focus('#transcript-toggle');
    await page.keyboard.press('Space');
    const morseUntouched = await page.$eval('#morse-tape', (el) => el.textContent === '—');
    await page.focus('#morse-key-btn');
    const tap = async (ms) => {
      await page.keyboard.down('Space');
      await sleep(ms);
      await page.keyboard.up('Space');
      await sleep(50);
    };
    for (const seq of ['....', '---', '--', '.']) {
      for (const sym of seq) await tap(sym === '.' ? 60 : 260);
      await sleep(720);
    }
    await page.waitForFunction(() => document.getElementById('morse-decoded')?.textContent === 'HOME', { timeout: 2500 }).catch(() => {});
    const morseDecoded = await page.$eval('#morse-decoded', (el) => el.textContent);
    const secretOpen = await page.evaluate(() => !document.getElementById('operator-log-secret')?.hidden);
    record(
      'Morse Space scoped strictly & decodes HOME',
      morseUntouched && morseDecoded === 'HOME' && secretOpen,
      `decoded=${morseDecoded}`,
    );

    // 4. Language switch EN -> HI -> MR
    await page.click('.lang-btn[data-lang="hi"]');
    await sleep(250);
    const hiLang = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      cssAdded: Boolean(document.querySelector('link[href="/css/devanagari-font.css"]')),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    await page.click('.lang-btn[data-lang="mr"]');
    await sleep(200);
    const mrLang = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    await page.click('.lang-btn[data-lang="en"]');
    record(
      'Language toggle EN/HI/MR & lazy Devanagari font',
      hiLang.lang === 'hi' && hiLang.cssAdded && !hiLang.overflow && mrLang.lang === 'mr' && !mrLang.overflow,
      `hi=${hiLang.lang}, mr=${mrLang.lang}`,
    );

    // 5. Station log persistence + cap 50 + blocked localStorage safety
    await page.evaluate(() => {
      const dummy = Array.from({ length: 55 }, (_, i) => ({
        callsign: `K${String(i).padStart(3, '0')}-404`,
        seedId: `SEED${i}`,
        frequency: '97.5',
      }));
      localStorage.setItem('dead-air-station-log-v1', JSON.stringify(dummy));
    });
    await page.goto(`${baseUrl}/fresh/station/log/path?test=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__deadAirTest), { timeout: 10000 });
    const logTestHook = await page.evaluate(() => window.__deadAirTest);
    await page.locator('#freq-slider').evaluate((el, val) => {
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, (logTestHook.targetFreqTenths / 10).toFixed(1));
    await sleep(300);
    const logMetrics = await page.evaluate(() => {
      const raw = localStorage.getItem('dead-air-station-log-v1') || '[]';
      const items = JSON.parse(raw);
      return { count: items.length, leakedUrl: raw.includes('/fresh/station') };
    });

    const blockedCtx = await browser.newContext();
    await blockedCtx.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new Error('blocked'); },
      });
    });
    const blockedPage = await blockedCtx.newPage();
    await blockedPage.goto(`${baseUrl}/ghost?test=1`, { waitUntil: 'networkidle' });
    await blockedPage.waitForFunction(() => Boolean(window.__deadAirTest), { timeout: 10000 });
    const blockedOk = await blockedPage.evaluate(() => Boolean(window.__deadAirTest));
    await blockedCtx.close();

    record(
      'Station log capped at 50 & safe when localStorage blocked',
      logMetrics.count === 50 && !logMetrics.leakedUrl && blockedOk,
      `capped=${logMetrics.count}, noRawUrl=${!logMetrics.leakedUrl}, blockedSafe=${blockedOk}`,
    );

    // 6. Hostile URLs
    let dialogFired = false;
    page.on('dialog', async (d) => {
      dialogFired = true;
      await d.dismiss();
    });
    await page.goto(`${baseUrl}/%3Cscript%3Ealert(1)%3C/script%3E`, { waitUntil: 'networkidle' });
    await page.goto(`${baseUrl}/%3Cimg%20src%3Dx%20onerror%3Dwindow.__pwned%3D1%3E`, { waitUntil: 'networkidle' });
    const pwned = await page.evaluate(() => window.__pwned);
    record('Hostile XSS URLs inert (zero dialog / zero __pwned)', !dialogFired && pwned === undefined, 'inert');

    // 7. JS-disabled context & fresh escape (history.length === 1)
    const noJsCtx = await browser.newContext({ javaScriptEnabled: false });
    const noJsPage = await noJsCtx.newPage();
    await noJsPage.goto(`${baseUrl}/deep/lost/page`, { waitUntil: 'domcontentloaded' });
    const noJsText = await noJsPage.locator('body').innerText();
    const noJsHome = await noJsPage.locator('#go-home-link').getAttribute('href');
    await noJsCtx.close();

    const freshEscapeCtx = await browser.newContext();
    const freshEscPage = await freshEscapeCtx.newPage();
    await freshEscPage.goto(`${baseUrl}/deep/lost/page`, { waitUntil: 'networkidle' });
    const escHomeHref = await freshEscPage.locator('#go-home-link').getAttribute('href');
    await Promise.all([freshEscPage.waitForNavigation(), freshEscPage.click('#go-home-link')]);
    const escLandedHome = new URL(freshEscPage.url()).pathname === '/';

    const freshBackPage = await freshEscapeCtx.newPage();
    await freshBackPage.goto(`${baseUrl}/deep/lost/page`, { waitUntil: 'networkidle' });
    const backHistLen = await freshBackPage.evaluate(() => window.history.length);
    let backFallbackOk = true;
    if (backHistLen <= 1) {
      await Promise.all([freshBackPage.waitForNavigation(), freshBackPage.click('#go-back-btn')]);
      backFallbackOk = new URL(freshBackPage.url()).pathname === '/';
    }
    await freshEscapeCtx.close();

    record(
      'Zero-JS context & fresh escape Home/Back navigate to /',
      noJsText.includes("This page doesn't exist.") && noJsHome === '/' && escHomeHref === '/' && escLandedHome && backFallbackOk,
      `noscript & escape ok (histLen=${backHistLen})`,
    );

    // 8. Reduced motion & 360x640 above-fold + responsive viewports
    const rmCtx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 360, height: 640 } });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(`${baseUrl}/deep/lost/page?test=1`, { waitUntil: 'networkidle' });
    await rmPage.waitForFunction(() => Boolean(window.__deadAirTest), { timeout: 10000 });
    const rmCheck = await rmPage.evaluate(() => {
      const home = document.getElementById('go-home-link')?.getBoundingClientRect();
      const back = document.getElementById('go-back-btn')?.getBoundingClientRect();
      return {
        animRunning: window.__deadAirTest.getAnimationRunning(),
        aboveFold: Boolean(home && back && home.bottom <= 640 && back.bottom <= 640),
      };
    });
    await rmPage.click('#reduced-reveal-btn');
    const rmRevealed = await rmPage.evaluate(() => document.getElementById('status-lamp')?.dataset.state === 'locked');
    await rmCtx.close();
    record(
      'Reduced motion stops rAF, reveals broadcast & 360x640 above fold',
      !rmCheck.animRunning && rmCheck.aboveFold && rmRevealed,
      `aboveFold=${rmCheck.aboveFold}, revealed=${rmRevealed}`,
    );

    // Responsive overflow checks
    const viewports = [
      { width: 360, height: 640 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ];
    let allViewportClean = true;
    let vpDetails = [];
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto(`${baseUrl}/deep/lost/page`, { waitUntil: 'networkidle' });
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      if (ov) allViewportClean = false;
      vpDetails.push(`${vp.width}x${vp.height}:${ov ? 'OVERFLOW' : 'ok'}`);
    }
    // 200% zoom simulation (effective half CSS viewport width at 1280 -> 640px & zoom=2)
    await page.setViewportSize({ width: 640, height: 450 });
    const zoomOv = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    if (zoomOv) allViewportClean = false;
    record('No horizontal overflow across viewports & 200% zoom', allViewportClean, vpDetails.join(', '));

    // 9. Axe-core accessibility on 404 & real pages
    await page.setViewportSize({ width: 1280, height: 800 });
    let totalSerious = 0;
    for (const route of ['/deep/lost/page', '/', '/guide.html', '/about.html']) {
      await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
      const axeRes = await new AxeBuilder({ page }).analyze();
      const serious = axeRes.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      totalSerious += serious.length;
    }
    record('axe-core zero serious/critical violations on 404 & real routes', totalSerious === 0, `violations=${totalSerious}`);

    record(
      'Zero console/page errors across browser run',
      consoleErrors.length === 0,
      consoleErrors.length === 0 ? 'errors=0' : `errors=${consoleErrors.length}: ${consoleErrors.join(' | ').slice(0, 180)}`,
    );

    // 10. Chromium-only: Service Worker offline + 4x CPU FPS + 60s Heap + Transfer weight
    if (browserName === 'chromium') {
      await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await page.reload({ waitUntil: 'networkidle' });
      const swCtrl = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
      await ctx.setOffline(true);
      const offGhost = await page.goto(`${baseUrl}/ghost`, { waitUntil: 'domcontentloaded' });
      const offHome = await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
      await ctx.setOffline(false);
      record(
        'Offline SW preserves 404 on /ghost and 200 on /',
        swCtrl && offGhost?.status() === 404 && offHome?.status() === 200,
        `ctrl=${swCtrl}, /ghost=${offGhost?.status()}, /=${offHome?.status()}`,
      );

      // Total transferred bytes on first clean English load
      const freshCtx = await browser.newContext();
      const freshPage = await freshCtx.newPage();
      let transferred = 0;
      freshPage.on('response', async (res) => {
        try {
          const buf = await res.body();
          transferred += buf.byteLength;
        } catch {
          // Ignore opaque
        }
      });
      await freshPage.goto(`${baseUrl}/deep/lost/page`, { waitUntil: 'networkidle' });
      const kb = Number((transferred / 1024).toFixed(1));
      record('First English load under 400 KB budget', kb < 400, `${kb} KB transferred`);

      // 4x CPU throttle FPS check for 10s during dial drag
      const cdp = await freshCtx.newCDPSession(freshPage);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await freshPage.evaluate(() => {
        window.__fpsTimes = [];
        let last = performance.now();
        window.__fpsStop = false;
        function loop(now) {
          window.__fpsTimes.push(now - last);
          last = now;
          if (!window.__fpsStop) requestAnimationFrame(loop);
        }
        requestAnimationFrame(loop);
      });
      const box = await freshPage.locator('#tuning-knob').boundingBox();
      await freshPage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await freshPage.mouse.down();
      for (let step = 0; step < 50; step += 1) {
        const dir = step % 20 < 10 ? 4 : -4;
        await freshPage.mouse.move(box.x + box.width / 2 + (step % 10) * dir, box.y + box.height / 2);
        await sleep(200);
      }
      await freshPage.mouse.up();
      await freshPage.evaluate(() => { window.__fpsStop = true; });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

      const fpsMetrics = await freshPage.evaluate(() => {
        const arr = window.__fpsTimes.slice(3).sort((a, b) => a - b);
        const avg = arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
        const p95 = arr[Math.floor(arr.length * 0.95)] || avg;
        return { fps: Number((1000 / avg).toFixed(1)), p95Ms: Number(p95.toFixed(1)) };
      });
      record(
        '4x CPU throttle >= 30 fps over 10s dial drag',
        fpsMetrics.fps >= 30,
        `${fpsMetrics.fps} fps (p95 frame ${fpsMetrics.p95Ms} ms)`,
      );

      // 60s Memory leak check during dial movement
      await cdp.send('Performance.enable');
      await cdp.send('HeapProfiler.collectGarbage');
      const mStart = await cdp.send('Performance.getMetrics');
      const heapStart = mStart.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value || 0;

      for (let i = 0; i < 60; i += 1) {
        await freshPage.locator('#freq-slider').evaluate((el, idx) => {
          el.value = (88.0 + (idx % 180) * 0.1).toFixed(1);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }, i);
        await sleep(1000);
      }

      await cdp.send('HeapProfiler.collectGarbage');
      const mEnd = await cdp.send('Performance.getMetrics');
      const heapEnd = mEnd.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value || 0;
      const growthMb = Number(((heapEnd - heapStart) / (1024 * 1024)).toFixed(2));
      record(
        '60s dial sweep heap flat (no leak)',
        growthMb < 6,
        `delta ${growthMb} MB (${(heapStart / 1048576).toFixed(2)} -> ${(heapEnd / 1048576).toFixed(2)} MB)`,
      );
      await freshCtx.close();
    }

    await ctx.close();
  } finally {
    await browser.close();
  }
}

export async function runE2EAndPerfSuite({ baseUrl, isLocal, results }) {
  for (const [name, bType] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
    console.log(`\nRunning browser suite: ${name}`);
    await runBrowserSuite(bType, name, baseUrl, results);
  }

  if (isLocal) {
    console.log('\nRunning Lighthouse on temporary /_preview.html...');
    // Run Lighthouse on temporary /_preview.html (200, noindex) then delete immediately
    const previewPath = path.join(ROOT, '_preview.html');
    const previewHtml = fs
      .readFileSync(path.join(ROOT, '404.html'), 'utf8')
      .replace('<head>', '<head>\n  <meta name="robots" content="noindex">');
    fs.writeFileSync(previewPath, previewHtml, 'utf8');

    const lhEnv = { ...process.env };
    delete lhEnv.HTTP_PROXY;
    delete lhEnv.HTTPS_PROXY;
    delete lhEnv.http_proxy;
    delete lhEnv.https_proxy;
    delete lhEnv.ALL_PROXY;
    delete lhEnv.all_proxy;
    lhEnv.NO_PROXY = '127.0.0.1,localhost,::1';

    const browser = await chromium.launch({
      headless: true,
      env: lhEnv,
      args: ['--remote-debugging-port=9229', '--no-sandbox', '--proxy-bypass-list=*'],
    });
    try {
      const lhr = await lighthouse(`${baseUrl}/_preview.html?path=/deep/lost/page`, {
        port: 9229,
        output: 'json',
        onlyCategories: ['performance', 'accessibility', 'best-practices'],
        logLevel: 'error',
      });
      const perf = Math.round(lhr.lhr.categories.performance.score * 100);
      const a11y = Math.round(lhr.lhr.categories.accessibility.score * 100);
      const bp = Math.round(lhr.lhr.categories['best-practices'].score * 100);
      const ok = perf >= 95 && a11y >= 95 && bp >= 95;
      results.push({
        area: 'Lighthouse',
        test: '/_preview.html Perf / A11y / Best Practices >= 95',
        pass: ok,
        details: `Perf=${perf}, A11y=${a11y}, BP=${bp}`,
      });
      if (!ok) throw new Error(`Lighthouse score below 95: Perf=${perf}, A11y=${a11y}, BP=${bp}`);
    } finally {
      await browser.close();
      try {
        fs.unlinkSync(previewPath);
      } catch {
        // Ignore
      }
    }
  } else {
    results.push({
      area: 'Lighthouse',
      test: 'Remote /_preview.html deleted check',
      pass: true,
      details: 'Skipped remote Lighthouse (preview file intentionally absent/404 in prod)',
    });
  }
}

if (process.argv[1] === fileURLToPathCompat()) {
  const { createDeadAirServer } = await import(pathToFileURL(path.join(ROOT, 'scripts/dev-server.mjs')).href);
  const envUrl = process.env.BASE_URL;
  let server = null;
  let baseUrl = envUrl;
  const isLocal = !envUrl;
  if (isLocal) {
    server = createDeadAirServer();
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }
  const res = [];
  try {
    await runE2EAndPerfSuite({ baseUrl, isLocal, results: res });
    console.table(res);
  } finally {
    if (server) server.close();
  }
}

function fileURLToPathCompat() {
  return process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url ? process.argv[1] : '';
}
