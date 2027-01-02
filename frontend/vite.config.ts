/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'node:fs';
import path from 'node:path';
import { LEGAL_DOC_LIST, renderLegalStaticHtml } from './src/data/legalDocs';
import { renderHomeStaticHtml } from './src/data/homeShell';

/** Generates crawler-readable, SPA-hydrated HTML snapshots for `/` and legal routes at build time. */
function staticPagesPlugin(): Plugin {
  return {
    name: 'arbiter-static-pages',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) return;
      const baseHtml = fs.readFileSync(indexPath, 'utf8');

      for (const doc of LEGAL_DOC_LIST) {
        const canonical = `https://arbitercoffeeshop.com${doc.path}`;
        const safeTitle = doc.title.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        const safeDesc = doc.description.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
        const html = baseHtml
          .replace(/<title>.*?<\/title>/, `<title>${safeTitle} | Arbiter Coffee Shop</title>`)
          .replace(
            /<meta name="description" content="[^"]*"\s*\/>/,
            `<meta name="description" content="${safeDesc}" />\n    <meta property="og:title" content="${safeTitle} | Arbiter Coffee Shop" />\n    <meta property="og:description" content="${safeDesc}" />\n    <meta property="og:url" content="${canonical}" />\n    <link rel="canonical" href="${canonical}" />`,
          )
          .replace('<div id="root"></div>', `<div id="root">${renderLegalStaticHtml(doc)}</div>`);

        fs.writeFileSync(path.join(distDir, doc.fileName), html, 'utf8');
      }

      const homeHtml = baseHtml
        .replace(
          /<meta name="description" content="[^"]*"\s*\/>/,
          (match) => `${match}\n    <link rel="canonical" href="https://arbitercoffeeshop.com/" />`,
        )
        .replace('<div id="root"></div>', `<div id="root">${renderHomeStaticHtml()}</div>`);

      fs.writeFileSync(path.join(distDir, 'home.html'), homeHtml, 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    staticPagesPlugin(),
    VitePWA({
      registerType: 'prompt',
      filename: 'sw-v2.js',
      includeManifestIcons: false,
      manifest: {
        id: '/',
        name: 'Arbiter Coffee Shop',
        short_name: 'Arbiter Coffee',
        description:
          'Specialty coffee in Bongabong, Oriental Mindoro. Browse the menu, order ahead, and get it delivered.',
        lang: 'en-PH',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#006837',
        background_color: '#FFFFFF',
        categories: ['food', 'shopping', 'lifestyle'],
        icons: [
          { src: '/icons/logo72.png', sizes: '72x72', type: 'image/png' },
          { src: '/icons/logo96.png', sizes: '96x96', type: 'image/png' },
          { src: '/icons/logo144.png', sizes: '144x144', type: 'image/png' },
          { src: '/icons/logo192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/logo384.png', sizes: '384x384', type: 'image/png' },
          { src: '/icons/logo512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/logo512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'View Menu', short_name: 'Menu', url: '/menu', icons: [{ src: '/icons/logo96.png', sizes: '96x96' }] },
          { name: 'My Orders', short_name: 'Orders', url: '/orders', icons: [{ src: '/icons/logo96.png', sizes: '96x96' }] },
          { name: 'Visit Us', short_name: 'Visit', url: '/visit', icons: [{ src: '/icons/logo96.png', sizes: '96x96' }] },
          { name: 'Contact', short_name: 'Contact', url: '/contact', icons: [{ src: '/icons/logo96.png', sizes: '96x96' }] },
        ],
      },
      workbox: {
        importScripts: ['/push-sw.js?v=2'],
        globPatterns: ['**/*.{js,css,svg,png,ico,woff2}'],
        globIgnores: [
          '**/assets/arbiterlogo.png',
          '**/assets/arbiter-logo-white.png',
          '**/favicon.ico',
          '**/push-sw.js',
          '**/assets/vendor-three-*.js',
          '**/assets/vendor-map-data-*.js',
          '**/assets/AddressPinPicker-*.js',
          '**/assets/jsQR-*.js',
          '**/images/arbiter-pass/*.png',
        ],
        dontCacheBustURLsMatching: /^assets\/.*-[A-Za-z0-9_-]{8}\.(js|css)$/,
        navigateFallback: null,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            // Always fetch fresh HTML and .htaccess security/CSP headers when online; fall back to cache offline
            urlPattern: ({ request, url }) =>
              request.mode === 'navigate' &&
              !/^\/(api\/|sitemap\.xml$|llms\.txt$)/.test(url.pathname),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'pages',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Public catalog & info: fast from cache, refreshed in background
            urlPattern: ({ url }) =>
              /\/api\/v1\/(products|categories|coffee-beans|settings|announcements|team-members|company-timeline|recommendations\/homepage|feedback\/stats)/.test(
                url.pathname,
              ),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'api-public',
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Authenticated customer & staff data: always prefer fresh network, fallback to cache if offline
            urlPattern: ({ url }) =>
              /\/api\/v1\/(orders|cart|customer|notifications|barista|kitchen|employee|workforce)/.test(url.pathname),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-private',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ request, url }) =>
              request.destination === 'image' &&
              (url.origin === self.location.origin || url.origin === 'https://api.arbitercoffeeshop.com'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'images',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/three/')) return 'vendor-three';
          if (id.includes('world-atlas') || id.includes('topojson-client')) return 'vendor-map-data';
          if (id.includes('laravel-echo') || id.includes('pusher-js')) return 'vendor-realtime';
          if (id.includes('react-hook-form') || id.includes('@hookform/resolvers') || id.includes('/zod/')) {
            return 'vendor-forms';
          }
          if (id.includes('@tanstack/react-query') || id.includes('/axios/')) return 'vendor-query';
          if (id.includes('/motion/') || id.includes('framer-motion')) return 'vendor-motion';
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('react-router')) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 3000,
    strictPort: true,
  },
  preview: {
    port: 3000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
