import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { once } from 'node:events'

let server
export let dataDir
export let baseUrl = process.env.TEST_URL
if (!baseUrl) {
  dataDir = await mkdtemp(path.join(tmpdir(), 'cyr3s-admin-test-'))
  await writeFile(path.join(dataDir, 'leads.json'), JSON.stringify([{ ticketId: 'CYR-LEGACY', email: 'legacy@example.com', message: 'Existing message', timestamp: new Date().toISOString() }]))
  Object.assign(process.env, {
    PORT: '0', LEADS_DATA_DIR: dataDir, NODE_ENV: 'test',
    ADMIN_EMAIL: 'admin@cyr3s.com', ADMIN_PASSWORD: 'admin', ADMIN_PASSWORD_HASH: '',
    JWT_SECRET: 'isolated-test-secret', TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: ''
  })
  ;({ server } = await import('./src/index.js'))
  if (!server.listening) await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}`
}
export async function cleanup() {
  if (server) await new Promise(resolve => server.close(resolve))
  if (dataDir) await rm(dataDir, { recursive: true, force: true })
}
