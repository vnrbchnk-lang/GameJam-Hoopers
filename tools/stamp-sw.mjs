/**
 * Подставляет версию сборки в service worker: ручной CACHE больше не нужен.
 * Запуск: node tools/stamp-sw.mjs dist
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = process.argv[2] ?? 'dist';
const target = path.join(root, dir, 'sw.js');
if (!fs.existsSync(target)) {
  console.error(`Нет ${path.join(dir, 'sw.js')}`);
  process.exit(1);
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const stamp = `${pkg.version}-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}`;
const source = fs.readFileSync(target, 'utf8');
const assetsDir = path.join(root, dir, 'assets');
const assets = fs.existsSync(assetsDir)
  ? fs.readdirSync(assetsDir)
      .filter((name) => /\.(js|css|woff2|png|svg|webmanifest)$/.test(name))
      .map((name) => `./assets/${name}`)
  : [];
const next = source
  .replaceAll('__CACHE_VERSION__', stamp)
  .replaceAll('__ASSETS__', JSON.stringify(assets));
fs.writeFileSync(target, next);
console.log(`${path.join(dir, 'sw.js')} → cache ${stamp}`);
