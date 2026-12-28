import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/NuData/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'NuData',
        short_name: 'NuData',
        description: 'Personal Real Estate Workspace',
        theme_color: '#111827',
        background_color: '#f8fafc',
        display: 'standalone',
        orientation: 'any',
        scope: '/NuData/',
        start_url: '/NuData/',
        icons: [
          {
            src: '/NuData/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any'
          }
        ]
      },
      workbox: {
        navigateFallback: '/NuData/index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false
      }
    })
  ],
  build: {
    sourcemap: true
  }
})