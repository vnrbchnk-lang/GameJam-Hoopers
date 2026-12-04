import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'dist', 'index.html');
const dst = path.join(root, 'release', 'omsk-347.html');
if (!fs.existsSync(src)) {
  console.error('Нет dist/index.html. Сначала: npm run build');
  process.exit(1);
}
fs.copyFileSync(src, dst);
const size = (fs.statSync(dst).size / 1024 / 1024).toFixed(2);
console.log(`release/omsk-347.html — ${size} МБ`);
