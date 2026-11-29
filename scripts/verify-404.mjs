import { execFileSync } from 'node:child_process';

const baseUrl = (process.argv[2] || '').replace(/\/+$/, '');
if (!baseUrl) {
  console.error('Usage: node scripts/verify-404.mjs <BASE_URL>');
  process.exit(2);
}

const longPath = `/${'a'.repeat(2000)}`;
const missingPaths = [
  '/ghost',
  '/deep/lost/page',
  '/a/b/c?x=1',
  '/Ghost/',
  '/file.js',
  '/a.b.c',
  '/%E0%A4%A',
  '/%3Cscript%3E',
  longPath,
  '/robots.txt',
  '/sw.js-typo',
];
const realPaths = ['/', '/index.html', '/guide.html', '/about.html'];

const curlExe = process.platform === 'win32' ? 'curl.exe' : 'curl';
const isLocal = baseUrl.startsWith('http://127.0.0.1') || baseUrl.startsWith('http://localhost');

function probe(pathStr, expected) {
  const args = ['-sS', '-g', '--path-as-is'];
  if (isLocal) args.push('--noproxy', '*');
  args.push('-w', '\n__CODE__:%{http_code}', `${baseUrl}${pathStr}`);
  const out = execFileSync(curlExe, args, { encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 });
  const markerIdx = out.lastIndexOf('\n__CODE__:');
  const body = markerIdx >= 0 ? out.slice(0, markerIdx) : out;
  const code = markerIdx >= 0 ? out.slice(markerIdx + 10).trim() : '000';
  const bodyOk = expected === '404'
    ? (body.includes('href="/"') && body.includes("This page doesn't exist."))
    : true;
  // Accept 400 as valid for 404-expected routes (edge rejects malformed URLs before redirects)
  const statusOk = code === expected || (expected === '404' && code === '400');
  return { code, ok: statusOk && (code === '400' || bodyOk), bodyOk };
}

let failures = 0;
for (const p of missingPaths) {
  const res = probe(p, '404');
  if (!res.ok) failures += 1;
}
for (const p of realPaths) {
  const res = probe(p, '200');
  if (!res.ok) failures += 1;
}

if (failures > 0) {
  console.error(`HTTP check failed (${failures} failures)`);
  process.exit(1);
}
console.log(`All ${missingPaths.length} 404 + ${realPaths.length} 200 curl checks passed.`);
