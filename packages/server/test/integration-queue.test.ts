import * as assert from 'assert'

import { IntegrationStatusEnum } from '../src/model/integration.model'
import { IntegrationQueue } from '../src/queue/integration-queue'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createMockApp(opts: { shouldRun?: boolean } = {}) {
  const calls: any[] = []
  const runFn = async (args: any) => {
    calls.push(args)
    if (!opts.shouldRun) {
      return undefined
    }
    return 'ok'
  }

  return {
    id: 'webhook',
    name: 'Webhook',
    run: runFn,
    _calls: calls
  }
}

interface MockServices {
  appService: { findById: (id: string) => any }
  integrationService: { findById: (id: string) => Promise<any> }
  submissionService: { findById: (id: string) => Promise<any> }
  formService: { findById: (id: string) => Promise<any> }
}

function createServices(overrides: {
  app?: any
  integration?: any
  submission?: any
  form?: any
}): MockServices {
  const app = overrides.app ?? createMockApp()

  return {
    appService: {
      findById: (_id: string) => (overrides.app === undefined ? app : overrides.app)
    },
    integrationService: {
      findById: async (_id: string) => overrides.integration
    },
    submissionService: {
      findById: async (_id: string) => overrides.submission
    },
    formService: {
      findById: async (_id: string) => overrides.form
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

function activeIntegration(config: Record<string, any> = {}) {
  return {
    id: 'int-1',
    formId: 'form-1',
    appId: 'webhook',
    status: IntegrationStatusEnum.ACTIVE,
    config: new Map(Object.entries(config))
  }
}

function disabledIntegration() {
  return {
    id: 'int-1',
    formId: 'form-1',
    appId: 'webhook',
    status: IntegrationStatusEnum.DISABLED,
    config: new Map()
  }
}

function pendingIntegration() {
  return {
    id: 'int-1',
    formId: 'form-1',
    appId: 'webhook',
    status: IntegrationStatusEnum.PENDING,
    config: new Map()
  }
}

function createJob(data: Record<string, string>) {
  return { data } as any
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function testSkipsDisabledIntegration() {
  const app = createMockApp()
  const services = createServices({
    app,
    integration: disabledIntegration(),
    submission: MOCK_SUBMISSION,
    form: MOCK_FORM
  })

  const queue = new IntegrationQueue(
    services.appService as any,
    services.integrationService as any,
    services.submissionService as any,
    services.formService as any
  )

  await queue.process(
    createJob({
      appId: 'webhook',
      integrationId: 'int-1',
      formId: 'form-1',
      submissionId: 'sub-1'
    })
  )

  assert.strictEqual(
    app._calls.length,
    0,
    'app.run should NOT be called when integration is DISABLED'
  )
}

async function testSkipsPendingIntegration() {
  const app = createMockApp()
  const services = createServices({
    app,
    integration: pendingIntegration(),
    submission: MOCK_SUBMISSION,
    form: MOCK_FORM
  })

  const queue = new IntegrationQueue(
    services.appService as any,
    services.integrationService as any,
    services.submissionService as any,
    services.formService as any
  )

  await queue.process(
    createJob({
      appId: 'webhook',
      integrationId: 'int-1',
      formId: 'form-1',
      submissionId: 'sub-1'
    })
  )

  assert.strictEqual(
    app._calls.length,
    0,
    'app.run should NOT be called when integration is PENDING'
  )
}

async function testSkipsDeletedIntegration() {
  const app = createMockApp()
  const services = createServices({
    app,
    integration: null, // integration was deleted
    submission: MOCK_SUBMISSION,
    form: MOCK_FORM
  })

  const queue = new IntegrationQueue(
    services.appService as any,
    services.integrationService as any,
    services.submissionService as any,
    services.formService as any
  )

  await queue.process(
    createJob({
      appId: 'webhook',
      integrationId: 'int-1',
      formId: 'form-1',
      submissionId: 'sub-1'
    })
  )

  assert.strictEqual(
    app._calls.length,
    0,
    'app.run should NOT be called when integration is deleted'
  )
}

async function testSkipsWhenAppNotFound() {
  const services = createServices({
    app: undefined, // app not found
    integration: activeIntegration({ endpointUrl: 'https://example.com' }),
    submission: MOCK_SUBMISSION,
    form: MOCK_FORM
  })

  const queue = new IntegrationQueue(
    services.appService as any,
    services.integrationService as any,
    services.submissionService as any,
    services.formService as any
  )

  // Should not throw
  await queue.process(
    createJob({
      appId: 'unknown-app',
      integrationId: 'int-1',
      formId: 'form-1',
      submissionId: 'sub-1'
    })
  )
}

async function testSkipsWhenSubmissionMissing() {
  const app = createMockApp()
  const services = createServices({
    app,
    integration: activeIntegration({ endpointUrl: 'https://example.com' }),
    submission: null, // submission was deleted
    form: MOCK_FORM
  })

  const queue = new IntegrationQueue(
    services.appService as any,
    services.integrationService as any,
    services.submissionService as any,
    services.formService as any
  )

  await queue.process(
    createJob({
      appId: 'webhook',
      integrationId: 'int-1',
      formId: 'form-1',
      submissionId: 'sub-1'
    })
  )

  assert.strictEqual(
    app._calls.length,
    0,
    'app.run should NOT be called when submission is missing'
  )
}

async function testRunsActiveIntegration() {
  const app = createMockApp({ shouldRun: true })
  const integration = activeIntegration({ endpointUrl: 'https://example.com/hook' })

  const services = createServices({
    app,
    integration,
    submission: MOCK_SUBMISSION,
    form: MOCK_FORM
  })

  const queue = new IntegrationQueue(
    services.appService as any,
    services.integrationService as any,
    services.submissionService as any,
    services.formService as any
  )

  await queue.process(
    createJob({
      appId: 'webhook',
      integrationId: 'int-1',
      formId: 'form-1',
      submissionId: 'sub-1'
    })
  )

  assert.strictEqual(app._calls.length, 1, 'app.run should be called once for ACTIVE integration')

  const callArgs = app._calls[0]
  assert.strictEqual(callArgs.submission, MOCK_SUBMISSION, 'submission should be passed through')
  assert.strictEqual(callArgs.form, MOCK_FORM, 'form should be passed through')
  assert.deepStrictEqual(
    callArgs.config,
    { endpointUrl: 'https://example.com/hook' },
    'config should be mapped from integration.config Map to plain object'
  )
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

async function run() {
  await testSkipsDisabledIntegration()
  await testSkipsPendingIntegration()
  await testSkipsDeletedIntegration()
  await testSkipsWhenAppNotFound()
  await testSkipsWhenSubmissionMissing()
  await testRunsActiveIntegration()
}

if (require.main === module) {
  run().catch(error => {
    // eslint-disable-next-line no-console
    console.error(error)
    process.exitCode = 1
  })
}
