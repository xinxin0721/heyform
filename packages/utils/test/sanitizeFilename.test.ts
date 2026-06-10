import { expect, test } from 'vitest'

import { sanitizeFilename } from '../src/sanitizeFilename'

test('returns "upload" for empty or non-string input', () => {
  expect(sanitizeFilename('')).toBe('upload')
  expect(sanitizeFilename(null as any)).toBe('upload')
  expect(sanitizeFilename(undefined as any)).toBe('upload')
  expect(sanitizeFilename(42 as any)).toBe('upload')
})

test('strips forward slashes', () => {
  expect(sanitizeFilename('../../etc/passwd.txt')).toBe('etc_passwd.txt')
  expect(sanitizeFilename('path/to/file.png')).toBe('path_to_file.png')
})

test('strips backslashes', () => {
  expect(sanitizeFilename('C:\\Users\\test\\file.png')).toBe('C:_Users_test_file.png')
})

test('strips newlines and carriage returns', () => {
  expect(sanitizeFilename('file\nname.png')).toBe('file_name.png')
  expect(sanitizeFilename('file\r\nname.png')).toBe('file_name.png')
})

test('strips null bytes', () => {
  expect(sanitizeFilename('file\x00name.png')).toBe('file_name.png')
})

test('removes leading dots', () => {
  expect(sanitizeFilename('.hidden')).toBe('hidden')
  expect(sanitizeFilename('..hidden')).toBe('hidden')
})

test('collapses consecutive underscores', () => {
  expect(sanitizeFilename('///file.png')).toBe('file.png')
  expect(sanitizeFilename('a///b.png')).toBe('a_b.png')
})

test('preserves normal filenames', () => {
  expect(sanitizeFilename('report.pdf')).toBe('report.pdf')
  expect(sanitizeFilename('my-photo_2024.jpg')).toBe('my-photo_2024.jpg')
})

test('falls back to "upload" when only separators remain', () => {
  expect(sanitizeFilename('///')).toBe('upload')
  expect(sanitizeFilename('\\')).toBe('upload')
  expect(sanitizeFilename('\n')).toBe('upload')
})
