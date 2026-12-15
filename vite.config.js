import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'path'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

function adminRoutes() {
  const blockedCredits = /^\/(?:credits(?:\.html)?\/?|model-sources\.html|licenses(?:\/.*)?)(?:\?.*)?$/i
  const install = server => {
    server.middlewares.use((req, res, next) => {
      if (blockedCredits.test(req.url || '')) {
        res.statusCode = 404
        res.setHeader('X-Robots-Tag', 'noindex, nofollow')
        res.end('Not Found')
        return
      }
      if (/^\/studio-panel-2026(?:\/[^?]*)?(?:\?.*)?$/.test(req.url || '')) {
        const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''
        req.url = `/studio-panel-2026.html${query}`
      }
      next()
    })
  }
  return {
    name: 'admin-routes',
    configureServer: install,
    configurePreviewServer: install,
    closeBundle() {
      const distDir = resolve(import.meta.dirname, 'dist')
      fs.rmSync(resolve(distDir, 'credits.html'), { force: true })
      fs.rmSync(resolve(distDir, 'licenses'), { recursive: true, force: true })
    },
  }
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
