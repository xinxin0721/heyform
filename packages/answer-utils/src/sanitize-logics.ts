import {
  ActionEnum,
  FormField,
  Logic,
  LogicPayload,
  NavigateAction,
  Variable
} from '@heyform-inc/shared-types-enums'
import { helper } from '@heyform-inc/utils'

/**
 * Collect all valid fieldIds from a fields array.
 * Includes top-level fields, GROUP children (properties.fields), and THANK_YOU pages.
 */
export function collectFieldIds(fields: FormField[]): Set<string> {
  const ids = new Set<string>()

  if (helper.isEmpty(fields)) {
    return ids
  }

  for (const field of fields) {
    ids.add(field.id)

    if (Array.isArray(field.properties?.fields)) {
      for (const child of field.properties!.fields!) {
        ids.add(child.id)
      }
    }
  }

  return ids
}

function isPayloadStale(payload: LogicPayload, validIds: Set<string>): boolean {
  if (payload.action.kind === ActionEnum.NAVIGATE) {
    return !validIds.has((payload.action as NavigateAction).fieldId)
  }
  return false
}

/**
 * Remove logic entries that reference non-existent fieldIds:
 * 1. Remove entire Logic if Logic.fieldId (source) is not in validIds
 * 2. Remove payload if NavigateAction.fieldId (target) is not in validIds
 * 3. Remove Logic if all payloads were removed
 */
export function sanitizeLogics(logics: Logic[] | undefined, validIds: Set<string>): Logic[] {
  if (!helper.isValidArray(logics)) {
    return []
  }

  return logics!
    .filter(logic => validIds.has(logic.fieldId))
    .map(logic => ({
      ...logic,
      payloads: logic.payloads.filter(p => !isPayloadStale(p, validIds))
    }))
    .filter(logic => logic.payloads.length > 0)
}

/**
 * Remove navigate payloads in variable logics that reference non-existent fieldIds.
 */
export function sanitizeVariableLogics(
  variables: Variable[] | undefined,
  validIds: Set<string>
): Variable[] {
  if (!helper.isValidArray(variables)) {
    return []
  }

  return variables!.map(variable => {
    if (!helper.isValidArray(variable.logics)) {
      return variable
    }

    return {
      ...variable,
      logics: variable.logics.filter(p => !isPayloadStale(p, validIds))
    }
  })
}

/**
 * Find all stale fieldId references in logics and variables.
 * Returns an array of non-existent fieldIds (deduplicated).
 */
export function findStaleFieldRefs(
  logics: Logic[] | undefined,
  variables: Variable[] | undefined,
  validIds: Set<string>
): string[] {
  const staleIds = new Set<string>()

  if (helper.isValidArray(logics)) {
    for (const logic of logics!) {
      if (!validIds.has(logic.fieldId)) {
        staleIds.add(logic.fieldId)
      }

      for (const payload of logic.payloads) {
        if (isPayloadStale(payload, validIds)) {
          staleIds.add((payload.action as NavigateAction).fieldId)
        }
      }
    }
  }

  if (helper.isValidArray(variables)) {
    for (const variable of variables!) {
      if (helper.isValidArray(variable.logics)) {
        for (const payload of variable.logics) {
          if (isPayloadStale(payload, validIds)) {
            staleIds.add((payload.action as NavigateAction).fieldId)
          }
        }
      }
    }
  }

  return Array.from(staleIds)
}
