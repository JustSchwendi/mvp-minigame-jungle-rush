import { createServer } from 'node:http';
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { stat, appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';
import { handleApi } from './backend/api.js';
import { localDatabase } from './backend/local.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const dataDirectory = process.env.JUNGLE_DATA_DIR || join(root, '.data');
const db = localDatabase(dataDirectory);
const auditLog = entry => appendFile(join(dataDirectory, 'admin_audit.log'), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
const passwordFile = join(dataDirectory, 'admin-password.txt');
let adminPassword = process.env.JUNGLE_ADMIN_PASSWORD;
if (!adminPassword) {
  try { writeFileSync(passwordFile, randomBytes(24).toString('base64url'), { flag: 'wx', mode: 0o600 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  adminPassword = readFileSync(passwordFile, 'utf8').trim();
}
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.json': 'application/json; charset=utf-8',
};
// Sicherheitsheader für lokale Tests als Spiegel der CF-Pages-_headers-Datei (kein HSTS,
// weil lokal über http; frame-ancestors bleibt auf 'self' begrenzt).
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'SAMEORIGIN',
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(chunk);
        if (chunks.reduce((sum, item) => sum + item.length, 0) > 4096) { res.writeHead(413, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: 'Anfrage zu groß.' })); return; }
      }
      const headers = new Headers(req.headers);
      headers.set('cf-connecting-ip', req.socket.remoteAddress || 'local');
      const response = await handleApi(new Request(url, { method: req.method, headers, ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: Buffer.concat(chunks) }) }), db, adminPassword, auditLog);
      res.writeHead(response.status, { ...SECURITY_HEADERS, ...Object.fromEntries(response.headers) });
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    let path = decodeURIComponent(url.pathname);
    if (path === '/') path = '/index.html';
    const allowed = /^\/(?:index\.html|style\.css|rechtliches\.html|(?:src|assets|fonts)\/[\w.-]+|sounds\/[\w.,-]+\.mp3|locales\/[a-z]{2}\.json)$/.test(path);
    const type = types[extname(path)];
    if (!allowed || !type || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404, SECURITY_HEADERS).end();
      return;
    }
    const file = join(root, path);
    const info = await stat(file);
    if (!info.isFile()) {
      res.writeHead(404, SECURITY_HEADERS).end();
      return;
    }
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': type,
      'Content-Length': info.size,
      'Cache-Control': /^\/(?:assets|fonts|sounds)\//.test(path) ? 'public, max-age=3600' : 'no-cache',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(404, SECURITY_HEADERS).end();
  }
});
const host = process.env.JUNGLE_HOST || '127.0.0.1';
const port = Number(process.env.JUNGLE_PORT || 4177);
server.listen(port, host, () => console.log(`Jungle Rush · http://${host}:${server.address().port}`));
