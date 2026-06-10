import * as assert from 'assert'

import { DeleteFormInTrashSchedule } from '../src/schedule/delete-form-in-trash.schedule'

function createSchedule() {
  const calls: { method: string; args: any[] }[] = []

  const formService = {
    findAllInTrash: async () => [] as any[],
    delete: async (ids: string[]) => {
      calls.push({ method: 'formService.delete', args: [ids] })
      return true
    }
  }

  const submissionService = {
    deleteAll: async (ids: string | string[]) => {
      calls.push({ method: 'submissionService.deleteAll', args: [ids] })
      return true
    }
  }

  const schedule = new DeleteFormInTrashSchedule(formService as any, submissionService as any)

  return { schedule, formService, submissionService, calls }
}

async function testDeletesSubmissionsForExpiredTrashForms() {
  const { schedule, formService, calls } = createSchedule()

  formService.findAllInTrash = async () => [
    { id: 'form_1' },
    { id: 'form_2' }
  ] as any[]

  await schedule.deleteFormInTrash()

  assert.strictEqual(calls.length, 2, 'should call both delete and deleteAll')
  assert.deepStrictEqual(calls[0], {
    method: 'formService.delete',
    args: [['form_1', 'form_2']]
  })
  assert.deepStrictEqual(calls[1], {
    method: 'submissionService.deleteAll',
    args: [['form_1', 'form_2']]
  })
}

async function testSkipsWhenNoExpiredTrashForms() {
  const { schedule, calls } = createSchedule()

  await schedule.deleteFormInTrash()

  assert.strictEqual(calls.length, 0, 'should not call any delete method')
}

async function testDeletesSingleExpiredForm() {
  const { schedule, formService, calls } = createSchedule()

  formService.findAllInTrash = async () => [{ id: 'form_only' }] as any[]

  await schedule.deleteFormInTrash()

  assert.strictEqual(calls.length, 2)
  assert.deepStrictEqual(calls[0], {
    method: 'formService.delete',
    args: [['form_only']]
  })
  assert.deepStrictEqual(calls[1], {
    method: 'submissionService.deleteAll',
    args: [['form_only']]
  })
}

async function run() {
  await testDeletesSubmissionsForExpiredTrashForms()
  await testSkipsWhenNoExpiredTrashForms()
  await testDeletesSingleExpiredForm()
}

if (require.main === module) {
  run().catch(error => {
    // eslint-disable-next-line no-console
    console.error(error)
    process.exitCode = 1
  })
}
