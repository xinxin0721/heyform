import { ActionEnum, FormField, Logic, NavigateAction } from '@heyform-inc/shared-types-enums'

import { flattenFields } from './flatten-fields'

/**
 * 过滤掉引用了已删除字段的逻辑规则。
 *
 * - 源字段（logic.fieldId）不存在 → 移除整条 logic
 * - navigate 目标字段不存在 → 仅移除该 payload，保留同 logic 下其他有效 payload
 * - group 子题和 thank_you 跳转只要目标字段仍在就保留
 * - 过滤后 payload 为空的 logic 一并移除
 */
export function filterValidLogics(fields: FormField[], logics?: Logic[]): Logic[] {
  if (!logics || logics.length === 0) {
    return []
  }

  // 收集所有有效 fieldId（含 group 父字段 + group 子题）
  const fieldIds = new Set(flattenFields(fields, true).map(f => f.id))

  const result: Logic[] = []

  for (const logic of logics) {
    // 源字段已不存在，整条逻辑失效
    if (!fieldIds.has(logic.fieldId)) {
      continue
    }

    const validPayloads = logic.payloads.filter(payload => {
      if (payload.action.kind === ActionEnum.NAVIGATE) {
        // navigate 目标字段必须仍然存在
        return fieldIds.has((payload.action as NavigateAction).fieldId)
      }
      // calculate 等其他 action 不依赖目标字段，始终保留
      return true
    })

    if (validPayloads.length > 0) {
      result.push({
        ...logic,
        payloads: validPayloads
      })
    }
  }

  return result
}
