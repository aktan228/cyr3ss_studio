import { test, describe, after } from 'node:test'
import assert from 'node:assert'
import { baseUrl as BASE_URL, cleanup, dataDir } from '../api-fixture.mjs'
import { mkdir, rmdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { getMessages, setToken, updateMessageStatus, deleteMessage } from '../../src/admin/adminApi.js'
import { sendContactForm } from '../../src/services/api.js'

describe('CYR3S Backend API Suite', () => {
  let adminToken = ''
  let createdTicketId = ''

  after(cleanup)

  // 1. Health check
  test('GET /api/health returns 200 and healthy status', async () => {
    const res = await fetch(`${BASE_URL}/api/health`)
    assert.strictEqual(res.status, 200)
    const data = await res.json()
    assert.strictEqual(data.status, 'healthy')
    assert.strictEqual(data.service, 'cyr3s-backend')
    assert.ok(typeof data.uptime === 'number')
  })

  // 2. Projects catalog
  test('GET /api/projects returns 4 asteroid projects', async () => {
    const res = await fetch(`${BASE_URL}/api/projects`)
    assert.strictEqual(res.status, 200)
    const json = await res.json()
    assert.strictEqual(json.success, true)
    assert.strictEqual(json.count, 4)
    assert.strictEqual(json.data.length, 4)
  })

  // 3. Specific asteroid details
  test('GET /api/projects/1 returns ASTEROID 01 details', async () => {
    const res = await fetch(`${BASE_URL}/api/projects/1`)
    assert.strictEqual(res.status, 200)
    const json = await res.json()
    assert.strictEqual(json.success, true)
    assert.strictEqual(json.data.code, 'ASTEROID 01')
    assert.strictEqual(json.data.asteroidNumber, 1)
  })

  // 4. Contact validation
  test('POST /api/contact returns 400 when email is invalid', async () => {
    const res = await fetch(`${BASE_URL}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bob', email: 'invalid-email', message: 'Hello' })
    })
    assert.strictEqual(res.status, 400)
    const data = await res.json()
    assert.ok(data.error.includes('email'))
  })

  // 5. Contact submit
  test('POST /api/contact returns 201 and ticketId on valid data', async () => {
    const res = await fetch(`${BASE_URL}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Satoshi',
        company: '  Nakamoto Studio  ',
        email: 'satoshi@nakamoto.org',
        message: 'Interested in autonomous systems'
      })
    })
    assert.strictEqual(res.status, 201)
    const data = await res.json()
    assert.strictEqual(data.success, true)
    assert.ok(data.ticketId.startsWith('CYR-'))
    createdTicketId = data.ticketId
  })

  // 6. Admin Login Failure
  test('POST /api/auth/login returns 401 on wrong password', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@cyr3s.com',
        password: 'wrong-password'
      })
    })
    assert.strictEqual(res.status, 401)
  })

  // 7. Admin Login Success
  test('POST /api/auth/login returns 200 and JWT on valid credentials', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@cyr3s.com',
        password: 'admin'
      })
    })
    assert.strictEqual(res.status, 200)
    const data = await res.json()
    assert.strictEqual(data.success, true)
    assert.ok(data.token)
    assert.strictEqual(data.user.email, 'admin@cyr3s.com')
    adminToken = data.token
  })

  // 8. Protected route with token (GET /api/auth/me)
  test('GET /api/auth/me returns admin user info', async () => {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    assert.strictEqual(res.status, 200)
    const data = await res.json()
    assert.strictEqual(data.user.email, 'admin@cyr3s.com')
  })

  // 9. Admin Stats
  test('GET /api/admin/stats returns dashboard statistics', async () => {
    const res = await fetch(`${BASE_URL}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    assert.strictEqual(res.status, 200)
    const data = await res.json()
    assert.strictEqual(data.success, true)
    assert.ok(typeof data.data.uptime === 'number')
    assert.ok(typeof data.data.leads.total === 'number')
  })

  // 10. Admin Leads filter and update
  test('GET /api/admin/leads and PATCH /api/admin/leads/:ticketId updates status', async () => {
    const listRes = await fetch(`${BASE_URL}/api/admin/leads`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    assert.strictEqual(listRes.status, 200)
    const listData = await listRes.json()
    assert.ok(Array.isArray(listData.data))

    const created = listData.data.find(lead => lead.ticketId === createdTicketId)
    assert.ok(created, 'submitted contact must appear in admin')
    assert.strictEqual(created.company, 'Nakamoto Studio')
    assert.strictEqual(created.status, 'new')
    assert.strictEqual(created.email, 'satoshi@nakamoto.org')
    const searchRes = await fetch(`${BASE_URL}/api/admin/messages?search=Nakamoto%20Studio&status=new`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    assert.ok((await searchRes.json()).data.some(lead => lead.ticketId === createdTicketId))
    if (!process.env.TEST_URL) {
      const legacy = listData.data.find(lead => lead.ticketId === 'CYR-LEGACY')
      assert.strictEqual(legacy.status, 'new')
    }

    if (createdTicketId) {
      const updateRes = await fetch(`${BASE_URL}/api/admin/leads/${createdTicketId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: 'read' })
      })
      assert.strictEqual(updateRes.status, 200)
      const updateData = await updateRes.json()
      assert.strictEqual(updateData.data.status, 'read')
    }
  })

  test('frontend contact client submits concurrent leads without losing messages', async () => {
    const realFetch = globalThis.fetch
    const realStorage = globalThis.localStorage
    const tokenStorage = new Map()
    globalThis.localStorage = { getItem: key => tokenStorage.get(key), setItem: (key, value) => tokenStorage.set(key, value), removeItem: key => tokenStorage.delete(key) }
    setToken(adminToken)
    globalThis.fetch = (url, options) => realFetch(new URL(url, BASE_URL), options)
    try {
      const results = await Promise.all(Array.from({ length: 3 }, (_, i) => sendContactForm({
        name: `Client ${i}`, company: 'Concurrent Studio', email: `client${i}@example.com`, message: `Concurrent message ${i}`
      })))
      results.forEach(result => assert.strictEqual(result.success, true))
      assert.strictEqual(new Set(results.map(result => result.ticketId)).size, 3)
      const response = await fetch(`${BASE_URL}/api/admin/messages?search=Concurrent%20Studio`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      })
      const messages = (await response.json()).data
      results.forEach(result => assert.ok(messages.some(message => message.ticketId === result.ticketId)))
      const inbox = await getMessages({ search: 'Concurrent Studio', status: 'new' })
      assert.strictEqual(inbox.length, 3)
      const ticketId = results[0].ticketId
      await updateMessageStatus(ticketId, 'archived')
      assert.ok((await getMessages({ status: 'archived' })).some(message => message.ticketId === ticketId))
      if (dataDir) {
        const saved = JSON.parse(await readFile(path.join(dataDir, 'leads.json'), 'utf8'))
        assert.strictEqual(saved.find(message => message.ticketId === ticketId).status, 'archived')
      }
      await deleteMessage(ticketId)
      assert.ok(!(await getMessages()).some(message => message.ticketId === ticketId))
    } finally { globalThis.fetch = realFetch; globalThis.localStorage = realStorage }
  })

  test('storage failure returns 503 without claiming receipt or losing saved leads', { skip: !dataDir }, async () => {
    const file = path.join(dataDir, 'leads.json')
    const before = await readFile(file, 'utf8')
    const blocker = `${file}.tmp`
    await mkdir(blocker)
    try {
      const response = await fetch(`${BASE_URL}/api/contact`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'failure@example.com', message: 'Storage failure check' })
      })
      assert.strictEqual(response.status, 503)
      assert.strictEqual((await response.json()).success, false)
      assert.strictEqual(await readFile(file, 'utf8'), before)
    } finally { await rmdir(blocker) }
  })

  // 11. Admin Projects update
  test('PUT /api/admin/projects/1 updates asteroid project', async () => {
    const updateRes = await fetch(`${BASE_URL}/api/admin/projects/1`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        tagline: 'Updated Autonomous Systems Tagline'
      })
    })
    assert.strictEqual(updateRes.status, 200)
    const updateData = await updateRes.json()
    assert.strictEqual(updateData.data.tagline, 'Updated Autonomous Systems Tagline')
  })

  // 12. Public Analytics Event and Admin Summary
  test('POST /api/analytics/event accepts event and GET /api/admin/analytics returns metrics', async () => {
    const eventRes = await fetch(`${BASE_URL}/api/analytics/event`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)',
        Referer: 'https://www.google.com/'
      },
      body: JSON.stringify({
        type: 'pageview',
        path: '/#asteroid-1'
      })
    })
    assert.strictEqual(eventRes.status, 204)

    const analyticsRes = await fetch(`${BASE_URL}/api/admin/analytics?timeframe=30d`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    })
    assert.strictEqual(analyticsRes.status, 200)
    const analyticsData = await analyticsRes.json()
    assert.ok(analyticsData.data.kpi.pageViews >= 1)
    assert.ok(Array.isArray(analyticsData.data.dailyMetrics))
  })
})
