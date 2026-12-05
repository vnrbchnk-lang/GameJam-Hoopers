import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Две сборки одного проекта:
 * - Pages: обычные файлы с хешами и ленивой музыкой (быстрый первый экран).
 * - Release: один HTML со всем внутри, который можно открыть с диска.
 */
const pages = process.env.OMSK_PAGES === '1';

export default defineConfig({
  base: './',
  plugins: pages ? [] : [viteSingleFile({ removeViteModuleLoader: true })],
  build: pages
    ? {
        target: 'es2020',
        outDir: 'dist-pages',
        assetsInlineLimit: 0,
        cssCodeSplit: true,
        chunkSizeWarningLimit: 20_000,
        reportCompressedSize: false,
      }
    : {
        target: 'es2020',
        outDir: 'dist',
        assetsInlineLimit: 100_000_000,
        cssCodeSplit: false,
        chunkSizeWarningLimit: 20_000,
        reportCompressedSize: false,
      },
  server: {
    host: true,
    port: 5173,
  },
});
