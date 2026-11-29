import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDeadAirServer } from './dev-server.mjs';
import { runE2EAndPerfSuite } from '../tests/e2e.spec.mjs';

const ROOT = process.cwd();
const results = [];

function runChildAsync(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => resolve({ status: 1, stdout, stderr: `${stderr}\n${err.message}` }));
    child.on('close', (code) => resolve({ status: code ?? 1, stdout, stderr }));
  });
}

function resolveBashPath() {
  const gitBash = 'C:\\Program Files\\Git\\bin\\bash.exe';
  if (process.platform === 'win32' && fs.existsSync(gitBash)) {
    return gitBash;
  }
  return 'bash';
}

function getCommitHash() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

async function main() {
  const cliTarget = process.argv[2] && /^https?:\/\//i.test(process.argv[2]) ? process.argv[2] : '';
  const targetEnvUrl = (process.env.BASE_URL || cliTarget || '').replace(/\/+$/, '');
  const isLocal = !targetEnvUrl;
  let server = null;
  let baseUrl = targetEnvUrl;

  if (isLocal) {
    server = createDeadAirServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }

  let overallFailed = false;

  try {
    // 1. Unit & 10,000-path fuzz tests
    console.log('[1/3] Running unit & 10,000-path fuzz tests...');
    const unitRes = await runChildAsync(process.execPath, ['--test', 'tests/generator.test.mjs']);
    const unitOk = unitRes.status === 0;
    if (!unitOk) overallFailed = true;
    const passCountMatch = unitRes.stdout.match(/# pass (\d+)/);
    results.push({
      area: 'Unit & Fuzz',
      test: 'Normalization, determinism, 5k collision, 10k fuzz, Morse, sinks',
      pass: unitOk,
      details: unitOk ? `${passCountMatch ? passCountMatch[1] : '?'} tests passed` : (unitRes.stderr || unitRes.stdout).slice(0, 200),
    });

    // 2. HTTP status verification via verify-404.sh (with curl fallback if MSYS sandbox blocks bash.exe)
    console.log('[2/3] Verifying HTTP 404/200 routes...');
    const bashExe = resolveBashPath();
    let curlScript = await runChildAsync(bashExe, ['scripts/verify-404.sh', baseUrl]);
    let httpDetails = 'verify-404.sh: all 11 missing (404) & 4 real (200) routes passed';
    if (curlScript.status !== 0 && String(curlScript.stderr || '').includes('NtCreateDirectoryObject')) {
      curlScript = await runChildAsync(process.execPath, ['scripts/verify-404.mjs', baseUrl]);
      httpDetails = 'verify-404.mjs (curl parity in sandbox): 11x 404 & 4x 200 passed';
    }
    const httpOk = curlScript.status === 0;
    if (!httpOk) overallFailed = true;
    results.push({
      area: 'HTTP 404/200',
      test: 'scripts/verify-404.sh across 11 missing + 4 real routes',
      pass: httpOk,
      details: httpOk ? httpDetails : (curlScript.stderr || curlScript.stdout).slice(0, 200),
    });

    // 3. Playwright E2E (Chromium + Firefox + WebKit), Axe, Responsive, Perf & Lighthouse
    console.log('[3/3] Running Playwright multi-browser E2E, Axe, Perf & Lighthouse...');
    try {
      await runE2EAndPerfSuite({ baseUrl, isLocal, results });
    } catch (err) {
      overallFailed = true;
      results.push({
        area: 'E2E / Perf',
        test: 'Suite execution',
        pass: false,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  } finally {
    if (server) server.close();
  }

  // Print clean PASS/FAIL summary table
  const colW = [18, 56, 8, 44];
  const pad = (s, n) => {
    const str = String(s || '');
    return str.length >= n ? `${str.slice(0, n - 1)} ` : str.padEnd(n, ' ');
  };
  const sep = `${'-'.repeat(colW[0])}+${'-'.repeat(colW[1])}+${'-'.repeat(colW[2])}+${'-'.repeat(colW[3])}`;
  console.log('\n' + sep);
  console.log(pad('AREA', colW[0]) + pad('TEST', colW[1]) + pad('RESULT', colW[2]) + pad('DETAILS', colW[3]));
  console.log(sep);
  for (const r of results) {
    console.log(pad(r.area, colW[0]) + pad(r.test, colW[1]) + pad(r.pass ? 'PASS' : 'FAIL', colW[2]) + pad(r.details, colW[3]));
  }
  console.log(sep + '\n');

  // Write TEST-REPORT.md
  const commit = getCommitHash();
  const timestamp = new Date().toISOString();
  const lines = [
    '# DEAD AIR — Automated Test & Audit Report',
    '',
    `- **Date**: ${timestamp}`,
    `- **Commit**: \`${commit}\``,
    `- **Target**: \`${isLocal ? 'local dev-server' : baseUrl}\``,
    '',
    '| Area | Test | Result | Details |',
    '|---|---|---|---|',
    ...results.map((r) => `| ${r.area} | ${r.test} | ${r.pass ? 'PASS' : 'FAIL'} | ${String(r.details || '').replace(/\|/g, '/')} |`),
    '',
  ];
  fs.writeFileSync(path.join(ROOT, 'TEST-REPORT.md'), lines.join('\n'), 'utf8');

  if (overallFailed || results.some((r) => !r.pass)) {
    process.exitCode = 1;
  }
}

if (pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
