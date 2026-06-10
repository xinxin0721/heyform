import {
  ActionEnum,
  CalculateEnum,
  ComparisonEnum,
  FieldKindEnum,
  FormField,
  Logic,
  Variable
} from '@heyform-inc/shared-types-enums'
import { expect, test } from 'vitest'

import {
  collectFieldIds,
  findStaleFieldRefs,
  sanitizeLogics,
  sanitizeVariableLogics
} from '../src'

const fields: FormField[] = [
  { id: 'q1', kind: FieldKindEnum.SHORT_TEXT, title: 'Q1' },
  { id: 'q2', kind: FieldKindEnum.NUMBER, title: 'Q2' },
  {
    id: 'g1',
    kind: FieldKindEnum.GROUP,
    title: 'Group',
    properties: {
      fields: [
        { id: 'g1_c1', kind: FieldKindEnum.SHORT_TEXT, title: 'Child 1' },
        { id: 'g1_c2', kind: FieldKindEnum.EMAIL, title: 'Child 2' }
      ]
    }
  },
  { id: 'ty1', kind: FieldKindEnum.THANK_YOU, title: 'Thank You' },
  { id: 'ty2', kind: FieldKindEnum.THANK_YOU, title: 'Thank You 2' }
]

// collectFieldIds

test('collectFieldIds collects top-level, group children, and thank_you ids', () => {
  const ids = collectFieldIds(fields)
  expect(ids).toEqual(new Set(['q1', 'q2', 'g1', 'g1_c1', 'g1_c2', 'ty1', 'ty2']))
})

test('collectFieldIds returns empty set for empty fields', () => {
  expect(collectFieldIds([])).toEqual(new Set())
})

// sanitizeLogics

test('sanitizeLogics removes logic whose source fieldId is deleted', () => {
  const logics: Logic[] = [
    {
      fieldId: 'deleted_field',
      payloads: [{
        id: 'p1',
        condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'q2' }
      }]
    }
  ]
  const result = sanitizeLogics(logics, collectFieldIds(fields))
  expect(result).toEqual([])
})

test('sanitizeLogics removes navigate payload whose target fieldId is deleted', () => {
  const logics: Logic[] = [
    {
      fieldId: 'q1',
      payloads: [
        {
          id: 'p1',
          condition: { comparison: ComparisonEnum.CONTAINS, expected: 'hello' },
          action: { kind: ActionEnum.NAVIGATE, fieldId: 'deleted_target' }
        },
        {
          id: 'p2',
          condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
          action: { kind: ActionEnum.NAVIGATE, fieldId: 'q2' }
        }
      ]
    }
  ]
  const result = sanitizeLogics(logics, collectFieldIds(fields))
  expect(result).toEqual([
    {
      fieldId: 'q1',
      payloads: [{
        id: 'p2',
        condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'q2' }
      }]
    }
  ])
})

test('sanitizeLogics removes entire logic if all payloads become stale', () => {
  const logics: Logic[] = [
    {
      fieldId: 'q1',
      payloads: [{
        id: 'p1',
        condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'deleted_target' }
      }]
    }
  ]
  const result = sanitizeLogics(logics, collectFieldIds(fields))
  expect(result).toEqual([])
})

test('sanitizeLogics preserves calculate payloads even if navigate payloads are removed', () => {
  const logics: Logic[] = [
    {
      fieldId: 'q1',
      payloads: [
        {
          id: 'p1',
          condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
          action: { kind: ActionEnum.NAVIGATE, fieldId: 'deleted_target' }
        },
        {
          id: 'p2',
          condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
          action: {
            kind: ActionEnum.CALCULATE,
            variable: 'score',
            operator: CalculateEnum.ADDITION,
            value: 1
          }
        }
      ]
    }
  ]
  const result = sanitizeLogics(logics, collectFieldIds(fields))
  expect(result.length).toBe(1)
  expect(result[0].payloads.length).toBe(1)
  expect(result[0].payloads[0].id).toBe('p2')
})

test('sanitizeLogics preserves navigate to thank_you page', () => {
  const logics: Logic[] = [
    {
      fieldId: 'q1',
      payloads: [{
        id: 'p1',
        condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'ty1' }
      }]
    }
  ]
  const result = sanitizeLogics(logics, collectFieldIds(fields))
  expect(result.length).toBe(1)
  expect((result[0].payloads[0].action as any).fieldId).toBe('ty1')
})

test('sanitizeLogics preserves navigate to group child field', () => {
  const logics: Logic[] = [
    {
      fieldId: 'q1',
      payloads: [{
        id: 'p1',
        condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'g1_c1' }
      }]
    }
  ]
  const result = sanitizeLogics(logics, collectFieldIds(fields))
  expect(result.length).toBe(1)
})

test('sanitizeLogics handles undefined/empty logics', () => {
  expect(sanitizeLogics(undefined, new Set())).toEqual([])
  expect(sanitizeLogics([], new Set())).toEqual([])
})

// sanitizeVariableLogics

test('sanitizeVariableLogics removes navigate payload with deleted target', () => {
  const variables: Variable[] = [
    {
      id: 'v1',
      name: 'Score',
      kind: 'number',
      value: 0,
      logics: [
        {
          id: 'vp1',
          condition: { comparison: ComparisonEnum.GREATER_THAN, expected: 10 },
          action: { kind: ActionEnum.NAVIGATE, fieldId: 'deleted_ty' }
        },
        {
          id: 'vp2',
          condition: { comparison: ComparisonEnum.LESS_THAN, expected: 5 },
          action: { kind: ActionEnum.NAVIGATE, fieldId: 'ty1' }
        }
      ]
    }
  ]
  const result = sanitizeVariableLogics(variables, collectFieldIds(fields))
  expect(result[0].logics.length).toBe(1)
  expect(result[0].logics[0].id).toBe('vp2')
})

test('sanitizeVariableLogics preserves variables without logics', () => {
  const variables: Variable[] = [
    { id: 'v1', name: 'Score', kind: 'number', value: 0, logics: [] }
  ]
  const result = sanitizeVariableLogics(variables, collectFieldIds(fields))
  expect(result).toEqual(variables)
})

test('sanitizeVariableLogics handles undefined/empty variables', () => {
  expect(sanitizeVariableLogics(undefined, new Set())).toEqual([])
  expect(sanitizeVariableLogics([], new Set())).toEqual([])
})

// findStaleFieldRefs

test('findStaleFieldRefs returns empty array when no stale refs', () => {
  const logics: Logic[] = [
    {
      fieldId: 'q1',
      payloads: [{
        id: 'p1',
        condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'q2' }
      }]
    }
  ]
  expect(findStaleFieldRefs(logics, undefined, collectFieldIds(fields))).toEqual([])
})

test('findStaleFieldRefs detects stale source fieldId', () => {
  const logics: Logic[] = [
    {
      fieldId: 'deleted_source',
      payloads: [{
        id: 'p1',
        condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'q2' }
      }]
    }
  ]
  const stale = findStaleFieldRefs(logics, undefined, collectFieldIds(fields))
  expect(stale).toContain('deleted_source')
})

test('findStaleFieldRefs detects stale navigate target fieldId', () => {
  const logics: Logic[] = [
    {
      fieldId: 'q1',
      payloads: [{
        id: 'p1',
        condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'deleted_target' }
      }]
    }
  ]
  const stale = findStaleFieldRefs(logics, undefined, collectFieldIds(fields))
  expect(stale).toContain('deleted_target')
})

test('findStaleFieldRefs detects stale refs in variable logics', () => {
  const variables: Variable[] = [
    {
      id: 'v1',
      name: 'Score',
      kind: 'number',
      value: 0,
      logics: [{
        id: 'vp1',
        condition: { comparison: ComparisonEnum.GREATER_THAN, expected: 10 },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'deleted_ty' }
      }]
    }
  ]
  const stale = findStaleFieldRefs(undefined, variables, collectFieldIds(fields))
  expect(stale).toContain('deleted_ty')
})
