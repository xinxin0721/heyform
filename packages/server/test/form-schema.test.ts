import * as assert from 'assert'

import { sanitizeFormDrafts, validateAIFields } from '../src/utils/form-schema'

function testSanitizesDraftRichText() {
  const drafts = sanitizeFormDrafts([
    {
      id: 'field_1',
      kind: 'short_text',
      title: '<p>Hello<img src=x onerror=alert(1)></p>',
      titleSchema: '<svg onload=alert(1)>bad</svg>',
      description: [
        [
          'a',
          ['<img src=x onerror=alert(1)>'],
          {
            href: '" onmouseover="alert(1)',
            style: 'background: url(javascript:alert(1))'
          }
        ]
      ],
      properties: {
        fields: [
          {
            id: 'child_1',
            kind: 'short_text',
            title: '<span onclick="alert(1)">Child</span>',
            description: '<script>alert(1)</script>'
          }
        ]
      }
    }
  ])

  assert.deepStrictEqual(drafts[0].title, [['p', ['Hello']]])
  assert.deepStrictEqual(drafts[0].titleSchema, [])
  assert.deepStrictEqual(drafts[0].description, [
    [
      'a',
      ['&lt;img src=x onerror=alert(1)&gt;'],
      {
        href: '&quot; onmouseover=&quot;alert(1)'
      }
    ]
  ])
  assert.deepStrictEqual(drafts[0].properties.fields[0].title, [['span', ['Child']]])
  assert.deepStrictEqual(drafts[0].properties.fields[0].description, [])
}

function testSanitizesNestedGroupDrafts() {
  const drafts = sanitizeFormDrafts([
    {
      id: 'group_1',
      kind: 'group',
      title: 'Parent',
      properties: {
        fields: [
          {
            id: 'group_2',
            kind: 'group',
            title: '<p>Child group</p>',
            properties: {
              fields: [
                {
                  id: 'child_1',
                  kind: 'short_text',
                  title: '<img src=x onerror=alert(1)>Nested child'
                }
              ]
            }
          }
        ]
      }
    }
  ])

  assert.deepStrictEqual(drafts[0].properties.fields[0].title, [['p', ['Child group']]])
  assert.deepStrictEqual(drafts[0].properties.fields[0].properties.fields[0].title, [
    'Nested child'
  ])
}

function testDropsUnsafeHrefProtocols() {
  const drafts = sanitizeFormDrafts([
    {
      id: 'field_1',
      kind: 'short_text',
      title: [
        [
          'a',
          ['click me'],
          {
            href: 'javascript:alert(1)'
          }
        ]
      ]
    }
  ])

  assert.deepStrictEqual(drafts[0].title, [['a', ['click me']]])
}

// ---------------------------------------------------------------------------
// validateAIFields tests
// ---------------------------------------------------------------------------

function testRejectsUnknownKind() {
  const result = validateAIFields([
    { id: 'f1', kind: 'bogus_kind', title: ['Hello'] }
  ])
  assert.strictEqual(result.valid, false)
  assert.ok(result.error!.includes('bogus_kind'))
}

function testRejectsDuplicateIds() {
  const result = validateAIFields([
    { id: 'dup', kind: 'short_text', title: ['Q1'] },
    { id: 'dup', kind: 'long_text', title: ['Q2'] }
  ])
  assert.strictEqual(result.valid, false)
  assert.ok(result.error!.includes('duplicated'))
}

function testRejectsDuplicateIdsInNestedGroup() {
  const result = validateAIFields([
    { id: 'f1', kind: 'short_text', title: ['Q1'] },
    {
      id: 'g1',
      kind: 'group',
      title: ['Group'],
      properties: {
        fields: [{ id: 'f1', kind: 'short_text', title: ['Nested'] }]
      }
    }
  ])
  assert.strictEqual(result.valid, false)
  assert.ok(result.error!.includes('duplicated'))
}

function testRejectsEmptyTitle() {
  // empty string
  assert.strictEqual(
    validateAIFields([{ id: 'f1', kind: 'short_text', title: '' }]).valid,
    false
  )

  // empty array
  assert.strictEqual(
    validateAIFields([{ id: 'f2', kind: 'short_text', title: [] }]).valid,
    false
  )

  // array with only whitespace text
  assert.strictEqual(
    validateAIFields([{ id: 'f3', kind: 'short_text', title: ['   '] }]).valid,
    false
  )

  // null title
  assert.strictEqual(
    validateAIFields([{ id: 'f4', kind: 'short_text', title: null }]).valid,
    false
  )

  // missing title
  assert.strictEqual(
    validateAIFields([{ id: 'f5', kind: 'short_text' }]).valid,
    false
  )
}

function testRejectsUnknownKindInNestedGroup() {
  const result = validateAIFields([
    {
      id: 'g1',
      kind: 'group',
      title: ['Group'],
      properties: {
        fields: [{ id: 'c1', kind: 'phantom', title: ['Bad'] }]
      }
    }
  ])
  assert.strictEqual(result.valid, false)
  assert.ok(result.error!.includes('phantom'))
}

function testAllowsStatementFieldsWithEmptyTitle() {
  const result = validateAIFields([
    { id: 'w1', kind: 'welcome', title: null },
    { id: 't1', kind: 'thank_you' },
    { id: 's1', kind: 'statement', title: [] }
  ])
  assert.strictEqual(result.valid, true)
}

function testAcceptsValidFields() {
  const result = validateAIFields([
    { id: 'f1', kind: 'short_text', title: ['What is your name?'] },
    {
      id: 'f2',
      kind: 'multiple_choice',
      title: [['p', ['Pick one']]],
      properties: { choices: [{ id: 'c1', label: 'A' }] }
    },
    {
      id: 'g1',
      kind: 'group',
      title: ['Section'],
      properties: {
        fields: [
          { id: 'c1', kind: 'email', title: ['Your email'] }
        ]
      }
    }
  ])
  assert.strictEqual(result.valid, true)
  assert.strictEqual(result.error, undefined)
}

function run() {
  testSanitizesDraftRichText()
  testSanitizesNestedGroupDrafts()
  testDropsUnsafeHrefProtocols()
  testRejectsUnknownKind()
  testRejectsDuplicateIds()
  testRejectsDuplicateIdsInNestedGroup()
  testRejectsEmptyTitle()
  testRejectsUnknownKindInNestedGroup()
  testAllowsStatementFieldsWithEmptyTitle()
  testAcceptsValidFields()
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
