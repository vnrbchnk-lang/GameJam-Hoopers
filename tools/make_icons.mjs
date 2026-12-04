#!/usr/bin/env node
/**
 * Иконки PWA из одного SVG. Никаких сторонних ассетов: всё рисуется из кода.
 * Запуск: node tools/make_icons.mjs
 */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const icons = path.join(root, 'public', 'icons');
const source = fs.readFileSync(path.join(icons, 'icon.svg'), 'utf8');
fs.mkdirSync(icons, { recursive: true });

const maskable = source
  .replace(
    '<rect width="512" height="512" rx="104" fill="#0b1119"/>',
    '<rect width="512" height="512" fill="#0b1119"/>',
  )
  .replace(
    '<g fill="#f6efdf" opacity="0.5">',
    '<g fill="#f6efdf" opacity="0.5" transform="translate(256 256) scale(0.78) translate(-256 -256)">',
  )
  .replace(
    '<text x="256" y="108"',
    '<g transform="translate(256 256) scale(0.78) translate(-256 -256)"><text x="256" y="108"',
  )
  .replace(
    '</svg>',
    '</g></svg>',
  );

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });

async function render(svg, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;width:100%;height:100%;overflow:hidden}svg{display:block;width:100%;height:100%}</style>${svg}`,
  );
  await page.screenshot({ path: path.join(icons, file), omitBackground: false });
  console.log('icon:', file);
}

await render(source, 512, 'icon-512.png');
await render(source, 192, 'icon-192.png');
await render(source, 180, 'apple-touch-icon.png');
await render(maskable, 512, 'icon-maskable-512.png');
await browser.close();
