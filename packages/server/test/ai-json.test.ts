import * as assert from 'assert'

import { parseAIJson } from '../src/utils/ai-json'
import { validateAIFields } from '../src/utils/form-schema'

function testParsesValidJson() {
  assert.deepStrictEqual(parseAIJson('{"name":"Lead form"}'), {
    name: 'Lead form'
  })
}

function testRepairsCommonAIJsonProblems() {
  assert.deepStrictEqual(parseAIJson("```json\n{name: 'Lead form', fields: [],}\n```"), {
    name: 'Lead form',
    fields: []
  })
}

function testRejectsUnknownKind() {
  assert.throws(
    () =>
      validateAIFields([
        { id: 'f1', kind: 'unknown_type', title: ['Hello'] }
      ]),
    /Invalid field kind: unknown_type/
  )
}

function testRejectsDuplicateIds() {
  assert.throws(
    () =>
      validateAIFields([
        { id: 'f1', kind: 'short_text', title: ['Q1'] },
        { id: 'f1', kind: 'number', title: ['Q2'] }
      ]),
    /Duplicate field id: f1/
  )
}

function testRejectsEmptyTitle() {
  for (const title of ['', [], null, undefined]) {
    assert.throws(
      () =>
        validateAIFields([
          { id: 'f1', kind: 'short_text', title }
        ]),
      /empty title/
    )
  }
}

function testRejectsEmptyTitleInGroup() {
  assert.throws(
    () =>
      validateAIFields([
        {
          id: 'g1',
          kind: 'group',
          title: ['Group'],
          properties: {
            fields: [{ id: 'c1', kind: 'short_text', title: [] }]
          }
        }
      ]),
    /empty title/
  )
}

function testAcceptsValidFields() {
  assert.doesNotThrow(() =>
    validateAIFields([
      { id: 'f1', kind: 'short_text', title: ['What is your name?'] },
      { id: 'f2', kind: 'email', title: ['Your email'] }
    ])
  )
}

function testAcceptsRichTextTitle() {
  assert.doesNotThrow(() =>
    validateAIFields([
      {
        id: 'f1',
        kind: 'short_text',
        title: [['b', ['Bold question']]]
      }
    ])
  )
}

function run() {
  testParsesValidJson()
  testRepairsCommonAIJsonProblems()
  testRejectsUnknownKind()
  testRejectsDuplicateIds()
  testRejectsEmptyTitle()
  testRejectsEmptyTitleInGroup()
  testAcceptsValidFields()
  testAcceptsRichTextTitle()
}

if (require.main === module) {
  try {
    run()
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(error)
    process.exitCode = 1
  }
}
