import * as assert from 'assert'
import { Buffer } from 'buffer'

import { E2EClient } from './helpers/client'
import { defineSuite } from './helpers/runner'

// 1x1 transparent PNG, base64-encoded (smallest valid PNG)
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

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

  test('POST /api/upload rejects empty (zero-byte) file', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: 'empty.png',
      contentType: 'image/png',
      data: Buffer.alloc(0)
    })
    assert.strictEqual(res.status, 400, `expected 400 for empty file, got ${res.status}`)
  })

  test('POST /api/upload rejects SVG files', async () => {
    const svgContent = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>'
    const res = await client.uploadFile('/api/upload', {
      filename: 'test.svg',
      contentType: 'image/svg+xml',
      data: Buffer.from(svgContent)
    })
    assert.strictEqual(res.status, 400, `expected 400 for SVG, got ${res.status}`)
  })

  test('POST /api/upload rejects .svgz extension even with valid MIME', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: 'test.svgz',
      contentType: 'application/gzip',
      data: Buffer.from(TINY_PNG_BASE64, 'base64')
    })
    assert.strictEqual(res.status, 400, `expected 400 for .svgz, got ${res.status}`)
  })

  test('POST /api/upload rejects non-whitelisted MIME type', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: 'script.js',
      contentType: 'application/javascript',
      data: Buffer.from('console.log("xss")')
    })
    assert.strictEqual(res.status, 400, `expected 400 for JS file, got ${res.status}`)
  })

  test('POST /api/upload sanitizes path separators in filename', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: '../../etc/passwd.png',
      contentType: 'image/png',
      data: Buffer.from(TINY_PNG_BASE64, 'base64')
    })
    assert.strictEqual(res.status, 201, `expected 201, got ${res.status}`)
    const returnedFilename = res.body?.filename || ''
    assert.ok(
      !returnedFilename.includes('/') && !returnedFilename.includes('\\'),
      `filename should not contain path separators: "${returnedFilename}"`
    )
    assert.ok(
      !returnedFilename.includes('..'),
      `filename should not contain traversal sequences: "${returnedFilename}"`
    )
  })

  test('POST /api/upload sanitizes backslashes and newlines in filename', async () => {
    const res = await client.uploadFile('/api/upload', {
      filename: 'foo\\bar\nbaz.png',
      contentType: 'image/png',
      data: Buffer.from(TINY_PNG_BASE64, 'base64')
    })
    assert.strictEqual(res.status, 201, `expected 201, got ${res.status}`)
    const returnedFilename = res.body?.filename || ''
    assert.ok(
      !returnedFilename.includes('\\'),
      `filename should not contain backslash: "${returnedFilename}"`
    )
    assert.ok(
      !returnedFilename.includes('\n'),
      `filename should not contain newline: "${returnedFilename}"`
    )
  })

  return suite
}
