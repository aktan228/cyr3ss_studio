import { createServer } from 'vite'
import assert from 'node:assert/strict'
const app = await createServer({ server: { port: 0, host: '127.0.0.1' }, optimizeDeps: { noDiscovery: true, entries: [], include: [] } })
try {
  await app.listen()
  const base = app.resolvedUrls.local[0]
  for (const route of ['studio-panel-2026.html', 'studio-panel-2026/login', 'studio-panel-2026/messages', 'studio-panel-2026/messages?search=company']) {
    const response = await fetch(new URL(route, base))
    assert.equal(response.status, 200)
    assert.ok((await response.text()).includes('id="drawer-company"'))
    console.log('PASS', route)
  }
} finally { await app.close() }
