import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (path === '/') path = '/index.html';
    const allowed = /^\/(?:index\.html|style\.css|(?:src|assets|fonts)\/[\w.-]+|sounds\/[\w.,-]+\.mp3)$/.test(path);
    const type = types[extname(path)];
    if (!allowed || !type || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404).end();
      return;
    }
    const file = join(root, path);
    const info = await stat(file);
    if (!info.isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': info.size,
      'Cache-Control': /^\/(?:assets|fonts|sounds)\//.test(path) ? 'public, max-age=3600' : 'no-cache',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});
const host = process.env.JUNGLE_HOST || '127.0.0.1';
const port = Number(process.env.JUNGLE_PORT || 4177);
server.listen(port, host, () => console.log(`Jungle Rush · http://${host}:${server.address().port}`));
