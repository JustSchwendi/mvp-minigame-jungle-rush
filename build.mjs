import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
const root = dirname(fileURLToPath(import.meta.url));
const out = resolve(root, 'dist');
if (out !== join(root, 'dist') || dirname(out) !== root) throw new Error('Ungültiger Build-Ordner.');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const name of ['index.html', 'style.css', 'rechtliches.html', 'src', 'assets', 'fonts', 'sounds', 'locales', '_headers']) {
  await cp(join(root, name), join(out, name), { recursive: true, force: true });
}
await writeFile(join(out, '_routes.json'), JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }, null, 2));
