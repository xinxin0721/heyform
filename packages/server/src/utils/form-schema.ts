import { htmlUtils } from '@heyform-inc/answer-utils'
import { FieldKindEnum } from '@heyform-inc/shared-types-enums'
import { BadRequestException } from '@nestjs/common'

const VALID_FIELD_KINDS = new Set(Object.values(FieldKindEnum))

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

function isTitleEmpty(title: unknown): boolean {
  if (title == null) return true
  if (typeof title === 'string') return title.trim().length === 0
  if (Array.isArray(title)) {
    if (title.length === 0) return true
    return title.every(item => typeof item === 'string' && item.trim().length === 0)
  }
  return true
}

function collectFields(fields: any[]): any[] {
  const all: any[] = []
  for (const field of fields) {
    all.push(field)
    if (Array.isArray(field.properties?.fields)) {
      all.push(...collectFields(field.properties.fields))
    }
  }
  return all
}

export function validateAIFields(fields: any[]): void {
  const allFields = collectFields(fields)

  for (const field of allFields) {
    if (!VALID_FIELD_KINDS.has(field.kind)) {
      throw new BadRequestException(`Invalid field kind: ${field.kind}`)
    }

    if (isTitleEmpty(field.title)) {
      throw new BadRequestException(`Field "${field.id}" has an empty title`)
    }
  }

  const ids = allFields.map(f => f.id)
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) {
      throw new BadRequestException(`Duplicate field id: ${id}`)
    }
    seen.add(id)
  }
}
