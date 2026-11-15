import assert from 'node:assert/strict'
import { sendContactForm } from '../src/services/api.js'
import { validateContact } from '../server/src/services/contact-validation.js'

const payload = { name: 'QA', email: 'qa@example.com', message: 'A local contact form check.' }
assert.equal(validateContact(payload), null)
assert.equal(validateContact({ ...payload, name: undefined }), null)
for (const email of ['missing', 'user@', '@example.com', 'a@b', 'a b@c.com', [], 42, null]) {
  assert.equal(validateContact({ ...payload, email }).field, 'email')
}
for (const message of ['    ', 'four', 'x'.repeat(5001), [], 42, null]) {
  assert.equal(validateContact({ ...payload, message }).field, 'message')
}
assert.equal(validateContact({ ...payload, name: {} }).field, 'name')
assert.equal(validateContact({ ...payload, name: 'x'.repeat(81) }).field, 'name')
assert.equal(validateContact({ ...payload, company: {} }).field, 'company')
assert.equal(validateContact({ ...payload, company: 'x'.repeat(121) }).field, 'company')
assert.equal(validateContact({ ...payload, company: 'CYR3S' }), null)
for (const body of [null, [], false]) assert.ok(validateContact(body))

const originalFetch = globalThis.fetch
let calls = 0
globalThis.fetch = async (url, options) => {
  calls++
  assert.equal(url, '/api/contact')
  assert.equal(options.method, 'POST')
  assert.deepEqual(JSON.parse(options.body), payload)
  return new Response(JSON.stringify({ success: true, ticketId: 'CYR-QA' }), { status: 201 })
}
assert.equal((await sendContactForm(payload)).ticketId, 'CYR-QA')
assert.equal(calls, 1)
globalThis.fetch = async () => new Response(JSON.stringify({ error: 'invalid email', field: 'email' }), { status: 400 })
assert.deepEqual(await sendContactForm(payload), { success: false, error: 'invalid email', status: 400, field: 'email' })
globalThis.fetch = async () => new Response('{}', { status: 429 })
assert.equal((await sendContactForm(payload)).status, 429)
globalThis.fetch = async () => new Response('<html>offline</html>', { status: 502 })
assert.equal((await sendContactForm(payload)).success, false)
globalThis.fetch = async () => new Response('{}', { status: 200 })
assert.equal((await sendContactForm(payload)).success, false, 'never show success for an invalid response')
globalThis.fetch = async () => { throw new TypeError('Offline') }
assert.equal((await sendContactForm(payload)).success, false)
globalThis.fetch = originalFetch
console.log('Contact: input types/limits, payload, success, validation, rate limit, offline and malformed responses passed')
