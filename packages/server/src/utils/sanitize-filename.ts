/**
 * Strip path separators, control characters and traversal sequences
 * from a user-supplied filename so it is safe for local-disk and S3 storage.
 */
export function sanitizeFilename(raw: string): string {
  let name = raw
    // Remove null bytes, newlines, carriage returns
    .replace(/[\x00\n\r]/g, '')
    // Remove path separators
    .replace(/[/\\]/g, '')
    // Remove traversal sequences
    .replace(/\.\./g, '')
    // Trim leading/trailing whitespace and dots
    .replace(/^[\s.]+|[\s.]+$/g, '')

  if (name.length === 0) {
    name = 'unnamed'
  }

  return name
}
