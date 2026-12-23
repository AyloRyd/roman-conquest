import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

const pwa = () =>
  VitePWA({
    registerType: 'autoUpdate',
    injectRegister: 'script',
    includeAssets: ['icon-180.png'],
    // карта провинций большая: пусть она тоже работает без сети
    workbox: { maximumFileSizeToCacheInBytes: 4 * 1024 * 1024 },
    manifest: {
      name: 'Роман: Завоевание Европы',
      short_name: 'Роман',
      lang: 'ru',
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#0d1430',
      theme_color: '#14204a',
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
            single ? '' : '<link rel="apple-touch-icon" href="./icon-180.png" /><link rel="icon" href="./icon-192.png" />',
          ),
      },
    ],
    build: { outDir: single ? 'dist-single' : 'dist' },
  };
});
