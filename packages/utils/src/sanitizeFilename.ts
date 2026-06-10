import { basename } from 'path'

/**
 * Sanitize a filename to prevent path traversal and injection attacks.
 *
 * Strips:
 *   - Path separators: `/`, `\`
 *   - Newlines: `\n`, `\r`
 *   - Null bytes
 *
 * Also removes leading dots / whitespace (hidden-file / trimming defence).
 * Returns `'upload'` when nothing usable remains.
 */
export function sanitizeFilename(name: string): string {
  if (!name || typeof name !== 'string') return 'upload'

  // Replace dangerous characters FIRST so path components survive
  // (basename alone would drop them, losing information).
  let safe = name.replace(/[/\\\n\r\0]+/g, '_')

  // Remove leading dots, whitespace, and leftover underscores
  safe = safe.replace(/^[\s._]+/, '')

  // Collapse consecutive underscores
  safe = safe.replace(/_{2,}/g, '_')

  // Trim trailing underscores
  safe = safe.replace(/_+$/, '')

  // basename as a final safety net (strips any OS-native separators
  // that slipped through the regex on the running platform)
  safe = basename(safe)

  return safe || 'upload'
}
