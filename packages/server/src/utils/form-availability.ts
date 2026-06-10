import { FormSettings } from '@heyform-inc/shared-types-enums'
import { timestamp } from '@heyform-inc/utils'

/**
 * Returns true when the form's expiration settings place the current moment
 * outside its open window (i.e. the form has not opened yet, or has already closed).
 *
 * When `enableExpirationDate` is false or unset the form is considered to always
 * be within its time window.
 *
 * Used by both EndpointService.validateFormOpen (throws on closed forms) and
 * FormService.findPublicForm (returns a stub on closed forms) so that the
 * time-window check stays in one place.
 */
export function isFormOutsideTimeWindow(settings: FormSettings): boolean {
  if (!settings.enableExpirationDate) {
    return false
  }

  const now = timestamp()

  if (now < settings.enabledAt) {
    return true
  }

  if (settings.closedAt > 0 && now > settings.closedAt) {
    return true
  }

  return false
}
