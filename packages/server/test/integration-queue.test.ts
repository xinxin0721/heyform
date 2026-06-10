import * as assert from 'assert'

import { IntegrationStatusEnum } from '../src/model/integration.model'
import { IntegrationQueue, IntegrationQueueJob } from '../src/queue/integration-queue'
import webhook from '../src/apps/webhook'

function createQueue(overrides: {
  integration?: any
  submission?: any
  form?: any
  app?: any
}) {
  let runCalls: Array<{ submission: any; form: any; config: any }> = []

  const mockApp = overrides.app ?? {
    run: async (args: any) => {
      runCalls.push(args)
    }
  }

  const appService = {
    findById: (_id: string) => mockApp
  }

  const integrationService = {
    findById: async (_id: string) => overrides.integration ?? null
  }

  const submissionService = {
    findById: async (_id: string) =>
      overrides.submission ?? { id: 'sub_1', answers: {} }
  }

  const formService = {
    findById: async (_id: string) =>
      overrides.form ?? { id: 'form_1', name: 'Test', fields: [] }
  }

  const queue = new IntegrationQueue(
    appService as any,
    integrationService as any,
    submissionService as any,
    formService as any
  )

  return { queue, getRunCalls: () => runCalls }
}

function makeJob(
  data?: Partial<IntegrationQueueJob>
): { data: IntegrationQueueJob } {
  return {
    data: {
      appId: 'webhook',
      integrationId: 'int_1',
      formId: 'form_1',
      submissionId: 'sub_1',
      ...data
    }
  }
}

async function testSkipsDeletedIntegration() {
  const { queue, getRunCalls } = createQueue({ integration: null })
  await queue.process(makeJob() as any)
  assert.strictEqual(getRunCalls().length, 0, 'should not call app.run when integration is deleted')
}

async function testSkipsDisabledIntegration() {
  const { queue, getRunCalls } = createQueue({
    integration: {
      id: 'int_1',
      status: IntegrationStatusEnum.DISABLED,
      config: { endpointUrl: 'https://example.com/hook' }
    }
  })
  await queue.process(makeJob() as any)
  assert.strictEqual(getRunCalls().length, 0, 'should not call app.run when integration is disabled')
}

async function testSkipsPendingIntegration() {
  const { queue, getRunCalls } = createQueue({
    integration: {
      id: 'int_1',
      status: IntegrationStatusEnum.PENDING,
      config: { endpointUrl: 'https://example.com/hook' }
    }
  })
  await queue.process(makeJob() as any)
  assert.strictEqual(getRunCalls().length, 0, 'should not call app.run when integration is pending')
}

async function testRunsActiveIntegration() {
  const { queue, getRunCalls } = createQueue({
    integration: {
      id: 'int_1',
      status: IntegrationStatusEnum.ACTIVE,
      config: { endpointUrl: 'https://example.com/hook' }
    }
  })
  await queue.process(makeJob() as any)
  assert.strictEqual(getRunCalls().length, 1, 'should call app.run when integration is active')
}

async function testSkipsWhenAppNotFound() {
  let runCalled = false
  const appService = { findById: (_id: string) => undefined }
  const integrationService = {
    findById: async () => ({
      id: 'int_1',
      status: IntegrationStatusEnum.ACTIVE,
      config: { endpointUrl: 'https://example.com/hook' }
    })
  }
  const submissionService = { findById: async () => ({ id: 'sub_1' }) }
  const formService = { findById: async () => ({ id: 'form_1' }) }

  const queue = new IntegrationQueue(
    appService as any,
    integrationService as any,
    submissionService as any,
    formService as any
  )
  await queue.process(makeJob() as any)
  assert.strictEqual(runCalled, false, 'should not run when app is not found')
}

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

async function testWebhookRejectsLocalhostUrl() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://localhost:3000/hook' },
          submission: { id: 's1', answers: {} },
          form: { id: 'f1', name: 'F', fields: [] }
        }),
      (error: any) => error?.message === 'Localhost URLs are not allowed'
    )
  })
}

async function testWebhookRejectsPrivateUrl() {
  await withNodeEnv('production', async () => {
    await assert.rejects(
      () =>
        webhook.run({
          config: { endpointUrl: 'http://192.168.1.100/hook' },
          submission: { id: 's1', answers: {} },
          form: { id: 'f1', name: 'F', fields: [] }
        }),
      (error: any) => error?.message === 'Private network URLs are not allowed'
    )
  })
}

async function run() {
  await testSkipsDeletedIntegration()
  await testSkipsDisabledIntegration()
  await testSkipsPendingIntegration()
  await testRunsActiveIntegration()
  await testSkipsWhenAppNotFound()
  await testWebhookRejectsLocalhostUrl()
  await testWebhookRejectsPrivateUrl()
}

if (require.main === module) {
  run().catch(error => {
    // eslint-disable-next-line no-console
    console.error(error)
    process.exitCode = 1
  })
}
