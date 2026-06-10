import {
  ActionEnum,
  CalculateEnum,
  ComparisonEnum,
  FieldKindEnum,
  FormField,
  Logic
} from '@heyform-inc/shared-types-enums'
import { expect, test } from 'vitest'

import { filterValidLogics } from '../src'

const baseFields: FormField[] = [
  { id: 'f1', kind: FieldKindEnum.SHORT_TEXT },
  { id: 'f2', kind: FieldKindEnum.NUMBER },
  { id: 'f3', kind: FieldKindEnum.DATE },
  { id: 'thank_you_1', kind: FieldKindEnum.THANK_YOU }
]

function makeNavigateLogic(sourceId: string, targetId: string, payloadId = 'p1'): Logic {
  return {
    fieldId: sourceId,
    payloads: [
      {
        id: payloadId,
        condition: { comparison: ComparisonEnum.IS, expected: 'yes' },
        action: { kind: ActionEnum.NAVIGATE, fieldId: targetId }
      }
    ]
  }
}

// ── 基础过滤 ──────────────────────────────────────────────────────────────

test('returns empty array when logics is undefined', () => {
  expect(filterValidLogics(baseFields, undefined)).toStrictEqual([])
})

test('returns empty array when logics is empty', () => {
  expect(filterValidLogics(baseFields, [])).toStrictEqual([])
})

test('preserves logics when all fields exist', () => {
  const logics: Logic[] = [makeNavigateLogic('f1', 'f3')]
  const result = filterValidLogics(baseFields, logics)
  expect(result).toStrictEqual(logics)
})

// ── 源字段删除 → 整条 logic 移除 ─────────────────────────────────────────

test('removes logic when source field is deleted', () => {
  const logics: Logic[] = [makeNavigateLogic('f1', 'f3')]
  const fieldsWithoutF1 = baseFields.filter(f => f.id !== 'f1')
  expect(filterValidLogics(fieldsWithoutF1, logics)).toStrictEqual([])
})

// ── navigate 目标删除 → 仅移除该 payload ────────────────────────────────

test('removes navigate payload when target field is deleted', () => {
  const logics: Logic[] = [makeNavigateLogic('f1', 'f3')]
  const fieldsWithoutF3 = baseFields.filter(f => f.id !== 'f3')
  expect(filterValidLogics(fieldsWithoutF3, logics)).toStrictEqual([])
})

test('keeps other payloads when one navigate target is deleted', () => {
  const logic: Logic = {
    fieldId: 'f1',
    payloads: [
      {
        id: 'p_navigate_valid',
        condition: { comparison: ComparisonEnum.IS, expected: 'a' },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'f3' }
      },
      {
        id: 'p_navigate_invalid',
        condition: { comparison: ComparisonEnum.IS, expected: 'b' },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'deleted_field' }
      },
      {
        id: 'p_calculate',
        condition: { comparison: ComparisonEnum.IS, expected: 'c' },
        action: {
          kind: ActionEnum.CALCULATE,
          variable: 'var1',
          operator: CalculateEnum.ADDITION,
          value: 1
        }
      }
    ]
  }
  const result = filterValidLogics(baseFields, [logic])
  expect(result).toHaveLength(1)
  expect(result[0].payloads.map(p => p.id)).toStrictEqual(['p_navigate_valid', 'p_calculate'])
})

test('removes entire logic when all payloads become invalid', () => {
  const logic: Logic = {
    fieldId: 'f1',
    payloads: [
      {
        id: 'p1',
        condition: { comparison: ComparisonEnum.IS, expected: 'a' },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'deleted_1' }
      },
      {
        id: 'p2',
        condition: { comparison: ComparisonEnum.IS, expected: 'b' },
        action: { kind: ActionEnum.NAVIGATE, fieldId: 'deleted_2' }
      }
    ]
  }
  expect(filterValidLogics(baseFields, [logic])).toStrictEqual([])
})

// ── calculate action 不受字段删除影响 ────────────────────────────────────

test('preserves calculate payloads regardless of field deletions', () => {
  const logic: Logic = {
    fieldId: 'f1',
    payloads: [
      {
        id: 'p1',
        condition: { comparison: ComparisonEnum.IS_NOT_EMPTY },
        action: {
          kind: ActionEnum.CALCULATE,
          variable: 'var1',
          operator: CalculateEnum.ADDITION,
          value: 10
        }
      }
    ]
  }
  // Even if f3 is deleted, calculate action on f1 should remain
  const fieldsWithoutF3 = baseFields.filter(f => f.id !== 'f3')
  const result = filterValidLogics(fieldsWithoutF3, [logic])
  expect(result).toHaveLength(1)
  expect(result[0].payloads[0].action.kind).toBe(ActionEnum.CALCULATE)
})

// ── group 子题引用保留 ───────────────────────────────────────────────────

test('preserves navigate to group child field', () => {
  const fieldsWithGroup: FormField[] = [
    { id: 'f1', kind: FieldKindEnum.SHORT_TEXT },
    {
      id: 'group1',
      kind: FieldKindEnum.GROUP,
      properties: {
        fields: [
          { id: 'child_1', kind: FieldKindEnum.SHORT_TEXT },
          { id: 'child_2', kind: FieldKindEnum.NUMBER }
        ]
      }
    },
    { id: 'thank_you_1', kind: FieldKindEnum.THANK_YOU }
  ]
  const logics: Logic[] = [makeNavigateLogic('f1', 'child_2')]
  const result = filterValidLogics(fieldsWithGroup, logics)
  expect(result).toStrictEqual(logics)
})

test('removes navigate when group child target is deleted', () => {
  const fieldsWithGroup: FormField[] = [
    { id: 'f1', kind: FieldKindEnum.SHORT_TEXT },
    {
      id: 'group1',
      kind: FieldKindEnum.GROUP,
      properties: {
        fields: [{ id: 'child_1', kind: FieldKindEnum.SHORT_TEXT }]
      }
    },
    { id: 'thank_you_1', kind: FieldKindEnum.THANK_YOU }
  ]
  // child_2 was deleted from the group
  const logics: Logic[] = [makeNavigateLogic('f1', 'child_2')]
  expect(filterValidLogics(fieldsWithGroup, logics)).toStrictEqual([])
})

test('preserves logic when source is a group child', () => {
  const fieldsWithGroup: FormField[] = [
    { id: 'f1', kind: FieldKindEnum.SHORT_TEXT },
    {
      id: 'group1',
      kind: FieldKindEnum.GROUP,
      properties: {
        fields: [
          { id: 'child_1', kind: FieldKindEnum.SHORT_TEXT },
          { id: 'child_2', kind: FieldKindEnum.NUMBER }
        ]
      }
    },
    { id: 'thank_you_1', kind: FieldKindEnum.THANK_YOU }
  ]
  const logics: Logic[] = [makeNavigateLogic('child_1', 'child_2')]
  const result = filterValidLogics(fieldsWithGroup, logics)
  expect(result).toStrictEqual(logics)
})

// ── thank_you 跳转保留 ───────────────────────────────────────────────────

test('preserves navigate to thank_you field', () => {
  const logics: Logic[] = [makeNavigateLogic('f1', 'thank_you_1')]
  const result = filterValidLogics(baseFields, logics)
  expect(result).toStrictEqual(logics)
})

test('removes navigate when thank_you target is deleted', () => {
  const fieldsWithoutThankYou = baseFields.filter(f => f.kind !== FieldKindEnum.THANK_YOU)
  const logics: Logic[] = [makeNavigateLogic('f1', 'thank_you_1')]
  expect(filterValidLogics(fieldsWithoutThankYou, logics)).toStrictEqual([])
})

// ── 多 logic 混合场景 ────────────────────────────────────────────────────

test('handles mixed valid and invalid logics', () => {
  const logics: Logic[] = [
    makeNavigateLogic('f1', 'f3'), // valid
    makeNavigateLogic('deleted_source', 'f2'), // invalid source
    makeNavigateLogic('f2', 'deleted_target'), // invalid target
    makeNavigateLogic('f1', 'thank_you_1') // valid thank_you jump
  ]
  const result = filterValidLogics(baseFields, logics)
  expect(result).toHaveLength(2)
  expect(result[0].fieldId).toBe('f1')
  expect(result[0].payloads[0].action).toEqual({ kind: ActionEnum.NAVIGATE, fieldId: 'f3' })
  expect(result[1].fieldId).toBe('f1')
  expect(result[1].payloads[0].action).toEqual({ kind: ActionEnum.NAVIGATE, fieldId: 'thank_you_1' })
})
