import * as assert from 'assert'

import { FieldKindEnum } from '@heyform-inc/shared-types-enums'
import { ExportFileService } from '../src/service/export-file.service'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const service = new ExportFileService()

function field(id: string, title: string, kind: FieldKindEnum = FieldKindEnum.SHORT_TEXT) {
  return { id, title, kind } as any
}

function hiddenField(id: string, name: string) {
  return { id, name }
}

function answer(
  id: string,
  value: any,
  kind: FieldKindEnum = FieldKindEnum.SHORT_TEXT
) {
  return { id, kind, value, title: '' } as any
}

function submission(id: string, answers: any[] = [], hiddenFields: any[] = []) {
  return {
    id,
    answers,
    hiddenFields,
    startAt: 1_700_000_000,
    endAt: 1_700_000_060
  } as any
}

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  // Match quoted fields or unquoted fields
  const re = /"([^"]*(?:""[^"]*)*)"|([^,]*)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(line)) !== null) {
    if (m[1] !== undefined) {
      // Quoted field — unescape doubled quotes
      result.push(m[1].replace(/""/g, '"'))
    } else if (m[2] !== undefined && m[2].length > 0) {
      result.push(m[2])
    }
    // Prevent infinite loop on zero-width match
    if (m.index === re.lastIndex) re.lastIndex++
  }
  return result
}

function parseCsvHeader(csv: string): string[] {
  const headerLine = csv.split('\n')[0]
  return parseCsvLine(headerLine)
}

function parseCsvRows(csv: string): string[][] {
  const lines = csv.split('\n').filter(l => l.trim().length > 0)
  return lines.map(parseCsvLine)
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function testDuplicateTitlesGetUniqueHeaders() {
  const fields = [
    field('f1', 'What is your name?'),
    field('f2', 'What is your name?'),
    field('f3', 'What is your name?')
  ]
  const submissions = [
    submission('s1', [
      answer('f1', 'Alice'),
      answer('f2', 'Bob'),
      answer('f3', 'Charlie')
    ])
  ]

  const csv = await service.csv(fields, [], submissions)
  const header = parseCsvHeader(csv)

  assert.strictEqual(header[0], '#')
  assert.strictEqual(header[1], 'What is your name?')
  assert.strictEqual(header[2], 'What is your name? (1)')
  assert.strictEqual(header[3], 'What is your name? (2)')
  assert.strictEqual(header[4], 'Start Date (UTC)')
  assert.strictEqual(header[5], 'Submit Date (UTC)')
}

async function testDeterministicHeadersAcrossExports() {
  const fields = [
    field('f1', 'Duplicate'),
    field('f2', 'Unique'),
    field('f3', 'Duplicate')
  ]
  const submissions = [
    submission('s1', [answer('f1', 'A'), answer('f2', 'B'), answer('f3', 'C')])
  ]

  const csv1 = await service.csv(fields, [], submissions)
  const csv2 = await service.csv(fields, [], submissions)

  assert.strictEqual(csv1, csv2, 'Repeated exports must produce identical CSV')

  const header = parseCsvHeader(csv1)
  assert.strictEqual(header[1], 'Duplicate')
  assert.strictEqual(header[2], 'Unique')
  assert.strictEqual(header[3], 'Duplicate (1)')
}

async function testStatementFieldsExcluded() {
  const fields = [
    field('f1', 'Question', FieldKindEnum.SHORT_TEXT),
    field('f2', 'Welcome', FieldKindEnum.WELCOME),
    field('f3', 'Statement', FieldKindEnum.STATEMENT),
    field('f4', 'Thank You', FieldKindEnum.THANK_YOU),
    field('f5', 'Another Q', FieldKindEnum.SHORT_TEXT)
  ]
  const submissions = [
    submission('s1', [answer('f1', 'Hello'), answer('f5', 'World')])
  ]

  const csv = await service.csv(fields, [], submissions)
  const header = parseCsvHeader(csv)

  assert.deepStrictEqual(header, ['#', 'Question', 'Another Q', 'Start Date (UTC)', 'Submit Date (UTC)'])
}

async function testHiddenFieldsIncluded() {
  const fields = [field('f1', 'Question')]
  const hidden = [hiddenField('h1', 'email'), hiddenField('h2', 'source')]
  const submissions = [
    submission(
      's1',
      [answer('f1', 'Answer')],
      [
        { id: 'h1', name: 'email', value: 'user@example.com' },
        { id: 'h2', name: 'source', value: 'web' }
      ]
    )
  ]

  const csv = await service.csv(fields, hidden, submissions)
  const header = parseCsvHeader(csv)

  assert.strictEqual(header[2], 'email')
  assert.strictEqual(header[3], 'source')

  const rows = parseCsvRows(csv)
  // Data row is rows[1] (rows[0] is header)
  assert.strictEqual(rows[1][2], 'user@example.com')
  assert.strictEqual(rows[1][3], 'web')
}

async function testFileUploadAnswerOutputsUrl() {
  const fields = [field('f1', 'Upload', FieldKindEnum.FILE_UPLOAD)]
  const submissions = [
    submission('s1', [
      answer('f1', { url: 'https://cdn.example.com/file.pdf', filename: 'file.pdf' }, FieldKindEnum.FILE_UPLOAD)
    ])
  ]

  const csv = await service.csv(fields, [], submissions)
  const rows = parseCsvRows(csv)

  // Data row should contain the URL
  assert.strictEqual(rows[1][1], 'https://cdn.example.com/file.pdf')
}

async function testEmptyAnswerProducesEmptyCell() {
  const fields = [field('f1', 'Question')]
  // Submission with no matching answer for f1
  const submissions = [submission('s1', [])]

  const csv = await service.csv(fields, [], submissions)
  const rows = parseCsvRows(csv)

  assert.strictEqual(rows[1][1], '')
}

async function testDuplicateTitleWithDifferentKinds() {
  // Two fields with the same title but different kinds
  const fields = [
    field('f1', 'Rate us', FieldKindEnum.SHORT_TEXT),
    field('f2', 'Rate us', FieldKindEnum.RATING)
  ]
  const submissions = [
    submission('s1', [answer('f1', 'Good'), answer('f2', 5, FieldKindEnum.RATING)])
  ]

  const csv = await service.csv(fields, [], submissions)
  const header = parseCsvHeader(csv)

  assert.strictEqual(header[1], 'Rate us')
  assert.strictEqual(header[2], 'Rate us (1)')
}

async function testSingleTitleNoSuffix() {
  const fields = [field('f1', 'Only One')]
  const submissions = [submission('s1', [answer('f1', 'Value')])]

  const csv = await service.csv(fields, [], submissions)
  const header = parseCsvHeader(csv)

  assert.strictEqual(header[1], 'Only One')
}

async function testMultipleSubmissionsWithDuplicateHeaders() {
  const fields = [
    field('f1', 'Name'),
    field('f2', 'Name')
  ]
  const submissions = [
    submission('s1', [answer('f1', 'Alice'), answer('f2', 'Smith')]),
    submission('s2', [answer('f1', 'Bob'), answer('f2', 'Jones')])
  ]

  const csv = await service.csv(fields, [], submissions)
  const header = parseCsvHeader(csv)
  const rows = parseCsvRows(csv)

  assert.strictEqual(header[1], 'Name')
  assert.strictEqual(header[2], 'Name (1)')

  // First submission
  assert.strictEqual(rows[1][0], 's1')
  assert.strictEqual(rows[1][1], 'Alice')
  assert.strictEqual(rows[1][2], 'Smith')

  // Second submission
  assert.strictEqual(rows[2][0], 's2')
  assert.strictEqual(rows[2][1], 'Bob')
  assert.strictEqual(rows[2][2], 'Jones')
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

async function run() {
  await testDuplicateTitlesGetUniqueHeaders()
  await testDeterministicHeadersAcrossExports()
  await testStatementFieldsExcluded()
  await testHiddenFieldsIncluded()
  await testFileUploadAnswerOutputsUrl()
  await testEmptyAnswerProducesEmptyCell()
  await testDuplicateTitleWithDifferentKinds()
  await testSingleTitleNoSuffix()
  await testMultipleSubmissionsWithDuplicateHeaders()
}

if (require.main === module) {
  run()
    .then(() => {
      // eslint-disable-next-line no-console
      console.log('All export-file tests passed')
    })
    .catch(error => {
      // eslint-disable-next-line no-console
      console.error(error)
      process.exitCode = 1
    })
}
