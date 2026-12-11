import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const version = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version;
const port = Number(process.env.FLOW_PORT || 4173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Port local invalide');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const security = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://api.open-meteo.com https://*.supabase.co wss://*.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};
createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method ?? '')) {
      res.writeHead(405, security);
      res.end();
      return;
    }
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
    if (path === '/__flow_health') {
      res.writeHead(200, { 'Content-Type': 'application/json', ...security });
      res.end(JSON.stringify({ app: 'maribor-flow', version }));
      return;
    }
    const target = resolve(root, '.' + (path === '/' ? '/index.html' : path));
    if (
      !target.startsWith(root + sep) ||
      path.includes('\\') ||
      path.includes('\0') ||
      path === '/_headers'
    ) {
      res.writeHead(404, security);
      res.end();
      return;
    }
    if (!(await stat(target)).isFile()) throw new Error();
    const data = await readFile(target);
    res.writeHead(200, {
      'Content-Type': types[extname(target)] ?? 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      ...security,
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404, security);
    res.end('Page introuvable');
  }
}).listen(port, '127.0.0.1', () => console.log(`Maribor Flow disponible : http://127.0.0.1:${port}`));
