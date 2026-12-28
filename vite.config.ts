import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

const pwa = () =>
  VitePWA({
    registerType: 'autoUpdate',
    injectRegister: 'script',
    includeAssets: ['icon-180.png', 'favicon.svg'],
    // карта провинций большая: пусть она тоже работает без сети
    // skipWaiting: без него новая версия ждёт, пока закроют все вкладки с игрой, и обновление страницы не помогает
    // (плагин включает его сам, только если не задан injectRegister)
    workbox: { skipWaiting: true, clientsClaim: true, maximumFileSizeToCacheInBytes: 8 * 1024 * 1024, globPatterns: ['**/*.{js,css,html,woff,webp}'] },
    manifest: {
      name: 'Роман: Завоевание Европы',
      short_name: 'Роман',
      lang: 'ru',
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#0f2922',
      theme_color: '#0f2922',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    },
  });

// `vite build`               -> dist/         сайт для GitHub Pages, с офлайн-режимом
// `vite build --mode single` -> dist-single/  вся игра одним HTML-файлом
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    publicDir: single ? false : 'public',
    plugins: [
      react(),
      single ? viteSingleFile() : pwa(),
      {
        name: 'site-icons',
        transformIndexHtml: (html: string) =>
          html.replace(
            '<!--pwa-->',
            single ? '' : '<link rel="apple-touch-icon" href="./icon-180.png" /><link rel="icon" type="image/svg+xml" href="./favicon.svg" />',
          ),
      },
    ],
    // в CI компьютер вчетверо медленнее: партии, которые здесь играются за секунду, там не укладывались в пять
    test: { testTimeout: 120_000 },
    build: { outDir: single ? 'dist-single' : 'dist' },
  };
});
