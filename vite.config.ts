import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { createSharedConfig } from './vite.shared.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  ...createSharedConfig(mode, '/'),
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,jpg,svg,woff2}'],
        globDirectory: 'dist/',
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // OAuth callbacks are top-level GET navigations with short-lived codes.
        // The offline app shell must never handle a server API endpoint.
        navigateFallbackDenylist: [/^\/api(?:[/?]|$)/],
        importScripts: ['/notification-sw.js']
      },
      devOptions: {
        enabled: true
      },
      manifest: {
        name: 'Tori',
        short_name: 'Tori',
        icons: [
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          },
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable'
          },
          {
            src: '/pwa-monochrome.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'monochrome'
          }
        ],
        start_url: '/',
        display: 'standalone',
        background_color: '#FCFBF5',
        theme_color: '#151519',
        description: 'Volg de mensen die jij kiest. Ontdek wat er leeft in Suriname.'
      }
    })
  ]
}))
