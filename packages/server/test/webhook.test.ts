import * as assert from 'assert'

import webhook from '../src/apps/webhook'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function withNodeEnv<T>(
  nodeEnv: string | undefined,
  callback: () => T | Promise<T>
): Promise<T> {
  const previous = process.env.NODE_ENV

  if (nodeEnv === undefined) {
    delete process.env.NODE_ENV
  } else {
    process.env.NODE_ENV = nodeEnv
  }

  try {
    return await callback()
  } finally {
    if (previous === undefined) {
      delete process.env.NODE_ENV
    } else {
      process.env.NODE_ENV = previous
    }
  }
}

const MOCK_SUBMISSION = {
  id: 'sub-1',
  answers: { field1: 'value1' },
  hiddenFields: {},
  variables: {}
}

const MOCK_FORM = {
  id: 'form-1',
  name: 'Test Form',
  fields: [{ id: 'field1', title: 'Name' }]
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function testBlocksLocalhost() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://localhost:3000/hook' },
          submission: MOCK_SUBMISSION,
          form: MOCK_FORM
        }),
      (error: any) => error?.message === 'Localhost URLs are not allowed'
    )
  })
}

async function testBlocksLocalhostSubdomain() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://api.localhost:8080/hook' },
          submission: MOCK_SUBMISSION,
          form: MOCK_FORM
        }),
      (error: any) => error?.message === 'Localhost URLs are not allowed'
    )
  })
}

async function testBlocksPrivateIPv4_10() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://10.0.0.1:8080/hook' },
          submission: MOCK_SUBMISSION,
          form: MOCK_FORM
        }),
      (error: any) => error?.message === 'Private network URLs are not allowed'
    )
  })
}

async function testBlocksPrivateIPv4_192() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://192.168.1.100:9000/hook' },
          submission: MOCK_SUBMISSION,
          form: MOCK_FORM
        }),
      (error: any) => error?.message === 'Private network URLs are not allowed'
    )
  })
}

async function testBlocksPrivateIPv4_172() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://172.16.0.5/hook' },
          submission: MOCK_SUBMISSION,
          form: MOCK_FORM
        }),
      (error: any) => error?.message === 'Private network URLs are not allowed'
    )
  })
}

async function testBlocksLoopbackIPv4() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://127.0.0.1:8080/hook' },
          submission: MOCK_SUBMISSION,
          form: MOCK_FORM
        }),
      (error: any) => error?.message === 'Private network URLs are not allowed'
    )
  })
}

async function testBlocksLinkLocalIPv4() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://169.254.169.254/latest/meta-data/' },
          submission: MOCK_SUBMISSION,
          form: MOCK_FORM
        }),
      (error: any) => error?.message === 'Private network URLs are not allowed'
    )
  })
}

async function testBlocksPrivateIPv6() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://[::1]:8080/hook' },
          submission: MOCK_SUBMISSION,
          form: MOCK_FORM
        }),
      (error: any) => error?.message === 'Private network URLs are not allowed'
    )
  })
}

async function testBlocksNonHttpProtocol() {
  await assert.rejects(
    () =>
      webhook.run({
        config: { endpointUrl: 'ftp://example.com/hook' },
        submission: MOCK_SUBMISSION,
        form: MOCK_FORM
      }),
    (error: any) => error?.message === 'URL protocol is not allowed'
  )
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

async function run() {
  await testBlocksLocalhost()
  await testBlocksLocalhostSubdomain()
  await testBlocksPrivateIPv4_10()
  await testBlocksPrivateIPv4_192()
  await testBlocksPrivateIPv4_172()
  await testBlocksLoopbackIPv4()
  await testBlocksLinkLocalIPv4()
  await testBlocksPrivateIPv6()
  await testBlocksNonHttpProtocol()
}

if (require.main === module) {
  run().catch(error => {
    // eslint-disable-next-line no-console
    console.error(error)
    process.exitCode = 1
  })
}
