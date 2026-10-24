import { test, describe, before, after } from 'node:test'
import assert from 'node:assert'
import http from 'node:http'

const BASE_URL = process.env.TEST_URL || 'http://localhost:8080'

describe('CYR3S Backend API Suite', () => {
  // Test 1: Health check
  test('GET /api/health returns 200 and healthy status', async () => {
    const res = await fetch(`${BASE_URL}/api/health`)
    assert.strictEqual(res.status, 200)
    const data = await res.json()
    assert.strictEqual(data.status, 'healthy')
    assert.strictEqual(data.service, 'cyr3s-backend')
    assert.ok(typeof data.uptime === 'number')
  })

  // Test 2: Projects catalog
  test('GET /api/projects returns 4 asteroid projects', async () => {
    const res = await fetch(`${BASE_URL}/api/projects`)
    assert.strictEqual(res.status, 200)
    const json = await res.json()
    assert.strictEqual(json.success, true)
    assert.strictEqual(json.count, 4)
    assert.strictEqual(json.data.length, 4)
  })

  // Test 3: Specific asteroid details
  test('GET /api/projects/1 returns ASTEROID 01 details', async () => {
    const res = await fetch(`${BASE_URL}/api/projects/1`)
    assert.strictEqual(res.status, 200)
    const json = await res.json()
    assert.strictEqual(json.success, true)
    assert.strictEqual(json.data.code, 'ASTEROID 01')
    assert.strictEqual(json.data.asteroidNumber, 1)
  })

  // Test 4: Validation on invalid contact form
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

  // Test 5: Successful lead submission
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
  })
})
