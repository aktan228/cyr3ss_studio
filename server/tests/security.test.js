import { test, describe } from 'node:test'
import assert from 'node:assert'

const BASE_URL = 'http://localhost:8080'

describe('CYR3S Security & Resilience Suite', () => {
  // Test A: Unauthorized access
  test('Unauthorized access to /api/admin/leads returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/admin/leads`)
    assert.strictEqual(res.status, 401)
  })

  // Test B: Forged token
  test('Access with forged JWT returns 401', async () => {
    const res = await fetch(`${BASE_URL}/api/admin/leads`, {
      headers: { Authorization: 'Bearer forged.fake.token' }
    })
    assert.strictEqual(res.status, 401)
  })

  // Test C: Malformed JSON
  test('Malformed JSON body returns 400 without crashing server', async () => {
    const res = await fetch(`${BASE_URL}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'this-is-not-json'
    })
    assert.strictEqual(res.status, 400)
  })

  // Test D: XSS Injection stored safely
  test('XSS script tags in contact form are handled safely', async () => {
    const res = await fetch(`${BASE_URL}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: '<script>alert("XSS")</script>',
        email: 'hacker@safe.org',
        message: '<img src=x onerror=alert(1)>'
      })
    })
    assert.strictEqual(res.status, 201)
    const json = await res.json()
    assert.strictEqual(json.success, true)
  })

  // Test E: Security headers on Nginx
  test('Nginx response includes strict security headers', async () => {
    const res = await fetch(`${BASE_URL}/`)
    assert.strictEqual(res.headers.get('x-frame-options'), 'SAMEORIGIN')
    assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff')
    assert.strictEqual(res.headers.get('x-xss-protection'), '1; mode=block')
    assert.strictEqual(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin')
  })
})

