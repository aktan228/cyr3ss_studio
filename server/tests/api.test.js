import { test, describe, after } from 'node:test'
import assert from 'node:assert'
import { server } from '../src/index.js'

const BASE_URL = process.env.TEST_URL || 'http://localhost:5000'

describe('CYR3S Backend API Suite', () => {
  let adminToken = ''
  let createdTicketId = ''

  after(() => {
    server.close()
  })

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
