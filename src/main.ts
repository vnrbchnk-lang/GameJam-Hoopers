import './styles.css';
import { App } from './ui/app';

// Manifest только для http(s): в single-file релизе с диска он бессмысленен,
// а WebKit на file:// ругается CORS-ошибкой.
if (location.protocol.startsWith('http')) {
  const manifest = document.createElement('link');
  manifest.rel = 'manifest';
  manifest.href = './manifest.webmanifest';
  document.head.appendChild(manifest);
}

const app = new App();
(window as unknown as { __OMSK__?: unknown }).__OMSK__ = app.debug();
void app.boot();

window.addEventListener('error', (event) => app.handleFatal(event.error ?? event.message));
window.addEventListener('unhandledrejection', (event) => app.handleFatal(event.reason));

// PWA: офлайн-оболочка. Только на HTTPS/http и только в собранной версии.
if (import.meta.env.PROD && location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* офлайн-режим не критичен для игры */
    });
  });
}
