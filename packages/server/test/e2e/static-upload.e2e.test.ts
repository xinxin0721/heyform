import * as assert from 'assert'
import { Buffer } from 'buffer'

import { E2EClient } from './helpers/client'
import { defineSuite } from './helpers/runner'

// 1x1 transparent PNG, base64-encoded (smallest valid PNG)
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

// Tiny SVG that should be rejected
const TINY_SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>'

// Tiny HTML that should be rejected (not in allow list)
const TINY_HTML = '<html><body>hi</body></html>'

export function build(baseUrl: string) {
  const { suite, test } = defineSuite('static & upload')
  const client = new E2EClient({ baseUrl })

  test('POST /api/upload accepts a PNG image', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: `e2e-${Date.now()}.png`,
      contentType: 'image/png',
      data: Buffer.from(TINY_PNG_BASE64, 'base64')
    })
    assert.strictEqual(
      res.status,
      201,
      `expected 201, got ${res.status}: ${res.text.slice(0, 200)}`
    )
    assert.ok(res.body?.url, 'response should contain a URL')
    assert.ok(res.body?.filename, 'response should echo a filename')
    assert.strictEqual(typeof res.body?.size, 'number')
  })

  test('POST /api/upload rejects an empty (0-byte) file', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: 'empty.png',
      contentType: 'image/png',
      data: Buffer.alloc(0)
    })
    assert.ok(
      res.status >= 400,
      `expected 4xx, got ${res.status}: ${res.text.slice(0, 200)}`
    )
  })

  test('POST /api/upload rejects an SVG file', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: 'evil.svg',
      contentType: 'image/svg+xml',
      data: Buffer.from(TINY_SVG)
    })
    assert.ok(
      res.status >= 400,
      `expected 4xx, got ${res.status}: ${res.text.slice(0, 200)}`
    )
  })

  test('POST /api/upload rejects a disallowed MIME type', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: 'page.html',
      contentType: 'text/html',
      data: Buffer.from(TINY_HTML)
    })
    assert.ok(
      res.status >= 400,
      `expected 4xx, got ${res.status}: ${res.text.slice(0, 200)}`
    )
  })

  test('POST /api/upload sanitises filename with path separators', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: '../../etc/passwd.png',
      contentType: 'image/png',
      data: Buffer.from(TINY_PNG_BASE64, 'base64')
    })
    assert.strictEqual(
      res.status,
      201,
      `expected 201, got ${res.status}: ${res.text.slice(0, 200)}`
    )
    const fn: string = res.body?.filename
    assert.ok(fn, 'response should contain a filename')
    assert.ok(!fn.includes('/'), `filename must not contain "/": ${fn}`)
    assert.ok(!fn.includes('\\'), `filename must not contain "\\": ${fn}`)
    assert.ok(!fn.includes('..'), `filename must not contain "..": ${fn}`)
  })

  test('POST /api/upload sanitises filename with newlines', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: 'evil\nname.png',
      contentType: 'image/png',
      data: Buffer.from(TINY_PNG_BASE64, 'base64')
    })
    assert.strictEqual(
      res.status,
      201,
      `expected 201, got ${res.status}: ${res.text.slice(0, 200)}`
    )
    const fn: string = res.body?.filename
    assert.ok(fn, 'response should contain a filename')
    assert.ok(!fn.includes('\n'), `filename must not contain "\\n": ${fn}`)
    assert.ok(!fn.includes('\r'), `filename must not contain "\\r": ${fn}`)
  })

  return suite
}
