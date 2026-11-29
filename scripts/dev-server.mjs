import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const BLOCKED_PREFIXES = ['/scripts', '/tests', '/.git', '/node_modules'];
const BLOCKED_FILES = new Set([
  '/netlify.toml',
  '/wrangler.jsonc',
  '/.gitignore',
  '/.assetsignore',
  '/AI-LOG.md',
  '/README.md',
  '/TEST-REPORT.md',
  '/package.json',
  '/package-lock.json',
]);

function resolveStaticPath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }

  const normalized = decoded.replace(/\\/g, '/');
  if (normalized.includes('\0') || normalized.includes('..')) {
    return null;
  }

  if (BLOCKED_FILES.has(normalized)) return null;
  for (const prefix of BLOCKED_PREFIXES) {
    if (normalized === prefix || normalized.startsWith(`${prefix}/`)) {
      return null;
    }
  }

  const rel = normalized === '/' ? 'index.html' : normalized.replace(/^\/+/, '');
  if (!rel) return path.join(ROOT, 'index.html');

  const candidate = path.resolve(ROOT, rel);
  if (!candidate.startsWith(ROOT)) return null;

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }

  // Match auto-trailing-slash directory index if present
  const indexCandidate = path.join(candidate, 'index.html');
  if (fs.existsSync(indexCandidate) && fs.statSync(indexCandidate).isFile()) {
    return indexCandidate;
  }

  return null;
}

export function createDeadAirServer() {
  return http.createServer((req, res) => {
    const method = req.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('#')[0].split('?')[0] || '/';
    const filePath = resolveStaticPath(pathname);

    if (filePath) {
      const ext = path.extname(filePath).toLowerCase();
      const headers = {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      };
      if (pathname === '/sw.js') {
        headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
      }
      const body = fs.readFileSync(filePath);
      headers['Content-Length'] = Buffer.byteLength(body);
      res.writeHead(200, headers);
      res.end(method === 'HEAD' ? undefined : body);
      return;
    }

    const notFoundPath = path.join(ROOT, '404.html');
    const body = fs.existsSync(notFoundPath)
      ? fs.readFileSync(notFoundPath)
      : Buffer.from('404 Not Found');

    res.writeHead(404, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    });
    res.end(method === 'HEAD' ? undefined : body);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const portArgIndex = process.argv.indexOf('--port');
  const port = portArgIndex !== -1
    ? Number(process.argv[portArgIndex + 1])
    : Number(process.env.PORT || 4040);

  const server = createDeadAirServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`DEAD AIR local server listening on http://127.0.0.1:${port}`);
  });
}
