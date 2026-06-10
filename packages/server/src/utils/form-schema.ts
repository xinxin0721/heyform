import { FieldKindEnum } from '@heyform-inc/shared-types-enums'
import { htmlUtils } from '@heyform-inc/answer-utils'

const VALID_FIELD_KINDS = new Set<string>(Object.values(FieldKindEnum))

// Statement kinds that are allowed to have empty/missing title
const OPTIONAL_TITLE_KINDS = new Set<string>([
  FieldKindEnum.WELCOME,
  FieldKindEnum.THANK_YOU,
  FieldKindEnum.STATEMENT
])

const ALLOWED_BLOCK_TAGS = ['div', 'h1', 'h2', 'h3', 'p', 'br']
const ALLOWED_TAGS = [
  'text',
  'span',
  'bold',
  'strong',
  'code',
  'a',
  'b',
  'i',
  'u',
  's',
  'mention',
  'variable',
  'hiddenfield',
  ...ALLOWED_BLOCK_TAGS
]
const ALLOWED_ATTRIBUTES = [
  'href',
  'class',
  'data-mention',
  'data-variable',
  'data-hiddenfield',
  'contenteditable',
  'id'
]
const UNSAFE_URL_PROTOCOL_REGEX = /^\s*(?:javascript|vbscript|data):/i

function escapeText(value: unknown): string {
  return String(value).replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttribute(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function sanitizeAttributes(attributes: Record<string, any> = {}): Record<string, string> {
  const result: Record<string, string> = {}

  for (const key of Object.keys(attributes)) {
    if (!ALLOWED_ATTRIBUTES.includes(key)) {
      continue
    }

    const value = String(attributes[key] || '')

    if (key === 'href' && UNSAFE_URL_PROTOCOL_REGEX.test(value)) {
      continue
    }

    result[key] = escapeAttribute(value)
  }

  return result
}

function sanitizeRichTextNode(node: unknown): any[] | string | undefined {
  if (typeof node === 'string') {
    return escapeText(node)
  }

  if (!Array.isArray(node)) {
    return
  }

  const [tag, body, attributes] = node

  if (!ALLOWED_TAGS.includes(tag)) {
    return
  }

  const sanitizedBody = Array.isArray(body) ? body.map(sanitizeRichTextNode).filter(Boolean) : []
  const sanitizedAttributes = sanitizeAttributes(attributes)
  const sanitizedNode: any[] = [tag]

  if (sanitizedBody.length > 0) {
    sanitizedNode.push(sanitizedBody)
  }

  if (Object.keys(sanitizedAttributes).length > 0) {
    if (sanitizedBody.length < 1) {
      sanitizedNode.push([])
    }

    sanitizedNode.push(sanitizedAttributes)
  }

  return sanitizedNode
}

function sanitizeRichTextNodes(nodes: unknown[]): any[] {
  return nodes.map(sanitizeRichTextNode).filter(Boolean)
}

function sanitizeRichTextSchema(value: unknown): any[] {
  if (Array.isArray(value)) {
    return sanitizeRichTextNodes(value)
  }

  if (typeof value === 'string') {
    return sanitizeRichTextNodes(htmlUtils.parse(value))
  }

  return []
}

function sanitizeField(field: Record<string, any>): Record<string, any> {
  const sanitized = {
    ...field
  }

  for (const key of ['title', 'titleSchema', 'description']) {
    if (Object.prototype.hasOwnProperty.call(sanitized, key)) {
      sanitized[key] = sanitizeRichTextSchema(sanitized[key])
    }
  }

  if (Array.isArray(sanitized.properties?.fields)) {
    sanitized.properties = {
      ...sanitized.properties,
      fields: sanitized.properties.fields.map(sanitizeField)
    }
  }

  return sanitized
}

export function sanitizeFormDrafts(drafts: any[]): any[] {
  return drafts.map(sanitizeField)
}

// ---------------------------------------------------------------------------
// AI field validation
// ---------------------------------------------------------------------------

interface ValidationResult {
  valid: boolean
  error?: string
}

function extractTextContent(nodes: unknown[]): string {
  let text = ''
  for (const node of nodes) {
    if (typeof node === 'string') {
      text += node
    } else if (Array.isArray(node) && node.length >= 2) {
      // rich-text node: [tag, body, attributes?]
      if (Array.isArray(node[1])) {
        text += extractTextContent(node[1])
      }
    }
  }
  return text
}

function isTitleEmpty(title: unknown): boolean {
  if (title === null || title === undefined) {
    return true
  }

  if (typeof title === 'string') {
    return title.trim().length === 0
  }

  if (Array.isArray(title)) {
    if (title.length === 0) {
      return true
    }
    return extractTextContent(title).trim().length === 0
  }

  return true
}

function collectFieldIssues(
  fields: unknown[],
  ids: Set<string>,
  errors: string[]
): void {
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i]

    if (!field || typeof field !== 'object') {
      errors.push(`fields[${i}] is not an object`)
      continue
    }

    const f = field as Record<string, unknown>

    // Validate kind
    const kind = f.kind
    if (typeof kind !== 'string' || !VALID_FIELD_KINDS.has(kind)) {
      errors.push(`fields[${i}].kind "${String(kind)}" is not a valid field kind`)
    }

    // Validate id (duplicate check)
    const id = f.id
    if (typeof id === 'string' && id.length > 0) {
      if (ids.has(id)) {
        errors.push(`fields[${i}].id "${id}" is duplicated`)
      } else {
        ids.add(id)
      }
    } else {
      errors.push(`fields[${i}].id is missing or empty`)
    }

    // Validate title (statement kinds may omit title)
    if (typeof kind === 'string' && !OPTIONAL_TITLE_KINDS.has(kind)) {
      if (isTitleEmpty(f.title)) {
        errors.push(`fields[${i}].title is empty`)
      }
    }

    // Recurse into group nested fields
    const nestedFields = (f.properties as Record<string, unknown>)?.fields
    if (Array.isArray(nestedFields)) {
      collectFieldIssues(nestedFields, ids, errors)
    }
  }
}

export function validateAIFields(fields: unknown[]): ValidationResult {
  const errors: string[] = []
  const ids = new Set<string>()

  collectFieldIssues(fields, ids, errors)

  if (errors.length > 0) {
    return { valid: false, error: errors.join('; ') }
  }

  return { valid: true }
}
