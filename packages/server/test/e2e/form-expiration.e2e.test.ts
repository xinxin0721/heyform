import * as assert from 'assert'

import { E2EClient } from './helpers/client'
import { signUpUser } from './helpers/fixtures'
import {
  COMPLETE_SUBMISSION_GQL,
  CREATE_FORM_GQL,
  CREATE_TEAM_GQL,
  OPEN_FORM_GQL,
  PUBLIC_FORM_GQL,
  PUBLISH_FORM_GQL,
  TEAMS_GQL,
  UPDATE_FORM_SCHEMAS_GQL
} from './helpers/gql'
import { randomString, uniqueName } from './helpers/random'
import { defineSuite } from './helpers/runner'
import { updateFormSettings } from './helpers/seed'

/**
 * Verifies that expiration-date enforcement is applied consistently across
 * openForm and completeSubmission.  The critical path:
 *
 *   1. Form is open → respondent obtains an openToken
 *   2. Form closes (closedAt moves to the past)
 *   3. Respondent tries to submit with the previously-issued openToken → rejected
 *   4. A new openForm call is also rejected
 */
export function build(baseUrl: string) {
  const { suite, test } = defineSuite('form-expiration')

  let formId: string
  let fieldId: string
  let projectId: string

  // ── Setup: create a published form ───────────────────────────────────────
  test('admin creates and publishes a form', async () => {
    const admin = await signUpUser(baseUrl, { name: uniqueName('ExpAdmin') })

    const teamId = await admin.client.gqlOk<string>('createTeam', CREATE_TEAM_GQL, {
      input: { name: uniqueName('Exp WS'), projectName: uniqueName('Exp Proj') }
    })

    const teams = await admin.client.gqlOk<any[]>('teams', TEAMS_GQL)
    const team = teams.find(t => t.id === teamId)
    projectId = team.projects[0].id

    formId = await admin.client.gqlOk<string>('createForm', CREATE_FORM_GQL, {
      input: { projectId, name: uniqueName('Exp Form'), interactiveMode: 1, kind: 1 }
    })

    fieldId = `f_${randomString(10)}`
    const drafts = [
      { id: fieldId, kind: 'short_text', title: ['Name?'], validations: { required: false } },
      {
        id: `f_${randomString(10)}`,
        kind: 'thank_you',
        title: ['Done!'],
        validations: { required: false }
      }
    ]

    const updated = await admin.client.gqlOk<any>('updateFormSchemas', UPDATE_FORM_SCHEMAS_GQL, {
      input: { formId, drafts, version: 0 }
    })

    await admin.client.gqlOk<boolean>('publishForm', PUBLISH_FORM_GQL, {
      input: { formId, drafts, version: updated.version }
    })
  })

  // ── Core test: token issued before close must fail after close ───────────
  test('openToken obtained before close is rejected after form closes', async () => {
    const now = Math.floor(Date.now() / 1e3)

    // Set expiration window: opened 1 hour ago, closes 1 hour from now
    await updateFormSettings({
      formId,
      settings: {
        enableExpirationDate: true,
        enabledAt: now - 3600,
        closedAt: now + 3600
      }
    })

    const respondent = new E2EClient({ baseUrl })

    // Form should be open
    const publicForm = await respondent.gqlOk<any>('publicForm', PUBLIC_FORM_GQL, {
      input: { formId }
    })
    assert.strictEqual(publicForm.settings.active, true, 'form is active while within window')

    // Obtain openToken while form is open
    const openToken = await respondent.gqlOk<string>('openForm', OPEN_FORM_GQL, {
      input: { formId }
    })
    assert.ok(openToken.length > 0, 'openToken obtained')

    // Now close the form by moving closedAt to the past
    await updateFormSettings({
      formId,
      settings: { closedAt: now - 60 }
    })

    // completeSubmission with the old token must fail
    const submitResult = await respondent.gql('completeSubmission', COMPLETE_SUBMISSION_GQL, {
      input: { formId, answers: {}, hiddenFields: [], openToken }
    })
    assert.ok(submitResult.errors.length > 0, 'submission rejected after form closed')
    assert.match(submitResult.errors[0].message, /closed/i, 'error mentions closed')
  })

  test('openForm is rejected after form closes', async () => {
    // Form is still closed from the previous test
    const respondent = new E2EClient({ baseUrl })

    const result = await respondent.gql('openForm', OPEN_FORM_GQL, {
      input: { formId }
    })
    assert.ok(result.errors.length > 0, 'openForm rejected when form is closed')
    assert.match(result.errors[0].message, /closed/i, 'error mentions closed')
  })

  test('publicForm returns active=false after form closes', async () => {
    const respondent = new E2EClient({ baseUrl })

    const publicForm = await respondent.gqlOk<any>('publicForm', PUBLIC_FORM_GQL, {
      input: { formId }
    })
    assert.strictEqual(publicForm.settings.active, false, 'publicForm reports inactive')
  })

  test('openForm is rejected before form opens', async () => {
    const now = Math.floor(Date.now() / 1e3)

    // Set expiration window: opens 1 hour from now, closes 2 hours from now
    await updateFormSettings({
      formId,
      settings: {
        enableExpirationDate: true,
        enabledAt: now + 3600,
        closedAt: now + 7200
      }
    })

    const respondent = new E2EClient({ baseUrl })

    const result = await respondent.gql('openForm', OPEN_FORM_GQL, {
      input: { formId }
    })
    assert.ok(result.errors.length > 0, 'openForm rejected before open window')
    assert.match(result.errors[0].message, /not yet open/i, 'error mentions not yet open')
  })

  // ── Cleanup: restore form to normal state ────────────────────────────────
  test('form works normally after expiration is disabled', async () => {
    await updateFormSettings({
      formId,
      settings: { enableExpirationDate: false }
    })

    const respondent = new E2EClient({ baseUrl })
    const openToken = await respondent.gqlOk<string>('openForm', OPEN_FORM_GQL, {
      input: { formId }
    })
    assert.ok(openToken.length > 0, 'openForm succeeds after disabling expiration')
  })

  return suite
}
