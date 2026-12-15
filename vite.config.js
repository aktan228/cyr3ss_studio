import { fileURLToPath } from 'node:url'
import { resolve } from 'path'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

function adminRoutes() {
  const install = server => {
    server.middlewares.use((req, res, next) => {
      if (/^\/studio-panel-2026(?:\/[^?]*)?(?:\?.*)?$/.test(req.url || '')) {
        const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''
        req.url = `/studio-panel-2026.html${query}`
      } else if (/^\/credits\/?(?:\?.*)?$/.test(req.url || '')) {
        const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''
        req.url = `/credits.html${query}`
      }
      next()
    })
  }
  return { name: 'admin-routes', configureServer: install, configurePreviewServer: install }
}

export default defineConfig({
  plugins: [tailwindcss(), adminRoutes()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        'studio-panel-2026': resolve(import.meta.dirname, 'studio-panel-2026.html')
      }
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true
      }
    }
  }
})
