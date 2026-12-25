import { readFile } from 'node:fs/promises'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'كارنا - سيارات وورشات سوريا',
        short_name: 'كارنا',
        description: 'سيارتك الجاية — هون',
        theme_color: '#FDB700',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        lang: 'ar',
        dir: 'rtl',
        // P1-13: PNG icons from scripts/gen-pwa-icons.mjs; SVG kept as well.
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/logo.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      // P1-13: offline.html is precached and served when a page navigation
      // fails. Navigations go to the network first, so /car/:id and
      // /workshop/:id keep their Pages Function HTML.
      // icon-192 is the push notification icon; the browser fetches the other
      // manifest icons itself when the app is installed.
      includeAssets: ['icons/icon-192.png'],
      includeManifestIcons: false,
      workbox: {
        navigateFallback: null,
        // First visit: precache only what the home page needs (the files
        // index.html loads, plus the service worker client). Every other page is
        // cached when it is first opened, by the /assets/ rule below.
        manifestTransforms: [
          async (entries) => {
            const html = await readFile(new URL('./dist/index.html', import.meta.url), 'utf8')
            const manifest = entries.filter(({ url }) =>
              !url.startsWith('assets/') || html.includes(`/${url}`) || url.startsWith('assets/workbox-window'))
            return { manifest, warnings: [] }
          },
        ],
        // P2-08: push and notificationclick handlers for Web Push (public/push-sw.js).
        importScripts: ['push-sw.js'],
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkOnly',
            options: { precacheFallback: { fallbackURL: 'offline.html' } },
          },
          {
            // Hashed file names never change content, so the cache is always right.
            // The host answers a missing file with index.html and status 200:
            // never store that as a script.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'app-assets',
              expiration: { maxEntries: 120, maxAgeSeconds: 30 * 24 * 60 * 60 },
              plugins: [
                {
                  cacheWillUpdate: async ({ response }) =>
                    response.status === 200 && !(response.headers.get('content-type') || '').includes('text/html') ? response : null,
                },
              ],
            },
          },
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: 'NetworkFirst',
            options: { cacheName: 'supabase-cache', networkTimeoutSeconds: 5 },
          },
          {
            urlPattern: /^https:\/\/images\.unsplash\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'images-cache', expiration: { maxEntries: 60, maxAgeSeconds: 86400 } },
          },
          {
            // R2 public bucket (R2_PUBLIC_URL in workers/wrangler.toml)
            urlPattern: /^https:\/\/images\.carna\.online\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'r2-images',
              expiration: { maxEntries: 200, maxAgeSeconds: 7 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // P1-16: long-lived vendor chunks, cached across app releases.
        codeSplitting: {
          groups: [
            { name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'supabase', test: /[\\/]node_modules[\\/]@supabase[\\/]/ },
          ],
        },
      },
    },
  },
})
