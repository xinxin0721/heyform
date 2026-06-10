import * as assert from 'assert'
import 'reflect-metadata'

import { DeleteFormInTrashSchedule } from '../src/schedule/delete-form-in-trash.schedule'

function createSchedule({
  trashForms,
  deleteResult = true,
  deleteAllResult = true
}: {
  trashForms: Array<{ id: string; [key: string]: any }>
  deleteResult?: boolean
  deleteAllResult?: boolean
}) {
  const deletedFormIds: string[] = []
  const deletedSubmissionFormIds: string[][] = []

  const formService = {
    findAllInTrash: async () => trashForms,
    delete: async (ids: string | string[]) => {
      if (Array.isArray(ids)) {
        deletedFormIds.push(...ids)
      } else {
        deletedFormIds.push(ids)
      }
      return deleteResult
    }
  }

  const submissionService = {
    deleteAll: async (formIds: string | string[]) => {
      deletedSubmissionFormIds.push(Array.isArray(formIds) ? formIds : [formIds])
      return deleteAllResult
    }
  }

  const schedule = new DeleteFormInTrashSchedule(
    formService as any,
    submissionService as any
  )

  return { schedule, deletedFormIds, deletedSubmissionFormIds }
}

async function testExpiredTrashFormsAreDeletedWithSubmissions() {
  const { schedule, deletedFormIds, deletedSubmissionFormIds } = createSchedule({
    trashForms: [
      { id: 'form_1', status: 2, retentionAt: 1000 },
      { id: 'form_2', status: 2, retentionAt: 2000 }
    ]
  })

  await schedule.deleteFormInTrash()

  assert.deepStrictEqual(deletedFormIds, ['form_1', 'form_2'])
  assert.strictEqual(deletedSubmissionFormIds.length, 1)
  assert.deepStrictEqual(deletedSubmissionFormIds[0], ['form_1', 'form_2'])
}

async function testNoFormsMeansNoDeletionCalls() {
  let formDeleteCalled = false
  let submissionDeleteCalled = false

  const formService = {
    findAllInTrash: async () => [],
    delete: async () => {
      formDeleteCalled = true
      return true
    }
  }

  const submissionService = {
    deleteAll: async () => {
      submissionDeleteCalled = true
      return true
    }
  }

  const schedule = new DeleteFormInTrashSchedule(
    formService as any,
    submissionService as any
  )

  await schedule.deleteFormInTrash()

  assert.strictEqual(formDeleteCalled, false)
  assert.strictEqual(submissionDeleteCalled, false)
}

async function testSingleExpiredTrashFormCleansUpSubmissions() {
  const { schedule, deletedFormIds, deletedSubmissionFormIds } = createSchedule({
    trashForms: [{ id: 'form_solo', status: 2, retentionAt: 500 }]
  })

  await schedule.deleteFormInTrash()

  assert.deepStrictEqual(deletedFormIds, ['form_solo'])
  assert.strictEqual(deletedSubmissionFormIds.length, 1)
  assert.deepStrictEqual(deletedSubmissionFormIds[0], ['form_solo'])
}

async function testSubmissionDeletionUsesSameFormIdsAsFormDeletion() {
  const forms = Array.from({ length: 5 }, (_, i) => ({
    id: `form_${i}`,
    status: 2,
    retentionAt: 100 + i
  }))

  const { schedule, deletedFormIds, deletedSubmissionFormIds } = createSchedule({
    trashForms: forms
  })

  await schedule.deleteFormInTrash()

  assert.strictEqual(deletedFormIds.length, 5)
  assert.deepStrictEqual(deletedFormIds, deletedSubmissionFormIds[0])
}

async function run() {
  await testExpiredTrashFormsAreDeletedWithSubmissions()
  await testNoFormsMeansNoDeletionCalls()
  await testSingleExpiredTrashFormCleansUpSubmissions()
  await testSubmissionDeletionUsesSameFormIdsAsFormDeletion()
}

if (require.main === module) {
  run().catch(error => {
    // eslint-disable-next-line no-console
    console.error(error)
    process.exitCode = 1
  })
}
