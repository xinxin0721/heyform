import * as assert from 'assert'

import { ExportFileService } from '../src/service/export-file.service'

const service = new ExportFileService()

function mockField(id: string, title: string, kind = 'short_text') {
  return { id, title, kind } as any
}

function mockSubmission(
  id: string,
  answers: any[],
  hiddenFields: any[] = [],
  startAt?: number,
  endAt?: number
) {
  return { id, answers, hiddenFields, startAt, endAt } as any
}

function parseCsvHeaders(csv: string): string[] {
  const firstLine = csv.split('\n')[0]
  return firstLine.split(',').map(h => h.replace(/^"|"$/g, ''))
}

function parseCsvRow(csv: string, rowIndex: number): string[] {
  const line = csv.split('\n')[rowIndex]
  return line.split(',').map(c => c.replace(/^"|"$/g, ''))
}

async function testDuplicateTitlesGetSuffix() {
  const fields = [
    mockField('f1', 'Email'),
    mockField('f2', 'Name'),
    mockField('f3', 'Email')
  ]
  const submissions = [
    mockSubmission('s1', [
      { id: 'f1', kind: 'short_text', value: 'a@test.com' },
      { id: 'f2', kind: 'short_text', value: 'Alice' },
      { id: 'f3', kind: 'short_text', value: 'b@test.com' }
    ])
  ]

  const csv = await service.csv(fields, [], submissions)
  const headers = parseCsvHeaders(csv)

  assert.ok(headers.includes('Email (1)'), 'should have Email (1)')
  assert.ok(headers.includes('Email (2)'), 'should have Email (2)')
  assert.ok(!headers.includes('Email'), 'should not have bare Email')
  assert.ok(headers.includes('Name'), 'should have Name unchanged')

  const row = parseCsvRow(csv, 1)
  const emailIdx1 = headers.indexOf('Email (1)')
  const emailIdx2 = headers.indexOf('Email (2)')
  assert.strictEqual(row[emailIdx1], 'a@test.com')
  assert.strictEqual(row[emailIdx2], 'b@test.com')
}

async function testUniqueTitlesUnchanged() {
  const fields = [
    mockField('f1', 'Name'),
    mockField('f2', 'Email')
  ]
  const submissions = [
    mockSubmission('s1', [
      { id: 'f1', kind: 'short_text', value: 'Alice' },
      { id: 'f2', kind: 'short_text', value: 'a@test.com' }
    ])
  ]

  const csv = await service.csv(fields, [], submissions)
  const headers = parseCsvHeaders(csv)

  assert.ok(headers.includes('Name'), 'should have Name')
  assert.ok(headers.includes('Email'), 'should have Email')
  assert.ok(!headers.includes('Name (1)'), 'should not suffix unique titles')
}

async function testDeterministicHeaders() {
  const fields = [
    mockField('f1', 'Rating'),
    mockField('f2', 'Rating'),
    mockField('f3', 'Comment')
  ]
  const submissions = [
    mockSubmission('s1', [
      { id: 'f1', kind: 'short_text', value: '5' },
      { id: 'f2', kind: 'short_text', value: '3' },
      { id: 'f3', kind: 'short_text', value: 'Good' }
    ])
  ]

  const csv1 = await service.csv(fields, [], submissions)
  const csv2 = await service.csv(fields, [], submissions)

  assert.strictEqual(csv1, csv2, 'repeated exports should produce identical CSV')
}

async function testHiddenFieldsOutput() {
  const fields = [mockField('f1', 'Name')]
  const hiddenFields = [{ id: 'h1', name: 'utm_source' }]
  const submissions = [
    mockSubmission(
      's1',
      [{ id: 'f1', kind: 'short_text', value: 'Alice' }],
      [{ id: 'h1', name: 'utm_source', value: 'google' }]
    )
  ]

  const csv = await service.csv(fields, hiddenFields, submissions)
  const headers = parseCsvHeaders(csv)
  const row = parseCsvRow(csv, 1)

  assert.ok(headers.includes('utm_source'), 'should have hidden field header')
  const idx = headers.indexOf('utm_source')
  assert.strictEqual(row[idx], 'google')
}

async function testFileUploadOutput() {
  const fields = [mockField('f1', 'Attachment', 'file_upload')]
  const submissions = [
    mockSubmission('s1', [
      { id: 'f1', kind: 'file_upload', value: { url: 'https://example.com/file.pdf' } }
    ])
  ]

  const csv = await service.csv(fields, [], submissions)
  const row = parseCsvRow(csv, 1)
  const headers = parseCsvHeaders(csv)
  const idx = headers.indexOf('Attachment')

  assert.strictEqual(row[idx], 'https://example.com/file.pdf')
}

async function testEmptyAnswerHandled() {
  const fields = [
    mockField('f1', 'Name'),
    mockField('f2', 'Email')
  ]
  const submissions = [
    mockSubmission('s1', [
      { id: 'f1', kind: 'short_text', value: 'Alice' }
    ])
  ]

  const csv = await service.csv(fields, [], submissions)
  const headers = parseCsvHeaders(csv)
  const row = parseCsvRow(csv, 1)
  const emailIdx = headers.indexOf('Email')

  assert.strictEqual(row[emailIdx], '')
}

async function run() {
  await testDuplicateTitlesGetSuffix()
  await testUniqueTitlesUnchanged()
  await testDeterministicHeaders()
  await testHiddenFieldsOutput()
  await testFileUploadOutput()
  await testEmptyAnswerHandled()
  // eslint-disable-next-line no-console
  console.log('All export-file.service tests passed')
}

if (require.main === module) {
  run().catch(error => {
    // eslint-disable-next-line no-console
    console.error(error)
    process.exitCode = 1
  })
}
